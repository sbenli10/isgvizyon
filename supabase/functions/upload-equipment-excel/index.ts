// supabase/functions/upload-equipment-excel/index.ts

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.8";
import { bindCorsRequest, getCorsHeaders, handleCorsPreflight } from "../_shared/cors.ts";
import { requireOrganizationAccess, requireUserSecurity, securityErrorResponse } from "../_shared/security.ts";
interface EquipmentRow {
  equipment_name: string;
  equipment_type: string;
  quantity: number;
  location: string;
  next_inspection_date: string | null;
  status: string;
  responsible_person: string | null;
}

const VALID_TYPES = ["Yangın", "İlk Yardım", "Tahliye", "Koruma"];
const VALID_STATUS = ["active", "maintenance", "retired"];
const MAX_EQUIPMENT_ROWS = 500;
const MAX_QUANTITY = 100_000;

const sanitizeString = (value: unknown, maxLength = 200): string | null => {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\x00-\x1f\x7f]/g, " ")
    .trim()
    .slice(0, maxLength);
  if (!cleaned) return null;
  // Excel/CSV formül enjeksiyonunu (DDE / formula injection) nötralize et
  return /^[=+\-@]/.test(cleaned) ? `'${cleaned}` : cleaned;
};

const excelSerialToISO = (serial: number): string | null => {
  if (!Number.isFinite(serial) || serial < 1 || serial > 2958465) return null;
  const utcDays = Math.floor(serial - 25569);
  const utcValue = utcDays * 86400;
  const date = new Date(utcValue * 1000);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().split("T")[0];
};

const normalizeDate = (value: unknown): string | null => {
  if (!value) return null;

  if (typeof value === "number") {
    return excelSerialToISO(value);
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return trimmed;
    }

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().split("T")[0];
    }
  }

  return null;
};

serve(async (req) => {
  bindCorsRequest(req);
  const preflight = handleCorsPreflight(req);
  if (preflight) return preflight;
  const corsHeaders = getCorsHeaders(req.headers.get("origin"));

  let security;
  try {
    security = await requireUserSecurity(req, {
      functionName: "upload-equipment-excel",
      maxBodyBytes: 1024 * 1024,
      rateLimit: 10,
    });
  } catch (error) {
    return securityErrorResponse(req, error);
  }

  try {
    const body = await req.json();
    const { planId, equipment } = body ?? {};

    if (typeof planId !== "string" || !/^[0-9a-f-]{36}$/i.test(planId)) {
      return new Response(
        JSON.stringify({ success: false, error: "Geçerli bir planId zorunludur." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!Array.isArray(equipment) || equipment.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "Ekipman listesi boş olamaz." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (equipment.length > MAX_EQUIPMENT_ROWS) {
      return new Response(
        JSON.stringify({
          success: false,
          error: `Tek seferde en fazla ${MAX_EQUIPMENT_ROWS} ekipman satırı yüklenebilir.`,
        }),
        { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { autoRefreshToken: false, persistSession: false } },
    );

    const { data: planData, error: planError } = await supabase
      .from("adep_plans")
      .select("id, user_id, org_id")
      .eq("id", planId)
      .single();

    if (planError || !planData) {
      return new Response(
        JSON.stringify({ success: false, error: "Plan bulunamadı." }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (planData.user_id !== security.user.id) {
      try {
        requireOrganizationAccess(security, planData.org_id);
      } catch (error) {
        return securityErrorResponse(req, error);
      }
    }

    const validated: Array<EquipmentRow & { plan_id: string }> = [];
    const errors: string[] = [];
    const seenKeys = new Set<string>();

    for (let i = 0; i < equipment.length; i++) {
      const row = equipment[i] ?? {};
      const rowNum = i + 1;
      const rowErrors: string[] = [];

      const equipmentName = sanitizeString(row.equipment_name, 200);
      const location = sanitizeString(row.location, 200);
      const responsible = sanitizeString(row.responsible_person, 150);
      const type = sanitizeString(row.equipment_type, 50);
      const status = sanitizeString(row.status, 30) || "active";
      const quantity = Number(row.quantity);
      const nextInspection = normalizeDate(row.next_inspection_date);

      if (!equipmentName) rowErrors.push(`Satır ${rowNum}: equipment_name zorunludur`);
      if (!location) rowErrors.push(`Satır ${rowNum}: location zorunludur`);
      if (!VALID_TYPES.includes(type || "")) rowErrors.push(`Satır ${rowNum}: geçersiz equipment_type`);
      if (!VALID_STATUS.includes(status)) rowErrors.push(`Satır ${rowNum}: geçersiz status`);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
        rowErrors.push(`Satır ${rowNum}: quantity 1 ile ${MAX_QUANTITY} arasında tam sayı olmalıdır`);
      }

      if (equipmentName && location) {
        const dedupeKey = `${equipmentName.toLowerCase()}::${location.toLowerCase()}`;
        if (seenKeys.has(dedupeKey)) {
          rowErrors.push(`Satır ${rowNum}: yüklenen dosyada mükerrer ekipman kaydı`);
        } else {
          seenKeys.add(dedupeKey);
        }
      }

      if (rowErrors.length > 0) {
        errors.push(...rowErrors);
        continue;
      }

      validated.push({
        plan_id: planId,
        equipment_name: equipmentName!,
        equipment_type: type!,
        quantity,
        location: location!,
        next_inspection_date: nextInspection,
        status,
        responsible_person: responsible,
      });
    }

    if (errors.length > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Doğrulama başarısız oldu.",
          details: errors.slice(0, 50),
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Tek sorguda mükerrer kontrolü (N+1 yerine)
    const { data: existingRows, error: existingError } = await supabase
      .from("adep_equipment_inventory")
      .select("equipment_name, location")
      .eq("plan_id", planId);

    if (existingError) throw existingError;

    const existingKeys = new Set(
      (existingRows ?? []).map(
        (item: { equipment_name?: string | null; location?: string | null }) =>
          `${String(item.equipment_name ?? "").toLowerCase()}::${String(item.location ?? "").toLowerCase()}`,
      ),
    );

    const duplicates = validated.filter((row) =>
      existingKeys.has(`${row.equipment_name.toLowerCase()}::${row.location.toLowerCase()}`),
    );

    if (duplicates.length > 0) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Bu planda aynı ad ve konumla kayıtlı ekipman zaten bulunuyor.",
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const chunkSize = 100;
    let totalInserted = 0;

    for (let i = 0; i < validated.length; i += chunkSize) {
      const chunk = validated.slice(i, i + chunkSize);
      const { data, error } = await supabase
        .from("adep_equipment_inventory")
        .insert(chunk)
        .select("id");

      if (error) throw error;
      totalInserted += data?.length ?? 0;
    }

    return new Response(
      JSON.stringify({
        success: true,
        insertedCount: totalInserted,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("upload-equipment-excel error:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: "Ekipman listesi yüklenemedi. Lütfen dosya formatını kontrol edip tekrar deneyin.",
        code: "internal_error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
