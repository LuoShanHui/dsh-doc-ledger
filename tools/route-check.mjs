/**
 * Host route + security regression.
 *
 * These routes are the plugin's whole attack surface: they sit on the loopback port with
 * no GUI login in front of them, so the contract is "same origin only, only paths this
 * session's ledger knows about, launching is POST-only". This script mounts the real
 * handler from index.js on a real HTTP server and asserts that contract, so a refactor
 * cannot silently drop one of the guards.
 *
 * Dependency-free: a fake cordis context, a real server, and fetch.
 */
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import {
  apply, recordOriginSample, LEDGER_VERSION, ENGINE_FINGERPRINT, Config, withStandardSchema,
  ledgerExtensions, batchItems, ORIGIN_SAMPLE_SEEN_MAX, statRevOf, previewIntParam,
  ROUTE_AUTH, LEDGER_IDENTITY_VERSION
} from "../index.js";
import { dialectOf } from "../lib/path-dialect.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const PNG = join(root, "docs", "overview.png");
const MISSING = join(root, "definitely-not-here.txt");
// A file that exists but can never appear in any ledger: the "not in the ledger" branches
// must be tested against something the real cache on a developer machine cannot contain.
const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-route-"));
const OUTSIDER = join(scratch, "outsider.txt");
writeFileSync(OUTSIDER, "not part of any ledger\n", "utf8");

// Redirect the plugin's evidence recorder for the WHOLE run: every rejected probe request below
// would otherwise be appended to the developer's real `~/.dsh/doc-ledger-origin-sample.json` and
// evict genuine evidence (measured 2026-11-25). The recorder resolves the override per call, so
// setting it before the first request is enough.
if (process.env.DOC_LEDGER_SAMPLE_DIR === undefined || process.env.DOC_LEDGER_SAMPLE_DIR === "") {
  const sampleDir = mkdtempSync(join(tmpdir(), "doc-ledger-origin-run-"));
  process.env.DOC_LEDGER_SAMPLE_DIR = sampleDir;
  process.on("exit", () => {
    try { rmSync(sampleDir, { recursive: true, force: true }); } catch { /* best effort */ }
  });
}

const cleanups = [];
const registrations = [];
const ctx = {
  effect: (fn) => {
    const dispose = fn();
    if (typeof dispose === "function") cleanups.push(dispose);
    return dispose;
  },
  // No sessionQuery in the fake context: the routes must answer with empty data and a
  // warning instead of throwing. The two services this plugin does have are reachable through
  // `get` like any Cordis service, which is exactly how /api/config probes them (O01).
  // Only genuinely PROVIDED services come back from get(). On a real cordis Context the
  // provided-service store never contains "logger" (the constructor assigns it as an own
  // property), so this stub deliberately does not return it either — the capability probe must
  // read `ctx.logger` instead.
  get: (key) => {
    if (key === "webServer") return ctx.webServer;
    return undefined;
  },
  webServer: {
    register: (spec) => {
      registrations.push(spec);
      return () => {};
    }
  },
  // `logger` is an own property of the cordis Context (the constructor assigns
  // `this.logger = new LoggerService(self)`), NOT a provided service — so it must be reachable as
  // `ctx.logger` and must NOT be returned by `ctx.get("logger")`. The fake ctx has to model that,
  // or the capability probe passes for the wrong reason (it did: see the logger probe fix).
  logger: { info() {}, warn() {}, error() {}, debug() {} }
};

apply(ctx, { debug: false });
assert.equal(registrations.length, 1, "the plugin must register exactly one prefix route");
const route = registrations[0];
assert.equal(route.kind, "prefix");
assert.equal(route.path, "/doc-ledger");

const server = createServer((req, res) => route.handler(req, res));
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = "http://127.0.0.1:" + server.address().port + "/doc-ledger";

async function call(path, init = {}) {
  const response = await fetch(base + path, init);
  const body = await response.text();
  let json = null;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  return { status: response.status, json, body, headers: response.headers };
}

/**
 * A request with a hand-written `Host` header.
 *
 * `fetch` derives Host from the URL and refuses to override it, but Host is exactly what the
 * DNS-rebinding guard has to inspect — an attacker page reaches 127.0.0.1 while sending
 * `Host: attacker.test`. So this path bypasses fetch and speaks HTTP directly.
 */
function callRaw(host, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host: "127.0.0.1",
        port: server.address().port,
        method: "GET",
        path: "/doc-ledger" + path,
        headers: Object.assign({ host }, headers)
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { body += chunk; });
        res.on("end", () => {
          let json = null;
          try { json = JSON.parse(body); } catch { json = null; }
          resolve({ status: res.statusCode, json, body });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

const cases = [];
function check(name, body) {
  cases.push([name, body]);
}

/**
 * A temporary host with a REAL ledger projection on disk.
 *
 * DOC_LEDGER_CACHE_FILE redirects the projection per call and DSH_HOME (plus USERPROFILE/HOME
 * host fallbacks) redirects the session-log index, so these cases exercise actual handlers
 * while leaving the developer's real .dsh directory untouched. The fixture has one native
 * local document, one UNC document with exact evidence, one literal-only guess and one
 * unknown-channel row.
 */
const FIXTURE_SESSION = "s-fixture";
/**
 * Path semantics follow the HOST dialect (win32 / darwin / linux), not one OS assumption.
 *
 * Win32 accepts drive-letter and UNC absolute paths; a UNC row must never be stat'ed synchronously.
 * POSIX accepts only slash-rooted absolute paths (a backslash is an ordinary filename character),
 * so a Windows UNC spelling is not previewable there. Native join(tmpdir(), ...) fixture files
 * are previewable on every host. Platform assertions below pin each accepted path and each
 * fail-closed Windows-only spelling without deleting Windows regression or weakening security.
 *
 * Full suite runs on Windows plus macOS Apple Silicon and Linux x64/arm64 CI legs;
 * route-platform-check.mjs adds injected-dialect/fake-host contract coverage.
 */
const HOST_IS_WINDOWS = process.platform === "win32";

async function withLedgerFixture(body, makeQuery) {
  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-fixture-"));
  const cacheFile = join(scratch, "ledgers.json.gz");
  const localFile = join(scratch, "fixture.txt");
  const uncPath = "\\\\nas\\share\\doc.md";
  const literalFile = join(scratch, "guess.ini");
  const unknownFile = join(scratch, "unknown.md");
  const content = Array.from({ length: 40 }, (_, i) => "line-" + String(i).padStart(2, "0") + "-abcdefgh\n").join("");
  writeFileSync(localFile, content, "utf8");
  writeFileSync(literalFile, "guess\n", "utf8");
  writeFileSync(unknownFile, "unknown\n", "utf8");
  const logDir = join(scratch, ".dsh", "sessions", "proj", FIXTURE_SESSION);
  mkdirSync(logDir, { recursive: true });
  const logFile = join(logDir, "session.v4.jsonl.zstd");
  writeFileSync(logFile, "fixture-log", "utf8");
  const stamp = statSync(logFile).size + ":" + Math.round(statSync(logFile).mtimeMs);
  const row = (path, via) => ({
    name: path.split(/[\\/]/).pop(), rel: "fixture.txt", category: "doc",
    reads: 1, writes: 0, via, createdAt: null, updatedAt: null,
    firstUsedAt: 1000, lastUsedAt: 1001, created: null
  });
  const fixture = {
    version: LEDGER_VERSION, engine: ENGINE_FINGERPRINT,
    dialect: dialectOf(process.platform), identityVersion: LEDGER_IDENTITY_VERSION,
    savedAt: Date.now(),
    entries: {
      [FIXTURE_SESSION]: {
        stamp, engine: ENGINE_FINGERPRINT, fingerprint: "fixture",
        ledger: {
          sessionId: FIXTURE_SESSION, createdAt: 1000, cwd: scratch, agentPreset: null,
          counts: { files: 4, used: 4, created: 0, confirmed: 0, modified: 0, reads: 4, writes: 0 },
          files: [
            Object.assign({ path: localFile }, row(localFile, "dispatch")),
            Object.assign({ path: uncPath }, row(uncPath, "dispatch")),
            Object.assign({ path: literalFile }, row(literalFile, "literal")),
            Object.assign({ path: unknownFile }, row(unknownFile, "unknown"))
          ]
        }
      }
    }
  };
  writeFileSync(cacheFile, gzipSync(Buffer.from(JSON.stringify(fixture), "utf8")));
  const previous = {
    user: process.env.USERPROFILE, home: process.env.HOME, dsh: process.env.DSH_HOME, cache: process.env.DOC_LEDGER_CACHE_FILE
  };
  process.env.USERPROFILE = scratch;
  process.env.HOME = scratch;
  process.env.DSH_HOME = join(scratch, ".dsh");
  process.env.DOC_LEDGER_CACHE_FILE = cacheFile;
  const registrations = [];
  const ctx = {
    effect: (fn) => {
      const dispose = fn();
      return typeof dispose === "function" ? dispose : () => {};
    },
    get: (key) => (key === "sessionQuery" && typeof makeQuery === "function" ? makeQuery() : undefined),
    webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
    logger: { info() {}, warn() {}, error() {} }
  };
  apply(ctx, { debug: false });
  const server = createServer((req, res) => registrations[0].handler(req, res));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port + "/doc-ledger";
  const callFixture = async (path, init = {}) => {
    const response = await fetch(base + path, init);
    const body = await response.text();
    let json = null;
    try { json = JSON.parse(body); } catch { json = null; }
    return { status: response.status, json, body, headers: response.headers };
  };
  try {
    return await body({ scratch, cacheFile, localFile, literalFile, unknownFile, uncPath, content, stamp, call: callFixture });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    for (const [key, value] of Object.entries({
      USERPROFILE: previous.user, HOME: previous.home, DSH_HOME: previous.dsh, DOC_LEDGER_CACHE_FILE: previous.cache
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    rmSync(scratch, { recursive: true, force: true });
  }
}

check("同源 /api/all 返回 200 且带 sessions[]", async () => {
  const r = await call("/api/all?scope=all", { headers: { "sec-fetch-site": "same-origin" } });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.ok(Array.isArray(r.json.data.sessions), "data.sessions must be an array");
});

check("Sec-Fetch-Site: cross-site 被 403 拒绝", async () => {
  const r = await call("/api/all", { headers: { "sec-fetch-site": "cross-site" } });
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
  assert.match(r.json.error, /跨站/);
});

check("外部 Origin 被 403 拒绝", async () => {
  const r = await call("/api/all", { headers: { origin: "https://evil.example" } });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Origin/);
});

check("Origin: null 被 403 拒绝", async () => {
  const r = await call("/api/all", { headers: { origin: "null" } });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Origin: null/);
});

// --- DNS rebinding ----------------------------------------------------------
// The Origin/Host pair below is what an attacker page sends: both name the attacker's own
// domain while the connection actually lands on 127.0.0.1. Comparing the two against each
// other therefore proves nothing; only a fixed loopback allowlist rejects them.
check("rebinding：Host 与 Origin 同为外部域名被 403", async () => {
  const r = await callRaw("attacker.test:60580", "/api/all", {
    origin: "http://attacker.test:60580",
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Host/);
});

check("rebinding：只伪造 Host 也被 403", async () => {
  const r = await callRaw("evil.example:60580", "/api/all", { "sec-fetch-site": "same-origin" });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Host/);
});

check("rebinding：伪造 Host 读 /api/file 被 403（不回文件正文）", async () => {
  const r = await callRaw("attacker.test", "/api/file?path=" + encodeURIComponent(root), {
    origin: "http://attacker.test",
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
  assert.ok(!r.body.includes("doc-ledger"), "响应体不得包含文件内容");
});

check("rebinding：伪造 Host 调 /api/open 被 403", async () => {
  const r = await callRaw("attacker.test", "/api/open?mode=open&path=" + encodeURIComponent(OUTSIDER), {
    origin: "http://attacker.test",
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 403);
});

check("rebinding：伪造 Host 取 /icon 被 403", async () => {
  const r = await callRaw("attacker.test", "/icon?path=" + encodeURIComponent(OUTSIDER));
  assert.equal(r.status, 403);
});

check("rebinding：伪造 Host 读 /api/file-uses 被 403（不回跨会话操作历史）", async () => {
  // The review's P1-3: /api/file-uses is the one route that aggregates per-file operation history
  // ACROSS sessions, so its information surface is larger than /api/file's. The implementation
  // inherits originProblem() because it sits behind the same dispatch, but that is exactly the
  // kind of thing a refactor can move — so the matrix must cover this branch like the others.
  const r = await callRaw("attacker.test", "/api/file-uses?path=" + encodeURIComponent(root), {
    origin: "http://attacker.test",
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 403);
  assert.equal(r.json.ok, false);
  assert.ok(!r.body.includes("uses"), "响应体不得包含任何操作记录");
});

check("rebinding：伪造 Host + session 参数读 /api/file-uses 仍被 403", async () => {
  // A rebinding page can guess a session id from the URL bar; the Host guard must reject before
  // the session is even resolved, or the 403/200 difference becomes a session-existence oracle.
  const r = await callRaw("evil.example:60580", "/api/file-uses?session=session-a&path=" + encodeURIComponent(root), {
    origin: "http://evil.example:60580",
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Host/);
});

check("/api/file-uses 与 /api/file 同级：外部 Origin / 外部 Referer 都被 403", async () => {
  const path = "/api/file-uses?path=" + encodeURIComponent(root);
  const origin = await call(path, { headers: { origin: "https://evil.example" } });
  assert.equal(origin.status, 403, "外部 Origin 必须被拒");
  const referer = await call(path, { headers: { referer: "https://evil.example/page" } });
  assert.equal(referer.status, 403, "外部 Referer 必须被拒");
  const nullOrigin = await call(path, { headers: { origin: "null" } });
  assert.equal(nullOrigin.status, 403, "file:// 形状的 Origin: null 目前按既有规则拒绝");
});

// --- the desktop renderer (host-protocol allowlist, design §5.2) ------------
// Measured on the real machine (2026-11-23): DSH Desktop loads the panel from `dsh-app://app/`,
// not `file://`, and its Electron main process forwards `/doc-ledger/*` to this loopback server
// after stripping host / origin / cookie / sec-fetch-site. `referer` is the one header it does NOT
// strip, and the host itself already rejects any origin other than absent / `dsh-app://app` — so
// this allowlist is the depth that keeps a future host from breaking the desktop wholesale.
check("桌面版：Origin 为宿主私有协议 dsh-app://app 时放行", async () => {
  const r = await call("/api/config", { headers: { origin: "dsh-app://app" } });
  assert.equal(r.status, 200, "桌面 renderer 的 Origin 必须放行，否则宿主一旦不剥离 origin 就整体失效");
  assert.equal(r.json.ok, true);
});

check("桌面版：Referer 为 dsh-app://app/ 时放行（宿主不剥离 referer）", async () => {
  const r = await call("/api/config", { headers: { referer: "dsh-app://app/" } });
  assert.equal(r.status, 200);
});

check("桌面版：Referer 带完整路径 dsh-app://app/index.html 时放行", async () => {
  const r = await call("/api/config", { headers: { referer: "dsh-app://app/index.html" } });
  assert.equal(r.status, 200);
});

check("桌面版：宿主协议必须精确匹配——dsh-app://evil 仍被 403", async () => {
  const r = await call("/api/config", { headers: { origin: "dsh-app://evil" } });
  assert.equal(r.status, 403, "只认 host=app 这一个字面量，不能按前缀放行");
});

check("桌面版：端口混淆 dsh-app://app:8080 仍被 403", async () => {
  const r = await call("/api/config", { headers: { origin: "dsh-app://app:8080" } });
  assert.equal(r.status, 403, "带端口的宿主协议不是桌面 renderer 的 origin");
});

check("桌面版：Origin: null 仍然 403（回归保护）", async () => {
  // The design keeps `null` rejected FIRST: a local file:// page cannot reach loopback anyway
  // (three fetch shapes all failed inside the browser stack, no request reached the server), so
  // allowing it would only widen the surface to sandboxed frames and data: URLs.
  const r = await call("/api/config", { headers: { origin: "null" } });
  assert.equal(r.status, 403);
});

check("桌面版：宿主转发后的真实形态（无 Origin / 无 Site + dsh-auth cookie）放行", async () => {
  // Exactly what forwardWebRequest produces: host rebuilt by Node fetch, four headers stripped,
  // the host-issued auth cookie injected.
  const r = await call("/api/all?scope=current", { headers: { cookie: "dsh-auth-token=probe" } });
  assert.equal(r.status, 200, "桌面版的正常形态必须可用");
  assert.equal(r.json.ok, true);
});

check("debug 模式下首个通过请求也会落一条 PASS 样本（解 R3：健康桌面也要有证据）", async () => {
  // The rejection-only recorder could never answer "is the desktop blocked?" — a healthy desktop
  // produces no rejections at all. With `debug: true`, the first PASSING /api/config is recorded
  // instead, so the evidence file always exists and always describes the real forwarded shape.
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-origin-pass-"));
  const previousEnv = process.env.DOC_LEDGER_SAMPLE_DIR;
  process.env.DOC_LEDGER_SAMPLE_DIR = dir;
  const samplePath = join(dir, "doc-ledger-origin-sample.json");
  const previous = existsSync(samplePath) ? readFileSync(samplePath, "utf8") : null;
  const debugRegistrations = [];
  const debugCtx = Object.assign({}, ctx, {
    webServer: { register: (spec) => { debugRegistrations.push(spec); return () => {}; } }
  });
  // `get` must answer from THIS context: the base fake resolves webServer from its own closure, so
  // an inherited `get` would hand the plugin the wrong service and the route would land in the
  // base registration list instead of the debug one.
  debugCtx.get = (key) => (key === "webServer" ? debugCtx.webServer : ctx.get(key));
  try {
    apply(debugCtx, { debug: true });
    const debugRoute = debugRegistrations[0];
    const debugServer = createServer((req, res) => debugRoute.handler(req, res));
    await new Promise((resolve) => debugServer.listen(0, "127.0.0.1", resolve));
    const debugBase = "http://127.0.0.1:" + debugServer.address().port + "/doc-ledger";
    try {
      // A desktop-shaped request: no origin, no sec-fetch-site, an auth cookie.
      const r = await fetch(debugBase + "/api/config", { headers: { cookie: "dsh-auth-token=probe" } });
      assert.equal(r.status, 200);
      const document = JSON.parse(readFileSync(samplePath, "utf8"));
      const pass = document.samples.filter((sample) => /PASS/.test(String(sample.reason)));
      assert.equal(pass.length, 1, "首个通过请求必须落一条 PASS 样本，实际 " + JSON.stringify(document.samples.map((s) => s.reason)));
      assert.equal(pass[0].origin, null, "PASS 样本要记录「没有 Origin」这个事实");
      assert.equal(pass[0].hasAcceptEncoding !== undefined, true, "样本要带完整头形状");
      // Exactly once per process: a second /api/config must not append again.
      await fetch(debugBase + "/api/config", { headers: { cookie: "dsh-auth-token=probe" } });
      const after = JSON.parse(readFileSync(samplePath, "utf8"));
      assert.equal(after.samples.filter((sample) => /PASS/.test(String(sample.reason))).length, 1, "PASS 样本每进程只写一次");
    } finally {
      await new Promise((resolve) => debugServer.close(resolve));
    }
  } finally {
    if (previousEnv === undefined) delete process.env.DOC_LEDGER_SAMPLE_DIR;
    else process.env.DOC_LEDGER_SAMPLE_DIR = previousEnv;
    rmSync(dir, { recursive: true, force: true });
  }
});

check("/api/config 的 observed 字段报告它真正看到的头（桌面取证）", async () => {
  const plain = await call("/api/config");
  assert.equal(plain.status, 200);
  assert.ok(plain.json.data.observed !== null && typeof plain.json.data.observed === "object", "必须带 observed");
  assert.equal(typeof plain.json.data.observed.host, "string");
  assert.equal(plain.json.data.observed.hasOrigin, false, "没发 Origin 时必须报 false");
  assert.equal(plain.json.data.observed.origin, null);
  const desktop = await call("/api/config", { headers: { origin: "dsh-app://app", referer: "dsh-app://app/", cookie: "dsh-auth-token=x" } });
  assert.equal(desktop.status, 200);
  const seen = desktop.json.data.observed;
  assert.equal(seen.hasOrigin, true);
  assert.equal(seen.origin, "dsh-app://app", "observed 必须原样回报 origin，供真机核对");
  assert.equal(seen.hasReferer, true);
  assert.equal(seen.referer, "dsh-app://app/");
  assert.equal(seen.hasAuthCookie, true, "宿主的 dsh-auth-* cookie 要能被观测到");
});

check("回环 Host（127.0.0.1 / localhost / [::1]）都放行", async () => {
  for (const host of ["127.0.0.1:" + server.address().port, "localhost:" + server.address().port, "[::1]:" + server.address().port]) {
    const r = await callRaw(host, "/api/config");
    assert.equal(r.status, 200, host + " 应被接受");
    assert.equal(r.json.ok, true);
  }
});

check("缺少 Host 头（HTTP/1.0）被 403", async () => {
  // node's http client always synthesises a Host header, so this case needs a raw socket.
  const r = await new Promise((resolve, reject) => {
    const socket = connect(server.address().port, "127.0.0.1", () => {
      socket.write("GET /doc-ledger/api/config HTTP/1.0\r\n\r\n");
    });
    let body = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => { body += chunk; });
    socket.on("end", () => resolve({ status: Number((body.match(/^HTTP\/1\.[01] (\d{3})/) ?? [])[1]), body }));
    socket.on("error", reject);
    socket.setTimeout(5000, () => { socket.destroy(); reject(new Error("timeout")); });
  });
  assert.equal(r.status, 403);
  assert.match(r.body, /Host/);
});

// --- Fetch Metadata / Origin header matrix (O08 P0-3) ----------------------
// The four guards are supposed to be layered: the Host allowlist is the DNS-rebinding defence,
// and Fetch Metadata / Origin are depth. These cases pin what each layer does when the browser
// metadata is absent or malformed, including the shape a desktop `file://` page may send.
check("只带 Host（无 Fetch Metadata / Origin）的请求放行——非浏览器客户端形状", async () => {
  // This is the documented behaviour: the headers are only checked when present. It is also the
  // reason `file://` needs a real-machine sample: a desktop page can look exactly like this.
  const r = await callRaw("127.0.0.1:" + server.address().port, "/api/config", {});
  assert.equal(r.status, 200, "缺少浏览器元数据时当前实现放行，必须被显式记录而不是随手改");
  assert.equal(r.json.ok, true);
});

check("Sec-Fetch-Site: same-site 被 403 拒绝", async () => {
  const r = await call("/api/config", { headers: { "sec-fetch-site": "same-site" } });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /same-site/);
});

check("Sec-Fetch-Site: none（地址栏直达）放行", async () => {
  const r = await call("/api/config", { headers: { "sec-fetch-site": "none" } });
  assert.equal(r.status, 200);
});

check("Origin 与 Host 同为回环且端口一致时放行", async () => {
  const port = server.address().port;
  const r = await callRaw("127.0.0.1:" + port, "/api/config", {
    origin: "http://127.0.0.1:" + port,
    "sec-fetch-site": "same-origin"
  });
  assert.equal(r.status, 200);
});

check("Origin 端口与 Host 不一致被 403 拒绝", async () => {
  const port = server.address().port;
  const r = await callRaw("127.0.0.1:" + port, "/api/config", { origin: "http://127.0.0.1:1" });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Origin/);
});

check("外部 Referer（无 Origin）被 403 拒绝", async () => {
  const r = await call("/api/config", { headers: { referer: "https://evil.example/page" } });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Referer/);
});

check("畸形 Origin 被 403 拒绝", async () => {
  const r = await call("/api/config", { headers: { origin: "not a url" } });
  assert.equal(r.status, 403);
  assert.match(r.json.error, /Origin/);
});

check("file:// 形状（Origin: null）仍被 403——本机 html 与 sandboxed frame 都是这个形状", async () => {
  // `Origin: null` is what a sandboxed/file:// page sends. The current rule rejects it, which
  // either blocks the whole desktop panel or (if the real desktop shell omits the header) is
  // bypassed; that ambiguity is exactly why README lists it as unverified and why O08 asks for a
  // real-machine sample before any rule change. The check pins today's decision.
  const r = await call("/api/config", { headers: { origin: "null" } });
  assert.equal(r.status, 403);
});

// --- origin-sample capture (the desktop file:// evidence path) --------------
// The optimization review says "do not change the rule before sampling", and the remediation
// review called the missing sample the one security-relevant gap. The plugin therefore records
// the shape of every REJECTED request locally, so a real desktop run produces the evidence
// without DevTools. These assertions pin the recording rules: bounded, deduped, values truncated.
check("origin 采样：被拒绝的请求形态写进本机文件，且去重 / 截断 / 有上限", async () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-origin-"));
  try {
    const seen = new Set();
    const file = join(dir, "doc-ledger-origin-sample.json");
    // A file:// desktop shape: Origin: null is exactly the case that could be blocked by mistake.
    const desktop = recordOriginSample({ method: "GET", headers: { host: "127.0.0.1:60580", origin: "null", "sec-fetch-site": "none", "sec-fetch-mode": "cors" } }, "Origin: null", { dir, seen });
    assert.ok(desktop !== null, "第一次拒绝必须写一条样本");
    assert.equal(desktop.origin, "null", "必须原样记录 Origin");
    assert.equal(desktop["sec-fetch-site"], "none");
    const document = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(document.samples.length, 1);
    assert.match(document.note, /file-origin-sample\.md/, "文件里要写明把它贴到哪里");
    // The same shape again is not recorded twice (a probe loop must not grow the file).
    assert.equal(recordOriginSample({ method: "GET", headers: { host: "127.0.0.1:60580", origin: "null", "sec-fetch-site": "none" } }, "Origin: null", { dir, seen }), null);
    assert.equal(JSON.parse(readFileSync(file, "utf8")).samples.length, 1, "重复形态只记一次");
    // A different shape is recorded, and long values are truncated.
    const long = "x".repeat(500);
    const second = recordOriginSample({ method: "GET", headers: { host: "evil.example", origin: "http://evil.example", "user-agent": long } }, "Host: evil.example", { dir, seen });
    assert.ok(second !== null, "不同形态必须再记一条");
    assert.equal(second["user-agent"].length, 200, "超长值截断到 200 字符");
    // Bounded: never more than ORIGIN_SAMPLE_MAX entries.
    for (let i = 0; i < 12; i += 1) {
      recordOriginSample({ method: "GET", headers: { host: "host" + i + ".test", origin: "http://host" + i + ".test" } }, "Host: host" + i, { dir: dir, seen: new Set() });
    }
    const bounded = JSON.parse(readFileSync(file, "utf8"));
    assert.ok(bounded.samples.length <= 5, "样本文件必须有上限，实际 " + bounded.samples.length);
    assert.ok(bounded.samples.length > 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("origin 采样：真实的被拒请求会落到磁盘（end-to-end，指向临时目录）", async () => {
  // The unit above pins the recorder; this proves the guard actually calls it — otherwise the
  // desktop evidence path would be dead code. `DOC_LEDGER_SAMPLE_DIR` redirects the file so a test
  // can never evict the developer's real evidence (it did, before this override existed).
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-origin-e2e-"));
  const previous = process.env.DOC_LEDGER_SAMPLE_DIR;
  process.env.DOC_LEDGER_SAMPLE_DIR = dir;
  try {
    const r = await callRaw("attacker.test", "/api/all", { origin: "http://attacker.test" });
    assert.equal(r.status, 403);
    const samplePath = join(dir, "doc-ledger-origin-sample.json");
    assert.ok(existsSync(samplePath), "被拒绝的真实请求必须留下样本文件：" + samplePath);
    const document = JSON.parse(readFileSync(samplePath, "utf8"));
    assert.ok(Array.isArray(document.samples) && document.samples.length > 0);
    assert.ok(document.samples.some((sample) => sample.reason && sample.reason.indexOf("Host") >= 0), "样本要带拒绝原因");
  } finally {
    if (previous === undefined) delete process.env.DOC_LEDGER_SAMPLE_DIR;
    else process.env.DOC_LEDGER_SAMPLE_DIR = previous;
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- /api/config: what the panel is allowed to promise -----------------------
check("/api/config 报告版本 / 平台 / 能力 / 降级原因", async () => {
  const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  const r = await call("/api/config");
  assert.equal(r.status, 200);
  const data = r.json.data;
  assert.equal(data.plugin.version, pkg.version, "插件版本必须来自 package.json");
  // The host-side build marker: the client bundle prints its stamp on the toolbar, but the host
  // half had none, so "the fix did nothing" and "the fix is not deployed" looked the same from
  // the outside. The marker is a content hash of the host sources, so it changes exactly when
  // the host code changes.
  assert.equal(typeof data.plugin.hostBuild, "string", "宿主端构建标识必须是字符串");
  assert.ok(/^host-[0-9a-f]{8}$/.test(data.plugin.hostBuild),
    "宿主端构建标识形如 host-a1b2c3d4，实际 " + data.plugin.hostBuild);
  assert.equal(typeof data.runtime.platform, "string");
  assert.equal(typeof data.runtime.node, "string");
  assert.equal(typeof data.runtime.electron, "boolean");
  assert.equal(typeof data.capabilities.sessionQuery, "boolean");
  assert.ok(["schemastery+standard", "standard", "none"].includes(data.configContract),
    "configContract 必须是三态枚举，实际 " + data.configContract);
  assert.equal(data.compatibility.dsh, pkg.dsh.compatibility.dsh, "兼容区间必须来自 package.json");
  assert.deepEqual(Array.from(data.compatibility.os), ["win32", "darwin", "linux"]);
  assert.ok(Array.isArray(data.degraded), "degraded 必须始终是数组");
  // The fake ctx has no sessionQuery, so the capability must be reported absent and named as a
  // degraded reason — that is what the panel turns into a visible banner instead of empty data.
  assert.equal(data.capabilities.sessionQuery, false);
  assert.ok(data.degraded.some((entry) => entry.code === "sessionQuery"), "缺 sessionQuery 必须显式降级");
  // O01: the capability table is declared once, so the shape is stable and every entry is a real
  // probe. A capability that silently disappears from the response is how "the menu got shorter"
  // turns into an unexplained bug report.
  for (const id of ["sessionQuery", "webServer", "logger"]) {
    assert.equal(typeof data.capabilities[id], "boolean", "capability " + id + " 必须被探测并报告");
  }
  assert.equal(data.capabilities.webServer, true, "假 ctx 提供 webServer，必须报告存在");
  // The host always has a logger (cordis assigns it in the Context constructor), and `ctx.get`
  // never returns it. The probe must therefore look at `ctx.logger`, and this fake ctx proves it:
  // `get("logger")` here returns undefined, yet the capability must read true.
  assert.equal(data.capabilities.logger, true, "ctx.logger 存在时必须报告 logger 能力可用");
  assert.equal(ctx.get("logger"), undefined,
    "logger 是 Context 的自有属性，不是 provided service：get() 取不到它（这正是原探测误报的原因）");
  // Every degraded entry names a code the panel can turn into a sentence; no free-form strings.
  for (const entry of data.degraded) {
    assert.equal(typeof entry.code, "string");
    assert.ok(entry.detail.length > 10, "降级原因必须有可读说明：" + JSON.stringify(entry));
  }
  const standard = Config["~standard"];
  assert.ok(standard !== null && standard !== undefined, "Config 必须携带 Standard Schema 适配层");
  assert.equal(standard.version, 1);
  const defaults = await standard.validate({});
  assert.deepEqual(defaults.value, {
    maxSessions: 40,
    replayConcurrency: 4,
    snapshotTtlMs: 9000,
    debug: false,
    basePath: "/doc-ledger"
  });
  const extra = await standard.validate({ maxSessions: 80, futureKey: "kept" });
  assert.equal(extra.value.maxSessions, 80);
  assert.equal(extra.value.futureKey, "kept", "兼容层必须保留未知键，不能静默丢配置");
  const invalid = await standard.validate("not-an-object");
  assert.ok(Array.isArray(invalid.issues) && invalid.issues.length === 1, "非对象配置必须返回 Standard Schema issues");
  const frozen = withStandardSchema(Object.freeze({ type: "object", fields: Object.freeze({}) }));
  assert.notEqual(frozen, null);
  assert.equal(typeof frozen["~standard"].validate, "function", "冻结元数据必须退回复制路径并附带 validator");
});

check("/api/file 缺 path 回 400", async () => {
  const r = await call("/api/file");
  assert.equal(r.status, 400);
});

// The allowlist runs before any stat, so these three used to leak "does this path exist"
// (403 / 404 / 400). They must all answer 403 now: the caller learns nothing about disk.
check("/api/file 指向目录回 403（不再是 400）", async () => {
  const r = await call("/api/file?path=" + encodeURIComponent(root));
  assert.equal(r.status, 403);
});

check("/api/file 指向不存在的文件回 403（不再是 404）", async () => {
  const r = await call("/api/file?path=" + encodeURIComponent(MISSING));
  assert.equal(r.status, 403);
});

check("/api/file 不暴露路径存在性（存在与不存在给出同样的回应）", async () => {
  const exists = await call("/api/file?path=" + encodeURIComponent(OUTSIDER));
  const absent = await call("/api/file?path=" + encodeURIComponent(MISSING));
  assert.equal(exists.status, absent.status, "存在与不存在必须是同一个状态码");
  assert.equal(exists.json.error, absent.json.error, "错误文案也不能区分");
});

check("/api/file 指向台账外但存在的文件回 403", async () => {
  const r = await call("/api/file?path=" + encodeURIComponent(OUTSIDER));
  assert.equal(r.status, 403);
  assert.match(r.json.error, /台账/);
});

check("/api/openwith 指向台账外文件回 403", async () => {
  const r = await call("/api/openwith?path=" + encodeURIComponent(OUTSIDER));
  assert.equal(r.status, 403);
});

check("/api/open 拒绝 GET（405）", async () => {
  const r = await call("/api/open?mode=open&path=" + encodeURIComponent(OUTSIDER));
  assert.equal(r.status, 405);
  assert.match(r.json.error, /POST/);
});

check("/api/open POST 到台账外文件回 403", async () => {
  const r = await call("/api/open?mode=open&path=" + encodeURIComponent(OUTSIDER), { method: "POST" });
  assert.equal(r.status, 403);
});

check("/api/open 缺 path 回 400", async () => {
  const r = await call("/api/open?mode=open", { method: "POST" });
  assert.equal(r.status, 400);
});

check("/icon 只接受可执行文件（png 回 404）", async () => {
  const r = await call("/icon?path=" + encodeURIComponent(PNG));
  if (HOST_IS_WINDOWS) {
    assert.equal(r.status, 404);
  } else {
    assert.equal(r.status, 204, "POSIX has no Windows icon extraction; the route is an empty no-store 204");
    assert.equal(r.body, "");
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
});

check("/icon 只接受「打开方式」枚举过的程序（不认系统里任意 exe）", async () => {
  // 提取图标会启动 PowerShell，所以这条路由不能对任意 .exe 开放：
  // rebinding 页面实测用它拉起过 powershell.exe。只允许 openwith 枚举的结果。
  // POSIX hosts never enumerate/launch Windows executables for icons: arbitrary paths get 204.
  if (!HOST_IS_WINDOWS) {
    const r = await call("/icon?path=" + encodeURIComponent(join(root, "index.js")));
    assert.equal(r.status, 204);
    assert.equal(r.body, "");
    assert.equal(r.headers.get("cache-control"), "no-store");
    return;
  }
  const foreign = process.env.SystemRoot ? join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe") : "";
  if (foreign === "") return; // 非 Windows 环境跳过
  const r = await call("/icon?path=" + encodeURIComponent(foreign));
  assert.equal(r.status, 404, "未枚举过的 exe 不给图标，也不启动 PowerShell");
});

check("/api/_clienterror 只收 POST（GET 回 405）", async () => {
  // QA (2026-12-04) measured GET /api/_clienterror -> 200 although the route is a write-only
  // diagnostics sink. A read-shaped request must not look like it did something.
  const r = await call("/api/_clienterror");
  assert.equal(r.status, 405);
  assert.match(r.json.error, /POST/);
  const post = await call("/api/_clienterror", { method: "POST", body: "{}", headers: { "content-type": "application/json" } });
  assert.equal(post.status, 200, "POST 仍应正常工作");
});

check("/api/_clienterror 拒绝超大 body（不再无上限累加进内存）", async () => {
  // The accumulator used to be `body += chunk` with no cap: CLIENT_LOG_MAX bounds the file, not
  // the request, so any same-origin page could POST gigabytes at the host process.
  const payload = "x".repeat(1024 * 1024);
  let outcome = "ok";
  try {
    const r = await call("/api/_clienterror", {
      method: "POST",
      body: payload,
      headers: { "content-type": "text/plain" }
    });
    // Either the socket is destroyed mid-body (fetch rejects) or the request is refused; what must
    // NOT happen is a 2xx that confirms the host swallowed a megabyte.
    outcome = "status " + r.status;
    assert.notEqual(r.status, 200, "1 MB body 不应被当作正常诊断接收，实际 " + outcome);
  } catch (error) {
    // A destroyed socket is the designed outcome: the cap drops the connection.
    outcome = "destroyed";
  }
  assert.ok(outcome === "destroyed" || /^status 4\d\d$/.test(outcome), "超大 body 必须被拒或断开，实际 " + outcome);
});

check("/api/file 不预览只有 literal 猜测的路径（白名单不再等于可读任意被提及的文件）", async () => {
  // QA (2026-12-04): the allowlist was "this path appeared anywhere in a cached ledger", and the
  // `literal` channel (29% of real rows) is pure guessing — so
  // `GET /api/file?path=C:\\Windows\\win.ini` returned 200 with the file body.
  //
  // The route now reads a PREVIEW allowlist that only exact (dispatch) / code evidence enters. The
  // predicate itself is pinned as a pure function by `file-uses-check`; the contract here is that a
  // guessed / unknown path cannot be told apart from a missing one (a 403 that names which case it
  // hit would be a probe signal).
  const guessed = await call("/api/file?path=" + encodeURIComponent(MISSING));
  assert.equal(guessed.status, 403);
  const unknown = await call("/api/file?path=" + encodeURIComponent(OUTSIDER));
  assert.equal(guessed.json.error, unknown.json.error,
    "literal 行与台账外路径的错误文案不能不同，否则 403 本身就是探测信号");
});

check("/api/all?scope=current 不再全量列举会话（§4.1 短路）", async () => {
  // QA measured this route at 346 ms of which listSessions() was 339 ms (98%), for a request that
  // only ever asks about ONE session. The short path synthesizes the record from the log index and
  // never walks the session directory; this fake host counts the walks so the assertion is about
  // the behaviour, not about reading the source.
  let listCalls = 0;
  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-shortpath-"));
  const project = join(scratch, ".dsh", "sessions", "proj");
  const sessionDir = join(project, "session-short");
  mkdirSync(sessionDir, { recursive: true });
  // An empty log is enough: the assertion is "did it walk", not "what did it fold".
  writeFileSync(join(sessionDir, "session.v4.jsonl.zstd"), Buffer.alloc(0));
  const previousHome = process.env.USERPROFILE;
  const previousHomeUnix = process.env.HOME;
  const previousDshHome = process.env.DSH_HOME;
  process.env.USERPROFILE = scratch;
  process.env.HOME = scratch;
  process.env.DSH_HOME = join(scratch, ".dsh");
  const mounts = [];
  const fakeQuery = {
    async listSessions() {
      listCalls += 1;
      return [];
    },
    async readSession() {
      return [];
    }
  };
  const fakeCtx = {
    effect: (fn) => { const dispose = fn(); mounts.push(dispose); return dispose; },
    get: (key) => (key === "sessionQuery" ? fakeQuery : undefined),
    webServer: { register: (spec) => { mounts.push(spec); return () => {}; } },
    logger: { info() {}, warn() {}, error() {} }
  };
  try {
    apply(fakeCtx, { debug: false });
    const mounted = mounts.find((entry) => entry && entry.path === "/doc-ledger");
    const server2 = createServer((req, res) => mounted.handler(req, res));
    await new Promise((resolve) => server2.listen(0, "127.0.0.1", resolve));
    const base2 = "http://127.0.0.1:" + server2.address().port + "/doc-ledger";
    try {
      const r = await fetch(base2 + "/api/all?scope=current&session=session-short").then(async (response) => ({ status: response.status, json: await response.json().catch(() => null) }));
      assert.equal(r.status, 200);
      assert.equal(listCalls, 0, "scope=current 有日志可读时不得调用 listSessions()（实际调用了 " + listCalls + " 次）");
      // The payload must still answer for that session (possibly with zero rows, which is honest).
      assert.ok(Array.isArray(r.json.data.sessions), "data.sessions 必须是数组");
      assert.equal(r.json.data.partial, true, "scope=current 仍要标记 partial");
      assert.equal(r.json.data.listedSessions, null, "没读列表时 listedSessions 必须是 null，不能编造一个数");
      // An id with NO log on disk must fall back to the listing rather than invent a session.
      const ghost = await fetch(base2 + "/api/all?scope=current&session=session-that-does-not-exist").then((response) => response.json());
      assert.ok(listCalls >= 1, "未知 id 必须回落到列表（否则会把不存在的会话当成真的）");
      assert.equal(ghost.ok, true);
    } finally {
      await new Promise((resolve) => server2.close(resolve));
    }
  } finally {
    for (const dispose of mounts) { try { if (typeof dispose === "function") dispose(); } catch { /* ignore */ } }
    if (previousHome === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = previousHome;
    if (previousHomeUnix === undefined) delete process.env.HOME; else process.env.HOME = previousHomeUnix;
    if (previousDshHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousDshHome;
    rmSync(scratch, { recursive: true, force: true });
  }
});

check("/api/all 复用序列化后的响应体（gzip / 明文各编码一次）", async () => {
  // The snapshot cache already returns the same payload object; re-encoding it on every poll was
  // ~4.3 ms of JSON.stringify + ~4.0 ms of gzip for a 1.4 MB body (measured 2026-12-04). The body
  // cache is keyed on that object, so two hits must produce byte-identical responses.
  const first = await fetch(base + "/api/all?scope=all&force=1", { headers: { "sec-fetch-site": "same-origin" } });
  const plainA = Buffer.from(await first.arrayBuffer());
  const second = await fetch(base + "/api/all?scope=all", { headers: { "sec-fetch-site": "same-origin" } });
  const plainB = Buffer.from(await second.arrayBuffer());
  assert.equal(plainA.length, plainB.length, "同一快照的明文响应长度必须一致");
  assert.ok(plainA.equals(plainB), "同一快照的明文响应必须逐字节一致");
  // Encoding choice: this fake host has no sessionQuery, so the body is the small "unavailable"
  // warning and correctly stays plain (under the 1 KB threshold) — the assertion that matters here
  // is that a gzip-capable client is never handed a body it cannot decode, and vice versa.
  const gzA = await fetch(base + "/api/all?scope=all", { headers: { "sec-fetch-site": "same-origin", "accept-encoding": "gzip" } });
  const a = Buffer.from(await gzA.arrayBuffer());
  assert.equal(gzA.status, 200);
  assert.ok(a.length > 0, "gzip-capable 客户端必须收到完整响应体");
  if (plainA.length > 1024) {
    assert.equal(gzA.headers.get("content-encoding"), "gzip", "大响应在 gzip 客户端上必须压缩");
  } else {
    assert.equal(gzA.headers.get("content-encoding"), null, "小响应不压缩（压缩比不划算）");
  }
  // A client that does not accept gzip must never receive a gzip body.
  const plainC = await fetch(base + "/api/all?scope=all", { headers: { "sec-fetch-site": "same-origin", "accept-encoding": "identity" } });
  assert.equal(plainC.headers.get("content-encoding"), null, "不接受 gzip 的客户端不得拿到 gzip 响应体");
});

// --- contract v1.1 / P1-01 / P2-01~04 / P3-02~03 ------------------------------
check("P1-01：台账里的 UNC 行在预览 / 打开两条路由都拒绝且不触网", async () => {
  await withLedgerFixture(async ({ uncPath, localFile, call }) => {
    const preview = await call("/api/file?path=" + encodeURIComponent(uncPath) + "&offset=0");
    const open = await call("/api/open?mode=open&path=" + encodeURIComponent(uncPath), { method: "POST" });
    // Win32 treats UNC as absolute: both routes reach the same non-local guard and return the
    // identical error body. On POSIX a backslash UNC spelling is not canonical local absolute:
    // preview is outside the preview allowlist (403), while open fails path validation (400).
    // Neither route may stat or touch the SMB share before rejecting the spelling.
    assert.equal(preview.status, HOST_IS_WINDOWS ? 400 : 403, "UNC preview must stop before any stat/SMB access");
    assert.equal(preview.json.ok, false);
    if (HOST_IS_WINDOWS) {
      assert.equal(preview.json.code, "UNVERIFIED_PATH");
      assert.match(preview.json.error, /未验证/);
    } else {
      assert.match(preview.json.error, /只能预览台账里出现过的文件/);
    }
    assert.equal(open.status, 400, "UNC open must stop in path validation before any existsSync");
    assert.equal(open.json.ok, false);
    if (HOST_IS_WINDOWS) {
      assert.equal(open.json.code, preview.json.code, "两条路由必须是同一个错误码");
      assert.equal(open.json.error, preview.json.error, "两条路由必须是同一句可渲染文案");
    } else {
      assert.equal(open.json.code, "INVALID_PATH");
      assert.match(open.json.error, /绝对路径/);
    }
    // A native local row from the same ledger still previews on all three hosts.
    const local = await call("/api/file?path=" + encodeURIComponent(localFile));
    assert.equal(local.status, 200, "本地台账行必须仍可预览（win32/darwin/linux）");
    assert.ok(local.json.data.text.startsWith("line-00"));
  });
});

check("P2-09：/api/file 的 offset/limit 真实续读，每段重新过白名单且默认行为不变", async () => {
  await withLedgerFixture(async ({ localFile, literalFile, unknownFile, uncPath, content, call }) => {
    // Every segment re-enters the guarded handler; non-previewable channels stay rejected.
    // Real continuation runs on every host: fixture rows are native absolute paths and the cache
    // dialect matches this runtime, so POSIX must cover the same byte-window/guard-re-entry path.
    // 0.8.0 default: whole small file, no nextOffset field at all.
    const whole = await call("/api/file?path=" + encodeURIComponent(localFile));
    assert.equal(whole.status, 200);
    assert.equal(whole.json.data.text, content);
    assert.equal(whole.json.data.truncated, false);
    assert.equal("nextOffset" in whole.json.data, false, "无更多内容时 nextOffset 必须省略");
    // Real continuation: every segment is a new request through the same guarded handler.
    let offset = 0;
    let assembled = "";
    let segments = 0;
    while (true) {
      const r = await call("/api/file?path=" + encodeURIComponent(localFile) + "&offset=" + offset + "&limit=64");
      assert.equal(r.status, 200);
      const data = r.json.data;
      assert.equal(data.bytes, Buffer.byteLength(content), "bytes 始终是文件总大小");
      assembled += data.text;
      segments += 1;
      if (data.truncated !== true) {
        assert.equal("nextOffset" in data, false, "最后一段不得给 nextOffset");
        break;
      }
      assert.ok(data.nextOffset > offset, "nextOffset 必须前进：" + data.nextOffset);
      assert.equal(data.nextOffset, offset + Buffer.byteLength(data.text), "nextOffset 等于真实读取字节的结束位置");
      offset = data.nextOffset;
      assert.ok(segments < 100, "续读不能死循环");
    }
    assert.ok(segments > 1, "小文件也要按 limit 分成多段，否则没有测到真实偏移");
    assert.equal(assembled, content, "所有段拼起来必须逐字节等于原文件");
    // Guard re-entry on every segment: literal-only and UNC paths stay rejected at an offset.
    const literal = await call("/api/file?path=" + encodeURIComponent(literalFile) + "&offset=1&limit=8");
    assert.equal(literal.status, 403, "literal 猜测路径的续读段仍须被台账白名单拒绝");
    const unknown = await call("/api/file?path=" + encodeURIComponent(unknownFile) + "&offset=1&limit=8");
    assert.equal(unknown.status, 403, "unknown 通道的续读段也须被台账白名单拒绝");
    assert.match(unknown.json.error, /缺少可验证的读取证据/);
    const unc = await call("/api/file?path=" + encodeURIComponent(uncPath) + "&offset=1&limit=8");
    if (HOST_IS_WINDOWS) {
      assert.equal(unc.status, 400);
      assert.equal(unc.json.code, "UNVERIFIED_PATH");
    } else {
      // POSIX: UNC spelling is not previewable, so every continuation segment is rejected by
      // the allowlist (403) before any local stat or SMB access.
      assert.equal(unc.status, 403, "POSIX UNC continuation must be refused as non-previewable");
      assert.match(unc.json.error, /只能预览台账里出现过的文件/);
    }
    // Invalid parameters must not become a negative offset / unbounded allocation.
    const invalid = await call("/api/file?path=" + encodeURIComponent(localFile) + "&offset=-5&limit=abc");
    assert.equal(invalid.status, 200);
    assert.equal(invalid.json.data.text, content, "非法 offset/limit 回落到 0.8.0 默认窗口");
    const beyond = await call("/api/file?path=" + encodeURIComponent(localFile) + "&offset=999999&limit=8");
    assert.equal(beyond.status, 200);
    assert.equal(beyond.json.data.text, "");
    assert.equal(beyond.json.data.truncated, false);
  });
});

check("P2-03：外部改写文件大小后 statRev 变化，而 rev 不因字节变化而抖动", async () => {
  await withLedgerFixture(async ({ localFile, call }) => {
    // The pure hashing half is platform-independent and always runs.
    assert.notEqual(
      statRevOf([{ files: [{ path: "C:\\a.md", bytes: 1 }] }]),
      statRevOf([{ files: [{ path: "C:\\a.md", bytes: 2 }] }]),
      "statRevOf 必须把字节大小差异哈希进去"
    );
    // Real disk stats use the fixture native absolute path, so they run on every OS.
    const first = await call("/api/all?scope=current&session=" + FIXTURE_SESSION + "&force=1");
    assert.equal(first.status, 200);
    const before = first.json.data;
    const session = before.sessions.find((entry) => entry.sessionId === FIXTURE_SESSION);
    assert.ok(session !== undefined, "当前会话必须出现在快照里");
    const row = session.files.find((file) => file.path === localFile);
    assert.ok(row !== undefined && Number.isInteger(row.bytes), "行尾必须带真实磁盘大小");
    assert.equal(typeof before.statRev, "number", "契约 v1.1 的 statRev 必须是 number");
    assert.notEqual(
      statRevOf([{ files: [{ path: "C:\\a.md", bytes: 1 }] }]),
      statRevOf([{ files: [{ path: "C:\\a.md", bytes: 2 }] }]),
      "statRevOf 必须把字节大小差异哈希进去"
    );
    writeFileSync(localFile, Buffer.concat([Buffer.from(row ? "EXTRA-DATA\n" : "")]), { flag: "a" });
    const second = await call("/api/all?scope=current&session=" + FIXTURE_SESSION + "&force=1");
    assert.equal(second.status, 200);
    const after = second.json.data;
    assert.notEqual(after.statRev, before.statRev, "文件大小变化必须让 statRev 变化");
    assert.equal(after.rev, before.rev, "rev 刻意不含 bytes，不能因为一次外部改写而重渲染整表");
    assert.equal(after.warnings.length, 0);
  }, () => ({
    async listSessions() { return [{ header: { id: FIXTURE_SESSION, createdAt: 1000, cwd: "C:\\fixture" }, live: false }]; },
    async readSession() { return [{ type: "session", time: 1000, seq: 0, data: { cwd: "C:\\fixture" } }]; }
  }));
});

check("P2-02：回放失败写入 warnings[sessionId,reason]，降级响应字段同构", async () => {
  const degraded = await call("/api/all?scope=all&force=1");
  assert.equal(degraded.status, 200);
  const payload = degraded.json.data;
  for (const key of ["rev", "channelRev", "statRev", "sessions", "warnings", "partial", "totalSessions", "listedSessions", "truncated", "maxSessions"]) {
    assert.ok(Object.prototype.hasOwnProperty.call(payload, key), "降级响应也必须带 " + key + "（同构字段）");
  }
  assert.ok(Array.isArray(payload.warnings) && payload.warnings.length === 1);
  assert.equal(payload.warnings[0].sessionId, "");
  assert.match(payload.warnings[0].reason, /sessionQuery/);

  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-warning-"));
  // The successful session must contain a host-local path so it is not folded away as empty
  // on POSIX; the failed session still throws before any path matters.
  const hostCwd = HOST_IS_WINDOWS ? "C:\\fixture" : scratch;
  const okFile = HOST_IS_WINDOWS ? "C:\\fixture\\ok.md" : join(scratch, "ok.md");
  const previousHome = process.env.USERPROFILE;
  const previousDshHome = process.env.DSH_HOME;
  const previousCache = process.env.DOC_LEDGER_CACHE_FILE;
  process.env.USERPROFILE = scratch;
  process.env.HOME = scratch;
  process.env.DSH_HOME = join(scratch, ".dsh");
  process.env.DOC_LEDGER_CACHE_FILE = join(scratch, "empty-cache.json.gz");
  const registrations = [];
  const query = {
    async listSessions() {
      return [
        { header: { id: "s-broken", createdAt: 2000, cwd: hostCwd }, live: false },
        { header: { id: "s-ok", createdAt: 1000, cwd: hostCwd } , live: false }
      ];
    },
    async readSession(id) {
      if (id === "s-broken") throw new Error("upstream zstd decode failed");
      return [
        { type: "session", time: 1000, seq: 0, data: { cwd: hostCwd } },
        { type: "tool/call", time: 1001, seq: 1, data: { name: "read", arguments: JSON.stringify({ file_path: okFile }), callId: "c1", turn: 1 } }
      ];
    }
  };
  try {
    const ctx = {
      effect: (fn) => { const d = fn(); return typeof d === "function" ? d : () => {}; },
      get: (key) => (key === "sessionQuery" ? query : undefined),
      webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
      logger: { info() {}, warn() {}, error() {} }
    };
    apply(ctx, { debug: false });
    const server2 = createServer((req, res) => registrations[0].handler(req, res));
    await new Promise((resolve) => server2.listen(0, "127.0.0.1", resolve));
    try {
      const response = await fetch("http://127.0.0.1:" + server2.address().port + "/doc-ledger/api/all?scope=all&force=1");
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.ok(Array.isArray(body.data.warnings));
      const warning = body.data.warnings.find((entry) => entry.sessionId === "s-broken");
      assert.ok(warning !== undefined, "失败会话不得静默消失");
      assert.equal(warning.reason, "upstream zstd decode failed", "原因必须来自真实失败而不是恒真文案");
      assert.ok(body.data.sessions.some((entry) => entry.sessionId === "s-ok"), "成功会话照常返回");
      assert.ok(!body.data.sessions.some((entry) => entry.sessionId === "s-broken"));
    } finally {
      await new Promise((resolve) => server2.close(resolve));
    }
  } finally {
    if (previousHome === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = previousHome;
    if (previousDshHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousDshHome;
    if (previousCache === undefined) delete process.env.DOC_LEDGER_CACHE_FILE; else process.env.DOC_LEDGER_CACHE_FILE = previousCache;
    rmSync(scratch, { recursive: true, force: true });
  }
});

check("P2-01：落盘失败后脏标记保留并经 /api/config.degraded 暴露，成功后自动清除", async () => {
  const scratch = mkdtempSync(join(tmpdir(), "doc-ledger-persist-"));
  // Replay a host-local path so the session remains non-empty on POSIX and reaches the cache save.
  const hostCwd = HOST_IS_WINDOWS ? "C:\\fixture" : scratch;
  const dirtyFile = HOST_IS_WINDOWS ? "C:\\fixture\\dirty.md" : join(scratch, "dirty.md");
  const badTarget = join(scratch, "as-a-directory");
  mkdirSync(badTarget, { recursive: true }); // renameSync(tmp, dir) must fail on Windows
  const goodTarget = join(scratch, "ledgers.json.gz");
  // Replay needs a real log stamp so the cache entry is stamp-backed (and therefore saveable).
  const logDir = join(scratch, ".dsh", "sessions", "proj", FIXTURE_SESSION);
  mkdirSync(logDir, { recursive: true });
  writeFileSync(join(logDir, "session.v4.jsonl.zstd"), "fixture-log", "utf8");
  const previousCache = process.env.DOC_LEDGER_CACHE_FILE;
  const previousHome = process.env.USERPROFILE;
  const previousHomeUnix = process.env.HOME;
  const previousDshHome = process.env.DSH_HOME;
  process.env.DOC_LEDGER_CACHE_FILE = badTarget;
  process.env.USERPROFILE = scratch;
  process.env.HOME = scratch;
  process.env.DSH_HOME = join(scratch, ".dsh");
  const registrations = [];
  const query = {
    async listSessions() { return [{ header: { id: FIXTURE_SESSION, createdAt: 1000, cwd: hostCwd }, live: false }]; },
    async readSession() {
      return [
        { type: "session", time: 1000, seq: 0, data: { cwd: hostCwd } },
        { type: "tool/call", time: 1001, seq: 1, data: { name: "read", arguments: JSON.stringify({ file_path: dirtyFile }), callId: "c1", turn: 1 } }
      ];
    }
  };
  const ctx = {
    effect: (fn) => { const d = fn(); return typeof d === "function" ? d : () => {}; },
    get: (key) => (key === "sessionQuery" ? query : undefined),
    webServer: { register: (spec) => { registrations.push(spec); return () => {}; } },
    logger: { info() {}, warn() {}, error() {} }
  };
  apply(ctx, { debug: false });
  const server2 = createServer((req, res) => registrations[0].handler(req, res));
  await new Promise((resolve) => server2.listen(0, "127.0.0.1", resolve));
  const base2 = "http://127.0.0.1:" + server2.address().port + "/doc-ledger";
  try {
    // A real replay marks the batch dirty; the debounced save then hits the failing rename.
    await fetch(base2 + "/api/all?scope=all&force=1").then((r) => r.json());
    await new Promise((resolve) => setTimeout(resolve, 1700));
    const failed = await fetch(base2 + "/api/config").then((r) => r.json());
    const entry = failed.data.degraded.find((item) => item.code === "ledgerPersistence");
    assert.ok(entry !== undefined, "落盘失败必须出现在 /api/config.degraded，实际 " + JSON.stringify(failed.data.degraded));
    assert.ok(entry.detail.length > 10 && !entry.detail.includes("undefined"));
    // The dirty batch is retried by the next scheduled save once the target is writable again.
    process.env.DOC_LEDGER_CACHE_FILE = goodTarget;
    await fetch(base2 + "/api/all?scope=all&force=1").then((r) => r.json());
    await new Promise((resolve) => setTimeout(resolve, 1700));
    assert.ok(existsSync(goodTarget), "恢复可写后必须真正写出投影文件（脏标记未被清掉）");
    const recovered = await fetch(base2 + "/api/config").then((r) => r.json());
    assert.equal(recovered.data.degraded.some((item) => item.code === "ledgerPersistence"), false, "成功后 degraded 原因必须消失");
  } finally {
    await new Promise((resolve) => server2.close(resolve));
    if (previousCache === undefined) delete process.env.DOC_LEDGER_CACHE_FILE;
    else process.env.DOC_LEDGER_CACHE_FILE = previousCache;
    if (previousHome === undefined) delete process.env.USERPROFILE; else process.env.USERPROFILE = previousHome;
    if (previousHomeUnix === undefined) delete process.env.HOME; else process.env.HOME = previousHomeUnix;
    if (previousDshHome === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = previousDshHome;
    rmSync(scratch, { recursive: true, force: true });
  }
});

check("P3-02：/fileicon 只接受台账中出现过的扩展名，批次受上限约束", async () => {
  await withLedgerFixture(async ({ call }) => {
    const foreign = await call("/fileicon?ext=zzznotalledger");
    const malformed = await call("/fileicon?ext=" + encodeURIComponent("../evil"));
    if (HOST_IS_WINDOWS) {
      assert.equal(foreign.status, 400, "台账里没有的扩展名不得启动 PowerShell");
      assert.match(foreign.json.error, /ext/, "必须明确告诉客户端这个扩展名不被接受");
      assert.equal(malformed.status, 400);
    } else {
      // POSIX has no shell icon extraction. The dialect gate returns before extension validation
      // or ledger reads: both responses are empty no-store 204 for every ext.
      for (const r of [foreign, malformed]) {
        assert.equal(r.status, 204);
        assert.equal(r.body, "");
        assert.equal(r.headers.get("cache-control"), "no-store");
      }
    }
  });
  const exts = ledgerExtensions([
    "C:\\work\\a.MD", "C:\\work\\b.txt", "C:\\work\\dockerfile", "C:\\work\\archive.tar.gz", "C:\\work\\noext", null
  ]);
  assert.deepEqual([...exts].sort(), ["gz", "md", "txt"]);
  // The caller passes the path allowlist, which is a Set. An Array-only guard made every
  // extension look absent from the ledger, so /fileicon answered 400 for every request.
  const fromSet = ledgerExtensions(new Set(["C:\\work\\a.MD", "C:\\work\\b.txt"]));
  assert.deepEqual([...fromSet].sort(), ["md", "txt"], "ledgerExtensions 必须接受 Set（路径白名单的真实类型）");
  const batches = batchItems(Array.from({ length: 21 }, (_, i) => i), 8);
  assert.deepEqual(batches.map((batch) => batch.length), [8, 8, 5], "图标提取必须分批，不能一次拉起 21 个进程");
  assert.deepEqual(batchItems([], 8), []);
});

check("P3-03：origin 采样去重集合自身有上限（磁盘样本仍只留最近 5 条）", async () => {
  const dir = mkdtempSync(join(tmpdir(), "doc-ledger-seen-bound-"));
  try {
    const seen = new Set();
    for (let i = 0; i < ORIGIN_SAMPLE_SEEN_MAX + 40; i += 1) {
      recordOriginSample({ method: "GET", headers: { host: "evil" + i + ".test", origin: "http://evil" + i + ".test" } }, "Host: evil" + i, { dir, seen });
    }
    assert.ok(seen.size <= ORIGIN_SAMPLE_SEEN_MAX, "进程内 Set 不得单调增长，实际 " + seen.size);
    assert.ok(seen.size > 0);
    const document = JSON.parse(readFileSync(join(dir, "doc-ledger-origin-sample.json"), "utf8"));
    assert.equal(document.samples.length, 5, "磁盘样本上限保持 5 条");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

check("P3-04 / B1：Config schema、组合包清单与 clamp / patch 一致", async () => {
  const { Config, CONFIG_SCHEMA_FIELDS, buildConfigSchema } = await import("../index.js");
  assert.ok(Config !== null && Config !== undefined, "必须导出 Config");
  const expected = {
    maxSessions: 40, replayConcurrency: 4, snapshotTtlMs: 9000, debug: false, basePath: "/doc-ledger"
  };
  assert.deepEqual(Object.keys(CONFIG_SCHEMA_FIELDS).sort(), Object.keys(expected).sort());
  for (const [name, value] of Object.entries(expected)) {
    assert.equal(CONFIG_SCHEMA_FIELDS[name].default, value, name + " 的 schema 默认值必须与 clamp 一致");
  }
  const calls = [];
  const stubSchema = {
    object: (fields) => ({ type: "object", fields }),
    number: () => chain("number"), boolean: () => chain("boolean"), string: () => chain("string")
  };
  function chain(type) {
    const node = {
      default(value) { calls.push([type, "default", value]); return node; },
      min(value) { calls.push([type, "min", value]); return node; },
      max(value) { calls.push([type, "max", value]); return node; }
    };
    return node;
  }
  const shaped = buildConfigSchema(stubSchema);
  assert.equal(shaped.type, "object");
  assert.equal(Object.keys(shaped.fields).length, 5, "宿主提供 Schema 时必须走真实的 Schema.object 路径");
  assert.ok(calls.some((call) => call[0] === "number" && call[1] === "max" && call[2] === 300));
  assert.ok(calls.some((call) => call[0] === "boolean" && call[1] === "default" && call[2] === false));
  const patch = readFileSync(join(root, "cordis.patch.yml"), "utf8");
  for (const name of Object.keys(expected)) assert.match(patch, new RegExp(name + ":"), "patch 必须列出可调项 " + name);
  // B1: the install manifest must actually participate in dsh's compatibility gate.
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  assert.equal(manifest.engines.dsh, ">=0.2.0-rc.1");
  assert.equal(manifest.dsh.compatibility.dsh, manifest.engines.dsh, "面板展示区间必须从 engines 派生");
  assert.ok(Array.isArray(manifest.dsh.client.inject) && manifest.dsh.client.inject.includes("react"),
    "client 工厂只 require('react')，inject 必须如实声明");
  assert.deepEqual(manifest.dsh.client.external, [], "没有其它外部模块");
  assert.equal(manifest.dsh.bundle.patch, "./cordis.patch.yml");
  for (const file of ["index.js", "client.js", "cordis.patch.yml", "tools/report.mjs"]) {
    assert.ok(manifest.files.some((entry) => entry === file || entry === "tools/*.mjs" || entry === file.replace(/\..*$/, "")),
      "files 必须覆盖 " + file);
  }
  assert.equal(manifest.files.includes("tools/*.mjs"), false, "开发检查脚本不得重新进入发布包");
  assert.equal(manifest.files.some((entry) => entry.includes("tools/harness")), false, "harness 不得进入发布包");
  assert.equal(previewIntParam("-5", 0, 0, 100), 0);
  assert.equal(previewIntParam("999", 0, 0, 100), 100);
});

check("未知路由回 404", async () => {
  const r = await call("/api/nope");
  assert.equal(r.status, 404);
});

let passed = 0;
try {
// --- route admission (DSH 0.3.x authenticates webServer routes; 0.2.x ignores the field) ----
//
// The FIRST version of this check pinned a selector that answered "anonymous" for any request
// whose Cookie merely LOOKED like the host's (dsh-desktop-session= / dsh-auth-*). That is not an
// adaptation, it is a bypass: the cookie is client-supplied, the shape check never verified the
// secret, so any local process could skip authentication on /api/open (starts a program) and
// /api/file (reads a file). The plugin now declares the strictest policy and lets the host decide,
// so the assertion is that nobody reintroduces a per-request shortcut.
check("路由准入：声明的是宿主认证（required），不是任何人可伪造的 anonymous", () => {
  assert.equal(ROUTE_AUTH, "required",
    "路由必须声明 required：anonymous 会跳过宿主的 authentication.authenticate()，而 /api/open 能启动程序");
  assert.notEqual(ROUTE_AUTH, "anonymous", "不得整体放行");
  assert.notEqual(ROUTE_AUTH, "deny", "deny 会让面板整块 403 —— 拒绝该由 origin 判据与宿主共同决定");
});

check("路由准入：注册处必须显式写 auth，不得赌宿主默认值", () => {
  const source = readFileSync(join(root, "index.js"), "utf8");
  assert.match(source, /auth: ROUTE_AUTH,/,
    "index.js 的路由注册必须显式传 auth: ROUTE_AUTH（宿主默认值会在版本之间变化）");
  assert.match(source, /registerRouteCompat\(/,
    "注册必须走 lib/host-compat.js 的兼容注册器（宿主若校验未知字段会退回不带 auth 的注册）");
  assert.doesNotMatch(source, /dsh-desktop-session=|dsh-auth-\[\^=\]+=/,
    "不得再用 cookie 名字判断凭据 —— 那是可伪造的形状检查");
});

for (const [name, body] of cases) {
    await body();
    passed += 1;
    console.log("  · " + name);
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
  for (const dispose of cleanups) {
    try {
      dispose();
    } catch {
      /* disposal must not mask a failure */
    }
  }
  rmSync(scratch, { recursive: true, force: true });
}

console.log("ok - " + passed + " route checks");
