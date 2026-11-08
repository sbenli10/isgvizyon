import { File } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { AppError } from "@/lib/errors";
import { buildAiCapaReportHtml, type AiCapaReportInput } from "@/lib/aiCapaReport";

async function readPhotoDataUri(photoUri?: string) {
  if (!photoUri) return undefined;
  const file = new File(photoUri);
  if (!file.exists) throw new AppError("data", "Rapor fotoğrafı cihazda bulunamadı.");
  return `data:image/jpeg;base64,${await file.base64()}`;
}

export async function createAndShareAiCapaReport(input: AiCapaReportInput, photoUri?: string, itemPhotoUris: Array<string | undefined> = []) {
  let photoDataUri: string | undefined;
  if (photoUri) {
    photoDataUri = await readPhotoDataUri(photoUri);
  }
  const items = await Promise.all(input.items.map(async (item, index) => ({ ...item, photoDataUri: await readPhotoDataUri(itemPhotoUris[index]) })));
  const html = buildAiCapaReportHtml({ ...input, items, photoDataUri });
  const result = await Print.printToFileAsync({ html, base64: false });
  if (!await Sharing.isAvailableAsync()) throw new AppError("data", "Bu cihazda dosya paylaşımı kullanılamıyor.");
  await Sharing.shareAsync(result.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "DÖF raporunu paylaş" });
  return result.uri;
}
