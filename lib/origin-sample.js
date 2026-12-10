import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const ORIGIN_SAMPLE_MAX = 5;
export const ORIGIN_SAMPLE_SEEN_MAX = 256;

function originSampleDir(override) {
  if (typeof override === "string" && override !== "") return override;
  const env = process.env.DOC_LEDGER_SAMPLE_DIR;
  if (typeof env === "string" && env !== "") return env;
  return join(homedir(), ".dsh");
}

export function originHeaderSample(req, reason) {
  const headers = req?.headers ?? {};
  const pick = (name) => {
    const value = headers[name];
    if (value === undefined || value === null) return null;
    return String(value).slice(0, 200);
  };
  return {
    reason,
    method: typeof req?.method === "string" ? req.method : null,
    host: pick("host"),
    origin: pick("origin"),
    referer: pick("referer"),
    "sec-fetch-site": pick("sec-fetch-site"),
    "sec-fetch-mode": pick("sec-fetch-mode"),
    "sec-fetch-dest": pick("sec-fetch-dest"),
    "user-agent": pick("user-agent"),
    hasAcceptEncoding: headers["accept-encoding"] !== undefined
  };
}

export function recordOriginSample(req, reason, options = {}) {
  const dir = originSampleDir(options.dir);
  const file = join(dir, "doc-ledger-origin-sample.json");
  const seen = options.seen ?? new Set();
  const sample = originHeaderSample(req, reason);
  const signature = JSON.stringify([sample.reason, sample.host, sample.origin, sample.referer, sample["sec-fetch-site"]]);
  if (seen.has(signature)) return null;
  const seenMax = Number.isInteger(options.maxSeen) && options.maxSeen > 0 ? options.maxSeen : ORIGIN_SAMPLE_SEEN_MAX;
  if (seen.size >= seenMax) {
    const oldest = seen.values().next().value;
    if (oldest !== undefined) seen.delete(oldest);
  }
  seen.add(signature);
  let document = { note: "doc-ledger: request shapes seen by the origin guard (rejections, plus the first PASS when debug is on); paste the interesting ones into docs/file-origin-sample.md", samples: [] };
  try {
    if (existsSync(file)) {
      const parsed = JSON.parse(readFileSync(file, "utf8"));
      if (parsed !== null && typeof parsed === "object" && Array.isArray(parsed.samples)) document = parsed;
    }
  } catch {
    /* a corrupt file is replaced, not repaired */
  }
  document.samples.push(sample);
  if (document.samples.length > ORIGIN_SAMPLE_MAX) document.samples = document.samples.slice(-ORIGIN_SAMPLE_MAX);
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, JSON.stringify(document, null, 2) + "\n", "utf8");
  } catch {
    return null;
  }
  return sample;
}
