import imageCompression from 'browser-image-compression';

const SAFE_COMPRESSIBLE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_IMAGE_OPTIMIZATION_BYTES = 25 * 1024 * 1024;

export const optimizeImage = async (file: File): Promise<File> => {
  const normalizedMime = (file.type || '').toLowerCase();

  // Sadece guvenli raster gorselleri sikistir; SVG veya belge turlerini oldugu gibi birak
  if (!SAFE_COMPRESSIBLE_IMAGE_MIME_TYPES.has(normalizedMime)) {
    return file;
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_OPTIMIZATION_BYTES) {
    return file;
  }

  // Sikistirma kurallari
  const options = {
    maxSizeMB: 0.6,          // Maksimum 600 KB boyut
    maxWidthOrHeight: 1920,  // Full HD boyutlarina kucult
    useWebWorker: true,      // Kullanicinin ekranini dondurma
    fileType: 'image/jpeg',  // PNG'leri JPEG'e cevirerek ekstra alan kazan
    initialQuality: 0.85,    // Gozle gorulur kalite kaybi olmadan %85 kalite
  };

  try {
    const compressedBlob = await imageCompression(file, options);

    return new File([compressedBlob], file.name.replace(/\.[^/.]+$/, '.jpg'), {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } catch (error) {
    console.error('Görsel sıkıştırılamadı, orijinal dosya kullanılacak:', error);
    return file;
  }
};
