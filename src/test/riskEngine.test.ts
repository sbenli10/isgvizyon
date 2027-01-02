import { describe, expect, it } from "vitest";
import { calculateRisk, classifyRisk, fineKinneyBand, resolveRiskMethod } from "@/lib/riskEngine";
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
  it.each([[20, 0, 1, 0, 1], [70, 1, 2, 1, 2], [200, 2, 3, 2, 3], [400, 3, 3, 3, 4]])(
    "Fine-Kinney %i: retain existing policies pending approval", (score, below, assessment, calculator, photo) => {
      for (const policy of ["assessment", "calculator", "photo"] as const) {
        expect(fineKinneyBand(score - 0.01, policy)).toBe(below);
        expect(fineKinneyBand(score + 0.01, policy)).toBe(below + 1);
      }
      expect(fineKinneyBand(score)).toBe(assessment);
      expect(fineKinneyBand(score, "calculator")).toBe(calculator);
      expect(fineKinneyBand(score, "photo")).toBe(photo);
    },
  );
  it("uses the selected method and preserves recorded labels", () => {
    expect(resolveRiskMethod("L Tipi Matris")).toBe("l_matrix");
    expect(resolveRiskMethod("Diger")).toBeUndefined();
    expect(calculateRisk("fine_kinney", 0.5, 7, 2)).toEqual({ score: 7, riskClass: "Kabul Edilebilir" });
    expect(calculateRisk("fine_kinney", 10, 7, 1)).toEqual({ score: 70, riskClass: "Önemli" });
    expect(getRiskClassLabel("Önemli")).toBe("Önemli");
    expect(getRiskClassLabel("Olası")).toBe("Olası");
  });
});
