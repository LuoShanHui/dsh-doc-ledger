/**
 * Request-origin policy for the loopback HTTP surface.
 *
 * These predicates are pure so route tests can pin the host-protocol and loopback literals
 * without starting a host or reaching into the server closure.
 */
export function isHostProtocolUrl(value) {
  if (typeof value !== "string" || value === "") return false;
  try {
    const url = new URL(value);
    return url.protocol === "dsh-app:" && url.host === "app";
  } catch {
    return false;
  }
}

export function isLoopbackHost(host) {
  const name = String(host ?? "").trim().toLowerCase();
  if (name === "") return false;
  const bare = name.startsWith("[") ? name.slice(0, name.indexOf("]") + 1) : name.split(":")[0];
  return bare === "127.0.0.1" || bare === "localhost" || bare === "[::1]" || bare === "::1";
}

/**
 * Reject anything that did not come from the panel or the host's own renderer.
 *
 * Host must be a loopback literal first, because an attacker-controlled DNS name can make
 * Origin and Host agree. Fetch Metadata and Origin/Referer then narrow browser requests.
 */
export function originProblem(req) {
  const headers = req?.headers ?? {};
  const host = String(headers.host ?? "");
  if (!isLoopbackHost(host)) return "Host: " + (host === "" ? "(missing)" : host);
  const site = String(headers["sec-fetch-site"] ?? "").toLowerCase();
  if (site === "cross-site" || site === "same-site") return "Sec-Fetch-Site: " + site;
  const origin = headers.origin;
  if (typeof origin === "string" && origin !== "") {
    if (origin === "null") return "Origin: null";
    if (!isHostProtocolUrl(origin)) {
      try {
        if (new URL(origin).host !== host) return "Origin: " + origin;
      } catch {
        return "Origin: unparsable";
      }
    }
  }
  const referer = headers.referer;
  if (typeof referer === "string" && referer !== "") {
    if (!isHostProtocolUrl(referer)) {
      try {
        if (new URL(referer).host !== host) return "Referer: " + referer;
      } catch {
        return "Referer: unparsable";
      }
    }
  }
  return "";
}

/**
 * The admission policy this plugin declares on every route it registers.
 *
 * WHY IT IS A CONSTANT AND NOT A FUNCTION (rewritten 2026-12-14, second pass):
 *   The first pass shipped a selector that answered `"anonymous"` whenever the request carried a
 *   cookie NAME that looked like the host's (`dsh-desktop-session=` or `dsh-auth-*`). That was a
 *   bypass, not an adaptation:
 *
 *     - the cookie is client-supplied, and the shape check never verified the secret, so any local
 *       process could send `Cookie: dsh-auth-x=1` and skip `authentication.authenticate()`;
 *     - `anonymous` is decided BEFORE the host authenticates, so on 0.3.0 those requests reached
 *       `/api/open` (starts a program) and `/api/file` (reads a file) with no credential at all —
 *       the plugin's own `originProblem()` fence passes any request that simply omits
 *       Origin/Referer/Sec-Fetch-Site, which is exactly what curl sends.
 *
 *   `"required"` is not a fallback, it is the correct policy, because the host really does
 *   authenticate the desktop: `forwardWebRequest` in the Desktop main process deletes the
 *   incoming cookie and sets `cookie: dsh-desktop-session=<secret>` before re-issuing the request
 *   over fetch (lib/main.js, 0.3.0), and `dsh-client-connection`'s `webserver/authorize` listener
 *   hands that cookie to `authentication.authenticate()`. So declaring the strictest policy
 *   keeps the desktop working AND keeps the forged-cookie request out.
 *
 *   Both layers stay in place: the host's admission (trusted Host/Origin + credential) and this
 *   plugin's own `originProblem()` fence inside the handler.
 *
 *   Hosts that do not know the `auth` field (0.2.x) ignore it and keep their previous behaviour,
 *   so one source runs on both generations; `lib/host-compat.js` reports which generation it is.
 */
export const ROUTE_AUTH = "required";
