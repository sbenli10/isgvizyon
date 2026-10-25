import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("320 px mobil düzen sözleşmesi", () => {
  it("ana ekran kapları ekran genişliğini aşan sabit bir genişlik kullanmaz", () => {
    const source = readFileSync(resolve("components/ui.tsx"), "utf8");
    expect(source).toContain('width: "100%"');
    expect(source).not.toMatch(/minWidth:\s*[3-9]\d{2}/);
  });
  it("Faz 2A liste ekranları yatay sabit genişlik tanımlamaz", () => {
    for (const file of ["app/(app)/(tabs)/firmalar.tsx", "app/(app)/firmalar/[companyId]/calisanlar.tsx"]) {
      const source = readFileSync(resolve(file), "utf8");
      expect(source).toContain('width: "100%"');
      expect(source).not.toMatch(/minWidth:\s*[3-9]\d{2}/);
    }
  });
});
