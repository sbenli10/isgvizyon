import { describe, expect, it, vi } from "vitest";
import { clearOrganizationCache, queryClient, queryKeys } from "../lib/query";

describe("organizasyon cache kapsamı", () => {
  it("organizasyon değişince önceki cache'i temizler ve sorguları iptal eder", async () => {
    queryClient.setQueryData(queryKeys.notifications("u1", "old"), [1]);
    queryClient.setQueryData(queryKeys.notifications("u1", "new"), [2]);
    const cancel = vi.spyOn(queryClient, "cancelQueries");
    await clearOrganizationCache("u1", "old");
    expect(cancel).toHaveBeenCalled();
    expect(queryClient.getQueryData(queryKeys.notifications("u1", "old"))).toBeUndefined();
    expect(queryClient.getQueryData(queryKeys.notifications("u1", "new"))).toEqual([2]);
  });
  it("firma ve çalışan anahtarlarını kullanıcı ve organizasyonla kapsamlar", () => {
    expect(queryKeys.companies("u", "o", { search: "" })).toEqual(["mobile", "companies", "u", "o", { search: "" }]);
    expect(queryKeys.employees("u", "o", "c", { status: "active" })).toContain("c");
  });
});
