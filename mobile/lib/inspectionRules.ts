import type { DraftPhoto, InspectionDraft, InspectionField } from "@/types/inspection";

export const INSPECTION_FEATURE_KEY = "inspections.count_monthly";
export const INSPECTION_BUCKET = "inspection-photos";
export const MAX_INSPECTION_PHOTOS = 1;
export const MAX_INSPECTION_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_INSPECTION_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"] as const;

export function parseTemplateFields(value: unknown): InspectionField[] {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is InspectionField => Boolean(item && typeof item === "object" && typeof item.id === "string" && typeof item.label === "string" && typeof item.type === "string"));
  } catch { return []; }
}

export function validateRequiredAnswers(fields: InspectionField[], answers: Record<string, unknown>, photos: DraftPhoto[]) {
  const missing = fields.filter((field) => {
    if (!field.required) return false;
    if (field.type === "evidence-photo") return photos.length === 0;
    const value = answers[field.id];
    return value === null || value === undefined || (typeof value === "string" && value.trim() === "");
  });
  return { valid: missing.length === 0, missing };
}

export function validatePhoto(photo: Pick<DraftPhoto, "mimeType" | "size">, currentCount: number) {
  if (currentCount >= MAX_INSPECTION_PHOTOS) return "En fazla 1 fotoğraf eklenebilir.";
  if (!ALLOWED_INSPECTION_MIME.includes(photo.mimeType.toLowerCase() as typeof ALLOWED_INSPECTION_MIME[number])) return "Bu fotoğraf biçimi desteklenmiyor.";
  if (photo.size <= 0 || photo.size > MAX_INSPECTION_PHOTO_BYTES) return "Fotoğraf 5 MB’dan küçük olmalıdır.";
  return null;
}

export function emptyDraft(userId: string, workspaceId: string, id: string, clientMutationId: string): InspectionDraft {
  const now = new Date().toISOString();
  return { id, clientMutationId, userId, workspaceId, step: 1, companyId: null, companyName: null, templateId: null, templateTitle: null, fields: [], locationName: "", inspectionDate: now.slice(0, 10), answers: {}, notes: "", photos: [], createdAt: now, updatedAt: now };
}
