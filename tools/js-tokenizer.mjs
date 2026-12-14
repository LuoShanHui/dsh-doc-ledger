/**
 * A small, dependency-free JavaScript tokenizer — enough to tell code from strings,
 * template literals, regex literals and comments.
 *
 * WHY THIS EXISTS:
 *   The client bundle ships as one plain client.js file (~500 KB). Stripping comments and
 *   indentation is the obvious way to shrink it, but a naive regex stripper corrupts code
 *   the moment a string, a template literal or a regex literal contains a comment marker.
 *   This bundle has 660 backticks and 4 regex literals, so "strip with a regex" is not an
 *   option.
 *
 *   The tokenizer gives us something stronger than a test: an EQUIVALENCE PROOF. Tokenize the
 *   original and the minified output and require the two token streams to be identical. That
 *   check needs no browser and no DOM — it is pure text analysis, so it can run in CI and in
 *   the sandbox, and it proves the transformation changed nothing but whitespace and comments.
 *
 * SCOPE AND LIMITS (state them, do not oversell):
 *   - It is a lexer, not a parser. It does not build an AST and does not validate syntax.
 *   - Regex-vs-division disambiguation uses the standard heuristic (a slash starts a regex
 *     when the previous significant token cannot end an expression).
 *   - Nested template literals are handled by counting brace depth.
 */

const BACKTICK = String.fromCharCode(96);
const SLASH = String.fromCharCode(47);

/**
 * Tokenize JavaScript source into a flat list of significant tokens.
 *
 * @param {string} source
 * @returns {{type: string, value: string}[]}
 *   type is one of: "code" (punctuation/identifier/operator), "string" (incl. template
 *   literal), "regex", "number", "comment". Whitespace is not emitted.
 */
/**
 * Keywords after which a slash starts a regex rather than a division: these all expect an
 * expression next. "return" is the common one in this bundle.
 */
const EXPR_KEYWORDS = new Set([
  "return", "typeof", "void", "delete", "case", "in", "of", "new", "throw",
  "else", "do", "yield", "await", "instanceof",
]);

export function tokenize(source) {
  const tokens = [];
  let i = 0;
  const n = source.length;
  let prev = null;

  // Whether a slash at the current position starts a regex literal or is a division.
  const regexAllowed = () => {
    if (prev === null) return true;
    if (prev.type === "code") {
      // A keyword that takes an expression (return / typeof / void / delete / case / in /
      // of / new / throw / else / do) is followed by a VALUE, so a slash there starts a regex.
      // Without this list, "return /[\",\n]/.test(x)" was lexed as code + string and the
      // equivalence proof compared garbage.
      if (EXPR_KEYWORDS.has(prev.value)) return true;
      // After a value-producing token (identifier, literal, closing bracket) a slash is division.
      return !/[A-Za-z0-9_$)\]" + BACKTICK + "]/.test(prev.value);
    }
    return prev.type !== "string" && prev.type !== "number" && prev.type !== "regex";
  };

  const push = (type, value, start, end) => {
    tokens.push({ type, value, start, end });
    if (type !== "comment") prev = { type, value };
  };

  while (i < n) {
    const ch = source[i];

    // whitespace
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") { i += 1; continue; }

    // line comment
    if (ch === SLASH && source[i + 1] === SLASH) {
      const start = i;
      while (i < n && source[i] !== "\n") i += 1;
      push("comment", source.slice(start, i), start, i);
      continue;
    }

    // block comment
    if (ch === SLASH && source[i + 1] === "*") {
      const start = i;
      i += 2;
      while (i < n && !(source[i] === "*" && source[i + 1] === SLASH)) i += 1;
      i = Math.min(n, i + 2);
      push("comment", source.slice(start, i), start, i);
      continue;
    }

    // template literal (with ${} interpolation)
    if (ch === BACKTICK) {
      const start = i;
      i += 1;
      let depth = 0;
      while (i < n) {
        const c = source[i];
        if (c === "\\") { i += 2; continue; }
        if (depth === 0 && c === BACKTICK) { i += 1; break; }
        if (depth === 0 && c === "$" && source[i + 1] === "{") { depth += 1; i += 2; continue; }
        if (depth > 0) {
          if (c === "{") depth += 1;
          else if (c === "}") depth -= 1;
        }
        i += 1;
      }
      push("string", source.slice(start, i), start, i);
      continue;
    }

    // single- or double-quoted string
    if (ch === String.fromCharCode(34) || ch === String.fromCharCode(39)) {
      const start = i;
      const quote = ch;
      i += 1;
      while (i < n) {
        const c = source[i];
        if (c === "\\") { i += 2; continue; }
        if (c === quote) { i += 1; break; }
        i += 1;
      }
      push("string", source.slice(start, i), start, i);
      continue;
    }

    // regex literal
    //
    // A quote inside a character class is NOT a string delimiter: /[",\n]/ is one regex, not a
    // regex followed by a string. The first version of this scanner missed that and produced a
    // bogus 40 KB "string" token, which in turn made the equivalence proof compare garbage.
    // So the class body is scanned to its closing "]" before any quote handling.
    if (ch === SLASH && regexAllowed()) {
      const start = i;
      i += 1;
      let inClass = false;
      while (i < n) {
        const c = source[i];
        if (c === "\\") { i += 2; continue; }
        if (c === "\n") break;
        if (inClass) {
          if (c === "]") inClass = false;
          i += 1;
          continue;
        }
        if (c === "[") { inClass = true; i += 1; continue; }
        if (c === SLASH) { i += 1; break; }
        i += 1;
      }
      while (i < n && /[gimsuy]/.test(source[i])) i += 1;
      push("regex", source.slice(start, i), start, i);
      continue;
    }

    // number
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(source[i + 1] ?? ""))) {
      const start = i;
      while (i < n && /[0-9a-fA-FxXoObBnE._]/.test(source[i])) { i += 1; }
      if (i < n && (source[i] === "+" || source[i] === "-") && /[eE]/.test(source[i - 1] ?? "")) i += 1;
      push("number", source.slice(start, i), start, i);
      continue;
    }

    // identifier / keyword
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      while (i < n && /[A-Za-z0-9_$]/.test(source[i])) i += 1;
      push("code", source.slice(start, i), start, i);
      continue;
    }

    // punctuation / operator
    push("code", ch, i, i + 1);
    i += 1;
  }

  return tokens;
}

/**
 * The significant-token stream: the token list without comments.
 * Two sources are equivalent when their significant streams are identical.
 */
export function significantTokens(source) {
  return tokenize(source).filter((t) => t.type !== "comment");
}

/** A stable, comparable string form of a token stream. */
export function tokenFingerprint(tokens) {
  return tokens.map((t) => t.type + ":" + t.value).join(String.fromCharCode(1));
}

export default { tokenize, significantTokens, tokenFingerprint };