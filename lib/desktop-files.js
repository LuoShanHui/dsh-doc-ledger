/**
 * Optional native desktop integration supplied by the host's `desktopFiles` service.
 *
 * The core ledger never depends on this module. On macOS and Linux the host service is the
 * ONLY backend: we never fall back to shell commands, registry lookups or platform tools,
 * because those bypass the host's path authorization and sandbox. Windows keeps its existing
 * explorer/registry implementation in index.js.
 */
import { serviceOf } from "./host-compat.js";

export const MAX_HOST_APP_ICON_CHARS = 1024 * 1024;

export class DesktopFilesError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "DesktopFilesError";
    this.code = code;
  }
}

/**
 * Locate the optional service without making it part of the fatal host declarations.
 * Every method is captured once so a changing service proxy cannot redirect a call later.
 */
export function hostDesktopFiles(ctx) {
  let service;
  try {
    service = serviceOf(ctx, "desktopFiles");
  } catch {
    service = undefined;
  }
  const servicePresent = service !== undefined && service !== null;
  const methods = {};
  for (const name of ["canOpen", "applications", "open"]) {
    methods[name] = null;
    if (!servicePresent) continue;
    try {
      if (typeof service[name] === "function") methods[name] = service[name].bind(service);
    } catch {
      methods[name] = null;
    }
  }
  const available = servicePresent && methods.canOpen !== null && methods.applications !== null && methods.open !== null;
  const invoke = (name, input, signal) => {
    if (!available) return Promise.reject(new DesktopFilesError("unavailable", "桌面能力不可用"));
    return Promise.resolve().then(() => {
      if (signal?.aborted === true) throw new DesktopFilesError("cancelled", "桌面请求已取消");
      return methods[name](input, signal);
    });
  };
  return {
    servicePresent,
    available,
    async canOpen() {
      if (!available) return false;
      try {
        return (await methods.canOpen()) === true;
      } catch {
        return false;
      }
    },
    applications(input, signal) {
      return invoke("applications", input, signal);
    },
    open(input, signal) {
      return invoke("open", input, signal);
    },
  };
}

function hasPngSignature(bytes) {
  return bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
}

function isStructurallyValidPng(bytes) {
  if (!hasPngSignature(bytes)) return false;
  let offset = 8;
  let sawHeader = false;
  let sawData = false;
  let sawEnd = false;
  while (offset < bytes.length) {
    if (bytes.length - offset < 12) return false;
    const length = bytes.readUInt32BE(offset);
    const dataStart = offset + 8;
    if (length > bytes.length - dataStart - 4) return false;
    if (!/^[A-Za-z]{4}$/.test(bytes.toString("latin1", offset + 4, offset + 8))) return false;
    const type = bytes.toString("latin1", offset + 4, offset + 8);
    if (!sawHeader) {
      if (type !== "IHDR" || length !== 13) return false;
      const width = bytes.readUInt32BE(dataStart);
      const height = bytes.readUInt32BE(dataStart + 4);
      if (width === 0 || height === 0 || width > 0x7fffffff || height > 0x7fffffff) return false;
      sawHeader = true;
    } else if (type === "IHDR") {
      return false;
    }
    if (type === "IDAT") sawData = true;
    if (type === "IEND") {
      if (length !== 0 || offset + 12 !== bytes.length) return false;
      sawEnd = true;
      offset += 12;
      break;
    }
    offset += 12 + length;
  }
  return sawHeader && sawData && sawEnd && offset === bytes.length;
}

/**
 * Accept only a bounded, canonical base64 PNG data URL. The sanitized string is the original
 * value or the empty string; remote URLs, SVG, scripts, files and malformed payloads are omitted.
 */
export function sanitizeHostAppIcon(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_HOST_APP_ICON_CHARS) return "";
  const prefix = "data:image/png;base64,";
  if (!value.startsWith(prefix)) return "";
  const encoded = value.slice(prefix.length);
  if (encoded.length === 0 || encoded.length % 4 !== 0) return "";
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) return "";
  let bytes;
  try {
    bytes = Buffer.from(encoded, "base64");
  } catch {
    return "";
  }
  if (bytes.toString("base64") !== encoded) return "";
  return isStructurallyValidPng(bytes) ? value : "";
}

/**
 * Convert host NativeFileApplication values to the panel's legacy application shape.
 * Order and duplicate ids are preserved; the host's opaque id is passed through unchanged.
 */
export function adaptHostApplications(raw) {
  if (!Array.isArray(raw)) throw new DesktopFilesError("invalid-applications", "宿主应用列表格式无效");
  return raw.map((entry) => {
    if (entry === null || typeof entry !== "object") {
      throw new DesktopFilesError("invalid-applications", "宿主应用条目格式无效");
    }
    let id; let name; let isDefault; let icon;
    try {
      id = entry.id; name = entry.name; isDefault = entry.default; icon = entry.icon;
    } catch {
      throw new DesktopFilesError("invalid-applications", "宿主应用条目无法读取");
    }
    if (typeof id !== "string" || id === "" || typeof name !== "string") {
      throw new DesktopFilesError("invalid-applications", "宿主应用条目缺少有效标识或名称");
    }
    const app = { id, exe: id, label: name, isDefault: Boolean(isDefault) };
    const safeIcon = sanitizeHostAppIcon(icon);
    if (safeIcon !== "") app.icon = safeIcon;
    return app;
  });
}

/** A host/transport cancellation is a 499, never an internal action failure. */
export function isDesktopCancellation(error, signal) {
  if (signal?.aborted === true) return true;
  const seen = new Set();
  let current = error;
  while (current !== null && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    try {
      if (current.name === "AbortError") return true;
      if (current.code === "ABORT_ERR" || current.code === "ABORTED" || current.code === "ERR_CANCELED"
        || current.code === "cancelled" || current.code === "DESKTOP_CANCELLED" || current.code === "gateway/cancelled") {
        return true;
      }
      current = current.cause;
    } catch {
      return false;
    }
  }
  return false;
}
