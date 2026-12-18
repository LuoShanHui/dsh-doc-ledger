#!/usr/bin/env node
/**
 * Compatibility gate: the declared DSH range must cover every release the plugin claims to
 * support, and the two places that declare it must agree.
 *
 * WHY THIS EXISTS:
 *   The DSH 0.3.0 upgrade refused this plugin with "incompatible-version" because engines.dsh
 *   was ">=0.2.0-rc.1 <0.3.0-0" — an upper bound that excluded the new runtime. Nothing in
 *   the 366-assertion suite would have caught it: the range is a STRING in package.json and
 *   no check read it.
 *
 *   Worse, the same range was written in TWO places (engines.dsh and dsh.compatibility.dsh).
 *   Two copies of one fact is the failure mode this repo keeps hitting (team/LEARNINGS.md),
 *   so this gate also asserts that they agree.
 *
 * SEMVER JUDGEMENT: the range here is a plain `>=` lower bound, so the gate carries a tiny
 * comparator of its own (no dependencies: the repo is dependency-free and CI installs nothing).
 * When the host semver IS resolvable (a machine with DSH installed, or a dev checkout), the
 * gate ALSO evaluates with the host copy and fails if the two ever disagree — so the local
 * comparator cannot silently drift from how the runtime judges `engines.dsh`. In CI the host
 * copy is absent and the local comparator alone decides.
 */

import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync, openSync, readSync, closeSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { compatibilitySummary, hostSessions, probeHostCompatibility, registerRouteCompat } from "../lib/host-compat.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

/** Parse `major.minor.patch[-pre][+build]`; throw on anything else (a typo must not pass). */
function parseVersion(text) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(text).trim());
  if (!m) throw new Error("compat-check: 无法解析版本号 " + text);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ? m[4].split(".") : [] };
}

/** SemVer precedence for pre-release identifiers (numeric < alphanumeric, shorter < longer). */
function comparePre(a, b) {
  if (a.length === 0 && b.length === 0) return 0;
  if (a.length === 0) return 1;
  if (b.length === 0) return -1;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (i >= a.length) return -1;
    if (i >= b.length) return 1;
    const x = a[i];
    const y = b[i];
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d < 0 ? -1 : 1;
    } else if (xn !== yn) {
      return xn ? -1 : 1;
    } else if (x !== y) {
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

/** Compare two versions by SemVer precedence. */
function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  return comparePre(a.pre, b.pre);
}

/** `>=` / `<=` / `>` / `<` / `=` comparators, whitespace-ANDed, `||`-ORed. */
function satisfiesRange(version, range) {
  const alternatives = String(range).split("||").map((part) => part.trim()).filter(Boolean);
  if (alternatives.length === 0) throw new Error("compat-check: 空范围 " + range);
  return alternatives.some((part) => part.split(/\s+/).filter(Boolean).every((token) => {
    const m = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(token);
    if (!m) throw new Error("compat-check: 无法解析范围 token " + token);
    const verdict = compareVersions(version, m[2]);
    switch (m[1] ?? "=") {
      case ">=": return verdict >= 0;
      case ">": return verdict > 0;
      case "<=": return verdict <= 0;
      case "<": return verdict < 0;
      default: return verdict === 0;
    }
  }));
}

/**
 * Locate the semver implementation the host itself uses, if this machine has one.
 * Returns null when absent (a CI checkout) — the gate then relies on `satisfiesRange` alone.
 */
function loadHostSemver() {
  const require = createRequire(import.meta.url);
  try {
    return require("semver");
  } catch {
    /* fall through to the installation copy */
  }
  const candidates = [];
  // A profile's own node_modules carries a readable copy (the packaged app.asar copy needs the
  // host's ASAR reader, which plain node does not have).
  const home = process.env.DSH_HOME ?? join(process.env.USERPROFILE ?? "", ".dsh");
  candidates.push(join(home, "profiles", "desktop", "node_modules", "semver"));
  const installDir = process.env.DSH_INSTALL_DIR;
  if (typeof installDir === "string" && installDir !== "") {
    candidates.push(join(dirname(dirname(dirname(dirname(installDir)))), "node_modules", "semver"));
  }
  candidates.push(
    join(process.env.LOCALAPPDATA ?? "", "Programs", "DeepSeek Harness", "resources", "app.asar", "dsh", "node_modules", "semver")
  );
  for (const dir of candidates) {
    const file = join(dir, "index.js");
    if (!existsSync(file)) continue;
    try {
      return require(file);
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

const hostSemver = loadHostSemver();
const semver = {
  satisfies(version, range, options) {
    const local = satisfiesRange(version, range);
    if (hostSemver !== null) {
      const host = hostSemver.satisfies(version, range, options);
      if (host !== local) {
        const msg = "compat-check: 本地 semver 判定与宿主 semver 不一致 —— " + version + " vs " + range;
        throw new Error(msg + " (host=" + host + ", local=" + local + ")");
      }
    }
    return local;
  }
};

/**
 * Read one UTF-8 file out of an Electron ASAR archive. The packaged Desktop install keeps DSH
 * inside app.asar, which plain node cannot traverse; the header is a small pickle at the front
 * (4-byte sizes, then a JSON directory, then file bytes at 8 + headerSize + offset).
 */
function readAsarFile(archivePath, relativePath) {
  const fd = openSync(archivePath, "r");
  try {
    const head = Buffer.alloc(16);
    readSync(fd, head, 0, 16, 0);
    const headerSize = head.readUInt32LE(4);
    const jsonLength = head.readUInt32LE(12);
    const headerBuf = Buffer.alloc(jsonLength);
    readSync(fd, headerBuf, 0, jsonLength, 16);
    const header = JSON.parse(headerBuf.toString("utf8"));
    let node = header;
    for (const part of relativePath.split("/")) {
      if (part === "") continue;
      node = node.files?.[part];
      if (node === undefined) return null;
    }
    if (node.offset === undefined || node.size === undefined) return null;
    const data = Buffer.alloc(node.size);
    readSync(fd, data, 0, node.size, 8 + headerSize + Number(node.offset));
    return data.toString("utf8");
  } finally {
    closeSync(fd);
  }
}

/**
 * The DSH version installed on this machine, when it can be read. A CI checkout has no
 * installation (null); a packaged Desktop install lives in app.asar; a plain checkout has a
 * package.json. This is what lets a local DSH upgrade turn the gate red until the verified list,
 * VERIFIED_AGAINST and the docs are updated together.
 */
function loadInstalledRuntimeVersion() {
  const installDir = process.env.DSH_INSTALL_DIR;
  if (typeof installDir !== "string" || installDir === "") return null;
  const normalized = installDir.replace(/\\/g, "/");
  try {
    const asarAt = normalized.toLowerCase().indexOf(".asar/");
    if (asarAt < 0) {
      return JSON.parse(readFileSync(join(installDir, "package.json"), "utf8")).version ?? null;
    }
    const raw = readAsarFile(normalized.slice(0, asarAt + 5), normalized.slice(asarAt + 6) + "/package.json");
    return raw === null ? null : JSON.parse(raw).version ?? null;
  } catch {
    return null;
  }
}
const installedRuntime = loadInstalledRuntimeVersion();

const cases = [];
function check(name, body) { cases.push([name, body]); }

/**
 * The releases this plugin must keep working on.
 *
 * The floor is the original supported range's lower bound; the ceiling is the newest runtime
 * this plugin has been verified against. A release outside this list is not claimed, so the
 * range is free to exclude it.
 */
const MUST_SUPPORT = Object.freeze(["0.2.0-rc.1", "0.2.2-rc.5", "0.2.3-alpha.4", "0.3.0-rc.1", "0.3.0-rc.2", "0.3.0-rc.3"]);

/** The runtime this working copy was verified against. */
const VERIFIED_AGAINST = "0.3.0-rc.3";

check("engines.dsh 存在且是字符串", () => {
  const range = pkg.engines?.dsh;
  assert.equal(typeof range, "string", "engines.dsh 必须是字符串（缺失会让 DSH 改用 peerDependencies 判定）");
  assert.ok(range.trim() !== "", "engines.dsh 不得为空（空范围会拒绝所有版本）");
  return range;
});

check("engines.dsh 覆盖所有必须支持的版本", () => {
  const range = pkg.engines.dsh;
  const rejected = MUST_SUPPORT.filter((v) => !semver.satisfies(v, range, { includePrerelease: true }));
  assert.deepEqual(rejected, [], "这些版本本应继续可用，但被 engines.dsh 拒绝了：" + rejected.join(", "));
  // On a machine with DSH installed, the running version must be claimed here AND be the one
  // VERIFIED_AGAINST names. A DSH upgrade therefore turns the first local test run red until the
  // verified list, VERIFIED_AGAINST and the docs move together. CI has no installation and skips.
  if (installedRuntime !== null) {
    assert.ok(MUST_SUPPORT.includes(installedRuntime),
      "本机运行中的 DSH 是 " + installedRuntime + "，但 MUST_SUPPORT 还没收录它 —— 升级后先把它加入已验证列表");
    assert.equal(VERIFIED_AGAINST, installedRuntime,
      "VERIFIED_AGAINST=" + VERIFIED_AGAINST + " 与本机运行中的 DSH " + installedRuntime + " 不一致 —— 升级后请实测并同步 VERIFIED_AGAINST 与 README/docs");
  }
  return MUST_SUPPORT.length + (installedRuntime === null ? "" : " (installed " + installedRuntime + ")");
});

check("engines.dsh 不封顶：任意未来版本都不会被宿主整包拒绝", () => {
  const range = pkg.engines.dsh;
  assert.ok(MUST_SUPPORT.includes(VERIFIED_AGAINST), "VERIFIED_AGAINST 必须同时出现在 MUST_SUPPORT 中");
  assert.equal(semver.satisfies(VERIFIED_AGAINST, range, { includePrerelease: true }), true,
    "已验证的运行时 " + VERIFIED_AGAINST + " 不在 engines.dsh 范围内 —— DSH 会拒绝加载本插件");
  // The 0.3.0 upgrade proved the ceiling protects nothing: it did not detect the API change, it
  // only removed the plugin before a single line ran. The version string is a PROXY for "does the
  // call I make still answer", and it is wrong in both directions, so the ceiling is gone and
  // lib/host-compat.js answers the real question at runtime.
  for (const future of ["0.3.0", "0.4.0-rc.1", "1.0.0", "2.7.3"]) {
    assert.equal(semver.satisfies(future, range, { includePrerelease: true }), true,
      "engines.dsh 不得拒绝未来版本 " + future + " —— 封顶会在升级当天让插件整包消失，而真正的兼容性由运行时探测报告");
  }
  return "open-ended";
});

check("两处版本声明一致（engines.dsh 与 dsh.compatibility.dsh）", () => {
  const declared = pkg.dsh?.compatibility?.dsh;
  assert.equal(typeof declared, "string", "dsh.compatibility.dsh 必须是字符串");
  assert.equal(declared, pkg.engines.dsh,
    "两处版本声明必须一致（同一事实两份拷贝必然分叉）：engines.dsh=" + pkg.engines.dsh + " / dsh.compatibility.dsh=" + declared);
  return declared;
});

check("活跃文档不得再声明旧范围（历史 release notes 除外）", () => {
  // The old range was written into 12 files by hand. The historical release notes describe
  // what was true then and are exempt (the same exemption docs-consistency-check applies);
  // everything else must follow the manifest.
  // Every range this repository has ever declared. A doc still quoting one of them is describing
  // a policy that no longer exists.
  const STALE = [">=0.2.0-rc.1 <0.3.0-0", ">=0.2.0-rc.1 <0.4.0-0"];
  const stale = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const name = entry.name;
      if (["node_modules", ".git", "team", "deliverables", ".workbuddy"].includes(name)) continue;
      const next = rel === "" ? name : rel + "/" + name;
      if (entry.isDirectory()) { walk(dir + "/" + name, next); continue; }
      if (!/\.(js|mjs|md|json|yml|yaml)$/.test(name)) continue;
      // Historical release notes and the changelog describe what was true at their version.
      if (/^docs\/release-v/.test(next) || next === "CHANGELOG.md") continue;
      if (next === "tools/compat-check.mjs") continue;
      let text = "";
      try { text = readFileSync(join(root, next), "utf8"); } catch { return; }
      // A fenced code block quoting the old range is a DESCRIPTION of the problem, not a
      // declaration — the compatibility document must be able to show what went wrong.
      // Only prose (outside fences) counts as a declaration.
      const prose = text.replace(/\`\`\`[\s\S]*?\`\`\`/g, "");
      if (STALE.some((range) => prose.includes(range))) stale.push(next);
    }
  };
  walk("", "");
  assert.deepEqual(stale, [], "这些活跃文件仍声明旧范围（应跟随机动）：" + stale.join(", "));
  // The "verified up to" claim is one fact with three current-state copies. This gate owns the
  // value; the READMEs and the compatibility document must state the same release, so a DSH
  // upgrade cannot move VERIFIED_AGAINST while the docs keep claiming an older runtime.
  for (const rel of ["README.md", "README.zh.md", "docs/compatibility-0.3.0.md"]) {
    assert.ok(readFileSync(join(root, rel), "utf8").includes(VERIFIED_AGAINST),
      rel + " 必须写明已验证的运行时 " + VERIFIED_AGAINST + "（与 VERIFIED_AGAINST 同源）");
  }
  return true;
});
check("运行时探测：缺接口时报 incompatible 并给出可读信息，宿主拒绝 auth 时自动退回", () => {
  // The version string is gone as a gate, so THIS is what replaces it. The probe is exercised
  // against fake contexts that model a healthy host, a 0.2.x-style host without an admission
  // layer, and a host missing a required call — the three shapes an upgrade can produce.
  const healthy = {
    effect: () => () => {},
    get: (key) => ({
      webServer: { register() { return () => {}; }, authorize() {} },
      sessionQuery: { listSessions() {}, readSession() {}, readTitleSnapshots() {} },
      connection: { authentication: {} }
    })[key],
  };
  const ok = probeHostCompatibility(healthy);
  assert.equal(ok.verdict, "ok", "健康宿主必须是 ok");
  assert.deepEqual(ok.problems, [], "健康宿主不得报问题");
  assert.equal(ok.admission.hostUnderstandsAuth, true, "带 authorize() 的宿主必须被识别为懂 auth");

  const legacy = {
    effect: () => () => {},
    get: (key) => ({ webServer: { register() { return () => {}; } }, sessionQuery: { listSessions() {}, readSession() {}, readTitleSnapshots() {} } })[key],
  };
  const old = probeHostCompatibility(legacy);
  assert.equal(old.verdict, "ok", "0.2.x 形态的宿主仍然可用，不得因缺乏 auth 层报错");
  assert.equal(old.admission.hostUnderstandsAuth, false, "没有 authorize() 的宿主必须被识别为不懂 auth");

  const broken = { effect: () => () => {}, get: (key) => ({ sessionQuery: { listSessions() {}, readSession() {}, readTitleSnapshots() {} } })[key] };
  const verdict = probeHostCompatibility(broken);
  assert.equal(verdict.verdict, "incompatible", "缺 webServer.register 必须是 incompatible（面板整块不可用）");
  assert.ok(verdict.problems.some((problem) => problem.code === "host.webServer.register" && problem.fatal === true),
    "问题必须精确到缺失的那一个宿主接口，而不是一句「不兼容」");
  assert.match(compatibilitySummary(verdict), /缺少本插件必需的宿主接口/, "摘要必须说人话并指出后果");

  // A host that VALIDATES the route descriptor instead of ignoring unknown keys: the retry must
  // land the route anyway, otherwise an optional field would remove the plugin — the exact
  // failure mode this whole change is about.
  const rejected = [];
  const strictHost = {
    effect: () => () => {},
    get: (key) => (key !== "webServer" ? undefined : {
      register(route) {
        if (Object.hasOwn(route, "auth")) throw new Error("webserver: unknown route field auth");
        rejected.push(route);
        return () => {};
      }
    }),
  };
  let adapted = "";
  registerRouteCompat(strictHost, { kind: "prefix", path: "/x", auth: "required", handler: () => {} }, (info) => { adapted = info.reason; });
  assert.equal(rejected.length, 1, "宿主拒绝 auth 字段时必须退回不带 auth 的注册，而不是让插件启动失败");
  assert.equal(Object.hasOwn(rejected[0], "auth"), false, "退回后的路由不得再带 auth");
  assert.match(adapted, /unknown route field/, "退回动作必须把宿主的原始原因带回日志");

  // The adapters are the ONLY place the rest of the plugin touches those services. If index.js
  // reaches `ctx.get("sessionQuery")` again, a new host call would be added without passing the
  // declared list — the exact drift this module exists to stop.
  const source = readFileSync(join(root, "index.js"), "utf8");
  assert.equal(/ctx\.get\("sessionQuery"\)/.test(source), false,
    "index.js 不得直接 ctx.get(\"sessionQuery\") —— 必须走 lib/host-compat.js 的 hostSessions()");
  assert.equal(/ctx\.get\("webServer"\)/.test(source), false,
    "index.js 不得直接 ctx.get(\"webServer\") —— 必须走 lib/host-compat.js 的 hostWebServer()");

  // And the adapters must report the same truth the probe reports, or the banner would disagree
  // with what actually happens when a call is made.
  const partial = { effect: () => () => {}, get: (key) => (key === "sessionQuery" ? { listSessions() {} } : undefined) };
  const partialReport = probeHostCompatibility(partial);
  assert.equal(partialReport.surfaces["sessionQuery.listSessions"], true, "有 listSessions 就必须报告 true");
  assert.equal(partialReport.surfaces["sessionQuery.readSession"], false, "缺 readSession 必须报告 false");
  assert.equal(partialReport.verdict, "incompatible", "缺 fatal 的 readSession 必须判 incompatible");
  assert.throws(() => hostSessions(partial).readSession("x"), /sessionQuery\.readSession/,
    "调用缺失接口必须抛出可读错误，而不是静默返回空结果");
  assert.deepEqual(hostSessions(partial).listSessions(), undefined, "在位的接口照常可调用");

  // The CLIENT half of the same rule: optional host client services are declared once in
  // src/client/50-host.js, and the degraded banner renders from that declaration instead of
  // comparing its own copies of "do we have this service". Three copies of that question is how
  // a new optional service ends up with a probe but no banner line (or a banner with no probe).
  const hostFragment = readFileSync(join(root, "src/client/50-host.js"), "utf8");
  const applyFragment = readFileSync(join(root, "src/client/130-apply.js"), "utf8");
  const frameInner = readFileSync(join(root, "src/client/120-frame-inner.js"), "utf8");
  const locale = readFileSync(join(root, "src/client/10-locale.js"), "utf8");
  const built = readFileSync(join(root, "client.js"), "utf8");
  assert.match(hostFragment, /var CLIENT_SURFACES = \[/,
    "50-host.js 必须声明 CLIENT_SURFACES（客户端宿主能力的唯一一份清单）");
  for (const surface of ["sidebarRight", "uiWorkspace", "locale", "sidebarRightTabs", "slots"]) {
    assert.ok(hostFragment.includes('id: "' + surface + '"'),
      "CLIENT_SURFACES 必须声明 " + surface + "（新增宿主服务时同理）");
  }
  // The REQUIRED services must not be named in exports.inject again: that is exactly what left
  // the fiber pending (plugin invisible) on a host missing one of them.
  assert.match(applyFragment, /exports\.inject = \[\]/,
    "客户端不得再把必需服务写进 exports.inject —— 缺一个就整块挂载失败");
  for (const service of ["locale", "sidebarRightTabs", "slots"]) {
    assert.match(applyFragment, new RegExp('ctx\\.inject\\(\\["' + service + '"\\]'),
      service + " 必须经 ctx.inject([...]) 接线：缺了就只少这一项能力，不是不挂载");
  }
  // LIVE PROBES, not a captured snapshot: DSH activates client entries concurrently, so
  // sidebarRight/uiWorkspace can be provided AFTER apply() (measured 1–3 ms late on rc.1/rc.2,
  // 2026-12-15). A value cached at apply froze a transient absence into a permanent false
  // "host has no openResource" banner and disabled host preview until reload. Probes must read
  // hostService(...) on every use; the shortcut must not read a service its inject scope never
  // declared (Cordis throws "cannot get property ... without inject").
  assert.match(hostFragment, /hostService\(ctx \|\| hostCtx, "sidebarRight"\)/,
    "CLIENT_SURFACES 的 sidebarRight 探测必须实时读 hostService(...)，不得读 apply 时缓存");
  assert.match(hostFragment, /hostService\(ctx \|\| hostCtx, "uiWorkspace"\)/,
    "CLIENT_SURFACES 的 uiWorkspace 探测必须实时读 hostService(...)，不得读 apply 时缓存");
  assert.equal(/var hostSidebar = null/.test(hostFragment), false,
    "50-host.js 不得再缓存 hostSidebar：服务晚到会被冻成永久缺失");
  assert.equal(/var workspaceNav = null/.test(hostFragment), false,
    "50-host.js 不得再缓存 workspaceNav");
  assert.equal(/hostSidebar = hostService\(/.test(applyFragment), false,
    "130-apply.js 不得在 apply 顶层同步捕获 sidebarRight");
  assert.match(applyFragment, /ctx\.inject\(\["sidebarRight"\]/,
    "sidebarRight 的就绪必须经 ctx.inject 观察，不能在 apply 时点判成缺失");
  assert.equal(/scoped\.sidebarRight\s*\./.test(applyFragment), false,
    "快捷键 run 不得直接访问 scoped.sidebarRight：该 inject 作用域只声明了 shortcuts，Cordis 会抛 without inject");
  assert.match(applyFragment, /hostService\(hostCtx, "sidebarRight"\)/,
    "快捷键 run 必须经 hostService(hostCtx, \"sidebarRight\") 解析服务");
  assert.equal(/client-services-missing/.test(applyFragment), false,
    "apply 时点的快照不得再记成 missing：冷启动时服务只是尚未到达");
  assert.match(applyFragment, /client-services-pending:/, "apply 日志必须如实写 pending");
  // The dictionary keys the banner renders must exist in zh AND en, or a missing surface would
  // show a raw "degraded.xxx" key instead of an explanation.
  for (const key of ["degraded.openResource", "degraded.uiWorkspace"]) {
    const hits = (locale.match(new RegExp('"' + key.replace(".", "\\.") + '":', "g")) || []).length;
    assert.ok(hits >= 2, key + " 必须在 zh 与 en 两套字典里都有（当前命中 " + hits + " 次）");
    assert.ok(hostFragment.includes('t("' + key + '")'),
      key + " 必须由声明里的字面 t(\"...\") 调用点引用（i18n 门禁要求 key 有字面调用点，不得只留字符串）");
  }
  assert.match(hostFragment, /return clientHostSurface\("sidebarRight"\)/,
    "hostPreviewReady 必须读声明，不得自己再判一次 typeof");
  assert.match(hostFragment, /return clientHostSurface\("uiWorkspace"\)/,
    "canJumpToSession 必须读声明，不得自己再判一次 typeof");
  assert.match(frameInner, /clientHostMissing\(\)\.forEach/,
    "120-frame-inner 的降级横幅必须由 clientHostMissing() 驱动");
  assert.equal(/hostPreviewReady\(\) === false/.test(frameInner), false,
    "横幅不得再各自判断 hostPreviewReady() === false —— 那会绕过声明");
  assert.equal(/canJumpToSession\(\) === false/.test(frameInner), false,
    "横幅不得再各自判断 canJumpToSession() === false —— 那会绕过声明");
  assert.match(built, /var CLIENT_SURFACES = \[/,
    "client.js 里必须有同一个声明（改动后忘了 npm run build:client）");

  // BEHAVIOUR, not just source shape: evaluate the bundle the way the host loader does and call
  // apply() on a host that has NONE of the required client services. Before 2026-12-14 this was
  // impossible — `exports.inject` named them, so cordis never ran the body and the plugin simply
  // never appeared. The assertion is that it now mounts and throws nothing, while every required
  // capability waits on its own inject.
  const reactStub = new Proxy({}, {
    get: (target, key) => (key === "memo" || key === "forwardRef"
      ? (fn) => fn
      : key === "createElement" ? () => ({ type: null, props: {} }) : () => () => {})
  });
  const windowStub = {
    __ModuleLoader__: { load(def) { windowStub.__bundle = def.factory((id) => (id === "react" ? reactStub : {})); } },
    __DOC_LEDGER_DEBUG__: false,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    setTimeout, clearTimeout, fetch: undefined
  };
  const documentStub = {
    head: { appendChild() {} },
    body: { appendChild() {} },
    createElement: () => ({ setAttribute() {}, appendChild() {}, style: {} }),
    createTextNode: () => ({}),
    getElementById: () => null,
    querySelector: () => null,
    addEventListener() {}, removeEventListener() {}
  };
  new Function("window", "document", built)(windowStub, documentStub);
  const bundle = windowStub.__bundle;
  assert.ok(bundle !== undefined && typeof bundle.apply === "function",
    "client.js 必须能被宿主加载器求值并暴露 apply()");
  assert.deepEqual(bundle.inject, [],
    "客户端 inject 必须为空数组：把必需服务写回去会让缺服务的宿主整块不挂载");
  const barePending = [];
  const bareCtx = {
    effect(fn) { try { return fn() ?? (() => {}); } catch { return () => {}; } },
    get() { return undefined; },
    inject(deps, cb) { barePending.push({ deps: deps.slice(), cb }); return undefined; },
    on() { return () => {}; }
  };
  let mountError = null;
  try { bundle.apply(bareCtx); } catch (error) { mountError = error; }
  assert.equal(mountError, null,
    "缺全部必需客户端服务时 apply() 不得抛错（必须挂载并降级）：" + (mountError && mountError.message));
  const bareDeps = new Set(barePending.flatMap((entry) => entry.deps));
  for (const service of ["locale", "sidebarRightTabs", "slots"]) {
    assert.ok(bareDeps.has(service),
      "缺全部服务时 apply 必须挂起 " + service + " 的 inject（实际 " + [...bareDeps].join(",") + "）");
  }

  // DELAYED SERVICES: the real cold-boot shape. apply() runs before the core client services
  // exist; they arrive 1–3 ms later. Every capability must wire itself when they do, and the
  // optional sidebarRight must work without having been captured at apply. A cached probe left
  // hostPreviewReady() false forever and froze a false degraded banner (2026-12-15).
  const lateServices = {};
  const latePending = [];
  const lateTabs = [];
  const lateSlots = [];
  const lateShortcuts = [];
  const lateOpenTabs = [];
  let lateMountError = null;
  const lateCtx = {
    effect(fn) { try { return fn() ?? (() => {}); } catch { return () => {}; } },
    get(name) { return lateServices[name]; },
    inject(deps, cb) {
      if (deps.every((dep) => lateServices[dep] !== undefined && lateServices[dep] !== null)) return cb(lateCtx);
      latePending.push({ deps: deps.slice(), cb });
      return undefined;
    },
    on() { return () => {}; }
  };
  try { bundle.apply(lateCtx); } catch (error) { lateMountError = error; }
  assert.equal(lateMountError, null,
    "服务晚到时 apply() 不得抛错：" + (lateMountError && lateMountError.message));
  assert.ok(latePending.length >= 5,
    "服务未就绪时 apply() 必须挂起各能力（locale/slots/sidebarRightTabs/shortcuts/uiWorkspace/sidebarRight），实际 " + latePending.length);
  Object.assign(lateServices, {
    locale: {
      bind: () => (key) => key,
      register: () => () => {},
      getLocale: () => "zh",
      getSnapshot: () => ({ active: "zh" }),
      subscribe: () => () => {}
    },
    sidebarRightTabs: { register(options) { lateTabs.push(options.id); return () => {}; } },
    slots: {
      inject(name, fn) { return fn(); },
      register(options) { lateSlots.push(options.name + ":" + options.key); return () => {}; }
    },
    uiWorkspace: { openSession() {} },
    shortcuts: { register(options) { lateShortcuts.push(options); return () => {}; } },
    sidebarRight: { openResource() {}, openTab(key) { lateOpenTabs.push(key); } }
  });
  for (const name of Object.keys(lateServices)) lateCtx[name] = lateServices[name];
  let progressed = true;
  while (progressed) {
    progressed = false;
    for (let i = 0; i < latePending.length; i += 1) {
      const entry = latePending[i];
      if (!entry.deps.every((dep) => lateServices[dep] !== undefined && lateServices[dep] !== null)) continue;
      latePending.splice(i, 1);
      i -= 1;
      entry.cb(lateCtx);
      progressed = true;
    }
  }
  assert.deepEqual(latePending, [], "服务到齐后所有 inject 回调必须执行，剩余 " + latePending.map((e) => e.deps.join("+")).join(" | "));
  assert.deepEqual(lateTabs, ["dsh-doc-ledger"], "服务晚到后页签仍必须注册");
  assert.deepEqual(lateSlots.sort(), ["sidebar.right.pane.tab.title:dsh-doc-ledger", "sidebar.right.pane.tab:dsh-doc-ledger"],
    "服务晚到后插槽必须注册");
  // The shortcut closure used to read `scoped.sidebarRight.openTab` from a scope that only injected
  // `shortcuts` — Cordis throws "cannot get property without inject" when the command fires. The
  // run must resolve the late sidebarRight through hostService(hostCtx, ...) instead.
  assert.equal(lateShortcuts.length, 1, "服务晚到后快捷键命令仍必须注册");
  let shortcutError = null;
  try { lateShortcuts[0].run(); } catch (error) { shortcutError = error; }
  assert.equal(shortcutError, null, "快捷键 run 不得抛错：" + (shortcutError && shortcutError.message));
  assert.deepEqual(lateOpenTabs, ["doc-ledger"], "快捷键 run 必须把 openTab 交给晚到的 sidebarRight");
  return "3 形态 + 退回 + 客户端声明 + 服务晚到";
});

let failures = 0;
for (const [name, body] of cases) {
  try {
    const detail = body();
    console.log("  ok  " + name + (detail === undefined ? "" : " (" + detail + ")"));
  } catch (error) {
    failures += 1;
    console.log("  FAIL " + name + " — " + (error && error.message ? error.message : String(error)));
  }
}

if (failures > 0) {
  console.log("FAILED " + failures + " of " + cases.length + " compat checks");
  process.exit(1);
}
console.log("ok - " + cases.length + " compat checks");
