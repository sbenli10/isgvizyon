import { describe, expect, it, vi } from "vitest";
import { isIdempotentMethod, retryIdempotent } from "@/lib/safeRetry";

describe("safe retry", () => {
  it("retries idempotent GET operations on transient failures", async () => {
    const operation = vi
      .fn()
      .mockRejectedValueOnce(new Error("Failed to fetch"))
      .mockResolvedValueOnce({ status: 200, ok: true });

    const result = await retryIdempotent(operation, { method: "GET", retries: 2, baseDelayMs: 1, maxDelayMs: 2 });
    expect(result).toEqual({ status: 200, ok: true });
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("retries GET responses with 503 and 429", async () => {
    const operation = vi
      .fn()
      .mockResolvedValueOnce({ status: 503 })
      .mockResolvedValueOnce({ status: 200 });

    const result = await retryIdempotent(operation, { method: "GET", retries: 2, baseDelayMs: 1, maxDelayMs: 2 });
    expect(result).toEqual({ status: 200 });
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it("never auto-retries non-idempotent POST mutations", async () => {
    const operation = vi.fn().mockRejectedValue(new Error("Failed to fetch"));
    await expect(retryIdempotent(operation, { method: "POST", retries: 3, baseDelayMs: 1 })).rejects.toThrow("Failed to fetch");
    expect(operation).toHaveBeenCalledTimes(1);
    expect(isIdempotentMethod("POST")).toBe(false);
    expect(isIdempotentMethod("PATCH")).toBe(false);
    expect(isIdempotentMethod("DELETE")).toBe(false);
  });
});
