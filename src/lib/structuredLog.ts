const SENSITIVE_KEY_PATTERN =
  /(password|pass|token|authorization|cookie|secret|api[_-]?key|refresh|jwt|session|email|phone|tc[_-]?no|iban|card)/i;


const SENSITIVE_VALUE_PATTERN =
  /(bearer\s+[a-z0-9._-]+|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9._-]+|sb_secret|service_role)/i;

export type StructuredLogLevel = "debug" | "info" | "warn" | "error";

export type StructuredLogContext = Record<string, unknown>;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth > 4) return "[truncated]";

  if (typeof value === "string") {
    if (SENSITIVE_VALUE_PATTERN.test(value)) return "[redacted]";
    return value.length > 400 ? `${value.slice(0, 400)}…` : value;
  }

  if (typeof value === "number" || typeof value === "boolean") return value;

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      output[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[redacted]" : sanitizeValue(nested, depth + 1);
    }
    return output;
  }

  return String(value);
}

export function sanitizeLogContext(context: StructuredLogContext = {}) {
  return sanitizeValue(context) as StructuredLogContext;
}

export function createRequestId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function structuredLog(
  level: StructuredLogLevel,
  message: string,
  context: StructuredLogContext = {},
) {
  const payload = {
    level,
    message,
    ts: new Date().toISOString(),
    ...sanitizeLogContext(context),
  };

  if (level === "error") {
    console.error("[isgvizyon]", payload);
    return;
  }
  if (level === "warn") {
    console.warn("[isgvizyon]", payload);
    return;
  }
  if (import.meta.env.DEV) {
    console.info("[isgvizyon]", payload);
  }
}
