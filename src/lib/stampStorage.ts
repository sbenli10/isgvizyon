import { supabase } from "@/integrations/supabase/client";

const STAMP_BUCKETS = ["dof-images", "certificate-files", "company-logos"] as const;

function extractStoragePath(value: string, bucket: string) {
  const marker = `/object/public/${bucket}/`;
  const signedMarker = `/object/sign/${bucket}/`;
  if (value.includes(marker)) return decodeURIComponent(value.split(marker)[1]?.split("?")[0] || "");
  if (value.includes(signedMarker)) return decodeURIComponent(value.split(signedMarker)[1]?.split("?")[0] || "");
  if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("data:")) return null;
  return value.replace(/^\/+/, "");
}

export async function resolveStampUrl(stampUrl?: string | null, expiresIn = 3600): Promise<string | null> {
  if (!stampUrl) return null;
  if (stampUrl.startsWith("data:")) return stampUrl;

  for (const bucket of STAMP_BUCKETS) {
    const path = extractStoragePath(stampUrl, bucket) || (!stampUrl.startsWith("http") ? stampUrl : null);
    if (!path) continue;
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
    if (!error && data?.signedUrl) return data.signedUrl;
  }

  if (stampUrl.startsWith("http://") || stampUrl.startsWith("https://")) return stampUrl;
  return null;
}

export async function resolveStampBytes(stampUrl?: string | null): Promise<Uint8Array | null> {
  const resolved = await resolveStampUrl(stampUrl);
  if (!resolved) return null;
  try {
    const response = await fetch(resolved);
    if (!response.ok) return null;
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    console.warn("Kaşe görseli alınamadı", error);
    return null;
  }
}
