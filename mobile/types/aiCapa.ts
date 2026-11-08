import { z } from "zod";
import type { DraftPhoto } from "@/types/inspection";

export const aiCapaPrioritySchema = z.enum(["Kritik", "Yüksek", "Orta", "Düşük"]);
export const aiCapaSuggestionSchema = z.object({
  suggestionId: z.string().uuid(),
  findingDescription: z.string().trim().min(3).max(2000),
  riskDescription: z.string().trim().min(3).max(2000),
  correctiveAction: z.string().trim().min(3).max(4000),
  suggestedPriority: aiCapaPrioritySchema,
  confidence: z.number().min(0).max(1),
  sourcePhotoPath: z.string().min(10),
  warnings: z.array(z.string().max(500)).max(8),
}).strict();

export const aiCapaAnalysisSchema = z.object({
  success: z.literal(true),
  mode: z.literal("ai-capa-storage"),
  analysisId: z.string().uuid(),
  modelVersion: z.string().min(1),
  analyzedAt: z.string().datetime(),
  suggestions: z.array(aiCapaSuggestionSchema).min(1).max(12),
  warning: z.string(),
}).strict();

export type AiCapaPriority = z.infer<typeof aiCapaPrioritySchema>;
export type AiCapaSuggestion = z.infer<typeof aiCapaSuggestionSchema>;
export type EditableAiCapaSuggestion = AiCapaSuggestion & {
  selected: boolean;
  assignedUserId: string;
  deadline: string;
  isManual?: boolean;
  evidencePhotos?: DraftPhoto[];
  /** Eski tek fotoğraflı taslakların geriye uyumluluğu için okunur. */
  evidencePhoto?: DraftPhoto | null;
};

export type AiCapaDraft = {
  id: string;
  analysisId: string;
  batchClientMutationId: string;
  userId: string;
  workspaceId: string;
  entryMode?: "ai" | "manual";
  companyId: string;
  companyName?: string;
  location: string;
  photo: DraftPhoto | null;
  suggestions: EditableAiCapaSuggestion[];
  modelVersion: string | null;
  analyzedAt: string | null;
  updatedAt: string;
};

export const emptyAiCapaDraft = (userId: string, workspaceId: string, id: string): AiCapaDraft => ({
  id,
  analysisId: id,
  batchClientMutationId: id,
  userId,
  workspaceId,
  entryMode: "ai",
  companyId: "",
  companyName: "",
  location: "",
  photo: null,
  suggestions: [],
  modelVersion: null,
  analyzedAt: null,
  updatedAt: new Date().toISOString(),
});
