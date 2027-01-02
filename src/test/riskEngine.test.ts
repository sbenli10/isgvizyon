import { describe, expect, it } from "vitest";
import { calculateRisk, classifyRisk, normalizePhotoRisk, resolveRiskMethod } from "@/lib/riskEngine";
import { getRiskClassLabel } from "@/types/risk-assessment";

describe("Risk engine", () => {
  const matrix = [
    ["Düşük", "Düşük", "Düşük", "Düşük", "Orta"],
    ["Düşük", "Düşük", "Orta", "Orta", "Yüksek"],
    ["Düşük", "Orta", "Orta", "Yüksek", "Yüksek"],
    ["Düşük", "Orta", "Yüksek", "Çok Yüksek", "Çok Yüksek"],
    ["Orta", "Yüksek", "Yüksek", "Çok Yüksek", "Çok Yüksek"],
  ];
  it.each(matrix.flatMap((row, i) => row.map((riskClass, j) => [i + 1, j + 1, riskClass] as const)))(
    "5x5: %i × %i = %s", (o, s, riskClass) => {
      for (const frequency of [0, 1, 10, NaN]) {
        expect(calculateRisk("l_matrix", o, s, frequency)).toEqual({ score: o * s, riskClass });
      }
    },
  );
  it.each([0, -1, 1.5, 6, NaN, Infinity])("rejects invalid 5x5 input %s", value => {
    expect(() => calculateRisk("l_matrix", value, 1)).toThrow(RangeError);
    expect(() => calculateRisk("l_matrix", 1, value)).toThrow(RangeError);
  });
  it.each([0, 1, 3, 4, 5, 8, 9, 10, 14, 15, 16, 24, 25, 26])("matrix score %i", score => {
    if (score === 0 || score > 25) expect(() => classifyRisk("l_matrix", score)).toThrow(RangeError);
    else expect(classifyRisk("l_matrix", score)).toBe(score <= 4 ? "Düşük" : score <= 9 ? "Orta" : score <= 15 ? "Yüksek" : "Çok Yüksek");
  });
  it.each([
    [20, "Kabul Edilebilir", "Olası"], [70, "Olası", "Önemli"],
    [200, "Önemli", "Yüksek"], [400, "Yüksek", "Çok Yüksek"],
  ] as const)("Fine-Kinney %i: approved boundary", (score, below, at) => {
    for (const value of [score - 0.01, score, score + 0.01]) {
      const expected = value < score ? below : at;
      expect(classifyRisk("fine_kinney", value)).toBe(expected);
      expect(calculateRisk("fine_kinney", value, 1, 1).riskClass).toBe(expected);
      expect(normalizePhotoRisk({ probability: value, severity: 1, frequency: 1, riskLevel: "Kritik" }))
        .toMatchObject({ riskScore: value, riskLevel: expected });
    }
  });
  it("does not assign a safe class to non-positive scores", () => {
    expect(() => classifyRisk("fine_kinney", 0)).toThrow(RangeError);
    expect(normalizePhotoRisk({ probability: 0, severity: 1, frequency: 1 }).riskLevel).toBe("Bilinmiyor");
  });
  it("uses the selected method and preserves recorded labels", () => {
    expect(resolveRiskMethod("L Tipi Matris")).toBe("l_matrix");
    expect(resolveRiskMethod("Diger")).toBeUndefined();
    expect(calculateRisk("fine_kinney", 0.5, 7, 2)).toEqual({ score: 7, riskClass: "Kabul Edilebilir" });
    expect(calculateRisk("fine_kinney", 10, 7, 1)).toEqual({ score: 70, riskClass: "Önemli" });
    expect(getRiskClassLabel("Önemli")).toBe("Önemli");
    expect(getRiskClassLabel("Olası")).toBe("Olası");
  });
});
