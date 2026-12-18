/**
 * Host compatibility: which host surfaces this plugin actually uses, whether the running host
 * provides them, what the plugin adapts when it does not, and the ONLY place those calls are made.
 *
 * WHY THIS EXISTS (2026-12-14):
 *   The DSH 0.3.0 upgrade removed this plugin from the panel without a single line of plugin code
 *   having run, because the manifest's `engines.dsh` upper bound excluded the new runtime. The
 *   immediate fix was a wider bound — which only moves the same cliff to the next release:
 *   a version number is a PROXY for "does the API I call still exist", and the proxy is wrong in
 *   both directions (a new version that keeps every surface is refused; a same-version host with a
 *   changed contract is admitted and then breaks silently).
 *
 *   So the version range stops being a gate (see package.json: no upper bound) and this module
 *   becomes the check: probe the surfaces ONE BY ONE, say exactly what is missing, and keep
 *   serving whatever still works. "Compatible" then means "the calls I make still answer", which
 *   is the only definition that survives an upgrade nobody has written yet.
 *
 *   The probe answers from real lookups only. It never imports host packages and never compares
 *   version strings, so it cannot claim a capability the host does not have.
 *
 *   Since 2026-12-14 (second pass) this module also owns the CALLS: `hostSessions()` and
 *   `hostWebServer()` are the only ways the rest of the plugin reaches those services, so a host
 *   call cannot be added anywhere else without passing through the list below.
 */

/**
 * Read one service from the context, tolerating both access shapes.
 *
 * `ctx.get(name)` is the guarded shape (it returns `undefined` for a service this context cannot
 * see), and `ctx.<name>` is the property a plugin whose `inject` already guarantees presence uses.
 * Both are legal; the fallback keeps the adapters usable from a minimal fake context in tests and
 * from a real Context alike.
 *
 * @param {object} ctx the plugin context
 * @param {string} service service name
 * @returns {unknown} the service, or `undefined`
 */
export function serviceOf(ctx, service) {
  let viaGet;
  try {
    viaGet = ctx?.get?.(service);
  } catch {
    viaGet = undefined;
  }
  if (viaGet !== undefined && viaGet !== null) return viaGet;
  try {
    return ctx?.[service];
  } catch {
    return undefined;
  }
}

/**
 * The error a call on a missing surface throws.
 *
 * It is thrown, not returned as `null`, because every caller already has a designed home for a
 * failure: `replay()` failures become `warnings[]` entries, `fetchTitles()` swallows them, and the
 * `/api/all` handler answers 500. A silent empty result would instead look like "this session has
 * no documents", which is the one wrong answer this plugin must never give.
 *
 * @param {string} surface the declared surface id, e.g. `sessionQuery.readSession`
 * @returns {Error} the error to throw
 */
function missingSurface(surface) {
  return new Error("dsh-doc-ledger: 宿主没有 " + surface + "（见 /api/config 的 host.surfaces）");
}

/**
 * Adapter over the host's `webServer` service.
 *
 * @param {object} ctx the plugin context
 * @returns {{available: boolean, hasRegister: boolean, hostUnderstandsAuth: boolean, register: (route: object) => (() => void)}}
 */
export function hostWebServer(ctx) {
  const webServer = serviceOf(ctx, "webServer");
  const available = webServer !== undefined && webServer !== null;
  const hasRegister = available && typeof webServer.register === "function";
  return {
    available,
    hasRegister,
    // 0.3.x grew an admission layer (`authorize` / `authPolicy`) that consumes the `auth` field;
    // 0.2.x had none and ignores it. Reported so a future rename shows up here as `false` instead
    // of silently falling back to some other default.
    hostUnderstandsAuth: available && (typeof webServer.authorize === "function" || typeof webServer.authPolicy === "function"),
    register(route) {
      if (!hasRegister) throw missingSurface("webServer.register");
      return webServer.register(route);
    },
  };
}

/**
 * Adapter over the host's `sessionQuery` service.
 *
 * The three methods are the whole surface this plugin uses; `has` is the per-method truth the
 * probe reports, and each method throws the same readable error when its surface is gone.
 *
 * @param {object} ctx the plugin context
 * @returns {{available: boolean, has: Record<string, boolean>, listSessions: Function, readSession: Function, readTitleSnapshots: Function}}
 */
export function hostSessions(ctx) {
  const query = serviceOf(ctx, "sessionQuery");
  const available = query !== undefined && query !== null;
  const call = (member) => {
    if (available && typeof query[member] === "function") return (...args) => query[member](...args);
    return () => { throw missingSurface("sessionQuery." + member); };
  };
  return {
    available,
    has: {
      listSessions: available && typeof query.listSessions === "function",
      readSession: available && typeof query.readSession === "function",
      readTitleSnapshots: available && typeof query.readTitleSnapshots === "function",
    },
    listSessions: call("listSessions"),
    readSession: call("readSession"),
    readTitleSnapshots: call("readTitleSnapshots"),
  };
}

/**
 * Every host surface this plugin calls, declared exactly once.
 *
 * `fatal` marks the surfaces without which the plugin cannot serve anything at all; a missing
 * non-fatal surface degrades one feature and is reported the same way. The probes read the SAME
 * adapters the calls go through, so the declaration cannot drift from the behaviour:
 * `tools/compat-check.mjs` asserts that both agree.
 */
export const HOST_SURFACES = Object.freeze([
  {
    id: "webServer.register",
    fatal: true,
    detail: "宿主没有 webServer.register：本插件的全部路由无法注册，面板会整块消失。",
    probe: (ctx) => hostWebServer(ctx).hasRegister,
  },
  {
    id: "sessionQuery.listSessions",
    fatal: true,
    detail: "宿主没有 sessionQuery.listSessions：无法列出会话，台账为空。",
    probe: (ctx) => hostSessions(ctx).has.listSessions,
  },
  {
    id: "sessionQuery.readSession",
    fatal: true,
    detail: "宿主没有 sessionQuery.readSession：无法回放会话日志，台账为空。",
    probe: (ctx) => hostSessions(ctx).has.readSession,
  },
  {
    id: "sessionQuery.readTitleSnapshots",
    fatal: false,
    detail: "宿主没有 sessionQuery.readTitleSnapshots：会话标题回退为日志里的第一条提示词。",
    probe: (ctx) => hostSessions(ctx).has.readTitleSnapshots,
  },
  {
    id: "effect",
    fatal: true,
    detail: "宿主没有 ctx.effect：路由无法随插件生命周期注册与释放。",
    probe: (ctx) => typeof ctx?.effect === "function",
  },
]);

/**
 * How the running host admits a request to a registered route.
 *
 * @param {object} ctx the plugin context
 * @returns {{hostUnderstandsAuth: boolean, hasConnectionService: boolean}}
 */
export function probeRouteAdmission(ctx) {
  const connection = serviceOf(ctx, "connection");
  return {
    hostUnderstandsAuth: hostWebServer(ctx).hostUnderstandsAuth,
    hasConnectionService: connection !== undefined && connection !== null,
  };
}

/**
 * Probe every declared surface and summarise the verdict.
 *
 * @param {object} ctx the plugin context
 * @returns {{verdict: "ok" | "degraded" | "incompatible", surfaces: Record<string, boolean>, admission: object, problems: Array<{code: string, fatal: boolean, detail: string}>}}
 */
export function probeHostCompatibility(ctx) {
  const surfaces = {};
  const problems = [];
  for (const surface of HOST_SURFACES) {
    let present = false;
    try {
      present = surface.probe(ctx) === true;
    } catch {
      present = false;
    }
    surfaces[surface.id] = present;
    if (!present) problems.push({ code: "host." + surface.id, fatal: surface.fatal === true, detail: surface.detail });
  }
  const fatal = problems.some((problem) => problem.fatal);
  const verdict = fatal ? "incompatible" : problems.length === 0 ? "ok" : "degraded";
  return { verdict, surfaces, admission: probeRouteAdmission(ctx), problems };
}

/**
 * Probe, but never let the probe itself be the reason the panel is unreachable.
 *
 * A compatibility check that throws would turn "one optional host call is missing" into "the
 * plugin is dead" — the failure mode it exists to prevent. The fallback verdict is `degraded` and
 * it names the probe error, so the panel still opens and still explains itself.
 *
 * @param {object} ctx the plugin context
 * @returns {ReturnType<typeof probeHostCompatibility>} the probe result, or a degraded stand-in
 */
export function safeHostCompatibility(ctx) {
  try {
    return probeHostCompatibility(ctx);
  } catch (error) {
    return {
      verdict: "degraded",
      surfaces: {},
      admission: { hostUnderstandsAuth: false, hasConnectionService: false },
      problems: [{ code: "host.probe", fatal: false, detail: "宿主兼容性探测失败：" + (error instanceof Error ? error.message : String(error)) }]
    };
  }
}

/**
 * Register one route, adapting to a host that refuses the `auth` field.
 *
 * The `auth` field is how 0.3.x learns this route's admission policy; 0.2.x ignores unknown
 * keys. A future host that VALIDATES the route object instead of ignoring unknown keys would
 * throw here, and refusing to start over an optional field would be the same class of failure as
 * the version gate: the plugin would disappear because of a field it does not need. So the
 * registration retries once without it and reports the adaptation.
 *
 * @param {object} ctx the plugin context
 * @param {object} route the route descriptor
 * @param {(info: {reason: string}) => void} [onAdapt] called once when the retry happened
 * @returns {() => void} the disposer (a no-op when the host has no webServer)
 */
export function registerRouteCompat(ctx, route, onAdapt) {
  const webServer = hostWebServer(ctx);
  if (!webServer.hasRegister) return () => {};
  try {
    return webServer.register(route);
  } catch (error) {
    if (route === null || route === undefined || !Object.hasOwn(route, "auth")) throw error;
    const plain = { ...route };
    delete plain.auth;
    const disposer = webServer.register(plain);
    if (typeof onAdapt === "function") {
      onAdapt({ reason: error instanceof Error ? error.message : String(error) });
    }
    return disposer;
  }
}

/**
 * The one-line message a human needs when the host is missing something.
 *
 * @param {{verdict: string, problems: Array<{code: string, detail: string}>}} report the probe result
 * @returns {string} an empty string when the verdict is `ok`
 */
export function compatibilitySummary(report) {
  if (report === null || report === undefined || report.verdict === "ok") return "";
  const lines = report.problems.map((problem) => problem.detail);
  const head = report.verdict === "incompatible"
    ? "dsh-doc-ledger：当前 DSH 缺少本插件必需的宿主接口，面板将不可用。"
    : "dsh-doc-ledger：当前 DSH 缺少部分宿主接口，相关功能降级。";
  return head + " " + lines.join(" ");
}
