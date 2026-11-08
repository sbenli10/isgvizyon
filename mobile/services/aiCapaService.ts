import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import { aiCapaAnalysisSchema, type AiCapaDraft } from "@/types/aiCapa";

type FunctionErrorPayload = {
  error?: { code?: string; message?: string };
  message?: string;
};

const safeFunctionMessages: Record<string, string> = {
  not_authenticated: "Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.",
  membership_required: "Aktif organizasyon üyeliği bulunamadı.",
  forbidden_scope: "Seçilen firma veya organizasyon için erişiminiz yok.",
  feature_locked: "Planınızda AI ile DÖF analizi erişimi bulunmuyor.",
  feature_limit_reached: "Aylık AI analiz limitiniz doldu.",
  feature_limit_increment_failed: "AI kullanım hakkı doğrulanamadı. Lütfen tekrar deneyin.",
  invalid_photo_scope: "Fotoğrafın organizasyon kapsamı doğrulanamadı.",
  invalid_photo: "Fotoğraf boyutu veya Storage kaydı geçersiz.",
  photo_unavailable: "Yüklenen fotoğraf okunamadı.",
  invalid_photo_mime: "Fotoğrafın dosya türü desteklenmiyor.",
  invalid_ai_json: "AI geçerli bir DÖF önerisi üretemedi. Tekrar deneyin veya manuel devam edin.",
  analysis_persistence_failed: "AI analizi güvenli biçimde kaydedilemedi.",
  rate_limit_exceeded: "Çok fazla analiz isteği gönderildi. Lütfen biraz bekleyin.",
  provider_timeout: "AI analizi beklenenden uzun sürdü. Fotoğrafınız ve taslağınız korundu; tekrar deneyebilirsiniz.",
  provider_error: "AI servisine şu anda ulaşılamıyor. Lütfen biraz sonra tekrar deneyin.",
};

const AI_ANALYSIS_TIMEOUT_MS = 90_000;

async function getFreshAccessToken(forceRefresh = false) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new AppError("session", "Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.");
  const expiresSoon = ((data.session.expires_at ?? 0) * 1000) - Date.now() < 120_000;
  if (forceRefresh || expiresSoon) {
    const refreshed = await supabase.auth.refreshSession();
    if (refreshed.error || !refreshed.data.session) throw new AppError("session", "Oturumunuz yenilenemedi. Lütfen yeniden giriş yapın.");
    return refreshed.data.session.access_token;
  }
  return data.session.access_token;
}

async function toAiCapaFunctionError(error: unknown) {
  const source = error as { context?: { status?: number; json?: () => Promise<unknown> }; status?: number } | null;
  let payload: FunctionErrorPayload | null = null;
  try {
    payload = source?.context?.json ? await source.context.json() as FunctionErrorPayload : null;
  } catch {
    payload = null;
  }
  const code = payload?.error?.code ?? "";
  const message = safeFunctionMessages[code] ?? payload?.error?.message ?? payload?.message;
  if (message) return new AppError(source?.context?.status === 401 ? "session" : source?.context?.status === 403 ? "forbidden" : source?.context?.status === 402 ? "limit" : "server", message, source?.context?.status ?? source?.status);
  return toAppError(error, "AI analizi tamamlanamadı.");
}

export type AiCapaSetup = {
  companies: Array<{ id: string; name: string }>;
  assignees: Array<{ user_id: string; full_name: string; role: string }>;
};

export type RecentCapa = {
  id: string;
  non_conformity: string;
  status: string;
  priority: string;
  deadline: string;
  created_at: string;
};

export async function getAiCapaCompanies(workspaceId: string): Promise<AiCapaSetup["companies"]> {
  const { data, error } = await supabase.from("companies").select("id,name")
    .eq("organization_id", workspaceId).eq("is_active", true).order("name");
  if (error) throw toAppError(error, "Firmalar yüklenemedi.");
  return (data ?? []) as AiCapaSetup["companies"];
}

export async function getAiCapaSetup(workspaceId: string): Promise<AiCapaSetup> {
  const [companies, { data: assignees, error: assigneeError }] = await Promise.all([
    getAiCapaCompanies(workspaceId),
    supabase.rpc("list_active_workspace_assignees"),
  ]);
  if (assigneeError) throw toAppError(assigneeError, "Aktif sorumlu listesi yüklenemedi.");
  return {
    companies,
    assignees: (assignees ?? []) as AiCapaSetup["assignees"],
  };
}

export async function listRecentCapas(): Promise<RecentCapa[]> {
  const { data, error } = await supabase.rpc("list_mobile_capas", {
    p_search: null,
    p_status: null,
    p_company_id: null,
    p_assignee_id: null,
    p_offset: 0,
    p_limit: 3,
  });
  if (error) throw toAppError(error, "Son DÖF kayıtları yüklenemedi.");
  return ((data ?? []) as RecentCapa[]).slice(0, 3);
}

export async function analyzeAiCapaDraft(draft: AiCapaDraft, path: string) {
  const invoke = async (forceRefresh = false) => {
    const accessToken = await getFreshAccessToken(forceRefresh);
    return supabase.functions.invoke("bulk-capa-analyze", {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: AI_ANALYSIS_TIMEOUT_MS,
      body: {
        mode: "ai-capa-storage",
        companyId: draft.companyId,
        location: draft.location,
        analysisId: draft.analysisId,
        photoPaths: [path],
      },
    });
  };

  let { data, error } = await invoke();
  const status = (error as { context?: { status?: number } } | null)?.context?.status;
  if (error && status === 401) ({ data, error } = await invoke(true));
  if (error) throw await toAiCapaFunctionError(error);
  const parsed = aiCapaAnalysisSchema.safeParse(data);
  if (!parsed.success) throw new AppError("data", "AI sonucu güvenli veri sözleşmesine uymuyor.");
  return parsed.data;
}

export async function submitAiCapaBatch(draft: AiCapaDraft) {
  const selected = draft.suggestions.filter((suggestion) => suggestion.selected);
  const { data, error } = await supabase.rpc("create_ai_capa_batch", {
    p_company_id: draft.companyId,
    p_analysis_id: draft.entryMode === "manual" ? null : draft.analysisId,
    p_batch_client_mutation_id: draft.batchClientMutationId,
    p_items: selected.map((suggestion) => ({
      suggestionId: suggestion.suggestionId,
      clientMutationId: suggestion.suggestionId,
      findingDescription: suggestion.findingDescription,
      riskDescription: suggestion.riskDescription,
      correctiveAction: suggestion.correctiveAction,
      priority: suggestion.suggestedPriority,
      assignedUserId: suggestion.assignedUserId,
      deadline: suggestion.deadline,
      manual: draft.entryMode === "manual" || suggestion.isManual === true,
      sourcePhotoPath: suggestion.sourcePhotoPath === "manual-entry" ? null : suggestion.sourcePhotoPath,
      evidencePhotoPaths: (suggestion.evidencePhotos ?? (suggestion.evidencePhoto ? [suggestion.evidencePhoto] : []))
        .map((photo) => photo.uploadedPath)
        .filter((path): path is string => Boolean(path)),
    })),
  });
  if (error) throw toAppError(error, "AI DÖF kayıtları oluşturulamadı. Hiçbir kayıt oluşturulmadı.");
  return data as {
    analysisId: string | null;
    items: Array<{ suggestionId: string; capaId: string; capaNumber: string }>;
    duplicate: boolean;
    atomic: boolean;
  };
}
