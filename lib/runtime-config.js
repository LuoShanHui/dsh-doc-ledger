import { readFileSync } from "node:fs";

/**
 * Package facts and config normalization live outside the server closure. They are pure enough
 * to test without a host and change far less often than route handling.
 */
const PACKAGE = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
export const PLUGIN_VERSION = String(PACKAGE.version ?? "");
export const PLUGIN_OS = Array.isArray(PACKAGE.os) ? PACKAGE.os.slice() : [];
export const PLUGIN_DSH_RANGE = String(PACKAGE.dsh?.compatibility?.dsh ?? PACKAGE.engines?.dsh ?? "");

export const CONFIG_SCHEMA_FIELDS = Object.freeze({
  maxSessions: Object.freeze({ type: "number", default: 40, min: 1, max: 300 }),
  replayConcurrency: Object.freeze({ type: "number", default: 4, min: 1, max: 16 }),
  snapshotTtlMs: Object.freeze({ type: "number", default: 9000, min: 0, max: 30000 }),
  debug: Object.freeze({ type: "boolean", default: false }),
  basePath: Object.freeze({ type: "string", default: "/doc-ledger" })
});

let HostSchema = null;
try {
  const cordis = await import("@deepseek-ai/cordis");
  HostSchema = cordis.Schema ?? cordis.default?.Schema ?? null;
} catch {
  HostSchema = null;
}

function standardConfigValidator(fields) {
  return {
    version: 1,
    vendor: "dsh-doc-ledger",
    validate(value) {
      const input = value === undefined || value === null ? {} : value;
      if (typeof input !== "object" || Array.isArray(input)) {
        return { issues: [{ message: "配置必须是一个对象" }] };
      }
      const out = { ...input };
      for (const [name, field] of Object.entries(fields)) {
        if (out[name] === undefined && field.default !== undefined) out[name] = field.default;
      }
      return { value: out };
    }
  };
}

export function withStandardSchema(schema, fields = CONFIG_SCHEMA_FIELDS) {
  if (schema === null || schema === undefined) return { "~standard": standardConfigValidator(fields) };
  if (schema["~standard"]) return schema;
  try {
    schema["~standard"] = standardConfigValidator(fields);
    return schema;
  } catch {
    if (schema.type === "object" && schema.fields) {
      return { ...schema, "~standard": standardConfigValidator(fields) };
    }
    return schema;
  }
}

export function buildConfigSchema(Schema, fields = CONFIG_SCHEMA_FIELDS) {
  if (Schema !== null && Schema !== undefined && typeof Schema.object === "function") {
    const shaped = {};
    for (const [name, field] of Object.entries(fields)) {
      let node = field.type === "boolean"
        ? Schema.boolean()
        : field.type === "string"
          ? Schema.string()
          : Schema.number();
      if (node !== null && typeof node.default === "function") node = node.default(field.default);
      if (field.min !== undefined && node !== null && typeof node.min === "function") node = node.min(field.min);
      if (field.max !== undefined && node !== null && typeof node.max === "function") node = node.max(field.max);
      shaped[name] = node;
    }
    return Schema.object(shaped);
  }
  return Object.freeze({ type: "object", fields: Object.freeze({ ...fields }) });
}

export const Config = withStandardSchema(buildConfigSchema(HostSchema));

export const CONFIG_CONTRACT = Config !== null && Config !== undefined && Config["~standard"] !== undefined
  ? (HostSchema !== null && HostSchema !== undefined && typeof HostSchema.object === "function"
    ? "schemastery+standard"
    : "standard")
  : "none";

export const MAX_PREVIEW_BYTES = 200 * 1024;

const SNAPSHOT_TTL_DEFAULT_MS = 9000;
const SNAPSHOT_TTL_MAX_MS = 30 * 1000;

export function snapshotTtlMsFromConfig(value) {
  if (typeof value === "boolean" || typeof value === "object") return SNAPSHOT_TTL_DEFAULT_MS;
  if (value === undefined || value === null || value === "") return SNAPSHOT_TTL_DEFAULT_MS;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return SNAPSHOT_TTL_DEFAULT_MS;
  if (parsed < 0 || parsed > SNAPSHOT_TTL_MAX_MS) return SNAPSHOT_TTL_DEFAULT_MS;
  return parsed;
}

const REPLAY_CONCURRENCY_DEFAULT = 4;

export function replayConcurrencyFromConfig(value) {
  if (typeof value === "boolean" || typeof value === "object") return REPLAY_CONCURRENCY_DEFAULT;
  if (value === undefined || value === null || value === "") return REPLAY_CONCURRENCY_DEFAULT;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed) || parsed < 1 || parsed > 16) {
    return REPLAY_CONCURRENCY_DEFAULT;
  }
  return parsed;
}

const MAX_SESSIONS_DEFAULT = 40;
const MAX_SESSIONS_MAX = 300;

export function maxSessionsFromConfig(value) {
  if (typeof value === "boolean" || typeof value === "object") return MAX_SESSIONS_DEFAULT;
  if (value === undefined || value === null || value === "") return MAX_SESSIONS_DEFAULT;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return MAX_SESSIONS_DEFAULT;
  if (parsed < 1 || parsed > MAX_SESSIONS_MAX) return MAX_SESSIONS_DEFAULT;
  return parsed;
}
