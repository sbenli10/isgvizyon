import { bindCorsRequest, createServiceClient, jsonResponse } from "../_shared/certificate-utils.ts";
import { handleCorsPreflight } from "../_shared/cors.ts";

import { requirePublicRequestSecurity, securityErrorResponse } from "../_shared/security.ts";

Deno.serve(async (req) => {
  bindCorsRequest(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    await requirePublicRequestSecurity(req, {
      functionName: "certificates-verify",
      allowedMethods: ["GET"],
      rateLimit: 30,
      rateWindowSeconds: 60,
    });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  try {
    const url = new URL(req.url);
    const verificationCode = url.searchParams.get("code")?.trim();
    if (!verificationCode) {
      return jsonResponse({ error: "code is required" }, 400);
    }
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(verificationCode)) {
      return jsonResponse({ error: "Invalid verification code" }, 400, req);
    }

    const supabase = createServiceClient();
    const { data: participant, error } = await supabase
      .from("certificate_participants")
      .select("*, certificates(*)")
      .eq("verification_code", verificationCode)
      .single();

    if (error || !participant) {
      return jsonResponse({ error: "Certificate not found" }, 404);
    }

    const { data: latestJob } = await supabase
      .from("certificate_jobs")
      .select("status, progress, completed_at")
      .eq("certificate_id", participant.certificate_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .single();

    return jsonResponse({
      participant: {
        name: participant.name,
        job_title: participant.job_title,
        certificate_no: participant.certificate_no,
        verification_code: participant.verification_code,
      },
      certificate: {
        training_name: participant.certificates?.training_name ?? null,
        training_date: participant.certificates?.training_date ?? null,
        training_duration: participant.certificates?.training_duration ?? null,
        certificate_type: participant.certificates?.certificate_type ?? null,
        validity_date: participant.certificates?.validity_date ?? null,
        company_name: participant.certificates?.company_name ?? null,
        trainer_names: participant.certificates?.trainer_names ?? [],
        created_at: participant.certificates?.created_at ?? null,
      },
      latestJob,
      verified: true,
    });
  } catch (error) {
    return jsonResponse({ error: "İşlem tamamlanamadı.", code: "internal_error" }, 500);
  }
});
