import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { bindCorsRequest, handleCorsPreflight, jsonResponse as corsJsonResponse } from "../_shared/cors.ts";
import {
  validateUploadMetadata,
  validateUploadedFileBytes,
  type AllowedUploadExtension,
} from "../_shared/file_upload_guard.ts";
import { requirePublicRequestSecurity, securityErrorResponse } from "../_shared/security.ts";

const MAX_PORTAL_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const PORTAL_ALLOWED_EXTENSIONS: readonly AllowedUploadExtension[] = [
  "pdf",
  "jpg",
  "jpeg",
  "png",
  "webp",
  "docx",
];

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

serve(async (req) => {
  bindCorsRequest(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const jsonResponse = (status: number, payload: unknown) => corsJsonResponse(status, payload, req);

  try {
    await requirePublicRequestSecurity(req, {
      functionName: "osgb-client-portal-upload",
      allowedMethods: ["POST"],
      contentTypes: ["multipart/form-data"],
      maxBodyBytes: MAX_PORTAL_FILE_BYTES + 256 * 1024,
      rateLimit: 8,
      rateWindowSeconds: 300,
    });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(500, { success: false, error: "Sunucu yapılandırması eksik." });
    }
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const formData = await req.formData();
    const token = String(formData.get("token") || "").trim();
    const note = String(formData.get("note") || "").trim().slice(0, 1000) || null;
    const submittedByName = String(formData.get("submittedByName") || "").trim().slice(0, 150) || null;
    const submittedByEmail = String(formData.get("submittedByEmail") || "").trim().slice(0, 200) || null;
    const requiredDocumentId = String(formData.get("requiredDocumentId") || "").trim() || null;
    const file = formData.get("file");

    if (!token || !(file instanceof File)) {
      return jsonResponse(400, { success: false, error: "Portal anahtarı ve dosya zorunludur." });
    }

    // 1) Dosyayı belleğe almadan önce ad, uzantı, MIME ve boyut ön kontrolü
    const preCheck = validateUploadMetadata({
      fileName: file.name,
      declaredMimeType: file.type,
      fileSize: file.size,
      maxBytes: MAX_PORTAL_FILE_BYTES,
      allowedExtensions: PORTAL_ALLOWED_EXTENSIONS,
    });
    if (!preCheck.ok) {
      return jsonResponse(preCheck.status, {
        success: false,
        code: preCheck.code,
        error: preCheck.message,
      });
    }

    // 2) Portal linkini ve yetki kapsamını dosyayı belleğe almadan önce doğrula
    //    Öncelikle SHA-256 access_token_hash ile ara; geçiş penceresinde kontrollü legacy fallback uygula.
    const tokenHash = await sha256Hex(token);
    let { data: link, error: linkError } = await supabase
      .from("osgb_client_portal_links")
      .select("id, organization_id, company_id, portal_status, expires_at")
      .eq("access_token_hash", tokenHash)
      .eq("portal_status", "active")
      .maybeSingle();

    if (linkError) throw linkError;

    if (!link) {
      const legacyLookup = await supabase
        .from("osgb_client_portal_links")
        .select("id, organization_id, company_id, portal_status, expires_at")
        .eq("access_token", token)
        .eq("portal_status", "active")
        .maybeSingle();
      if (legacyLookup.error) throw legacyLookup.error;
      link = legacyLookup.data;
    }

    if (!link) {
      return jsonResponse(404, { success: false, error: "Portal linki bulunamadı veya pasif." });
    }
    if (link.expires_at && new Date(link.expires_at) <= new Date()) {
      return jsonResponse(400, { success: false, error: "Portal linkinin süresi dolmuş." });
    }

    if (requiredDocumentId) {
      const { data: requiredDocument, error: documentError } = await supabase
        .from("osgb_required_documents")
        .select("id")
        .eq("organization_id", link.organization_id)
        .eq("company_id", link.company_id)
        .eq("id", requiredDocumentId)
        .maybeSingle();

      if (documentError) throw documentError;
      if (!requiredDocument) {
        return jsonResponse(400, { success: false, error: "Seçilen evrak bu firma ile eşleşmiyor." });
      }
    }

    // 3) Magic-byte, OOXML arşiv bombası ve uzantı/MIME/içerik üçlü doğrulaması
    const bytes = new Uint8Array(await file.arrayBuffer());
    const verified = validateUploadedFileBytes({
      fileName: file.name,
      declaredMimeType: file.type,
      fileSize: file.size,
      bytes,
      maxBytes: MAX_PORTAL_FILE_BYTES,
      allowedExtensions: PORTAL_ALLOWED_EXTENSIONS,
    });
    if (!verified.ok) {
      return jsonResponse(verified.status, {
        success: false,
        code: verified.code,
        error: verified.message,
      });
    }

    const safeFileName = `${verified.safeBaseName}.${verified.extension}`;
    const storagePath = `${link.organization_id}/${link.company_id}/${Date.now()}-${safeFileName}`;

    const { error: uploadError } = await supabase.storage
      .from("osgb-client-portal")
      .upload(storagePath, bytes, {
        contentType: verified.canonicalMimeType,
        upsert: false,
      });

    if (uploadError) throw uploadError;

    const { data: uploadRecord, error: insertError } = await supabase
      .from("osgb_client_portal_uploads")
      .insert({
        organization_id: link.organization_id,
        portal_link_id: link.id,
        company_id: link.company_id,
        required_document_id: requiredDocumentId,
        file_name: safeFileName,
        file_path: storagePath,
        mime_type: verified.canonicalMimeType,
        file_size: bytes.byteLength,
        note,
        submitted_by_name: submittedByName,
        submitted_by_email: submittedByEmail,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    if (requiredDocumentId) {
      const { error: documentUpdateError } = await supabase
        .from("osgb_required_documents")
        .update({
          status: "submitted",
          updated_at: new Date().toISOString(),
        })
        .eq("organization_id", link.organization_id)
        .eq("company_id", link.company_id)
        .eq("id", requiredDocumentId);

      if (documentUpdateError) throw documentUpdateError;
    }

    return jsonResponse(200, {
      success: true,
      uploadId: uploadRecord.id,
      fileName: safeFileName,
    });
  } catch (error) {
    console.error("osgb-client-portal-upload error:", error instanceof Error ? error.name : "unknown");
    return jsonResponse(500, {
      success: false,
      code: "upload_failed",
      error: "Dosya yükleme işlemi tamamlanamadı. Lütfen daha sonra tekrar deneyin.",
    });
  }
});
