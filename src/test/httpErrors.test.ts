import { describe, expect, it } from "vitest";
import { classifyError, isAbortError, isRetryableStatus } from "@/lib/httpErrors";
import { getUserFacingError } from "@/lib/userFacingError";

describe("http error classification", () => {
  it.each([
    [400, "validation"],
    [401, "unauthorized"],
    [403, "forbidden"],
    [404, "not_found"],
    [408, "timeout"],
    [409, "conflict"],
    [422, "unprocessable"],
    [429, "rate_limit"],
    [500, "server_error"],
    [502, "bad_gateway"],
    [503, "unavailable"],
    [504, "gateway_timeout"],
  ])("maps HTTP %s to %s with Turkish copy", (status, kind) => {
    const classified = classifyError({ status, message: "Internal Server Error" });
    expect(classified.kind).toBe(kind);
    expect(classified.userTitle.length).toBeGreaterThan(3);
    expect(classified.userDescription).not.toMatch(/internal server error/i);
  });

  it("classifies offline, timeout, network and abort separately", () => {
    expect(classifyError({ message: "Failed to fetch" }).kind).toBe("network");
    expect(classifyError({ message: "request timeout" }).kind).toBe("timeout");
    expect(isAbortError({ name: "AbortError", message: "Aborted" })).toBe(true);
    expect(classifyError({ name: "AbortError", message: "Aborted" }).retryable).toBe(false);
  });

  it("marks only transient statuses as retryable", () => {
    expect(isRetryableStatus(503)).toBe(true);
    expect(isRetryableStatus(429)).toBe(true);
    expect(isRetryableStatus(500)).toBe(false);
    expect(isRetryableStatus(401)).toBe(false);
  });

  it("never leaks raw English technical strings to users", () => {
    const details = getUserFacingError({ status: 500, message: "Internal Server Error" });
    expect(details.title).not.toMatch(/internal server error/i);
    expect(details.description).not.toMatch(/jwt|postgrest|supabase/i);
  });

  it("keeps invalid login credentials distinct from session expiry", () => {
    const details = getUserFacingError({ status: 400, message: "Invalid login credentials" });
    expect(details.code).toBe("invalid_credentials");
  });
});
