export type RiskMethod = "l_matrix" | "fine_kinney";
export type RiskClass = "Düşük" | "Orta" | "Kabul Edilebilir" | "Olası" | "Önemli" | "Yüksek" | "Çok Yüksek";
export const matrixValues = [1, 2, 3, 4, 5] as const;

export function resolveRiskMethod(value?: string | null): RiskMethod | undefined {
  switch (value?.trim().toLocaleLowerCase("tr-TR")) {
    case "l_matrix":
    case "5x5 matris":
    case "5×5 matris":
    case "l tipi matris": return "l_matrix";
    case "fine_kinney":
    case "fine-kinney": return "fine_kinney";
    default: return undefined;
  }
}

export const methodTitle = (method: RiskMethod) => method === "l_matrix" ? "5x5 Matris" : "Fine-Kinney";

export const riskScale = {
  l_matrix: [
    { range: "1–4", label: "Düşük", color: "00B050" },
    { range: "5–9", label: "Orta", color: "FFFF00" },
    { range: "10–15", label: "Yüksek", color: "E46C0A" },
    { range: "16–25", label: "Çok Yüksek", color: "FF0000" },
  ],
  fine_kinney: [
    { range: "0 < R < 20", label: "Kabul Edilebilir", color: "00B050" },
    { range: "20 ≤ R < 70", label: "Olası", color: "00B0F0" },
    { range: "70 ≤ R < 200", label: "Önemli", color: "FFFF00" },
    { range: "200 ≤ R < 400", label: "Yüksek", color: "E46C0A" },
    { range: "R ≥ 400", label: "Çok Yüksek", color: "FF0000" },
  ],
} as const;

export function methodDescription(method: RiskMethod) {
  const formula = method === "l_matrix" ? "Olasılık × Şiddet" : "Olasılık × Frekans × Şiddet";
  return `${methodTitle(method)} · Risk puanı = ${formula}. ${riskScale[method].map(row => row.range + " " + row.label).join(", ")}.`;
}

export function classifyRisk(method: RiskMethod, score: number): RiskClass {
  if (!Number.isFinite(score) || score <= 0) throw new RangeError("Geçersiz risk puanı.");
  if (method === "fine_kinney") {
    const band = score < 20 ? 0 : score < 70 ? 1 : score < 200 ? 2 : score < 400 ? 3 : 4;
    return riskScale.fine_kinney[band].label;
  }
  if (!Number.isInteger(score) || score > 25) throw new RangeError("5x5 puanı 1–25 arasında olmalıdır.");
  return riskScale.l_matrix[score <= 4 ? 0 : score <= 9 ? 1 : score <= 15 ? 2 : 3].label;
}

export function calculateRisk(method: RiskMethod, probability: number, severity: number, frequency = 1) {
  if (method === "l_matrix" && ![probability, severity].every(value => Number.isInteger(value) && value >= 1 && value <= 5)) {
    throw new RangeError("5x5 için olasılık ve şiddet 1–5 arasında tam sayı olmalıdır.");
  }
  const factors = method === "l_matrix" ? [probability, severity] : [probability, frequency, severity];
  if (!factors.every(value => Number.isFinite(value) && value > 0)) throw new RangeError("Geçersiz risk girdisi.");
  const score = method === "l_matrix" ? probability * severity : Number((probability * frequency * severity).toPrecision(14));
  return { score, riskClass: classifyRisk(method, score) };
}

export function normalizePhotoRisk<T extends { probability: number; frequency: number; severity: number }>(result: T) {
  const risk = tryRisk("fine_kinney", Number(result.probability), Number(result.severity), Number(result.frequency));
  return { ...result, riskScore: risk?.score ?? 0, riskLevel: risk?.riskClass ?? "Bilinmiyor" };
}

export function tryRisk(method: RiskMethod, probability: number, severity: number, frequency = 1) {
  try {
    return calculateRisk(method, probability, severity, frequency);
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}
