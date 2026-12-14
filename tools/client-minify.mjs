/**
 * The client bundle minifier: strip comments and indentation, nothing else.
 *
 * WHAT IT DOES (three transforms, all whitespace/comment-only):
 *   1. remove line comments and block comments (by exact source range, not by line);
 *   2. remove leading indentation;
 *   3. remove blank lines.
 *
 * WHAT IT DELIBERATELY DOES NOT DO:
 *   - no line joining. Joining lines changes how automatic semicolon insertion behaves, and
 *     ASI is exactly the kind of thing that breaks silently.
 *   - no renaming, no dead-code removal, no expression folding. Those change behaviour and
 *     need a real minifier; this file is a dependency-free transform with a PROOF.
 *
 * THE PROOF (this is why the file is safe without a browser):
 *   minify() removes comments by EXACT SOURCE RANGE (the lexer reports each comment's
 *   start/end offsets), so a trailing comment on a line of code leaves that code intact.
 *   The caller then compares the TOKEN STREAM of the input and the output
 *   (tools/js-tokenizer.mjs). Comments carry no tokens and whitespace carries no tokens, so an
 *   identical significant-token stream means the two texts differ only in comments and
 *   whitespace — i.e. they are the same program.
 *   The gate that enforces this is tools/client-minify-check.mjs.
 */

import { tokenize } from "./js-tokenizer.mjs";

/**
 * Minify the client bundle source.
 *
 * @param {string} source
 * @returns {{code: string, removedComments: number, removedCommentsChars: number, removedBlankLines: number}}
 */
export function minify(source) {
  const tokens = tokenize(source);

  // 1. Comment ranges, merged and sorted, so overlapping/adjacent comments collapse.
  const ranges = tokens
    .filter((t) => t.type === "comment")
    .map((t) => [t.start, t.end])
    .sort((a, b) => a[0] - b[0]);

  const merged = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last !== undefined && range[0] <= last[1]) {
      last[1] = Math.max(last[1], range[1]);
    } else {
      merged.push([range[0], range[1]]);
    }
  }

  // 2. Remove the comment ranges. A comment that shares its line with code leaves the code
  //    (and that line) in place — only the comment text is deleted.
  let cut = "";
  let cursor = 0;
  for (const [from, to] of merged) {
    if (from < cursor) continue;
    cut += source.slice(cursor, from);
    cursor = to;
  }
  cut += source.slice(cursor);

  // 3. Drop indentation and blank lines. A line that is entirely whitespace becomes empty
  //    and is removed; a line with code keeps its code, minus the leading spaces.
  const kept = [];
  for (const line of cut.split("\n")) {
    if (line.trim() === "") continue;
    kept.push(line.replace(/^[ \t]+/, ""));
  }

  const removedComments = merged.length;
  const removedCommentsChars = merged.reduce((sum, r) => sum + (r[1] - r[0]), 0);
  const removedBlankLines = cut.split("\n").length - kept.length;

  // The trailing newline the build requires must survive.
  while (kept.length > 0 && kept[kept.length - 1].trim() === "") kept.pop();
  kept.push("");

  return {
    code: kept.join("\n"),
    removedComments,
    removedCommentsChars,
    removedBlankLines,
  };
}

export default { minify };