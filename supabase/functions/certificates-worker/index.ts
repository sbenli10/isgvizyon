import { bindCorsRequest, jsonResponse } from "../_shared/certificate-utils.ts";
import { handleCorsPreflight } from "../_shared/cors.ts";
import { normalizeWorkerConcurrency, runCertificateWorker } from "../_shared/certificate-worker-runner.ts";
import { requireCronSecurity, securityErrorResponse } from "../_shared/security.ts";

function normalizeText(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

Deno.serve(async (req) => {
  bindCorsRequest(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;

  try {
    await requireCronSecurity(req, "certificates-worker", "CERTIFICATE_WORKER_SECRET", { rateLimit: 20, rateWindowSeconds: 60 });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  try {
    const { jobId, concurrency = 2 } = await req.json();
    const normalizedJobId = normalizeText(jobId);
    const normalizedConcurrency = normalizeWorkerConcurrency(concurrency, 2);

    if (!normalizedJobId) {
      return jsonResponse({ error: "jobId is required" }, 400);
    }

    const result = await runCertificateWorker(normalizedJobId, normalizedConcurrency, { maxBatches: 1 });
    return jsonResponse(result);
  } catch (error) {
    console.error("certificates-worker failed", error);
    return jsonResponse({ error: "İşlem tamamlanamadı.", code: "internal_error" }, 500);
  }
});
