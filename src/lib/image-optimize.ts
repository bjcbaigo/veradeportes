// Optimización de imágenes en cliente antes de subir.
// - Corrige orientación EXIF
// - Lienzo cuadrado de 1000–1600px, sin agrandar ni recortar el contenido
// - Compresión adaptativa JPG, sin aumentar archivos JPEG ya pequeños
// - Fondo claro y parejo (gris, sucio) reemplazado por blanco, sin tocar el producto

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
  backgroundCleaned: boolean;
};

const BG_MIN_LIGHT = 200; // el fondo debe ser claro
const BG_MAX_TINT = 24; // y casi neutro
const BG_UNIFORM = 18; // variación tolerada en el borde
const BG_DARKER = 22; // el fondo puede ser hasta esto más oscuro que su color medio
const BG_LIGHTER = 8; // más claro que esto se considera producto (p. ej. zapatilla blanca)

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] ?? 0;
}

/**
 * Reemplaza por blanco el fondo claro y parejo conectado al borde de la foto.
 * No actúa sobre fotos con escena (fondo no uniforme) ni sobre fondos ya blancos.
 * Modifica `data` (RGBA) y devuelve si limpió algo.
 */
export function cleanBackground(data: Uint8ClampedArray, w: number, h: number): boolean {
  if (w < 8 || h < 8) return false;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);
  const ch = (i: number, c: number) => data[i * 4 + c] ?? 0;
  const bg = [0, 1, 2].map((c) => median(border.map((i) => ch(i, c))));
  const [r = 0, g = 0, b = 0] = bg;
  if (Math.min(r, g, b) < BG_MIN_LIGHT || Math.max(r, g, b) - Math.min(r, g, b) > BG_MAX_TINT) return false;
  if (Math.min(r, g, b) >= 253) return false;
  const near = (i: number, tol: number) =>
    Math.abs(ch(i, 0) - r) <= tol && Math.abs(ch(i, 1) - g) <= tol && Math.abs(ch(i, 2) - b) <= tol;
  if (border.filter((i) => near(i, BG_UNIFORM)).length < border.length * 0.9) return false;

  const isBg = (i: number) => {
    for (let c = 0; c < 3; c++) {
      const d = ch(i, c) - (bg[c] ?? 0);
      if (d > BG_LIGHTER || d < -BG_DARKER) return false;
    }
    return true;
  };
  const seen = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  let top = 0;
  for (const i of border) {
    if (!seen[i] && isBg(i)) {
      seen[i] = 1;
      stack[top++] = i;
    }
  }
  let cleaned = 0;
  while (top > 0) {
    const i = stack[--top] ?? 0;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255;
    cleaned++;
    const x = i % w;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
    for (const n of next) {
      if (n < 0 || n >= w * h || seen[n] || !isBg(n)) continue;
      seen[n] = 1;
      stack[top++] = n;
    }
  }
  return cleaned > 0;
}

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
  // Fondo blanco uniforme: relleno del lienzo y de las transparencias.
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);

  // Contain centrado: el lienzo puede crecer, los píxeles del producto no.
  ctx.drawImage(bitmap, (outW - drawW) / 2, (outH - drawH) / 2, drawW, drawH);
  bitmap.close?.();

  // Limpia el fondo sucio solo dentro de la foto, no del relleno del lienzo.
  const dx = Math.round((outW - drawW) / 2);
  const dy = Math.round((outH - drawH) / 2);
  const pixels = ctx.getImageData(dx, dy, drawW, drawH);
  const backgroundCleaned = cleanBackground(pixels.data, drawW, drawH);
  if (backgroundCleaned) ctx.putImageData(pixels, dx, dy);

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
  if (/^image\/jpe?g$/i.test(input.type) && !backgroundCleaned && scale === 1 && srcW === outW && srcH === outH && input.size < blob.size) {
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
    backgroundCleaned,
  };
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
