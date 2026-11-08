import { Directory, File, Paths } from "expo-file-system";

export async function persistAiCapaFile(draftId: string, sourceUri: string) {
  const root = new Directory(Paths.document, "ai-capa-drafts");
  root.create({ idempotent: true, intermediates: true });
  const folder = new Directory(root, draftId);
  folder.create({ idempotent: true, intermediates: true });
  const target = new File(folder, `${Date.now()}-${Math.random().toString(16).slice(2)}.jpg`);
  await new File(sourceUri).copy(target);
  return target.uri;
}

export function deleteAiCapaFile(uri: string | null | undefined) {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Geçici dosya temizliği ana akışı durdurmaz.
  }
}

export function deleteAiCapaDirectory(draftId: string) {
  const directory = new Directory(Paths.document, "ai-capa-drafts", draftId);
  if (directory.exists) directory.delete();
}

export async function readAiCapaArrayBuffer(uri: string) {
  return new File(uri).arrayBuffer();
}

export async function readAiCapaBase64(uri: string) {
  const file = new File(uri);
  if (!file.exists) throw new Error("Rapor fotoğrafı cihazda bulunamadı.");
  return file.base64();
}
