import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { AppError } from "@/lib/errors";
import { buildAiCapaReportHtml, type AiCapaReportInput } from "@/lib/aiCapaReport";
import { readAiCapaBase64 } from "@/lib/aiCapaFiles";

async function readPhotoDataUri(photoUri?: string) {
  if (!photoUri) return undefined;
  try {
    return `data:image/jpeg;base64,${await readAiCapaBase64(photoUri)}`;
  } catch {
    throw new AppError("data", "Rapor fotoğrafı cihazda bulunamadı.");
  }
}

export async function createAndShareAiCapaReport(input: AiCapaReportInput, photoUri?: string, itemPhotoUris: Array<string[] | undefined> = []) {
  let photoDataUri: string | undefined;
  if (photoUri) {
    photoDataUri = await readPhotoDataUri(photoUri);
  }
  const items = await Promise.all(input.items.map(async (item, index) => ({ ...item, photoDataUris: await Promise.all((itemPhotoUris[index] ?? []).slice(0, 4).map((uri) => readPhotoDataUri(uri))) as string[] })));
  const html = buildAiCapaReportHtml({ ...input, items, photoDataUri });
  const result = await Print.printToFileAsync({ html, base64: false });
  if (!await Sharing.isAvailableAsync()) throw new AppError("data", "Bu cihazda dosya paylaşımı kullanılamıyor.");
  await Sharing.shareAsync(result.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "DÖF raporunu paylaş" });
  return result.uri;
}
