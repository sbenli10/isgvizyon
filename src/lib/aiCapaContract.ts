import { z } from "zod";

export const capaPrioritySchema=z.enum(["Kritik","Yüksek","Orta","Düşük"]);
export const aiCapaSuggestionSchema=z.object({suggestionId:z.string().uuid(),findingDescription:z.string().trim().min(3).max(2000),riskDescription:z.string().trim().min(3).max(2000),correctiveAction:z.string().trim().min(3).max(4000),suggestedPriority:capaPrioritySchema,confidence:z.number().min(0).max(1),sourcePhotoPath:z.string().min(10),warnings:z.array(z.string().max(500)).max(8)}).strict();
export const aiCapaAnalysisSchema=z.object({success:z.literal(true),mode:z.literal("ai-capa-storage"),analysisId:z.string().uuid(),modelVersion:z.string().min(1),analyzedAt:z.string().datetime(),suggestions:z.array(aiCapaSuggestionSchema).min(1).max(12),warning:z.string()}).strict();
export type AiCapaSuggestion=z.infer<typeof aiCapaSuggestionSchema>;
export type AiCapaAnalysis=z.infer<typeof aiCapaAnalysisSchema>;
export type AiCapaBatchItem={suggestionId:string;clientMutationId:string;findingDescription:string;riskDescription:string;correctiveAction:string;priority:z.infer<typeof capaPrioritySchema>;assignedUserId:string;deadline:string};
