import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { cleanBackground } from "@/lib/image-optimize";

// Presentation only: never upload or replace the stored source.
const copies = new Map<string, Promise<string>>();
let running = 0;
const waiting: Array<() => void> = [];

async function acquire() {
  if (running >= 3) await new Promise<void>(resolve => waiting.push(resolve));
  running++;
}

function whiteCopy(src: string): Promise<string> {
  const cached = copies.get(src);
  if (cached) return cached;
  const result = acquire().then(() => new Promise<string>((resolve) => {
    const finish = (url: string) => {
      running--;
      waiting.shift()?.();
      resolve(url);
    };
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onerror = () => finish(src);
    image.onload = () => {
      try {
        const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) { finish(src); return; }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        if (!cleanBackground(pixels.data, canvas.width, canvas.height)) { finish(src); return; }
        context.putImageData(pixels, 0, 0);
        finish(canvas.toDataURL("image/webp", 0.92));
      } catch { finish(src); }
    };
    image.src = src;
  }));
  if (copies.size >= 80) copies.clear();
  copies.set(src, result);
  return result;
}

export function PanelProductPhoto({ src = "", className = "", ...props }: ImgHTMLAttributes<HTMLImageElement>) {
  const [copy, setCopy] = useState<{ source: string; url: string } | null>(null);
  useEffect(() => {
    if (!src) return;
    let active = true;
    void whiteCopy(src).then(url => { if (active) setCopy({ source: src, url }); });
    return () => { active = false; };
  }, [src]);
  return <img {...props} src={copy?.source === src ? copy.url : src} className={`bg-product-photo ${className}`} />;
}