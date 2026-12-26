import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyError } from "@/lib/httpErrors";
import { getUserFacingError } from "@/lib/userFacingError";
import { isIdempotentMethod, retryIdempotent } from "@/lib/safeRetry";
import { readJsonStorage, safeJsonParse } from "@/lib/safeJson";
import { singleFlightRefresh, resetSessionRedirectGuard } from "@/lib/sessionRefresh";
import { createLatestRequestGuard, createSubmitGuard } from "@/lib/requestGuards";
import { assertUploadableFile } from "@/lib/uploadValidation";
import { invokeEdgeFunction } from "@/lib/ai/invokeEdgeFunction";

const invoke = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => invoke(...args),
    },
    storage: {
      from: () => ({
        upload: vi.fn(),
        getPublicUrl: vi.fn(),
      }),
    },
  },
}));

afterEach(() => {
  invoke.mockReset();
  resetSessionRedirectGuard();
  vi.unstubAllGlobals();
});

describe("phase 2.5 fault tolerance", () => {
  it.each([500, 502, 503, 504])("classifies HTTP %s with Turkish recovery copy", (status) => {
    const classified = classifyError({ status, message: "upstream failed" });
    const facing = getUserFacingError({ status, message: "Internal Server Error" });
    expect(classified.userTitle.length).toBeGreaterThan(5);
    expect(facing.description).not.toMatch(/internal server error/i);
    expect(facing.title).not.toMatch(/500|502|503|504/);
  });

  it("retries only idempotent GET reads for 502, 503 and 504", async () => {
    for (const status of [502, 503, 504]) {
      const operation = vi
        .fn()
        .mockResolvedValueOnce({ status })
        .mockResolvedValueOnce({ status: 200 });
      await expect(retryIdempotent(operation, { method: "GET", retries: 1, baseDelayMs: 1, maxDelayMs: 1 })).resolves.toEqual({ status: 200 });
      expect(operation).toHaveBeenCalledTimes(2);
    }
  });

  it("does not retry HTTP 500 or non-idempotent mutations", async () => {
    const serverError = vi.fn().mockResolvedValue({ status: 500 });
    await expect(retryIdempotent(serverError, { method: "GET", retries: 2, baseDelayMs: 1 })).resolves.toEqual({ status: 500 });
    expect(serverError).toHaveBeenCalledTimes(1);

    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const mutation = vi.fn().mockRejectedValue(new Error("Failed to fetch"));
      await expect(retryIdempotent(mutation, { method, retries: 3, baseDelayMs: 1 })).rejects.toThrow("Failed to fetch");
      expect(mutation).toHaveBeenCalledTimes(1);
      expect(isIdempotentMethod(method)).toBe(false);
    }
  });

  it("classifies network failure, timeout and offline state", () => {
    expect(classifyError({ message: "Failed to fetch" }).kind).toBe("network");
    expect(classifyError({ message: "request timeout" }).kind).toBe("timeout");
    vi.stubGlobal("navigator", { onLine: false });
    expect(classifyError({ message: "anything" }).kind).toBe("offline");
    expect(getUserFacingError({ message: "Failed to fetch" }).title).toMatch(/bağlantı|internet/i);
  });

  it("handles edge function non-2xx, empty and malformed payloads", async () => {
    invoke.mockResolvedValueOnce({ data: null, error: { message: "Edge Function returned a non-2xx status code", status: 502 } });
    await expect(invokeEdgeFunction("demo", {})).rejects.toMatchObject({ status: 502 });

    invoke.mockResolvedValueOnce({ data: null, error: null });
    await expect(invokeEdgeFunction("demo", {})).rejects.toThrow("Sunucudan boş yanıt alındı.");

    invoke.mockResolvedValueOnce({ data: { success: false, error: { message: "bozuk yanıt" } }, error: null });
    await expect(invokeEdgeFunction("demo", {})).rejects.toThrow("bozuk yanıt");
  });

  it("coalesces refresh success and stops after refresh failure", async () => {
    const refresh = vi.fn(async () => true);
    await expect(Promise.all([singleFlightRefresh(refresh), singleFlightRefresh(refresh)])).resolves.toEqual([true, true]);
    expect(refresh).toHaveBeenCalledTimes(1);

    const failed = vi.fn(async () => {
      throw new Error("refresh token expired");
    });
    await expect(singleFlightRefresh(failed)).resolves.toBe(false);
    await expect(singleFlightRefresh(failed)).resolves.toBe(false);
    expect(failed).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid, missing and malformed payloads without throwing from parsers", () => {
    expect(safeJsonParse(null, { ok: false })).toEqual({ ok: false });
    expect(safeJsonParse("{", [])).toEqual([]);
    expect(safeJsonParse("null", { fallback: true })).toBeNull();
    expect(classifyError(null).kind).toBe("unknown");
    expect(getUserFacingError(undefined).title).toBe("İşlem tamamlanamadı");
  });

  it("recovers from corrupt storage values and storage access errors", () => {
    const storage = {
      getItem: (key: string) => {
        if (key === "bad") return "{nope";
        if (key === "shape") return "\"text\"";
        throw new Error("storage blocked");
      },
    } as unknown as Storage;

    expect(readJsonStorage(storage, "bad", [])).toEqual([]);
    expect(readJsonStorage(storage, "shape", [])).toBe("text");
    expect(readJsonStorage(storage, "blocked", ["fallback"])).toEqual(["fallback"]);
    expect(readJsonStorage(undefined, "missing", 7)).toBe(7);
  });

  it("ignores stale concurrent responses and blocks duplicate submits", async () => {
    const guard = createLatestRequestGuard();
    const first = guard.next();
    const second = guard.next();
    const applied: string[] = [];
    const apply = (token: number, value: string) => {
      if (guard.isCurrent(token)) applied.push(value);
    };
    apply(first, "stale");
    apply(second, "fresh");
    expect(applied).toEqual(["fresh"]);

    const submit = createSubmitGuard();
    expect(submit.tryAcquire()).toBe(true);
    expect(submit.tryAcquire()).toBe(false);
    submit.release();
    expect(submit.tryAcquire()).toBe(true);
  });

  it("maps unique conflicts, RLS denial and forbidden access to Turkish copy", () => {
    expect(classifyError({ code: "23505", message: "duplicate key value violates unique constraint" }).kind).toBe("conflict");
    expect(getUserFacingError({ code: "23505", message: "duplicate key value violates unique constraint" }).title).toBe("Aynı kayıt zaten mevcut");
    expect(getUserFacingError({ message: "new row violates row-level security policy" }).code).toBe("rls_policy");
    expect(classifyError({ status: 403, message: "permission denied" }).kind).toBe("forbidden");
  });

  it("rejects oversized, empty and blocked upload files", () => {
    const oversized = new File([new Uint8Array(25 * 1024 * 1024 + 1)], "rapor.pdf", { type: "application/pdf" });
    const blocked = new File(["x"], "payload.exe", { type: "application/octet-stream" });
    const empty = new File([], "bos.pdf", { type: "application/pdf" });
    const valid = new File(["ok"], "rapor.pdf", { type: "application/pdf" });

    expect(() => assertUploadableFile(oversized)).toThrow(/boyutu/i);
    expect(() => assertUploadableFile(blocked)).toThrow(/tür/i);
    expect(() => assertUploadableFile(empty)).toThrow(/boş/i);
    expect(() => assertUploadableFile(valid)).not.toThrow();
    expect(getUserFacingError(new Error("Dosya boyutu izin verilen sınırı aşıyor.")).code).toBe("file_too_large");
    expect(getUserFacingError(new Error("Bu dosya türü yüklenemez.")).code).toBe("invalid_file_type");
  });
});
