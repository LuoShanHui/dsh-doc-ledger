/**
 * doc-ledger engine: fold a DSH session event log into a per-file ledger.
 *
 * Pure functions, no dependencies, no I/O. The same fold runs in three places:
 * the host projection (live session), the host history service (cold replay of
 * persisted logs) and the standalone report generator (tools/report.mjs).
 *
 * A ledger answers two questions about one session: which documents were *used*
 * (read), and which were *created or modified* (written), with the timestamp of
 * every occurrence so the UI can sort by time, draw a timeline and search.
 */

/**
 * File families, keyed by extension.
 *
 * These eleven are a *semantic* split — what the reader is looking for — not a language split.
 * A language-keyed table is unmaintainable and biased: whatever the current project happens to
 * use dominates the list, while every other reader sees a chip that filters nothing. The
 * concrete extensions inside a family are enumerated from the live data by the client, so a
 * project that is 47% Java and one that is 90% Markdown both get a usable second level without
 * this table knowing anything about either.
 *
 * Every family here answers an intent ("the docs", "the spreadsheets", "the configs"); the
 * extension list under each is a mapping cost every classifier has to pay once.
 */
const EXTENSION_CATEGORIES = {
  doc: ["md", "markdown", "mdx", "txt", "rst", "pdf", "doc", "docx", "odt", "rtf", "epub", "tex", "adoc", "org"],
  sheet: ["xlsx", "xls", "csv", "tsv", "ods", "numbers", "xlsm", "xlsb"],
  slide: ["pptx", "ppt", "odp", "key", "pps", "ppsx"],
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "tif", "tiff", "avif", "heic", "psd", "ai", "fig", "sketch"],
  code: [
    "java", "kt", "kts", "scala", "groovy", "ts", "tsx", "js", "jsx", "mjs", "cjs",
    "py", "pyi", "rb", "go", "rs", "c", "h", "cc", "cpp", "cxx", "hpp", "cs", "php",
    "swift", "m", "mm", "lua", "dart", "sh", "bash", "zsh", "fish", "ps1", "bat", "cmd",
    "pl", "r", "jl", "ex", "exs", "erl", "hs", "clj", "vue", "svelte", "astro", "sol", "zig",
    "sql", "graphql", "gql", "proto", "asm", "s", "vbs", "ahk", "tcl", "awk"
  ],
  web: ["html", "htm", "css", "scss", "sass", "less", "styl", "xhtml"],
  config: [
    "json", "jsonc", "json5", "yml", "yaml", "toml", "ini", "cfg", "conf", "xml",
    "properties", "env", "plist", "gradle", "mk", "cmake", "lock", "editorconfig",
    "gitignore", "gitattributes", "npmrc", "nvmrc", "dockerignore", "babelrc", "eslintrc"
  ],
  data: ["db", "sqlite", "sqlite3", "parquet", "arrow", "avro", "orc", "log", "ndjson", "jsonl", "diff", "patch", "dump", "bak"],
  media: ["mp4", "mov", "avi", "mkv", "webm", "mp3", "wav", "flac", "aac", "m4a", "ogg", "gifv", "m4v"],
  archive: ["zip", "tar", "gz", "tgz", "7z", "rar", "bz2", "xz", "zst", "zstd", "jar", "war", "ear", "iso"],
  binary: ["exe", "dll", "so", "dylib", "bin", "o", "obj", "lib", "a", "pdb", "msi", "app", "deb", "rpm", "class", "pyc", "wasm"]
};

const CATEGORY_BY_EXT = new Map();
for (const [category, exts] of Object.entries(EXTENSION_CATEGORIES)) {
  for (const ext of exts) CATEGORY_BY_EXT.set(ext, category);
}

/** Lowercased extension without the dot, or an empty string. */
export function extOf(path) {
  const name = String(path).split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  return name.slice(dot + 1).toLowerCase();
}

/** Category label for a path, or "other" when the extension is unknown. */
/**
 * Files with no extension at all, mapped by their whole name.
 *
 * Without this, `.gitignore`, `LICENSE`, `Dockerfile` and `Makefile` all fell to "other", which
 * on a real ledger was 72 files — the third largest group. They are configuration by intent, so
 * they are classified rather than dumped.
 */
const BY_FILENAME = new Map([
  ["dockerfile", "config"], ["makefile", "config"], ["cmakelists.txt", "config"],
  ["procfile", "config"], ["vagrantfile", "config"], ["gemfile", "config"],
  ["rakefile", "config"], ["jenkinsfile", "config"], ["brewfile", "config"],
  ["license", "doc"], ["licence", "doc"], ["notice", "doc"], ["copying", "doc"],
  ["authors", "doc"], ["contributors", "doc"], ["changelog", "doc"], ["readme", "doc"]
]);

/**
 * The family a path belongs to.
 *
 * Resolution order:
 *   1. the dot-less file name (`Dockerfile`, `LICENSE`) — checked before the extension, because
 *      `CMakeLists.txt` is a build file even though it ends in `.txt`;
 *   2. the extension table;
 *   3. a dotfile with no recognised suffix (`.gitignore`, `.npmrc`) — configuration by intent;
 *   4. `other`.
 */
export function categoryOf(path) {
  const name = baseName(String(path ?? "")).toLowerCase();
  const byName = BY_FILENAME.get(name);
  if (byName !== undefined) return byName;
  const ext = extOf(path);
  const byExt = CATEGORY_BY_EXT.get(ext);
  if (byExt !== undefined) return byExt;
  // `.editorconfig` has the "extension" `editorconfig`, which is already in the table; a name
  // like `.env.local` resolves through `local`. Anything else that starts with a dot is config.
  if (name.startsWith(".") && ext === "") return "config";
  if (name.startsWith(".") && !CATEGORY_BY_EXT.has(ext)) return "config";
  return "other";
}

/** Final path segment. */
export function baseName(path) {
  return String(path).split(/[\\/]/).pop() ?? String(path);
}

/**
 * The root a drive-less rooted path belongs to: `D:` for `D:\work`, or `\\host\share` for a
 * UNC working directory. Empty when the cwd names no root at all.
 */
function rootOf(cwd) {
  const base = String(cwd ?? "");
  if (/^[a-zA-Z]:/.test(base)) return base.slice(0, 2);
  const unc = /^[\\/]{2}([^\\/]+)[\\/]([^\\/]+)/.exec(base);
  if (unc !== null) return "\\\\" + unc[1] + "\\" + unc[2];
  return "";
}

/**
 * Expand a `file://` URI into a Windows path.
 *
 * The old one-liner (`decodeURIComponent(path.replace(/^file:\/\//i, ""))`) produced
 * `C:\C:\a b.md` for `file:///C:/a b.md`: the drive letter lost its colon-and-slash shape and
 * was then treated as a drive-less root path and joined onto the cwd a second time. Three shapes
 * have to survive:
 *
 *   file:///C:/x/y.md        -> C:\x\y.md            (the standard form: empty host)
 *   file://C:/x/y.md         -> C:\x\y.md            (non-standard, but it occurs)
 *   file://server/share/x.md -> \\server\share\x.md  (real UNC authority)
 *
 * Measured on this machine: 2 076 `file:///` literals across 51 of 94 real logs, but zero in a
 * tool argument — so this was a latent bug, not a live one. It becomes a flood of unopenable
 * `C:\C:\...` ghost rows the day an MCP tool starts passing URIs.
 */
function fromFileUri(uri) {
  const rest = uri.replace(/^file:\/\//i, "");
  let path;
  if (/^\/[a-zA-Z]:[\\/]/.test(rest)) path = rest.slice(1);              // file:///C:/x
  else if (/^[a-zA-Z]:[\\/]/.test(rest)) path = rest;                    // file://C:/x
  else path = "\\\\" + rest.replace(/^\/+/, "");                        // file://host/share/x
  try {
    return decodeURIComponent(path);
  } catch {
    // A stray "%" is not an encoding error worth losing the whole row over.
    return path;
  }
}

/**
 * Absolute, backslash-normalised, drive-letter-upper-cased identity for a path
 * that a tool reported relative to the session working directory.
 */
export function resolvePath(raw, cwd) {
  let path = String(raw ?? "").trim();
  if (path.length === 0) return "";
  if (/^file:\/\//i.test(path)) path = fromFileUri(path);
  // Four path shapes, and the *prefix* is what tells them apart. Collapsing a path to its
  // segments and joining again threw the prefix away: a UNC path lost its leading "\\\\" and
  // became a drive-less relative-looking name, and a rooted "/abs/x.md" lost its separator and
  // became the bare "abs\\x.md". A bare name is not merely ugly — it can collide with a real
  // file in the working directory and make an unrelated document look like the one that was
  // opened, so each shape now keeps its own prefix instead of being flattened.
  const unc = /^[\\/]{2}(?![\\/])/.test(path);
  const drive = /^[a-zA-Z]:[\\/]/.test(path);
  // "\\foo" / "/foo" with no drive means "rooted on the drive the cwd is on" (Windows rule).
  const rooted = !drive && !unc && /^[\\/]/.test(path);
  let full;
  if (unc) full = "\\\\" + path.replace(/^[\\/]{2,}/, "");
  else if (drive) full = path;
  else if (rooted) full = rootOf(cwd) + "\\" + path.replace(/^[\\/]+/, "");
  else full = (cwd ?? "") + "\\" + path;
  full = full.replace(/\//g, "\\");
  // The anchor is the prefix *of the whole string*, not of the branch that was taken: a rooted
  // "/x.md" inherits a UNC root, so the result is \\host\share\x.md and the leading "\\\\" has
  // to survive the segment join just as it does for a path that arrived as UNC.
  const isUnc = /^\\\\/.test(full);
  const parts = full.split("\\");
  const out = [];
  // A UNC identity is \\host\share\...: the first two segments are the anchor, so ".." must
  // not walk past them. A drive letter is one anchor segment.
  const floor = isUnc ? 2 : 1;
  for (const part of parts) {
    if (part === "." || part === "") continue;
    if (part === "..") { if (out.length > floor) out.pop(); continue; }
    out.push(part);
  }
  let identity = out.join("\\");
  if (isUnc) identity = "\\\\" + identity;
  if (/^[a-zA-Z]:/.test(identity)) identity = identity[0].toUpperCase() + identity.slice(1);
  return identity;
}

/**
 * The Windows identity key for a resolved path: lower-cased.
 *
 * Windows filesystems are case-insensitive, so `C:\W\A.md`, `c:\w\a.md` and every mixture of
 * the two name ONE file. The ledger used the display path itself as the map key, which split a
 * single document into several rows and distorted `created`: on real data one session held five
 * groups of "different" files that differed only in case, and `read C:\work\Notes.MD` followed by
 * `write c:\work\notes.md` produced two rows, the second marked `created: inferred` although it
 * was plainly an edit of an existing file. It also made the host and the engine disagree — the
 * `/api/file` allowlist has always compared lower-cased (`index.js`: `knownPathSet()`), so the
 * reader could preview one "file" the ledger reported as two.
 *
 * Only the *key* is folded; the display path keeps the casing of the first sighting (and every
 * other spelling travels along in `aliases`), because a reader recognises `Notes.MD`, not
 * `notes.md`.
 *
 * Exported so the regression cases and any future caller fold the same way instead of
 * re-implementing `toLowerCase()` and drifting apart.
 */
export function identityKey(path) {
  return String(path ?? "").toLowerCase();
}

/** Path relative to the session root when it lives inside it, else the absolute path. */
export function relativeTo(identity, cwd) {
  if (!cwd) return identity;
  const prefix = cwd.endsWith("\\") ? cwd : cwd + "\\";
  return identity.toLowerCase().startsWith(prefix.toLowerCase()) ? identity.slice(prefix.length) : identity;
}

/** Built-in tool names whose path argument is a document read. */
const READ_TOOLS = new Set(["read", "read_file", "read_text_file", "read_image"]);
/** Built-in tool names whose path argument is a document write, with the stored label. */
const WRITE_TOOLS = new Map([["write", "write"], ["edit", "edit"]]);

/**
 * IDE / refactoring tools whose *write* is a file operation, with the label to store.
 *
 * These were falling through both tables: `mcp__intellij__create_new_file`, `apply_patch` and
 * `rename_refactoring` write files through the IDE instead of the fs tools, so a session that
 * created a class through the IDE showed no created file at all. On this machine the IDE
 * reads were already covered (they end in `read_file`) but `read_image` and
 * `modlens_read_image` were not, which hid 165 image reads.
 *
 * Their path argument may be workspace-relative (`pathInProject`), which is the same shape a
 * session-relative path has, so the existing resolver handles both.
 */
const WRITE_TOOLS_EXTRA = new Map([
  ["mcp__intellij__create_new_file", "write"],
  ["mcp__intellij__apply_patch", "edit"],
  ["mcp__intellij__rename_refactoring", "edit"],
  ["mcp__intellij__move_file", "edit"],
  ["mcp__intellij__refactor_safe_delete", "delete"],
  ["mcp__index__ide_refactor_rename", "edit"],
  ["mcp__index__ide_refactor_safe_delete", "delete"],
  ["mcp__index__ide_move_file", "edit"]
]);

/** Tools that read a whole image rather than a text document, but are still a document use. */
const IMAGE_READ_TOOLS = new Set(["read_image", "modlens_read_image"]);

function pathArgumentOf(args) {
  if (!args || typeof args !== "object") return "";
  if (typeof args.file_path === "string") return args.file_path;
  if (typeof args.filePath === "string") return args.filePath;
  if (typeof args.path === "string") return args.path;
  if (typeof args.file === "string") return args.file;
  if (typeof args.target_file === "string") return args.target_file;
  // IDE tools address files relative to the project root.
  if (typeof args.pathInProject === "string") return args.pathInProject;
  return "";
}

/** Drop heuristic uses for one path that the same program later reported precisely. */
function dropScannedUses(state, identity, parentCallId) {
  const key = identityKey(identity);
  const entry = state.files.get(key);
  if (entry === undefined) return;
  entry.uses = entry.uses.filter((use) => !(use.via === "code" && use.callId === parentCallId));
  if (entry.uses.length === 0) state.files.delete(key);
}

function parseArguments(raw) {
  if (typeof raw !== "string") return raw && typeof raw === "object" ? raw : null;
  try { return JSON.parse(raw); } catch { return null; }
}

function readKind(name) {
  if (READ_TOOLS.has(name)) return "read";
  // MCP filesystem and IDE readers all end in read_file, e.g. mcp__intellij__read_file.
  if (name.endsWith("read_file") || name.endsWith("read_text_file")) return "read";
  if (name.endsWith("read_image")) return "read";
  return "";
}

function writeKind(name) {
  return WRITE_TOOLS.get(name) ?? WRITE_TOOLS_EXTRA.get(name) ?? "";
}


/**
 * Tool calls that carry a JS program which itself calls the fs tools. The PTC
 * runtime executes these programs in the host, so the session log only records
 * the program text: the individual reads and writes have to be recovered from
 * it. This is a heuristic scanner, not a parser: it recognises the literal
 * argument object of a call and ignores anything computed at runtime.
 */
const PROGRAM_TOOLS = new Set(["run_code"]);

const CALL_PATTERN = /\btools\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*["']([^"']+)["']\s*\])\s*\(/g;
const PATH_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*(["'])((?:\\.|(?!\1).)*)\1/s;
const PATH_IDENT_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/;

/**
 * `const target = "dir/File.java"` followed by `fs.writeFileSync(target, ...)` is how
 * these programs usually create a file: the path never sits next to the write call, so
 * both the fs-call scan and the absolute-literal scan miss it.
 */
const PATH_VARIABLE_PATTERN = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(["'])([^"'\r\n]{2,300})\2/g;
const FS_CALL_ANY_PATTERN = /\b(readFileSync|readFile|writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream)\s*\(\s*([A-Za-z_$][\w$]*|["'][^"']+["'])/g;

/** True for a string that can only be a file path: has a separator and an extension. */
function looksLikePath(value) {
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) return false;
  if (value.startsWith("node:")) return false;
  if (/[\\/]/.test(value) !== true && /^[A-Za-z]:/.test(value) !== true) return false;
  return /[^\\/]\.[A-Za-z0-9]{1,8}$/.test(value);
}

/**
 * Shell redirection accepts relative file names (`git diff > review.diff`) that the JS scanner's
 * `looksLikePath` deliberately rejects. Keep the extension requirement and exclude the shell
 * sinks and expansions that are not documents.
 */
function looksLikeShellPath(value) {
  const raw = String(value ?? "").trim();
  if (raw === "" || raw.length > 300) return false;
  if (/^(?:nul|\/dev\/null|con|prn|aux)$/i.test(raw)) return false;
  if (/^[&$%]/.test(raw) || /[*?<>|;&`]/.test(raw)) return false;
  if (/^(?:https?|file):\/\//i.test(raw)) return false;
  const base = raw.split(/[\\/]/).pop() ?? "";
  return /^[^.\s][^\\/]*\.[A-Za-z0-9]{1,8}$/.test(base);
}

/** `name = "path"` bindings, which is how a program usually holds its target path. */
function pathBindings(code) {
  const bindings = new Map();
  PATH_VARIABLE_PATTERN.lastIndex = 0;
  let match;
  while ((match = PATH_VARIABLE_PATTERN.exec(code)) !== null) {
    const value = unescapeLiteral(match[3]);
    if (looksLikePath(value) !== true) continue;
    bindings.set(match[1], value);
  }
  return bindings;
}

/**
 * The arguments of one call, up to its own closing bracket. Scanning a fixed window
 * instead picks up the `path:` of a later call — that is how a directory turned into a
 * document in the ledger.
 */
function callArguments(code, open) {
  let depth = 0;
  let quote = "";
  const limit = Math.min(code.length, open + 4000);
  for (let index = open; index < limit; index += 1) {
    const ch = code[index];
    if (quote !== "") {
      if (ch === "\\") { index += 1; continue; }
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") { quote = ch; continue; }
    if (ch === "(" || ch === "{" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "}" || ch === "]") {
      depth -= 1;
      if (depth === 0) return code.slice(open + 1, index);
    }
  }
  return code.slice(open + 1, limit);
}

/**
 * True when the text right after a quoted literal starts a concatenation — "dir/" + name.
 *
 * \`tools.read({ file_path: "E:\\root\\" + f })\` is how a program reads a list of files, and the
 * literal there is only the directory. Recording it put folders into real ledgers as
 * "documents" that cannot be previewed or opened (app.asar, os-services, .tmp-fastdiff/diff).
 * Missing a read is recoverable; inventing a folder as a document is not, so a concatenated
 * literal is dropped instead of being guessed at.
 */
function isConcatenatedLiteral(text, from) {
  return /^\s*(?:\+|\.(?:concat|replace|trim|slice|join)\s*\()/.test(String(text).slice(from, from + 16));
}

/**
 * True when the text right before a quoted literal is a concatenation — \`base + "/x.md"\`.
 *
 * The mirror of \`isConcatenatedLiteral\`, and the half that was missing: the literal fallback in
 * \`scanLiterals\` only ever asked "does something follow this string", never "is this string the
 * right-hand side of a join". So \`process.cwd() + "/lib/ledger.js"\`, \`os.homedir() + "/.dsh/x.gz"\`
 * and \`root + "/tools/report.mjs"\` each recorded a *suffix* as a standalone document, and
 * \`resolvePath\` stripped the leading separator to leave a bare file name that cannot be read.
 *
 * Measured over the 78 session logs on this machine: 717 literal-derived uses, of which 55
 * resolved to a non-absolute path; 63 of the 132 rows supported only by a literal do not exist
 * on disk at all. Dropping the concatenation tail removed 15 of the 17 phantom rows without
 * losing a single real one.
 */
function isConcatenationTail(text, index) {
  return /\+\s*$/.test(String(text).slice(Math.max(0, index - 24), index));
}

/** The path a call names, either as a literal or through a variable. */
function pathOfArguments(args, bindings) {
  const quoted = PATH_FIELD_PATTERN.exec(args);
  if (quoted !== null) {
    if (isConcatenatedLiteral(args, quoted.index + quoted[0].length)) return "";
    return unescapeLiteral(quoted[2]);
  }
  const ident = PATH_IDENT_FIELD_PATTERN.exec(args);
  if (ident !== null) return bindings.get(ident[1]) ?? "";
  return "";
}

/** Paths handed to an fs call, literal or through a variable. */
function scanFsCalls(code, bindings, found) {
  const seen = new Set(found.map((entry) => entry.op + "|" + entry.path));
  FS_CALL_ANY_PATTERN.lastIndex = 0;
  let match;
  while ((match = FS_CALL_ANY_PATTERN.exec(code)) !== null) {
    const arg = match[2];
    let path = "";
    if (arg.startsWith('"') || arg.startsWith("'")) {
      if (isConcatenatedLiteral(code, match.index + match[0].length)) continue;
      path = unescapeLiteral(arg.slice(1, -1));
    } else {
      path = bindings.get(arg) ?? "";
    }
    if (path === "") continue;
    const isWrite = match[1].startsWith("write") || match[1].startsWith("append") || match[1] === "createWriteStream";
    const kind = isWrite ? "write" : "read";
    const key = kind + "|" + path;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ name: match[1], path, op: kind, kind, via: "code" });
  }
}

const SHELL_REDIRECT_PATTERN = /(?<![&=])>>?\s*(?:"((?:\\.|[^"\r\n])*)"|'((?:\\.|[^'\r\n])*)'|([^\s;|&<>()]+))/g;
const PS_WRITE_FLAG_PATTERN = /\b(?:Out-File|Set-Content|Add-Content|Tee-Object|Export-Csv|Export-Clixml|New-Item)\b[^\r\n;|]*?-(?:FilePath|LiteralPath|Path)\s+(?:"((?:\\.|[^"])*)"|'((?:\\.|[^'])*)'|([^\s;|]+))/gi;
const PS_WRITE_POSITIONAL_PATTERN = /\b(?:Out-File|Set-Content|Add-Content|Tee-Object)\b\s+(?:"((?:\\.|[^"])*)"|'((?:\\.|[^'])*)'|([^\s;|]+))/gi;

function addShellWrite(found, raw, bindings) {
  let value = unescapeLiteral(String(raw ?? "")).replace(/^["'`]+|["'`]+$/g, "");
  if (value.startsWith("$")) value = bindings.get(value.slice(1)) ?? "";
  if (looksLikeShellPath(value) !== true) return;
  const key = "write|" + value;
  if (found.some((entry) => entry.op + "|" + entry.path === key)) return;
  found.push({ name: "shell-write", path: value, op: "write", kind: "write", via: "code" });
}

/** Shell / PowerShell writes whose path never enters an fs API call. */
function scanShellWrites(code, bindings, found) {
  for (const pattern of [SHELL_REDIRECT_PATTERN, PS_WRITE_FLAG_PATTERN, PS_WRITE_POSITIONAL_PATTERN]) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(code)) !== null) {
      const value = match[1] ?? match[2] ?? match[3] ?? "";
      addShellWrite(found, value, bindings);
    }
  }
}

/** Extract the tool calls written inside one program, with their path. */
export function scanProgram(code) {
  const found = [];
  if (typeof code !== "string" || code.length === 0) return found;
  const bindings = pathBindings(code);
  CALL_PATTERN.lastIndex = 0;
  let match;
  while ((match = CALL_PATTERN.exec(code)) !== null) {
    const name = match[1] ?? match[2] ?? "";
    const read = readKind(name);
    const write = writeKind(name);
    if (read === "" && write === "") continue;
    const path = pathOfArguments(callArguments(code, match.index + match[0].length - 1), bindings);
    if (path === "") continue;
    found.push({ name, path, op: read || write, kind: read ? "read" : write, via: "code" });
  }
  // Before scanLiterals, so a path written through a variable is not also reported as
  // a plain read by the "unknown literal" fallback.
  scanFsCalls(code, bindings, found);
  scanShellWrites(code, bindings, found);
  scanLiterals(code, found, containerPaths(code, bindings));
  // There used to be a second fs pass here (FS_CALL_PATTERN, same four functions). It
  // re-recorded what scanFsCalls had just added under a different name, so one
  // fs.readFileSync("x") became two reads: 515 duplicate pairs across this machine and
  // 150 extra uses in 10 sessions. scanFsCalls is the superset, so the pass is gone.
  return found;
}

/** Absolute path literals inside a program: the only trace of Node-level file use. */
const LITERAL_PATH_PATTERN = /"((?:[A-Za-z]:[\\/]|\/)[^"\r\n]{2,300}?\.[A-Za-z0-9]{1,8})"/g;
const WRITE_CONTEXT_PATTERN = /(?:writeFile|appendFile|writeFileSync|appendFileSync|createWriteStream|rename|copyFile|mkdir)[A-Za-z]*\s*\(\s*$/;

/** fs functions that only *inspect* a path: stat, exists, access, readdir, watch. */
const STAT_ONLY_CALL = "(?:statSync|stat|lstat|fstat|existsSync|exists|accessSync|access|readdirSync|readdir|realpathSync|realpath|opendirSync|opendir|watchFile|watch)\\s*\\(\\s*$";

/**
 * Paths a program only ever *inspects*, never opens as a document.
 *
 * `fs.readdirSync("E:\\root")` names a directory; `fs.statSync(p)` checks something that may be a
 * file, a directory or an archive (app.asar is a bundle, not a document). The literal fallback
 * used to record all of them as reads, which is how folders ended up in real ledgers as
 * unopenable rows. A path counts as a container when it is passed straight to such a call, or
 * when the variable holding it is used *only* that way.
 */
function containerPaths(code, bindings) {
  const containers = new Set();
  const inspectCall = new RegExp(STAT_ONLY_CALL);
  LITERAL_PATH_PATTERN.lastIndex = 0;
  let match;
  while ((match = LITERAL_PATH_PATTERN.exec(code)) !== null) {
    const before = code.slice(Math.max(0, match.index - 40), match.index);
    if (inspectCall.test(before)) containers.add(unescapeLiteral(match[1]));
  }
  const INSPECT = "(?:statSync|stat|lstat|fstat|existsSync|exists|accessSync|access|readdirSync|readdir|realpathSync|realpath|opendirSync|opendir|watchFile|watch)";
  const OPEN = "(?:readFileSync|readFile|writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream)";
  for (const [name, value] of bindings) {
    const ident = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const inspected = new RegExp(INSPECT + "\\s*\\(\\s*" + ident + "\\s*[),]").test(code);
    const opened = new RegExp(OPEN + "\\s*\\(\\s*" + ident + "\\s*[),]").test(code);
    if (inspected && !opened) containers.add(value);
  }
  return containers;
}

function scanLiterals(code, found, containers) {
  const seen = new Set(found.map((entry) => entry.path));
  const skip = containers instanceof Set ? containers : new Set();
  LITERAL_PATH_PATTERN.lastIndex = 0;
  let match;
  while ((match = LITERAL_PATH_PATTERN.exec(code)) !== null) {
    const raw = unescapeLiteral(match[1]);
    if (seen.has(raw)) continue;
    const base = raw.split(/[\\/]/).pop() ?? "";
    // Reject dot-directories and extension-less fragments: a file name is
    // "something.ext", never ".dsh".
    if (!/^[^.\s][^\\/]*\.[A-Za-z0-9]{1,8}$/.test(base)) continue;
    // A path handed to stat/exists/readdir is a container being inspected, not a document.
    if (skip.has(raw)) continue;
    // The right-hand side of a join ("dir" + "/x.md") is a suffix, not a document. This is the
    // mirror of the check scanFsCalls already applied, and its absence is what put 16 phantom
    // rows into real ledgers as unopenable bare file names.
    if (isConcatenationTail(code, match.index)) continue;
    seen.add(raw);
    const before = code.slice(Math.max(0, match.index - 80), match.index);
    const isWrite = WRITE_CONTEXT_PATTERN.test(before);
    found.push({ name: "literal", path: raw, op: isWrite ? "write" : "read", kind: isWrite ? "write" : "read", via: "literal" });
  }
  return found;
}

function unescapeLiteral(text) {
  return text.replace(/\\(["'\\])/g, "$1");
}

/** Empty ledger state for one session. */
export function createLedger(header = {}) {
  // Live sessions hand back the header folded into data, persisted logs keep it flat.
  const meta = header !== null && typeof header.data === "object" && header.data !== null ? header.data : header;
  return {
    sessionId: meta.id ?? "",
    cwd: typeof meta.cwd === "string" ? meta.cwd : "",
    createdAt: meta.createdAt ?? null,
    agentPreset: meta.agentPreset ?? null,
    /**
     * Durable creation label from the last `subagent/descriptor` event. DSH stores the child's
     * short delegation description here "so enumeration can identify the conversation" (see
     * @deepseek-ai/dsh-subagent descriptor.ts); it is the only human-readable name a subagent
     * session has when DSH's title service never ran for it.
     */
    subagentLabel: null,
    /** callId -> call site, kept until the matching result settles. */
    calls: new Map(),
    files: new Map(),
    eventCount: 0,
    lastSeq: 0,
  };
}

function touchFile(state, identity, time) {
  // The map is keyed by the CASE-FOLDED identity, so two spellings of one Windows path land in
  // one row. The entry keeps the first spelling for display and records the others in
  // `aliases` (see identityKey() for the defect this closes).
  const key = identityKey(identity);
  let entry = state.files.get(key);
  if (entry === undefined) {
    entry = {
      path: identity,
      aliases: [],
      uses: [],
      firstSeenAt: time,
      lastSeenAt: time,
    };
    state.files.set(key, entry);
  } else if (entry.path !== identity && entry.aliases.includes(identity) !== true) {
    entry.aliases.push(identity);
  }
  if (time < entry.firstSeenAt) entry.firstSeenAt = time;
  if (time > entry.lastSeenAt) entry.lastSeenAt = time;
  return entry;
}

function addUse(state, identity, use) {
  const entry = touchFile(state, identity, use.time);
  entry.uses.push(use);
  return entry;
}

/**
 * Fold one committed session event into the state. Events that cannot change the
 * ledger return the same state reference, which the projection registry needs to
 * suppress downstream work.
 */
export function applyEvent(state, event) {
  // New Agent-Teams subagents receive their first prompt as `source.kind = "agent-message"`, and
  // DSH's title service only titles sessions that contain a human-source message; so they never
  // get a `session/title` event and readTitleSnapshots() returns nothing for them. The descriptor
  // label is the host's own durable display name for exactly this "enumerate the child" case.
  // Last non-empty label wins (a resumed child can append a newer descriptor).
  if (event.type === "subagent/descriptor") {
    const data = event.data ?? {};
    const label = typeof data.label === "string" ? data.label.trim() : "";
    if (label !== "" && label !== state.subagentLabel) {
      state.subagentLabel = label;
      state.eventCount += 1;
      state.lastSeq = event.seq ?? state.lastSeq;
    }
    return state;
  }
  if (event.type === "tool/call") {
    const data = event.data ?? {};
    const name = typeof data.name === "string" ? data.name : "";
    const args = parseArguments(data.arguments);
    const callId = data.callId ?? "";
    if (name === "working_directory" && args && typeof args.cd === "string") {
      state.calls.set(callId, { cwdCandidate: resolvePath(args.cd, state.cwd) });
      return state;
    }
    if (PROGRAM_TOOLS.has(name)) {
      const code = args && typeof args.code === "string" ? args.code : "";
      const found = scanProgram(code);
      if (found.length === 0) return state;
      // `callId` is kept on the record so a failed program can be rolled back: the scanner
      // cannot know at fold time whether the program eventually threw, and a program that
      // failed halfway still contributed a use per scanned path (measured: 73 failed
      // programs left 146 rows behind, so a `.md` whose write threw still showed as created).
      state.calls.set(callId, { program: true, callId });
      for (const call of found) {
        const identity = resolvePath(call.path, state.cwd);
        if (identity === "") continue;
        addUse(state, identity, {
          callId,
          kind: call.kind,
          op: call.op,
          via: call.via,
          time: event.time,
          seq: event.seq,
          turn: data.turn ?? null,
          step: data.step ?? null,
        });
      }
      state.eventCount += 1;
      state.lastSeq = event.seq;
      return state;
    }
    const read = readKind(name);
    const write = writeKind(name);
    if (read === "" && write === "") return state;
    const raw = pathArgumentOf(args);
    if (raw === "") return state;
    const identity = resolvePath(raw, state.cwd);
    if (identity === "") return state;
    state.calls.set(callId, { path: identity });
    addUse(state, identity, {
      callId,
      kind: read || write,
      op: read ? "read" : write,
      // A direct tool call is exact evidence, the same confidence tier as a ptc-dispatch event
      // (the "dispatch" channel); only program-text / literal scans below are heuristic.
      via: "dispatch",
      time: event.time,
      seq: event.seq,
      turn: data.turn ?? null,
      step: data.step ?? null,
    });
    state.eventCount += 1;
    state.lastSeq = event.seq;
    return state;
  }
  if (event.type === "tool/ptc-dispatch") {
    // The PTC runtime records every tool the program called, with its real
    // arguments: the exact ledger source for ptc sessions.
    const data = event.data ?? {};
    if (data.isError === true) return state;
    const name = typeof data.name === "string" ? data.name : "";
    const read = readKind(name);
    const write = writeKind(name);
    if (read === "" && write === "") return state;
    const args = parseArguments(data.arguments);
    const raw = pathArgumentOf(args);
    if (raw === "") return state;
    const identity = resolvePath(raw, state.cwd);
    if (identity === "") return state;
    const parent = typeof data.parentCallId === "string" ? data.parentCallId : "";
    dropScannedUses(state, identity, parent);
    addUse(state, identity, {
      callId: typeof data.subCallId === "string" ? data.subCallId : parent,
      kind: read || write,
      op: read ? "read" : write,
      via: "dispatch",
      time: event.time,
      seq: event.seq,
      turn: data.turn ?? null,
      step: null,
    });
    return state;
  }
  if (event.type === "tool/result") {
    const data = event.data ?? {};
    const callId = data.toolCallId ?? data.message?.toolCallId ?? "";
    const call = state.calls.get(callId);
    if (call === undefined) return state;
    state.calls.delete(callId);
    const failed = data.message?.isError === true || data.isError === true;
    if (!failed) {
      // A successful working_directory call moves the session working directory.
      if (call.cwdCandidate !== undefined) state.cwd = call.cwdCandidate;
      return state;
    }
    // Roll a failed call back out of the ledger.
    // `call.path` is a resolved (cased) path; the map is keyed by its folded identity.
    const touched = call.path !== undefined ? [identityKey(call.path)] : [...state.files.keys()];
    for (const key of touched) {
      const entry = state.files.get(key);
      if (entry === undefined) continue;
      entry.uses = entry.uses.filter((use) => use.callId !== callId);
      if (entry.uses.length === 0) state.files.delete(key);
    }
    return state;
  }
  if (event.type === "deliverables/presented") {
    const data = event.data ?? {};
    for (const file of data.files ?? []) {
      const raw = typeof file?.path === "string" ? file.path : "";
      if (raw === "") continue;
      const identity = resolvePath(raw, state.cwd);
      addUse(state, identity, {
        callId: data.callId ?? "",
        kind: "present",
        op: "present",
        time: event.time,
        seq: event.seq,
        turn: data.turn ?? null,
        step: null,
        description: typeof file.description === "string" ? file.description : null,
      });
    }
    state.eventCount += 1;
    state.lastSeq = event.seq;
    return state;
  }
  return state;
}

function safeStat(stat, path) {
  try { return stat(path); } catch { return null; }
}

/**
 * Min/max of a use list's timestamps without `Math.min(...array)` / `Math.max(...array)` (P3-01).
 *
 * A long PTC session can attach tens of thousands of uses to one file; spreading that array into
 * Math.max throws RangeError once it exceeds the engine's argument limit, which silently dropped
 * the session from the ledger. A loop has no argument limit and keeps the same NaN behaviour when
 * a malformed timestamp is present.
 */
function timeExtreme(uses, wantMax) {
  if (uses.length === 0) return null;
  let best = uses[0]?.time;
  for (let i = 1; i < uses.length; i += 1) {
    const time = uses[i]?.time;
    if (typeof time !== "number" || Number.isNaN(time)) return NaN;
    if (wantMax ? time > best : time < best) best = time;
  }
  return best;
}

/**
 * Derive the UI-facing file records of a folded ledger.
 *
 * created is deliberately three-valued: "confirmed" when the agent explicitly
 * presented the file, "inferred" when the first write happened before any read
 * of that path (the fs observation policy requires a read before an overwrite,
 * so a first-touch write is a new file in practice), and null when the file was
 * only ever modified.
 */
export function finalize(state, options = {}) {
  const stat = options.stat ?? null;
  const files = [];
  for (const entry of state.files.values()) {
    const reads = entry.uses.filter((use) => use.kind === "read");
    // `delete` is a write-class operation: an IDE refactor that removes a file changes the
    // session's documents just as a `write` does, so it must not be dropped from the counters.
    const writes = entry.uses.filter((use) => use.op === "write" || use.op === "edit" || use.op === "delete");
    const presents = entry.uses.filter((use) => use.kind === "present");
    const firstUse = timeExtreme(reads, false);
    const lastUse = timeExtreme(reads, true);
    const firstWrite = timeExtreme(writes, false);
    const lastWrite = timeExtreme(writes, true);
    // The first touch decides: a whole-file write before any read of that path is a new
    // file; an edit can only apply to a file that already existed. Reads AFTER the write
    // are verification, not evidence of an older file — requiring "never read" classified
    // every created-then-inspected file as merely modified.
    const firstWriteUse = writes.length > 0 ? writes.reduce((best, use) => (use.time < best.time ? use : best)) : null;
    const wholeFileFirst = firstWriteUse !== null && firstWriteUse.op === "write";
    // "Presented" alone is not "created": a session can hand the user a document it only read
    // (or one that already existed). 14 of 38 confirmed rows on this machine had writes 0 and
    // still showed under "Created", which is a claim the log does not support. Confirmation
    // therefore requires a write *in this session*; a presentation with no write stays a
    // presentation (presented stays 1, created stays null).
    const created = presents.length > 0 && writes.length > 0
      ? "confirmed"
      : wholeFileFirst && (firstUse === null || firstWrite <= firstUse)
        ? "inferred"
        : null;
    const presentedAt = timeExtreme(presents, false);
    const fileStat = stat === null ? null : safeStat(stat, entry.path);
    // One file can be touched through several channels. The row-level channel is the *worst*
    // evidence present, because that is what a reader must discount the row by: a single
    // heuristic (code-text or literal) touch makes the row partially inferred even when a later
    // exact dispatch replaced/added another use. A row with no channel evidence is `unknown`, not
    // `dispatch`: an absent proof must never become the strongest proof.
    const channels = new Set(entry.uses.map((use) => use.via).filter(Boolean));
    const via = channels.has("literal")
      ? "literal"
      : channels.has("code")
        ? "code"
        : channels.has("dispatch")
          ? "dispatch"
          : "unknown";
    files.push({
      path: entry.path,
      // Every other spelling of the same file this session used (Windows is case-insensitive, so
      // `Notes.MD` and `notes.md` are one document). Empty for the common single-spelling case;
      // kept out of `slimFile`/disk cache unless it is non-empty, since it costs bytes per row.
      aliases: entry.aliases.slice(),
      rel: relativeTo(entry.path, state.cwd),
      name: baseName(entry.path),
      ext: extOf(entry.path),
      category: categoryOf(entry.path),
      reads: reads.length,
      writes: writes.length,
      presented: presents.length,
      firstUsedAt: firstUse,
      lastUsedAt: lastUse,
      // A presented-only file was not created by this session, so it has no created time.
      createdAt: created === null ? null : (presentedAt ?? firstWrite),
      updatedAt: lastWrite,
      created,
      via,
      description: presents.find((use) => use.description)?.description ?? null,
      mtime: fileStat?.mtime ?? null,
      birthtime: fileStat?.birthtime ?? null,
      exists: fileStat?.exists ?? null,
      uses: entry.uses.map((use) => ({ kind: use.kind, op: use.op, time: use.time, seq: use.seq, turn: use.turn })),
    });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const used = files.filter((file) => file.reads > 0);
  const created = files.filter((file) => file.created !== null);
  const modified = files.filter((file) => file.writes > 0 && file.created === null);
  return {
    sessionId: state.sessionId,
    cwd: state.cwd,
    createdAt: state.createdAt,
    agentPreset: state.agentPreset,
    subagentLabel: typeof state.subagentLabel === "string" && state.subagentLabel !== "" ? state.subagentLabel : null,
    lastSeq: state.lastSeq,
    files,
    counts: {
      files: files.length,
      used: used.length,
      created: created.length,
      confirmed: created.filter((file) => file.created === "confirmed").length,
      modified: modified.length,
      reads: files.reduce((sum, file) => sum + file.reads, 0),
      writes: files.reduce((sum, file) => sum + file.writes, 0),
    },
  };
}

/** Fold every event of one session log into a finalized ledger. */
export function buildLedger(events, options = {}) {
  // A live observation may omit the header event, so callers can seed it.
  const header = options.header ?? events.find((event) => event.type === "session") ?? {};
  const state = createLedger(header);
  for (const event of events) {
    if (event.type === "session") continue;
    applyEvent(state, event);
  }
  return finalize(state, options);
}

/**
 * The title the panel shows for one session, in priority order:
 *
 *   1. DSH's own `session/title` snapshot, when the host has one (old subagents do, and their
 *      descriptor labels are often internal names like "doc-ledger-audit child 3", so the host
 *      title wins when present);
 *   2. the durable `subagent/descriptor` label, for subagent sessions DSH never titled;
 *   3. the session id, the last resort (never render an empty title).
 *
 * @param {string} sessionId - the session's id
 * @param {string|null|undefined} dshTitle - title from readTitleSnapshots(), if any
 * @param {{subagentLabel?: string|null}|null|undefined} ledger - the folded ledger
 * @returns {string} a non-empty display title
 */
export function displayTitleOf(sessionId, dshTitle, ledger) {
  const explicit = typeof dshTitle === "string" ? dshTitle.trim() : "";
  if (explicit !== "") return explicit;
  const label = typeof ledger?.subagentLabel === "string" ? ledger.subagentLabel.trim() : "";
  if (label !== "") return label;
  return String(sessionId ?? "");
}
