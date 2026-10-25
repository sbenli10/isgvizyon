import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/lib/supabase";
import { INSPECTION_BUCKET, MAX_INSPECTION_PHOTO_BYTES, validatePhoto } from "@/lib/inspectionRules";
import { persistDraftPhoto } from "./inspectionDraftService";
import type { DraftPhoto } from "@/types/inspection";
import { AppError, toAppError } from "@/lib/errors";

async function prepare(asset: ImagePicker.ImagePickerAsset, draftId: string, currentCount: number): Promise<DraftPhoto> {
  let uri = asset.uri; let mimeType = asset.mimeType || "image/jpeg"; let size = asset.fileSize ?? new File(uri).size;
  if (size > MAX_INSPECTION_PHOTO_BYTES || asset.width > 1600) {
    const result = await manipulateAsync(uri, [{ resize: { width: 1600 } }], { compress: 0.72, format: SaveFormat.JPEG });
    uri = result.uri; mimeType = "image/jpeg"; size = new File(uri).size;
  }
  const error = validatePhoto({ mimeType, size }, currentCount); if (error) throw new AppError("data", error);
  const extension = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : mimeType.includes("hei") ? "heic" : "jpg";
  const localUri = await persistDraftPhoto(draftId, uri, extension);
  return { id: randomUUID(), localUri, mimeType, size, description: "", uploadedPath: null };
}
export async function takeInspectionPhoto(draftId: string, count: number) {
  const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) throw new AppError("camera", "Kamera izni verilmedi.");
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1, exif: true });
  const asset = result.assets?.[0]; if (result.canceled || !asset) return null; return prepare(asset, draftId, count);
}
export async function pickInspectionPhoto(draftId: string, count: number) {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync(); if (!permission.granted) throw new AppError("camera", "Fotoğraf erişim izni verilmedi.");
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: false, quality: 1, exif: true, allowsMultipleSelection: false });
  const asset = result.assets?.[0]; if (result.canceled || !asset) return null; return prepare(asset, draftId, count);
}
export async function uploadInspectionPhoto(photo: DraftPhoto, userId: string, workspaceId: string, clientMutationId: string) {
  if (photo.uploadedPath) return photo.uploadedPath;
  const ext = photo.mimeType.includes("png") ? "png" : photo.mimeType.includes("webp") ? "webp" : photo.mimeType.includes("hei") ? "heic" : "jpg";
  const path = `${userId}/${workspaceId}/${clientMutationId}/${photo.id}.${ext}`;
  const body = await new File(photo.localUri).arrayBuffer();
  const { error } = await supabase.storage.from(INSPECTION_BUCKET).upload(path, body, { contentType: photo.mimeType, upsert: true });
  if (error) throw toAppError(error, "Fotoğraf yüklenemedi."); return path;
}
