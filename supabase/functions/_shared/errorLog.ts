const SENSITIVE_KEY_PATTERN =
  /(password|pass|token|authorization|cookie|secret|api[_-]?key|refresh|jwt|session|email|phone)/i;

export function createEdgeRequestId(req: Request) {
  return req.headers.get("x-request-id") || crypto.randomUUID();
}

export function sanitizeEdgeContext(context: Record<string, unknown> = {}) {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    output[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[redacted]" : value;
  }
  return output;
}

export function logEdgeError(
  functionName: string,
  requestId: string,
  error: unknown,
  context: Record<string, unknown> = {},
) {
  const message = error instanceof Error ? error.message : "unknown_error";
  console.error("[edge-function]", {
    functionName,
    requestId,
    message,
    ...sanitizeEdgeContext(context),
  });
}
