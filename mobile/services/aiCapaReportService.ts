import { File } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { AppError } from "@/lib/errors";
import { buildAiCapaReportHtml, type AiCapaReportInput } from "@/lib/aiCapaReport";

export async function createAndShareAiCapaReport(input: AiCapaReportInput, photoUri?: string) {
  let photoDataUri: string | undefined;
  if (photoUri) {
    const file = new File(photoUri);
    if (!file.exists) throw new AppError("data", "Rapor fotoğrafı cihazda bulunamadı.");
    photoDataUri = `data:image/jpeg;base64,${await file.base64()}`;
  }
  const html = buildAiCapaReportHtml({ ...input, photoDataUri });
  const result = await Print.printToFileAsync({ html, base64: false });
  if (!await Sharing.isAvailableAsync()) throw new AppError("data", "Bu cihazda dosya paylaşımı kullanılamıyor.");
  await Sharing.shareAsync(result.uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: "DÖF raporunu paylaş" });
  return result.uri;
}
