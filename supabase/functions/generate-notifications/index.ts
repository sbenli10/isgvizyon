import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { requireCronSecurity, securityErrorResponse } from "../_shared/security.ts";
import { bindCorsRequest, getCorsHeaders } from "../_shared/cors.ts";


serve(async (req) => {
  bindCorsRequest(req);
  // Handle CORS
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: getCorsHeaders(req) });
  }

  try {
    await requireCronSecurity(req, "generate-notifications", "NOTIFICATION_CRON_SECRET", { rateLimit: 4, rateWindowSeconds: 60 });
    // Create Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Call the master notification generator function
    const { data, error } = await supabase.rpc("generate_all_notifications");

    if (error) {
      throw error;
    }

    let cleaned = 0;
    for (let i = 0; i < 4; i += 1) {
      const { data: deleted, error: cleanupError } = await supabase.rpc("cleanup_notifications_batch", {
        p_limit: 5000,
      });
      if (cleanupError) {
        console.error("Notification retention batch failed", cleanupError.message);
        break;
      }
      const batchCount = typeof deleted === "number" ? deleted : 0;
      cleaned += batchCount;
      if (batchCount < 5000) break;
    }

    console.log("Notifications generated:", data, "cleaned:", cleaned);

    return new Response(
      JSON.stringify({
        success: true,
        message: "Notifications generated successfully",
        data,
      }),
      {
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        status: 200,
      }
    );
  } catch (error) {
    if (error instanceof Error && error.name === "SecurityError") return securityErrorResponse(req, error);
    // ✅ Type guard ile düzelt
    const errorMessage = error instanceof Error 
      ? error.message 
      : String(error);

    console.error("Error generating notifications:", errorMessage);

    return new Response(
      JSON.stringify({
        success: false,
        error: "Bildirimler oluşturulamadı.",
        code: "internal_error",
      }),
      {
        headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
        status: 500,
      }
    );
  }
});
