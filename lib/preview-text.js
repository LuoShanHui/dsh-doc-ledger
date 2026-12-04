/**
 * Text decoding for the preview route.
 *
 * A ledger is a mix of everything a session touched: UTF-8 sources, GB18030 SQL
 * dumps from legacy Chinese Windows projects, UTF-16LE files produced by
 * PowerShell redirection, and the occasional mostly-UTF-8 file with a few GBK
 * lines appended by an old tool. Decoding all of them as UTF-8 turns the
 * non-UTF-8 ones into a wall of U+FFFD, so the preview scores the candidates
 * instead of trusting one.
 *
 * Line-by-line scoring keeps mixed files readable: 3 of the 5 non-UTF-8 files
 * measured on a real 868-file ledger were pure GB18030, the other 2 were mixed.
 */

const REPLACEMENT = /\uFFFD/g;

/** How many bytes could not be decoded. */
export function countReplacements(text) {
  const matched = text.match(REPLACEMENT);
  return matched === null ? 0 : matched.length;
}

function decoderFor(label) {
  try {
    return new TextDecoder(label, { fatal: false });
  } catch {
    return null;
  }
}

// Built once: TextDecoder construction is cheap but this runs per preview.
const UTF8 = decoderFor("utf-8");
const UTF16LE = decoderFor("utf-16le");
const UTF16BE = decoderFor("utf-16be");
// "gb18030" is a superset of GBK/GB2312; the plain "gbk" label is the fallback for
// builds whose ICU exposes only that alias.
const GB18030 = decoderFor("gb18030") ?? decoderFor("gbk");

function decodeUtf8(buffer) {
  return UTF8 === null ? buffer.toString("utf8") : UTF8.decode(buffer);
}

function decodeWith(decoder, buffer) {
  if (decoder === null) return null;
  try {
    return decoder.decode(buffer);
  } catch {
    return null;
  }
}

/**
 * Drop an incomplete multi-byte character at the very end of the buffer.
 *
 * A file cut at MAX_PREVIEW_BYTES usually ends mid-character, and the tail has to go **before**
 * the encodings are scored: otherwise a UTF-8 file cut mid-character looks "more decodable" as
 * GB18030 and the tail is reread as legacy bytes.
 *
 * The 2026-12-04 QA report found this applied only when the caller had already flagged the range
 * as truncated, so a payload ending in the two bytes of a three-byte character decoded as
 * `E4 BD` -> "浣" (a perfectly valid GBK character). A well-formed text file can never end in the
 * middle of a sequence, so the trim is now done unconditionally: if those bytes are really
 * trailing corruption rather than a cut, dropping them loses less than rendering a phantom CJK
 * character.
 */
function trimPartialUtf8Tail(buffer) {
  const end = buffer.length;
  for (let back = 1; back <= 3 && end - back >= 0; back += 1) {
    const byte = buffer[end - back];
    if ((byte & 0x80) === 0) return buffer; // trailing byte is ASCII: nothing was cut
    if ((byte & 0xc0) !== 0xc0) continue; // continuation byte: keep walking back
    const need = (byte & 0xe0) === 0xc0 ? 2 : (byte & 0xf0) === 0xe0 ? 3 : (byte & 0xf8) === 0xf0 ? 4 : 0;
    if (need === 0) return buffer;
    return need > back ? buffer.subarray(0, end - back) : buffer;
  }
  return buffer;
}

/**
 * A last-resort scrub for U+FFFD left at the very end of a truncated preview
 * (e.g. an encodable single-byte cut in a legacy file).
 */
function trimCapArtifact(text, truncated) {
  if (truncated !== true) return text;
  let end = text.length;
  while (end > 0 && text.charCodeAt(end - 1) === 0xfffd) end -= 1;
  return end === text.length ? text : text.slice(0, end);
}

/**
 * A line is retried as GB18030 whenever UTF-8 produced any replacement character.
 * The threshold has to be 1: a GBK character is a two-byte sequence whose lead byte
 * is also a valid UTF-8 lead byte, so a line holding a single GBK character decodes
 * as **one** U+FFFD and would otherwise be left broken (measured: 16 such lines in a
 * 1555-line GB18030 SQL dump). A lone corrupt byte that is not valid GBK stays UTF-8,
 * because GB18030 then replaces it too and the UTF-8 reading wins on the tie.
 */
const LEGACY_LINE_THRESHOLD = 1;

/**
 * Minimum share of CJK characters a GB18030 reading must produce to win.
 *
 * Threshold 1 fixed the "one GBK character per line" case but opened the opposite one,
 * measured by the 2026-12-04 QA report: a latin1 line ("cafe naive" stored as single high
 * bytes) also decodes as GB18030, because 0xE9 / 0xEF are valid GBK lead bytes - the result
 * was "caf" + U+FFFD + " na飗e", a worse rendering than the honest UTF-8 reading with one U+FFFD.
 *
 * The discriminator is what the GB18030 reading IS: a legacy Chinese file comes out mostly
 * CJK, while a mis-read latin1 line comes out mostly ASCII with one or two accidental CJK
 * characters. So the fallback now requires the GB18030 reading to be at least half CJK (over
 * its non-ASCII characters), which keeps every real GB18030 line and rejects the latin1 /
 * stray-byte shapes. A pure-ASCII line never reaches this branch.
 */
const LEGACY_CJK_SHARE = 0.5;

/**
 * How many of the characters of `text` are CJK (Han / kana / hangul ranges), and how many are not.
 *
 * The discriminator is not a percentage: a real GB18030 legacy line is DENSELY CJK (every
 * non-ASCII character in it is Chinese, even when the line also carries ASCII comment markers),
 * while a latin1 line re-read as GBK is ASCII plus at most one or two accidental glyphs. Counting
 * both sides lets the caller require "every non-ASCII character is CJK", which is the property
 * that actually separates the two shapes.
 */
function cjkCounts(text) {
  let nonAscii = 0;
  let cjk = 0;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code < 0x80) continue;
    nonAscii += 1;
    if (
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0x3040 && code <= 0x30ff) ||
      (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff00 && code <= 0xffef)
    ) cjk += 1;
  }
  return { nonAscii, cjk };
}

function splitLines(buffer) {
  const lines = [];
  let offset = 0;
  while (offset < buffer.length) {
    const newline = buffer.indexOf(0x0a, offset);
    if (newline === -1) {
      lines.push(buffer.subarray(offset));
      break;
    }
    lines.push(buffer.subarray(offset, newline + 1));
    offset = newline + 1;
  }
  return lines;
}

/**
 * Decode a preview byte range.
 *
 * @param {Buffer} buffer bytes actually read from the file
 * @param {{ truncated?: boolean }} [options] whether the range was cut short
 * @returns {{ text: string, encoding: string, replacements: number }}
 *   `encoding` is a short label for the UI: `utf-8`, `utf-8+gb18030`,
 *   `utf-16le`, `utf-16be`; `replacements` counts bytes no decoder could read.
 */
export function decodePreview(buffer, options = {}) {
  const truncated = options.truncated === true;
  if (buffer.length === 0) return { text: "", encoding: "utf-8", replacements: 0 };
  // Always, not just when the caller already knows it truncated: a buffer that ends mid-sequence
  // is by definition incomplete (see trimPartialUtf8Tail).
  const bytes = trimPartialUtf8Tail(buffer);

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    const text = trimCapArtifact(decodeUtf8(bytes.subarray(3)), truncated);
    return { text, encoding: "utf-8", replacements: countReplacements(text) };
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    const text = trimCapArtifact(decodeWith(UTF16LE, bytes.subarray(2)) ?? decodeUtf8(bytes), truncated);
    return { text, encoding: "utf-16le", replacements: 0 };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    const text = trimCapArtifact(decodeWith(UTF16BE, bytes.subarray(2)) ?? decodeUtf8(bytes), truncated);
    return { text, encoding: "utf-16be", replacements: 0 };
  }

  const whole = decodeUtf8(bytes);
  if (countReplacements(whole) === 0) {
    return { text: trimCapArtifact(whole, truncated), encoding: "utf-8", replacements: 0 };
  }
  if (GB18030 === null) {
    // No legacy decoder in this build: a UTF-8 decode with U+FFFD is still better
    // than nothing, and the UI surfaces the replacement count.
    const text = trimCapArtifact(whole, truncated);
    return { text, encoding: "utf-8", replacements: countReplacements(text) };
  }

  const lines = splitLines(bytes);
  const parts = new Array(lines.length);
  let legacyLines = 0;
  let replacements = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const utf8Text = decodeUtf8(line);
    const utf8Bad = countReplacements(utf8Text);
    if (utf8Bad === 0) {
      parts[index] = utf8Text;
      continue;
    }
    const legacyText = utf8Bad >= LEGACY_LINE_THRESHOLD ? decodeWith(GB18030, line) : null;
    if (legacyText === null) {
      parts[index] = utf8Text;
      replacements += utf8Bad;
      continue;
    }
    const legacyBad = countReplacements(legacyText);
    // Fewer U+FFFD is necessary but not sufficient: a latin1 line decodes "cleanly" as GB18030
    // while turning into mojibake (see LEGACY_CJK_SHARE). Only adopt the legacy reading when it
    // is both cleaner AND actually looks like Chinese text.
    // Every non-ASCII character of the legacy reading must be CJK. A real GB18030 line qualifies
    // (its high bytes ARE Chinese characters, even beside ASCII comment markers); a latin1 line
    // re-read as GBK can never qualify, because its ASCII survives and only the one or two high
    // bytes become glyphs — measured: `café naïve` -> "caf" U+FFFD " na" + 1 phantom CJK.
    const legacyCounts = cjkCounts(legacyText);
    const legacyLooksChinese = legacyCounts.nonAscii > 0 && legacyCounts.cjk === legacyCounts.nonAscii;
    if (legacyBad < utf8Bad && legacyLooksChinese) {
      parts[index] = legacyText;
      legacyLines += 1;
    } else {
      parts[index] = utf8Text;
      replacements += utf8Bad;
    }
  }
  const text = trimCapArtifact(parts.join(""), truncated);
  return {
    text,
    encoding: legacyLines === 0 ? "utf-8" : "utf-8+gb18030",
    replacements: replacements === 0 ? countReplacements(text) : replacements
  };
}

/** Line count of the decoded text, for the "共 N 行" hint. */
export function countLines(text) {
  if (text === "") return 0;
  let lines = 1;
  for (let index = 0; index < text.length; index += 1) {
    if (text.charCodeAt(index) === 0x0a) lines += 1;
  }
  return lines;
}
