import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  clearAllClientCaches,
  QUERY_STALE_TIMES,
  queryClient,
  queryKeys,
  registerCacheClearer,
} from "@/lib/queryClient";
import { readPageSessionCache, writePageSessionCache } from "@/lib/pageSessionCache";
import { readOsgbQueryCache, writeOsgbQueryCache } from "@/lib/osgbQueryCache";
import { slicePage } from "@/lib/serverPagination";
import { read, utils, write } from "@/lib/safeSpreadsheet";

const repoRoot = path.resolve(__dirname, "..", "..");
const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.join(repoRoot, relPath), "utf8");

describe("Faz 3 — Bundle, Cache Isolation, Memory Hygiene & SQL Recommendation Contracts", () => {
  it("keeps @sentry/react out of static initial imports in sentry.ts and main.tsx", () => {
    const sentrySrc = readRepoFile("src/lib/sentry.ts");
    const mainSrc = readRepoFile("src/main.tsx");

    expect(sentrySrc).not.toMatch(/^\s*import\s+.+\s+from\s+["']@sentry\/react["']/m);
    expect(sentrySrc).toContain('import("@sentry/react")');
    expect(mainSrc).not.toContain("@sentry/react");
  });

  it("enforces tenant-isolated query keys, freshness tiers, and atomic cache cleanup on logout", () => {
    expect(QUERY_STALE_TIMES.criticalLive).toBe(0);
    expect(QUERY_STALE_TIMES.operationalShort).toBeLessThan(QUERY_STALE_TIMES.operationalMedium);
    expect(QUERY_STALE_TIMES.operationalMedium).toBeLessThan(QUERY_STALE_TIMES.catalog);
    expect(QUERY_STALE_TIMES.catalog).toBeLessThan(QUERY_STALE_TIMES.reference);

    const keyOrgA = queryKeys.companies("org-a", "user-1", 1, "abc");
    const keyOrgB = queryKeys.companies("org-b", "user-1", 1, "abc");
    expect(keyOrgA).not.toEqual(keyOrgB);

    queryClient.setQueryData(keyOrgA, [{ id: "c1" }]);
    writePageSessionCache("notifications:user-1", [{ id: "n1" }]);
    writeOsgbQueryCache("org-a:personnel", [{ id: "p1" }]);

    const customClearer = vi.fn();
    const unregister = registerCacheClearer(customClearer);

    clearAllClientCaches();
    unregister();

    expect(queryClient.getQueryData(keyOrgA)).toBeUndefined();
    expect(readPageSessionCache("notifications:user-1", 60_000)).toBeNull();
    expect(readOsgbQueryCache("org-a:personnel", 60_000)).toBeNull();
    expect(customClearer).toHaveBeenCalledTimes(1);
  });

  it("revokes object URLs in ComplianceReport and preserves non-destructive Faz 3 SQL indexes", () => {
    const complianceReport = readRepoFile("src/components/isg-bot/ComplianceReport.tsx");
    expect(complianceReport).toContain("URL.createObjectURL");
    expect(complianceReport).toContain("URL.revokeObjectURL");

    const sqlDoc = readRepoFile("docs/performance/FAZ3_DATABASE_RECOMMENDATIONS.sql");
    const migrationSql = readRepoFile("supabase/migrations/20261228001000_faz3_performance_indexes.sql");

    expect(sqlDoc).toContain("CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_profiles_trialing_ends_at");
    expect(sqlDoc).toContain("CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_org_subscriptions_trialing_ends_at");
    expect(sqlDoc).toContain("CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_unread_partial");
    expect(sqlDoc).not.toMatch(/^\s*DROP\s+POLICY/im);
    expect(migrationSql).not.toMatch(/\bDELETE\s+FROM\b|\bDROP\s+TABLE\b|\bDROP\s+POLICY\b/i);
  });
});

describe("Faz 3.6 — Synthetic Large Dataset Benchmark (100 / 1,000 / 10,000 rows)", () => {
  function generateSyntheticRows(count: number): unknown[][] {
    const rows: unknown[][] = [["ID", "Firma", "Çalışan", "Tehlike Sınıfı", "Skor", "Durum"]];
    for (let i = 1; i <= count; i += 1) {
      rows.push([
        i,
        `Sentetik İşletme ${i}`,
        `Çalışan ${i}`,
        i % 3 === 0 ? "Çok Tehlikeli" : i % 2 === 0 ? "Tehlikeli" : "Az Tehlikeli",
        (i * 17) % 400,
        i % 5 === 0 ? "Açık" : "Tamamlandı",
      ]);
    }
    return rows;
  }

  it("benchmarks pagination slicing and safeSpreadsheet round-trip across 100, 1,000, and 10,000 synthetic rows", () => {
    const summary: Array<{ rows: number; sliceMs: number; xlsxWriteMs: number; xlsxReadMs: number; bytes: number }> = [];

    for (const rowCount of [100, 1000, 10000]) {
      const data = generateSyntheticRows(rowCount);

      const tSlice0 = performance.now();
      const page = slicePage(data.slice(1), 1, 25);
      const sliceMs = Number((performance.now() - tSlice0).toFixed(2));
      expect(page.length).toBe(25);

      const tWrite0 = performance.now();
      const ws = utils.aoa_to_sheet(data);
      const wb = utils.book_new();
      utils.book_append_sheet(wb, ws, "Veri");
      const bytes = write(wb, { type: "uint8array" }) as Uint8Array;
      const xlsxWriteMs = Number((performance.now() - tWrite0).toFixed(2));

      const tRead0 = performance.now();
      const parsedWb = read(bytes, { type: "array" });
      const parsedRows = utils.sheet_to_json<unknown[]>(parsedWb.Sheets["Veri"], { header: 1 });
      const xlsxReadMs = Number((performance.now() - tRead0).toFixed(2));

      expect(parsedRows.length).toBe(rowCount + 1);
      summary.push({ rows: rowCount, sliceMs, xlsxWriteMs, xlsxReadMs, bytes: bytes.byteLength });
    }

    console.log("[FAZ3_SYNTHETIC_BENCHMARK]", JSON.stringify(summary));
    expect(summary[2].rows).toBe(10000);
  }, 20_000);
});
