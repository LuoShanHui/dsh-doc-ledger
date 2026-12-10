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
