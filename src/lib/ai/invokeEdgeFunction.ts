import { supabase } from "@/integrations/supabase/client";

interface EdgeFunctionFailure {
  success?: false;
  error?: {
    code?: string;
    message?: string;
    details?: string;
  };
}

export async function invokeEdgeFunction<TResponse, TBody extends object = Record<string, unknown>>(
  name: string,
  body: TBody,
): Promise<TResponse> {
  const { data, error } = await supabase.functions.invoke(name, { body });

  if (error) {
    throw Object.assign(new Error(error.message || "Sunucu isteği tamamlanamadı."), {
      status: (error as { status?: number }).status,
    });
  }

  const payload = (data ?? null) as (TResponse & EdgeFunctionFailure) | null;
  if (!payload) {
    throw new Error("Sunucudan boş yanıt alındı.");
  }

  if (payload.success === false) {
    const code = payload.error?.code ? `[${payload.error.code}] ` : "";
    const details = payload.error?.details ? ` ${payload.error.details}` : "";
    throw new Error(`${code}${payload.error?.message || "Sunucu tarafı istek tamamlanamadı."}${details}`.trim());
  }

  return payload as TResponse;
}
