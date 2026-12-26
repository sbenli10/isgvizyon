import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  assertCompleteCoverage,
  fetchAllRows,
  pageRange,
  sanitizeSearchTerm,
  slicePage,
  totalPages,
} from "@/lib/serverPagination";

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), "utf8");

describe("phase 2.3 pagination and hidden-record coverage", () => {
  it("pages a large dataset without skipping or duplicating rows", async () => {
    const dataset = Array.from({ length: 2500 }, (_, index) => ({ id: index + 1 }));
    const started = performance.now();
    const rows = await fetchAllRows<{ id: number }>(async (from, to) => ({
      data: dataset.slice(from, to + 1),
      error: null,
    }));
    const elapsed = performance.now() - started;

    expect(rows).toHaveLength(2500);
    expect(new Set(rows.map((row) => row.id)).size).toBe(2500);
    expect(assertCompleteCoverage(dataset.length, rows.length)).toBe(true);
    expect(elapsed).toBeLessThan(250);
  });

  it("keeps every filtered page reachable", () => {
    const rows = Array.from({ length: 120 }, (_, index) => index + 1).filter((value) => value % 2 === 0);
    const pages = totalPages(rows.length, 25);
    const seen = new Set<number>();
    for (let page = 1; page <= pages; page += 1) {
      slicePage(rows, page, 25).forEach((value) => seen.add(value));
    }
    expect(seen.size).toBe(rows.length);
    expect(pageRange(3, 25)).toEqual({ from: 50, to: 74, page: 3, pageSize: 25 });
  });

  it("sanitizes search terms used in server filters", () => {
    expect(sanitizeSearchTerm("  Acme, Ltd_%  ")).toBe("Acme Ltd");
  });

  it("removes silent list caps from the key screens", () => {
    const employees = read("src/pages/Employees.tsx");
    const companies = read("src/pages/CompanyManager.tsx");
    const library = read("src/pages/SafetyLibrary.tsx");
    const findings = read("src/pages/Findings.tsx");
    const certificates = read("src/pages/CertificatesHistory.tsx");
    const migration = read("supabase/migrations/20261226120000_phase23_performance_and_indexes.sql");

    expect(employees).not.toMatch(/\.limit\(1000\)/);
    expect(employees).not.toMatch(/\.limit\(2000\)/);
    expect(employees).toContain("count: \"exact\"");
    expect(companies).not.toMatch(/\.limit\(1000\)/);
    expect(companies).toContain("count: \"exact\"");
    expect(library).not.toMatch(/\.limit\(500\)/);
    expect(findings).not.toMatch(/\.limit\(200\)/);
    expect(certificates).toContain("fetchAllRows");
    expect(migration).toContain("phase23_wrap_auth_calls");
    expect(migration).toContain("DROP INDEX IF EXISTS public.idx_employees_company");
    expect(migration).not.toContain("DROP TABLE");
    expect(migration).toContain("%backup%");
  });
});
