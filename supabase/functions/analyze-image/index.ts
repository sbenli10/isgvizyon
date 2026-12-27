import { bindCorsRequest, getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { consumeFeatureOrRespond, finalizeFeatureQuota, type FeatureQuotaLease } from "../_shared/feature_limits.ts";
import {
  callGeminiWithRetryAndFallback,
  cleanJsonText,
  extractTextFromGeminiResponse,
  GeminiHttpError,
  getRequiredGoogleApiKey,
  toInlineDataPart,
  type GeminiInlineImage,
} from "../_shared/gemini.ts";
import { requireUserSecurity, securityErrorResponse } from "../_shared/security.ts";

interface AnalysisResult {
  description: string;
  riskDefinition: string;
  correctiveAction: string;
  preventiveAction: string;
  importance_level: "Normal" | "Yüksek" | "Kritik";
}

interface RequestBody {
  imageUrl?: string;
  context?: string;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMPORTANCE_LEVELS = new Set<AnalysisResult["importance_level"]>(["Normal", "Yüksek", "Kritik"]);

function jsonResponse(corsHeaders: Record<string, string>, status: number, payload: unknown) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders },
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.byteLength));
    chunks.push(String.fromCharCode(...slice));
  }
  return btoa(chunks.join(""));
}

async function convertUrlToInlineImage(imageUrl: string): Promise<GeminiInlineImage> {
  const trimmed = imageUrl.trim();

  if (trimmed.startsWith("data:")) {
    const match = trimmed.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
    if (!match) {
      throw new Error("Unsupported image data URL");
    }
    const mimeType = match[1].toLowerCase();
    const base64Data = match[2];
    if (Math.floor((base64Data.length * 3) / 4) > MAX_IMAGE_BYTES) {
      throw new Error("Image data URL exceeds maximum size");
    }
    return { mimeType, data: base64Data };
  }

  const parsedUrl = new URL(trimmed);
  const supabaseUrl = new URL(Deno.env.get("SUPABASE_URL") ?? "https://invalid.local");
  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.host !== supabaseUrl.host ||
    !parsedUrl.pathname.startsWith("/storage/v1/object/")
  ) {
    throw new Error("Only project storage image URLs are allowed");
  }

  const response = await fetch(parsedUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch image: ${response.status}`);
  }

  const contentType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase() ?? "";
  if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
    throw new Error("Unsupported remote image type");
  }

  const arrayBuffer = await response.arrayBuffer();
  if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
    throw new Error("Remote image size is invalid");
  }

  return {
    mimeType: contentType,
    data: bytesToBase64(new Uint8Array(arrayBuffer)),
  };
}

function normalizeAnalysisResult(parsed: Record<string, unknown>): AnalysisResult {
  const rawImportance = String(parsed.importance_level ?? "Normal").trim() as AnalysisResult["importance_level"];
  const importanceLevel = ALLOWED_IMPORTANCE_LEVELS.has(rawImportance) ? rawImportance : "Normal";

  return {
    description: String(parsed.description ?? "").trim(),
    riskDefinition: String(parsed.riskDefinition ?? "").trim(),
    correctiveAction: String(parsed.correctiveAction ?? "").trim(),
    preventiveAction: String(parsed.preventiveAction ?? "").trim(),
    importance_level: importanceLevel,
  };
}

Deno.serve(async (req) => {
  bindCorsRequest(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  try {
    await requireUserSecurity(req, {
      functionName: "analyze-image",
      maxBodyBytes: 128 * 1024,
      rateLimit: 15,
    });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  let quotaLease: FeatureQuotaLease | null = null;
  try {
    const body = (await req.json()) as RequestBody;
    const imageUrl = typeof body?.imageUrl === "string" ? body.imageUrl.trim() : "";
    const safeContext = typeof body?.context === "string" ? body.context.trim().slice(0, 1000) : "";

    if (!imageUrl) {
      return jsonResponse(corsHeaders, 400, { error: "imageUrl is required" });
    }

    const limitResponse = await consumeFeatureOrRespond(req, "ai.risk_generation_monthly", 1, 0, {
      onLease: (lease) => {
        quotaLease = lease;
      },
    });
    if (limitResponse) return limitResponse;

    return await finalizeFeatureQuota(quotaLease, async () => {
      try {
        const inlineImage = await convertUrlToInlineImage(imageUrl);
        const apiKey = getRequiredGoogleApiKey();

        const promptText = `You are a professional occupational health and safety (OHS) expert analyzing workplace hazards in images.

Analyze this image for workplace hazards and provide a detailed response in Turkish (Türkçe).
${safeContext ? `\nEk saha bağlamı: ${safeContext}\n` : ""}
Return ONLY valid JSON (no markdown, no code blocks) with this exact structure:
{
  "description": "Bulgu açıklaması - ne gördünüz? (2-3 cümle, Türkçe)",
  "riskDefinition": "Risk tanımı - bu ne kadar tehlikeli ve neden? (2-3 cümle, Türkçe)",
  "correctiveAction": "Düzeltici faaliyet - acil olarak ne yapılmalı? (2-3 madde, Türkçe)",
  "preventiveAction": "Önleyici faaliyet - ileride bunu nasıl önleriz? (2-3 madde, Türkçe)",
  "importance_level": "Normal"
}

importance_level must be one of: "Normal", "Yüksek", "Kritik".
Always respond with valid JSON only. Do not add any markdown formatting.`;

        const { payload } = await callGeminiWithRetryAndFallback({
          apiKey,
          modelPreference: "lite",
          requestLabel: "analyze-image:vision",
          body: {
            contents: [
              {
                role: "user",
                parts: [toInlineDataPart(inlineImage), { text: promptText }],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1024,
              responseMimeType: "application/json",
            },
          },
        });

        const rawText = extractTextFromGeminiResponse(payload);
        const parsed = JSON.parse(cleanJsonText(rawText)) as Record<string, unknown>;
        const analysis = normalizeAnalysisResult(parsed);

        return jsonResponse(corsHeaders, 200, { analysis });
      } catch (error) {
        console.error("Analysis error:", error);

        if (error instanceof GeminiHttpError) {
          return jsonResponse(corsHeaders, error.status, {
            error: "Görsel analizi tamamlanamadı.",
            code: error.code,
          });
        }

        return jsonResponse(corsHeaders, 500, {
          error: "İşlem tamamlanamadı.",
          code: "internal_error",
        });
      }
    });
  } catch (error) {
    console.error("Analysis request error:", error);
    return jsonResponse(corsHeaders, 500, {
      error: "İşlem tamamlanamadı.",
      code: "internal_error",
    });
  }
});
