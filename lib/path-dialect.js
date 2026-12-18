/**
 * Platform path dialect: one place for separators, normalization, identity and
 * the lexical path heuristics used by the ledger scanner.
 *
 * Pure functions default to the running host only when the platform argument is
 * omitted. An explicit unknown platform is an error, never a silent win32.
 */

export const SUPPORTED_DIALECTS = Object.freeze(["win32", "darwin", "linux"]);
const DIALECT_SET = new Set(SUPPORTED_DIALECTS);

export function dialectOf(platform) {
  const selected = platform === undefined ? process.platform : platform;
  if (typeof selected !== "string" || !DIALECT_SET.has(selected)) {
    throw new TypeError("unsupported path platform dialect: " + String(selected));
  }
  return selected;
}

function rootOfWindows(cwd) {
  const base = String(cwd ?? "");
  if (/^[a-zA-Z]:/.test(base)) return base.slice(0, 2);
  const unc = /^[\\/]{2}([^\\/]+)[\\/]([^\\/]+)/.exec(base);
  if (unc !== null) return "\\\\" + unc[1] + "\\" + unc[2];
  return "";
}

/** Expand a file:// URI into a Windows path (existing compatibility rules). */
function fromWindowsFileUri(uri) {
  const rest = uri.replace(/^file:\/\//i, "");
  let path;
  if (/^\/[a-zA-Z]:[\\/]/.test(rest)) path = rest.slice(1);
  else if (/^[a-zA-Z]:[\\/]/.test(rest)) path = rest;
  else path = "\\\\" + rest.replace(/^\/+/, "");
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** Strict local POSIX file:// URI expansion. Returns "" when unsupported or invalid. */
function fromPosixFileUri(uri) {
  const rest = String(uri).replace(/^file:\/\//i, "");
  let encoded = "";
  if (rest.startsWith("/")) {
    encoded = rest;
  } else {
    const slash = rest.indexOf("/");
    if (slash <= 0) return "";
    const host = rest.slice(0, slash);
    if (host.toLowerCase() !== "localhost") return "";
    encoded = rest.slice(slash);
  }
  if (encoded === "" || encoded.includes("?")) return "";
  if (encoded.includes("#") || encoded.includes("\0")) return "";
  // A percent-encoded separator must not turn one path segment into two.
  if (/%2f/i.test(encoded) || /%00/i.test(encoded)) return "";
  let decoded;
  try {
    decoded = decodeURIComponent(encoded);
  } catch {
    return "";
  }
  if (decoded === "" || decoded.includes("\0") || !decoded.startsWith("/")) return "";
  return normalizePosix(decoded);
}

function normalizePosix(input) {
  if (typeof input !== "string" || input.includes("\0") || !input.startsWith("/")) return "";
  const out = [];
  for (const part of input.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (out.length > 0) out.pop();
      continue;
    }
    out.push(part);
  }
  return "/" + out.join("/");
}

function normalizeWindows(path, cwd) {
  let value = path;
  if (/^file:\/\//i.test(value)) value = fromWindowsFileUri(value);
  const unc = /^[\\/]{2}(?![\\/])/.test(value);
  const drive = /^[a-zA-Z]:[\\/]/.test(value);
  const rooted = !drive && !unc && /^[\\/]/.test(value);
  let full;
  if (unc) full = "\\\\" + value.replace(/^[\\/]{2,}/, "");
  else if (drive) full = value;
  else if (rooted) full = rootOfWindows(cwd) + "\\" + value.replace(/^[\\/]+/, "");
  else full = (cwd ?? "") + "\\" + value;
  full = full.replace(/\//g, "\\");
  const isUnc = /^\\\\/.test(full);
  const parts = full.split("\\");
  const out = [];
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

export function fromFileUri(uri, platform = process.platform) {
  const dialect = dialectOf(platform);
  const raw = String(uri ?? "");
  if (dialect === "win32") return fromWindowsFileUri(raw.trim());
  if (dialect === "linux" || dialect === "darwin") return fromPosixFileUri(raw);
  return "";
}

/**
 * Absolute, dialect-normalized path for a path reported by a tool. Windows
 * keeps its historical backslash/drive/UNC rules; POSIX keeps backslashes and
 * spaces as ordinary name characters and resolves relative paths only against
 * an absolute POSIX cwd (never process.cwd()).
 */
export function resolvePath(raw, cwd, platform = process.platform) {
  const dialect = dialectOf(platform);
  if (dialect === "win32") {
    let path = String(raw ?? "").trim();
    if (path.length === 0) return "";
    return normalizeWindows(path, cwd);
  }
  const path = String(raw ?? "");
  if (path === "") return "";
  if (/^file:\/\//i.test(path)) {
    return fromPosixFileUri(path);
  }
  if (path.startsWith("/")) return normalizePosix(path);
  if (typeof cwd !== "string" || !cwd.startsWith("/") || cwd.includes("\0")) return "";
  const base = normalizePosix(cwd);
  if (base === "") return "";
  return normalizePosix(base + "/" + path);
}

/** The canonical path if it is an absolute local path in this dialect, else "". */
export function canonicalLocalPath(raw, platform = process.platform) {
  const dialect = dialectOf(platform);
  const canonical = resolvePath(raw, "", dialect);
  if (canonical === "") return "";
  if (dialect === "win32") return /^[a-zA-Z]:[\\/]/.test(canonical) ? canonical : "";
  return canonical.startsWith("/") && !canonical.includes("\0") ? canonical : "";
}

/** Identity key of an already canonical absolute path. */
export function identityKey(path, platform = process.platform) {
  const dialect = dialectOf(platform);
  if (dialect === "win32") return String(path ?? "").toLowerCase();
  if (dialect === "linux") return String(path ?? "");
  return String(path ?? "")
    .normalize("NFD").toUpperCase().normalize("NFD")
    .toLowerCase().normalize("NFD");
}

/** Identity key for a local path input; "" when it cannot resolve to local absolute. */
export function localPathKey(raw, platform = process.platform) {
  const dialect = dialectOf(platform);
  const canonical = canonicalLocalPath(raw, dialect);
  return canonical === "" ? "" : identityKey(canonical, dialect);
}

/** Display path relative to the session root when inside it, else absolute. */
export function relativeTo(identity, cwd, platform = process.platform) {
  const dialect = dialectOf(platform);
  if (dialect === "win32") {
    if (!cwd) return identity;
    const prefix = cwd.endsWith("\\") ? cwd : cwd + "\\";
    return identity.toLowerCase().startsWith(prefix.toLowerCase()) ? identity.slice(prefix.length) : identity;
  }
  if (typeof identity !== "string" || !identity.startsWith("/")) return identity;
  if (typeof cwd !== "string" || !cwd.startsWith("/") || identity === "/") return identity;
  const normalizedCwd = normalizePosix(cwd);
  if (normalizedCwd === "") return identity;
  const idParts = identity.replace(/\/+$/, "").split("/").slice(1);
  const baseParts = normalizedCwd === "/" ? [] : normalizedCwd.split("/").slice(1);
  if (idParts.length <= baseParts.length) return identity;
  for (let i = 0; i < baseParts.length; i += 1) {
    if (identityKey(idParts[i], dialect) !== identityKey(baseParts[i], dialect)) return identity;
  }
  return idParts.slice(baseParts.length).join("/");
}

/** Final path segment in the selected dialect. */
export function baseName(path, platform = process.platform) {
  const dialect = dialectOf(platform);
  if (dialect === "win32") return String(path).split(/[\\/]/).pop() ?? String(path);
  return String(path).split("/").pop() ?? String(path);
}

/**
 * Lowercased extension without dot. Win32 preserves the historical unrestricted
 * semantics after the last dot; POSIX accepts only 1-16 ASCII identifier chars.
 */
export function extOf(path, platform = process.platform) {
  const dialect = dialectOf(platform);
  const name = baseName(path, dialect);
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return "";
  const ext = name.slice(dot + 1);
  if (dialect === "win32") return ext.toLowerCase();
  if (!/^[A-Za-z0-9_+-]{1,16}$/.test(ext)) return "";
  return ext.toLowerCase();
}

// Category tables are populated by ledger.js? Kept here so categoryOf is pure and
// path normalization does not depend on the fold. Values mirror the ledger tables.
const EXTENSION_CATEGORIES = {
  doc: ["md", "markdown", "mdx", "txt", "rst", "pdf", "doc", "docx", "odt", "rtf", "epub", "tex", "adoc", "org"],
  sheet: ["xlsx", "xls", "csv", "tsv", "ods", "numbers", "xlsm", "xlsb"],
  slide: ["pptx", "ppt", "odp", "key", "pps", "ppsx"],
  image: ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "tif", "tiff", "avif", "heic", "psd", "ai", "fig", "sketch"],
  code: ["java", "kt", "kts", "scala", "groovy", "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "pyi", "rb", "go", "rs", "c", "h", "cc", "cpp", "cxx", "hpp", "cs", "php", "swift", "m", "mm", "lua", "dart", "sh", "bash", "zsh", "fish", "ps1", "bat", "cmd", "pl", "r", "jl", "ex", "exs", "erl", "hs", "clj", "vue", "svelte", "astro", "sol", "zig", "sql", "graphql", "gql", "proto", "asm", "s", "vbs", "ahk", "tcl", "awk"],
  web: ["html", "htm", "css", "scss", "sass", "less", "styl", "xhtml"],
  config: ["json", "jsonc", "json5", "yml", "yaml", "toml", "ini", "cfg", "conf", "xml", "properties", "env", "plist", "gradle", "mk", "cmake", "lock", "editorconfig", "gitignore", "gitattributes", "npmrc", "nvmrc", "dockerignore", "babelrc", "eslintrc"],
  data: ["db", "sqlite", "sqlite3", "parquet", "arrow", "avro", "orc", "log", "ndjson", "jsonl", "diff", "patch", "dump", "bak"],
  media: ["mp4", "mov", "avi", "mkv", "webm", "mp3", "wav", "flac", "aac", "m4a", "ogg", "gifv", "m4v"],
  archive: ["zip", "tar", "gz", "tgz", "7z", "rar", "bz2", "xz", "zst", "zstd", "jar", "war", "ear", "iso"],
  binary: ["exe", "dll", "so", "dylib", "bin", "o", "obj", "lib", "a", "pdb", "msi", "app", "deb", "rpm", "class", "pyc", "wasm"]
};
const CATEGORY_BY_EXT = new Map();
for (const [category, exts] of Object.entries(EXTENSION_CATEGORIES)) {
  for (const ext of exts) CATEGORY_BY_EXT.set(ext, category);
}
const BY_FILENAME = new Map([
  ["dockerfile", "config"], ["makefile", "config"], ["cmakelists.txt", "config"],
  ["procfile", "config"], ["vagrantfile", "config"], ["gemfile", "config"],
  ["rakefile", "config"], ["jenkinsfile", "config"], ["brewfile", "config"],
  ["license", "doc"], ["licence", "doc"], ["notice", "doc"], ["copying", "doc"],
  ["authors", "doc"], ["contributors", "doc"], ["changelog", "doc"], ["readme", "doc"]
]);

export function categoryOf(path, platform = process.platform) {
  const dialect = dialectOf(platform);
  const name = baseName(String(path ?? ""), dialect).toLowerCase();
  const byName = BY_FILENAME.get(name);
  if (byName !== undefined) return byName;
  const ext = extOf(path, dialect);
  const byExt = CATEGORY_BY_EXT.get(ext);
  if (byExt !== undefined) return byExt;
  if (name.startsWith(".") && ext === "") return "config";
  if (name.startsWith(".") && !CATEGORY_BY_EXT.has(ext)) return "config";
  return "other";
}

// --- Program-text scanner (lexical heuristics; dialect selects separators) ----------------

const CALL_PATTERN = /\btools\s*(?:\.\s*([A-Za-z_$][\w$]*)|\[\s*["']([^"']+)["']\s*\])\s*\(/g;
const PATH_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*(["'])((?:\\.|(?!\1).)*)\1/s;
const PATH_IDENT_FIELD_PATTERN = /\b(?:file_path|filePath|path|target_file|file)\s*:\s*([A-Za-z_$][\w$]*)\s*[,}]/;
const PATH_VARIABLE_PATTERN = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(["'])([^"'\r\n]{2,300})\2/g;
const FS_CALL_ANY_PATTERN = /\b(readFileSync|readFile|writeFileSync|writeFile|appendFileSync|appendFile|createWriteStream)\s*\(\s*([A-Za-z_$][\w$]*|["'][^"']+["'])/g;
const READ_TOOLS = new Set(["read", "read_file", "read_text_file", "read_image"]);
const WRITE_TOOLS = new Map([["write", "write"], ["edit", "edit"]]);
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
const PROGRAM_TOOLS = new Set(["run_code"]);

function readKind(name) {
  if (READ_TOOLS.has(name)) return "read";
  if (name.endsWith("read_file") || name.endsWith("read_text_file")) return "read";
  if (name.endsWith("read_image")) return "read";
  return "";
}
function writeKind(name) {
  return WRITE_TOOLS.get(name) ?? WRITE_TOOLS_EXTRA.get(name) ?? "";
}
function unescapeLiteral(text) {
  return text.replace(/\\(["'\\])/g, "$1");
}

export function looksLikePath(value, platform = process.platform) {
  const dialect = dialectOf(platform);
  if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) return false;
  if (value.startsWith("node:")) return false;
  if (dialect === "win32") {
    if (/[\\/]/.test(value) !== true && /^[A-Za-z]:/.test(value) !== true) return false;
    return /[^\\/]\.[A-Za-z0-9]{1,8}$/.test(value);
  }
  if (!value.includes("/")) return false;
  return /[^/]\.[A-Za-z0-9]{1,8}$/.test(value);
}

export function looksLikeShellPath(value, platform = process.platform) {
  const dialect = dialectOf(platform);
  const raw = dialect === "win32" ? String(value ?? "").trim() : String(value ?? "");
  if (raw === "" || raw.length > 300) return false;
  if (/^(?:nul|\/dev\/null|con|prn|aux)$/i.test(raw)) return false;
  if (/^[&$%]/.test(raw) || /[*?<>|;&`]/.test(raw)) return false;
  if (/^(?:https?|file):\/\//i.test(raw)) return false;
  const base = dialect === "win32" ? (raw.split(/[\\/]/).pop() ?? "") : (raw.split("/").pop() ?? "");
  return dialect === "win32"
    ? /^[^.\s][^\\/]*\.[A-Za-z0-9]{1,8}$/.test(base)
    : /^[^.\s][^/]*\.[A-Za-z0-9]{1,8}$/.test(base);
}

function pathBindings(code, dialect) {
  const bindings = new Map();
  PATH_VARIABLE_PATTERN.lastIndex = 0;
  let match;
  while ((match = PATH_VARIABLE_PATTERN.exec(code)) !== null) {
    const value = unescapeLiteral(match[3]);
    if (looksLikePath(value, dialect) !== true) continue;
    bindings.set(match[1], value);
  }
  return bindings;
}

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

function isConcatenatedLiteral(text, from) {
  return /^\s*(?:\+|\.(?:concat|replace|trim|slice|join)\s*\()/.test(String(text).slice(from, from + 16));
}
function isConcatenationTail(text, index) {
  return /\+\s*$/.test(String(text).slice(Math.max(0, index - 24), index));
}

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

function addShellWrite(found, raw, bindings, dialect) {
  const unescaped = unescapeLiteral(String(raw ?? ""));
  let value = dialect === "win32" ? unescaped.replace(/^["'`]+|["'`]+$/g, "") : unescaped;
  if (value.startsWith("$")) value = bindings.get(value.slice(1)) ?? "";
  if (looksLikeShellPath(value, dialect) !== true) return;
  const key = "write|" + value;
  if (found.some((entry) => entry.op + "|" + entry.path === key)) return;
  found.push({ name: "shell-write", path: value, op: "write", kind: "write", via: "code" });
}

function scanShellWrites(code, bindings, found, dialect) {
  for (const pattern of [SHELL_REDIRECT_PATTERN, PS_WRITE_FLAG_PATTERN, PS_WRITE_POSITIONAL_PATTERN]) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(code)) !== null) {
      const value = match[1] ?? match[2] ?? match[3] ?? "";
      addShellWrite(found, value, bindings, dialect);
    }
  }
}

const LITERAL_PATH_PATTERN_WIN = /"((?:[A-Za-z]:[\\/]|\/)[^"\r\n]{2,300}?\.[A-Za-z0-9]{1,8})"/g;
const LITERAL_PATH_PATTERN_POSIX = /"((?:\/)[^"\r\n]{2,300}?\.[A-Za-z0-9]{1,8})"/g;
const WRITE_CONTEXT_PATTERN = /(?:writeFile|appendFile|writeFileSync|appendFileSync|createWriteStream|rename|copyFile|mkdir)[A-Za-z]*\s*\(\s*$/;
const STAT_ONLY_CALL = "(?:statSync|stat|lstat|fstat|existsSync|exists|accessSync|access|readdirSync|readdir|realpathSync|realpath|opendirSync|opendir|watchFile|watch)\\s*\\(\\s*$";

function literalPatternFor(dialect) {
  return dialect === "win32" ? LITERAL_PATH_PATTERN_WIN : LITERAL_PATH_PATTERN_POSIX;
}

function containerPaths(code, bindings, dialect) {
  const containers = new Set();
  const inspectCall = new RegExp(STAT_ONLY_CALL);
  const literalPattern = literalPatternFor(dialect);
  literalPattern.lastIndex = 0;
  let match;
  while ((match = literalPattern.exec(code)) !== null) {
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

export function scanLiterals(code, found, containers, platform = process.platform) {
  const dialect = dialectOf(platform);
  const seen = new Set(found.map((entry) => entry.path));
  const skip = containers instanceof Set ? containers : new Set();
  const literalPattern = literalPatternFor(dialect);
  literalPattern.lastIndex = 0;
  let match;
  while ((match = literalPattern.exec(code)) !== null) {
    const raw = unescapeLiteral(match[1]);
    if (seen.has(raw)) continue;
    const base = dialect === "win32"
      ? (raw.split(/[\\/]/).pop() ?? "")
      : (raw.split("/").pop() ?? "");
    if (dialect === "win32") {
      if (!/^[^.\s][^\\/]*\.[A-Za-z0-9]{1,8}$/.test(base)) continue;
    } else if (!/^[^.\s][^/]*\.[A-Za-z0-9]{1,8}$/.test(base)) {
      continue;
    }
    if (skip.has(raw)) continue;
    if (isConcatenationTail(code, match.index)) continue;
    seen.add(raw);
    const before = code.slice(Math.max(0, match.index - 80), match.index);
    const isWrite = WRITE_CONTEXT_PATTERN.test(before);
    found.push({ name: "literal", path: raw, op: isWrite ? "write" : "read", kind: isWrite ? "write" : "read", via: "literal" });
  }
  return found;
}

/** Extract the tool calls written inside one program, with their path. */
export function scanProgram(code, platform = process.platform) {
  const dialect = dialectOf(platform);
  const found = [];
  if (typeof code !== "string" || code.length === 0) return found;
  const bindings = pathBindings(code, dialect);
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
  scanFsCalls(code, bindings, found);
  scanShellWrites(code, bindings, found, dialect);
  scanLiterals(code, found, containerPaths(code, bindings, dialect), dialect);
  return found;
}

// Re-exported scanner tables used by tests and by ledger.js for its event fold.
export const SCAN_PROGRAM_TOOLS = PROGRAM_TOOLS;
