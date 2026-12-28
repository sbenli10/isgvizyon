import { supabase } from "@/integrations/supabase/client";
import { hasControlCharacters } from "@/lib/formatters";

const STORAGE_REF_PREFIX = "storage://";
const DEFAULT_SIGNED_URL_SECONDS = 60 * 15; // 15 dakika
const MIN_SIGNED_URL_SECONDS = 60;
const MAX_SIGNED_URL_SECONDS = 60 * 60; // En fazla 1 saat

export interface StorageObjectRef {
  bucket: string;
  path: string;
}

export const isSafeStorageObjectPath = (value?: string | null): boolean => {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") || trimmed.endsWith("/")) return false;
  if (trimmed.includes("//") || trimmed.includes("\\")) return false;
  if (/(^|\/)\.\.(\/|$)/.test(trimmed)) return false;
  if (hasControlCharacters(trimmed)) return false;
  return true;
};

export const clampSignedUrlExpiresIn = (requested?: number): number => {
  if (!Number.isFinite(requested)) return DEFAULT_SIGNED_URL_SECONDS;
  return Math.min(MAX_SIGNED_URL_SECONDS, Math.max(MIN_SIGNED_URL_SECONDS, Math.trunc(requested!)));
};

const encodePath = (value: string) =>
  value
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

export const buildStorageObjectRef = (bucket: string, path: string) =>
  `${STORAGE_REF_PREFIX}${encodeURIComponent(bucket)}/${encodePath(path)}`;

export const parseStorageObjectRef = (
  value?: string | null,
  fallbackBucket?: string | null,
): StorageObjectRef | null => {
  if (!value) return null;

  if (value.startsWith(STORAGE_REF_PREFIX)) {
    const rawRef = value.slice(STORAGE_REF_PREFIX.length);
    const slashIndex = rawRef.indexOf("/");
    if (slashIndex === -1) return null;

    const bucket = decodeURIComponent(rawRef.slice(0, slashIndex));
    const path = decodeURIComponent(rawRef.slice(slashIndex + 1));
    if (!bucket || !isSafeStorageObjectPath(path)) return null;
    return { bucket, path };
  }

  try {
    const parsedUrl = new URL(value);
    const match = parsedUrl.pathname.match(/\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+)$/i);
    if (!match) return null;

    const bucket = decodeURIComponent(match[1]);
    const path = decodeURIComponent(match[2]);
    if (!bucket || !isSafeStorageObjectPath(path)) return null;
    return { bucket, path };
  } catch {
    if (!/^https?:\/\//i.test(value) && !value.startsWith("data:") && !value.startsWith("blob:") && fallbackBucket) {
      if (!isSafeStorageObjectPath(value)) return null;
      return { bucket: fallbackBucket, path: value };
    }
    return null;
  }
};

export const resolveStorageObjectUrl = async (
  value?: string | null,
  options?: {
    bucket?: string | null;
    expiresIn?: number;
  },
) => {
  if (!value) return value ?? null;
  if (value.startsWith("data:") || value.startsWith("blob:")) return value;

  const ref = parseStorageObjectRef(value, options?.bucket);
  if (!ref) return value;

  const { data, error } = await supabase.storage
    .from(ref.bucket)
    .createSignedUrl(ref.path, clampSignedUrlExpiresIn(options?.expiresIn));

  if (error || !data?.signedUrl) {
    return null;
  }

  return data.signedUrl;
};

export const resolveStorageObjectUrls = async (
  values: Array<string | null | undefined>,
  options?: {
    bucket?: string | null;
    expiresIn?: number;
  },
) => Promise.all(values.map((value) => resolveStorageObjectUrl(value, options)));
