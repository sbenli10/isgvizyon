import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatCurrencyTr,
  formatDateTr,
  formatFileSizeTr,
  formatNumberTr,
  getErrorMessage,
  hasControlCharacters,
  sanitizeFileName,
  stripXmlControlCharacters,
  triggerBlobDownload,
} from "@/lib/formatters";
import {
  getArchiveDisplayName,
  getTypeLabel,
  normalizeCollections,
  normalizeLegacyHazards,
} from "@/lib/safetyLibraryHelpers";
import { getUserFacingError, notifyUserFacingError } from "@/lib/userFacingError";
import { isSafeStorageObjectPath } from "@/lib/storageObject";
import { assertSafeClientUpload } from "@/lib/storageHelper";

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const invokeMock = vi.fn();
const getSessionMock = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => invokeMock(...args),
    },
    auth: {
      getSession: () => getSessionMock(),
    },
  },
}));

describe("Faz 4 — Shared Formatters & Sanitization", () => {
  it("sanitizeFileName Türkçe karakterleri korur, güvensiz karakterleri temizler ve fallback uygular", () => {
    expect(sanitizeFileName("İSG Risk Raporu: 2026/01?.docx")).toBe("İSG-Risk-Raporu-2026-01-.docx".replace("-.docx", "-.docx"));
    expect(sanitizeFileName("Yıllık   Değerlendirme/Plan", { separator: "_" })).toBe("Yıllık_Değerlendirme_Plan");
    expect(sanitizeFileName("///***:::")).toBe("belge");
    expect(sanitizeFileName("test\x00name\x1f.pdf")).toBe("test-name-.pdf".replace("-.pdf", "-.pdf"));
    expect(sanitizeFileName("Güvenlik Raporu 2026")).toBe("Güvenlik-Raporu-2026");
  });

  it("kontrol karakteri yardımcıları no-control-regex olmadan doğru çalışır", () => {
    expect(hasControlCharacters("normal/path/file.pdf")).toBe(false);
    expect(hasControlCharacters("bad\u0000path.pdf")).toBe(true);
    expect(hasControlCharacters("bad\u007fpath.pdf")).toBe(true);
    expect(stripXmlControlCharacters("A\u0000B\u0009C\u000AD\u001FE")).toBe("AB\tC\nDE");
    expect(isSafeStorageObjectPath("org/123/file.pdf")).toBe(true);
    expect(isSafeStorageObjectPath("org/123/bad\u0000.pdf")).toBe(false);

    const file = new File(["pdf"], "ok.pdf", { type: "application/pdf" });
    expect(() => assertSafeClientUpload("org/123/bad\u0007.pdf", file)).toThrow();
  });

  it("tarih, para, sayı ve dosya boyutu formatlayıcıları geçersiz girişlerde güvenli fallback döner", () => {
    expect(formatDateTr(null, "Tarih yok")).toBe("Tarih yok");
    expect(formatDateTr("not-a-date", "Yok")).toBe("Yok");
    expect(formatDateTr("2026-03-15T10:00:00Z")).toContain("2026");
    expect(formatFileSizeTr(512)).toBe("512 B");
    expect(formatFileSizeTr(2048)).toBe("2.0 KB");
    expect(formatFileSizeTr(2 * 1024 * 1024)).toBe("2.0 MB");
    expect(formatNumberTr(1250)).toBe((1250).toLocaleString("tr-TR"));
    expect(formatCurrencyTr(100, "TRY")).toContain("100");
  });

  it("getErrorMessage unknown hata değerlerinden güvenli mesaj çıkarır", () => {
    expect(getErrorMessage(new Error("Bağlantı kesildi"))).toBe("Bağlantı kesildi");
    expect(getErrorMessage("Düz metin hata")).toBe("Düz metin hata");
    expect(getErrorMessage({ message: "PostgREST mesajı" })).toBe("PostgREST mesajı");
    expect(getErrorMessage(null, "Varsayılan")).toBe("Varsayılan");
  });

  it("triggerBlobDownload oluşturulan ObjectURL'yi kesin olarak serbest bırakır", () => {
    const createSpy = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test-url");
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    triggerBlobDownload(new Blob(["hello"], { type: "text/plain" }), "rapor.txt");

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith("blob:test-url");

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });
});

describe("Faz 4 — SafetyLibrary Modüler Yardımcıları", () => {
  it("arşiv dosya adı, tür etiketi ve normalizasyon yardımcıları doğru çalışır", () => {
    expect(getArchiveDisplayName("1700000000__rapor.pdf")).toBe("rapor.pdf");
    expect(getArchiveDisplayName("duz-dosya.pdf")).toBe("duz-dosya.pdf");
    expect(getTypeLabel("regulation")).toBe("Mevzuat");
    expect(getTypeLabel("unknown-type")).toBe("Kayıt");

    const collections = normalizeCollections([
      {
        id: "c1",
        slug: "guides",
        title: "Rehberler",
        description: null,
        collection_type: "topics",
        is_official: false,
      } as never,
    ]);
    expect(collections[0]).toMatchObject({ id: "c1", description: "", isOfficial: false });

    const hazards = normalizeLegacyHazards([
      {
        id: "h1",
        hazard_name: "Yüksekte çalışma",
        prevention_text: "Emniyet kemeri kullanın",
        details: null,
        category_label: "İnşaat",
        risk_level: "Yüksek",
        regulation: null,
      } as never,
    ]);
    expect(hazards[0].collectionSlug).toBe("topic-guides");
    expect(hazards[0].regulation).toBe("Belirtilmemiş");
  });
});

describe("Faz 4 — Hata Yönetimi ve Log Sanitizasyonu", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ham veritabanı ve token içeriklerini kullanıcı mesajına sızdırmaz", () => {
    const dbErr = getUserFacingError(new Error('postgres error: relation "profiles" violates constraint'));
    expect(dbErr.code).toBe("unknown");
    expect(dbErr.description).not.toContain("profiles");

    const tokenErr = getUserFacingError(new Error("Authorization failed: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def"));
    expect(tokenErr.description).not.toContain("eyJ");
  });

  it("notifyUserFacingError logLabel verirken hassas JWT değerini redakte eder", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    notifyUserFacingError(
      new Error("Failed with Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secretpayload.sig"),
      { logLabel: "test_redaction" },
    );

    expect(errorSpy).toHaveBeenCalledTimes(1);
    const serialized = JSON.stringify(errorSpy.mock.calls[0]);
    expect(serialized).not.toContain("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9");
    expect(serialized).toContain("[redacted]");
  });
});

describe("Faz 4 — Edge Function ve Sertifika API Dayanıklılığı", () => {
  afterEach(() => {
    invokeMock.mockReset();
    getSessionMock.mockReset();
    vi.restoreAllMocks();
  });

  it("invokeEdgeFunction iptal edilen AbortSignal ile isteği hemen reddeder", async () => {
    const { invokeEdgeFunction } = await import("@/lib/ai/invokeEdgeFunction");
    const controller = new AbortController();
    controller.abort(new DOMException("İptal", "AbortError"));

    await expect(
      invokeEdgeFunction("analyze-hazard", { description: "test" }, { signal: controller.signal }),
    ).rejects.toThrow();
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("invokeEdgeFunction boş veya bozuk yanıtı güvenli hataya çevirir", async () => {
    const { invokeEdgeFunction } = await import("@/lib/ai/invokeEdgeFunction");
    invokeMock.mockResolvedValueOnce({ data: null, error: null });
    await expect(invokeEdgeFunction("analyze-hazard", { description: "test" })).rejects.toThrow(
      "Sunucudan boş yanıt alındı.",
    );

    invokeMock.mockResolvedValueOnce({ data: "<html>bad</html>", error: null });
    await expect(invokeEdgeFunction("analyze-hazard", { description: "test" })).rejects.toThrow(
      "Sunucudan geçersiz yanıt alındı.",
    );
  });

  it("invokeEdgeFunction yeniden denemede aynı x-idempotency-key başlığını kullanır", async () => {
    const { invokeEdgeFunction } = await import("@/lib/ai/invokeEdgeFunction");
    invokeMock
      .mockResolvedValueOnce({ data: null, error: Object.assign(new Error("503 service unavailable"), { status: 503 }) })
      .mockResolvedValueOnce({ data: { success: true, ok: 1 }, error: null });

    const res = await invokeEdgeFunction<{ success: true; ok: number }>(
      "analyze-hazard",
      { description: "test" },
      { maxRetries: 1 },
    );

    expect(res.ok).toBe(1);
    expect(invokeMock).toHaveBeenCalledTimes(2);
    const firstKey = (invokeMock.mock.calls[0][1] as { headers: Record<string, string> }).headers["x-idempotency-key"];
    const secondKey = (invokeMock.mock.calls[1][1] as { headers: Record<string, string> }).headers["x-idempotency-key"];
    expect(firstKey).toBeTruthy();
    expect(secondKey).toBe(firstKey);
  });

  it("certificateApi oturum tokenı yokken 401 fırlatır ve ağ isteği yapmaz", async () => {
    const { getCertificateStatus } = await import("@/lib/certificateApi");
    getSessionMock.mockResolvedValueOnce({ data: { session: null } });
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(getCertificateStatus("cert-1")).rejects.toMatchObject({ status: 401 });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("certificateApi HTML 502 yanıtında SyntaxError fırlatmadan HTTP 502 hatası üretir", async () => {
    const { generateCertificateJob } = await import("@/lib/certificateApi");
    getSessionMock.mockResolvedValueOnce({ data: { session: { access_token: "tok-123" } } });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response("<html>502 Bad Gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    );

    await expect(generateCertificateJob("cert-1")).rejects.toMatchObject({ status: 502 });
    // Non-idempotent POST must NOT auto-retry
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Faz 4 — Mimari Regresyon Korumaları", () => {
  it("src/ dizininde döngüsel bağımlılık (circular dependency) bulunmaz", () => {
    const root = process.cwd();
    const srcDir = resolve(root, "src");

    function walk(dir: string): string[] {
      const out: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === "test") continue;
          out.push(...walk(full));
        } else if (
          (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
          !entry.name.endsWith(".test.ts") &&
          !entry.name.endsWith(".test.tsx")
        ) {
          out.push(full);
        }
      }
      return out;
    }

    const allFiles = walk(srcDir);
    const fileSet = new Set(allFiles.map((f) => relative(root, f).replace(/\\/g, "/")));

    function resolveImport(fromFile: string, spec: string): string | null {
      let target: string | null = null;
      if (spec.startsWith("@/")) target = join(srcDir, spec.slice(2));
      else if (spec.startsWith(".")) target = resolve(dirname(fromFile), spec);
      else return null;

      for (const candidate of [
        target,
        `${target}.ts`,
        `${target}.tsx`,
        join(target, "index.ts"),
        join(target, "index.tsx"),
      ]) {
        const rel = relative(root, candidate).replace(/\\/g, "/");
        if (fileSet.has(rel)) return rel;
      }
      return null;
    }

    const graph = new Map<string, string[]>();
    for (const file of allFiles) {
      const rel = relative(root, file).replace(/\\/g, "/");
      const content = readFileSync(file, "utf8");
      const deps = new Set<string>();
      const re = /(?:import|export)\s+(?:type\s+)?[\s\S]*?from\s+["']([^"']+)["']/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(content)) !== null) {
        const resolved = resolveImport(file, match[1]);
        if (resolved && resolved !== rel) deps.add(resolved);
      }
      graph.set(rel, [...deps]);
    }

    const visited = new Set<string>();
    const onStack = new Set<string>();
    const cycles: string[][] = [];
    const stack: string[] = [];

    function dfs(node: string) {
      visited.add(node);
      onStack.add(node);
      stack.push(node);
      for (const next of graph.get(node) || []) {
        if (!visited.has(next)) dfs(next);
        else if (onStack.has(next)) cycles.push(stack.slice(stack.indexOf(next)).concat(next));
      }
      stack.pop();
      onStack.delete(node);
    }

    for (const node of graph.keys()) {
      if (!visited.has(node)) dfs(node);
    }

    expect(cycles).toEqual([]);
  });
});
