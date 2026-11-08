import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import { persistAiCapaPhoto } from "./aiCapaDraftService";
import type { DraftPhoto } from "@/types/inspection";
import { readAiCapaArrayBuffer } from "@/lib/aiCapaFiles";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const BUCKET = "capa-evidence";

export async function selectAiCapaPhoto(draftId: string, camera: boolean): Promise<DraftPhoto | null> {
  const permission = camera
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new AppError("camera", camera ? "Kamera izni verilmedi." : "Fotoğraf erişim izni verilmedi.");
  const result = camera
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1, exif: false })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false, allowsMultipleSelection: false });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  const encoded = await manipulateAsync(asset.uri, [{ resize: { width: 1600 } }], { compress: 0.72, format: SaveFormat.JPEG });
  const size = (await readAiCapaArrayBuffer(encoded.uri)).byteLength;
  if (size < 1 || size > MAX_PHOTO_BYTES) throw new AppError("data", "Fotoğraf 5 MB sınırını aşmamalıdır.");
  return { id: randomUUID(), localUri: await persistAiCapaPhoto(draftId, encoded.uri), mimeType: "image/jpeg", size, description: "", uploadedPath: null };
}

async function uploadPhoto(photo: DraftPhoto, path: string, message: string) {
  if (photo.uploadedPath === path) return path;
  const body = await readAiCapaArrayBuffer(photo.localUri);
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: "image/jpeg", upsert: false });
  if (error) throw toAppError(error, message);
  return path;
}

export function uploadAiCapaPhoto(photo: DraftPhoto, userId: string, workspaceId: string, analysisId: string) {
  return uploadPhoto(photo, `${workspaceId}/${userId}/ai-capa/${analysisId}/${photo.id}.jpg`, "Fotoğraf yüklenemedi.");
}

export function uploadManualCapaPhoto(photo: DraftPhoto, userId: string, workspaceId: string, batchId: string) {
  return uploadPhoto(photo, `${workspaceId}/${userId}/manual-capa/${batchId}/${photo.id}.jpg`, "DÖF kanıt fotoğrafı yüklenemedi.");
}

export function uploadFindingCapaPhoto(photo: DraftPhoto, userId: string, workspaceId: string, batchId: string, suggestionId: string) {
  return uploadPhoto(photo, `${workspaceId}/${userId}/manual-capa/${batchId}/${suggestionId}/${photo.id}.jpg`, "Bulgu fotoğrafı yüklenemedi.");
}

export async function removeAiCapaPhoto(path: string | null | undefined) {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}
