import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { randomUUID } from "expo-crypto";
import { supabase } from "@/lib/supabase";
import { AppError, toAppError } from "@/lib/errors";
import { persistIncidentFile } from "./incidentDraftService";
import type { IncidentDraftFile } from "@/types/incident";

export const INCIDENT_MAX_FILE_SIZE = 5 * 1024 * 1024;
export const INCIDENT_MAX_FILES = 6;

export function validateIncidentFile(mimeType: string, size: number) {
  if (!["image/jpeg", "application/pdf"].includes(mimeType)) throw new AppError("data", "Yalnızca JPEG fotoğraf veya PDF belgesi eklenebilir.");
  if (size <= 0 || size > INCIDENT_MAX_FILE_SIZE) throw new AppError("data", "Dosya 5 MB’dan küçük olmalıdır.");
}

export async function selectIncidentPhoto(draftId: string, camera: boolean): Promise<IncidentDraftFile | null> {
  const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) throw new AppError("camera", camera ? "Kamera izni verilmedi." : "Fotoğraf erişim izni verilmedi.");
  const result = camera
    ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1, exif: false })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, exif: false });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  const converted = await manipulateAsync(asset.uri, [{ resize: { width: 1600 } }], { compress: 0.72, format: SaveFormat.JPEG });
  const size = new File(converted.uri).size;
  validateIncidentFile("image/jpeg", size);
  return { id: randomUUID(), localUri: await persistIncidentFile(draftId, converted.uri, "jpg"), fileName: `olay-${Date.now()}.jpg`, mimeType: "image/jpeg", size, category: "photo", uploadedPath: null };
}

export async function selectIncidentPdf(draftId: string): Promise<IncidentDraftFile | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  const size = asset.size ?? new File(asset.uri).size;
  validateIncidentFile(asset.mimeType ?? "application/pdf", size);
  return { id: randomUUID(), localUri: await persistIncidentFile(draftId, asset.uri, "pdf"), fileName: asset.name.slice(0, 120), mimeType: "application/pdf", size, category: "document", uploadedPath: null };
}

export async function uploadIncidentFile(file: IncidentDraftFile, userId: string, workspaceId: string, mutationId: string) {
  validateIncidentFile(file.mimeType, file.size);
  const extension = file.mimeType === "application/pdf" ? "pdf" : "jpg";
  const path = `${workspaceId}/${userId}/${mutationId}/${file.id}.${extension}`;
  const body = await new File(file.localUri).arrayBuffer();
  const { error } = await supabase.storage.from("incident-files").upload(path, body, { contentType: file.mimeType, upsert: true });
  if (error) throw toAppError(error, "Olay dosyası yüklenemedi.");
  return path;
}

export async function removeIncidentFiles(paths: string[]) {
  if (paths.length) await supabase.storage.from("incident-files").remove(paths);
}

