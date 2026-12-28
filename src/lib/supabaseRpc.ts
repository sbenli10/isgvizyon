import { supabase } from "@/integrations/supabase/client";

export interface SupabaseErrorLike {
  message?: string;
  code?: string;
  status?: number;
  details?: string;
  hint?: string;
}

export interface UntypedRpcResponse<T = unknown> {
  data: T | null;
  error: SupabaseErrorLike | null;
}

type RpcInvoker = (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<UntypedRpcResponse<unknown>>;

type UntypedTableClient = {
  from: (table: string) => ReturnType<typeof supabase.from>;
};

/**
 * Typed wrapper for live PostgreSQL RPC functions that are not yet present in
 * generated `src/integrations/supabase/types.ts`, avoiding `supabase as any`.
 */
export async function callUntypedRpc<T = unknown>(
  fn: string,
  args?: Record<string, unknown>,
): Promise<UntypedRpcResponse<T>> {
  const rpc = supabase.rpc as unknown as RpcInvoker;
  const response = await (args === undefined ? rpc.call(supabase, fn) : rpc.call(supabase, fn, args));
  return response as UntypedRpcResponse<T>;
}

/**
 * Typed escape hatch for tables added in later migrations that are not yet
 * reflected in generated `src/integrations/supabase/types.ts`, avoiding `supabase as any`.
 */
export function fromUntypedTable(table: string) {
  return (supabase as unknown as UntypedTableClient).from(table);
}
