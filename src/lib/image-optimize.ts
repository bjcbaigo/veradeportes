// Optimización de imágenes en cliente antes de subir.
// - Corrige orientación EXIF
// - Lienzo cuadrado de 1000–1600px, sin agrandar ni recortar el contenido
// - Compresión adaptativa JPG, sin aumentar archivos JPEG ya pequeños

const MAX_SIDE = 1600;
const TARGET_BYTES = 500 * 1024;
const QUALITIES = [0.82, 0.74, 0.66, 0.58];

export type OptimizedImage = {
  file: File;
  previewUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  lowResolution: boolean;
};

export async function optimizeImage(input: File): Promise<OptimizedImage> {
  // El navegador aplica EXIF al decodificar; no volver a rotar el bitmap.
  const bitmap = await createImageBitmap(input);
  const srcW = bitmap.width;
  const srcH = bitmap.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);
  const outW = Math.max(1000, drawW, drawH);
  const outH = outW;

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas no disponible");
  ctx.imageSmoothingQuality = "high";
  // Fondo uniforme para imágenes con transparencia al convertirlas a JPEG.
  ctx.fillStyle = "#e5e7eb";
  ctx.fillRect(0, 0, outW, outH);

  // Contain centrado: el lienzo puede crecer, los píxeles del producto no.
  ctx.drawImage(bitmap, (outW - drawW) / 2, (outH - drawH) / 2, drawW, drawH);
  bitmap.close?.();

  let blob: Blob | undefined;
  for (const quality of QUALITIES) {
    const candidate = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("No se pudo comprimir"))),
        "image/jpeg",
        quality,
      );
    });
    if (!blob || candidate.size < blob.size) blob = candidate;
    if (blob.size <= TARGET_BYTES) break;
  }
  if (!blob) throw new Error("No se pudo comprimir");

  // El objetivo es orientativo: no bajar la resolución ni degradar más la foto.
  // Si el JPEG original ya ocupa menos y no necesitaba reducción, conservarlo.
  if (/^image\/jpe?g$/i.test(input.type) && scale === 1 && srcW === outW && srcH === outH && input.size < blob.size) {
    blob = input;
  }

  const baseName = (input.name || "foto").replace(/\.[^.]+$/, "");
  const file = new File([blob], `${baseName}.jpg`, {
    type: "image/jpeg",
    lastModified: Date.now(),
  });

  return {
    file,
    previewUrl: URL.createObjectURL(file),
    originalBytes: input.size,
    optimizedBytes: file.size,
    width: outW,
    height: outH,
    lowResolution: Math.min(srcW, srcH) < 1000,
  };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
