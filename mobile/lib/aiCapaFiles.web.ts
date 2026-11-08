async function fetchBlob(uri: string) {
  const response = await fetch(uri);
  if (!response.ok) throw new Error("Fotoğraf tarayıcıda okunamadı.");
  return response.blob();
}

function blobToDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Fotoğraf dönüştürülemedi."));
    reader.onerror = () => reject(new Error("Fotoğraf tarayıcıda okunamadı."));
    reader.readAsDataURL(blob);
  });
}

export async function persistAiCapaFile(_draftId: string, sourceUri: string) {
  if (sourceUri.startsWith("data:")) return sourceUri;
  return blobToDataUrl(await fetchBlob(sourceUri));
}

export function deleteAiCapaFile(uri: string | null | undefined) {
  if (uri?.startsWith("blob:")) URL.revokeObjectURL(uri);
}

export function deleteAiCapaDirectory(_draftId: string) {
  // Web fotoğrafları SQLite taslak payload'ında data URL olarak tutulur.
}

export async function readAiCapaArrayBuffer(uri: string) {
  return (await fetchBlob(uri)).arrayBuffer();
}

export async function readAiCapaBase64(uri: string) {
  const dataUrl = uri.startsWith("data:") ? uri : await blobToDataUrl(await fetchBlob(uri));
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Fotoğraf verisi geçersiz.");
  return dataUrl.slice(comma + 1);
}
