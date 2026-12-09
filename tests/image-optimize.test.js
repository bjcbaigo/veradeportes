import { afterEach, expect, test } from "bun:test";
import { cleanBackground, optimizeImage } from "../src/lib/image-optimize.ts";

const originalDocument = globalThis.document;
const originalBitmap = globalThis.createImageBitmap;
const originalCreateUrl = URL.createObjectURL;

afterEach(() => {
  globalThis.document = originalDocument;
  globalThis.createImageBitmap = originalBitmap;
  URL.createObjectURL = originalCreateUrl;
});

function browserImage(sizes, width = 2400, height = 1800) {
  const qualities = [];
  qualities.draws = [];
  const canvas = {
    width: 0, height: 0,
    getContext: () => ({ fillRect() {}, transform() {}, putImageData() {}, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), drawImage(...args) { qualities.draws.push(args.slice(1)); } }),
    toBlob(callback, mime, quality) {
      qualities.push(quality);
      callback(new Blob([new Uint8Array(sizes[qualities.length - 1] ?? 0)], { type: mime }));
    },
  };
  globalThis.document = { createElement: () => canvas };
  globalThis.createImageBitmap = async () => ({ width, height, close() {} });
  URL.createObjectURL = () => "blob:compressed-test";
  return qualities;
}

test("reduce una foto grande antes de subir y conserva su proporción", async () => {
  const qualities = browserImage([800000, 600000, 400000]);
  const input = new File([new Uint8Array(2000000)], "foto.png", { type: "image/png" });
  const result = await optimizeImage(input);
  expect(result.optimizedBytes).toBe(400000);
  expect(result.optimizedBytes).toBeLessThan(result.originalBytes);
  expect(result.width).toBe(1600);
  expect(result.height).toBe(1600);
  expect(result.file.type).toBe("image/jpeg");
  expect(qualities.draws).toEqual([[0, 200, 1600, 1200]]);
  expect(qualities).toEqual([0.82, 0.74, 0.66]);
});

test("no aumenta el peso de un JPEG pequeño ni lo agranda", async () => {
  browserImage([200000], 1000, 1000);
  const input = new File([new Uint8Array(100000)], "pequena.jpg", { type: "image/jpeg" });
  const result = await optimizeImage(input);
  expect(result.optimizedBytes).toBe(100000);
  expect(result.width).toBe(1000);
  expect(result.height).toBe(1000);
});

test("limita la pérdida de calidad aunque no alcance el peso objetivo", async () => {
  const qualities = browserImage([900000, 800000, 700000, 600000]);
  const result = await optimizeImage(new File([new Uint8Array(2000000)], "foto.png", { type: "image/png" }));
  expect(result.optimizedBytes).toBe(600000);
  expect(qualities).toEqual([0.82, 0.74, 0.66, 0.58]);
});
test("una foto pequeña queda en lienzo 1000px sin inventar resolución", async () => {
  const qualities = browserImage([50000], 600, 800);
  const result = await optimizeImage(new File([new Uint8Array(100000)], "pequena.png", { type: "image/png" }));
  expect(result.width).toBe(1000);
  expect(result.height).toBe(1000);
  expect(result.lowResolution).toBe(true);
  expect(qualities.draws).toEqual([[200, 100, 600, 800]]);
});

function photo(w, h, bg, paint) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([...(paint(i % w, Math.floor(i / w)) ?? bg), 255], i * 4);
  return data;
}
const px = (data, w, x, y) => [...data.slice((y * w + x) * 4, (y * w + x) * 4 + 3)];
const inBox = (x, y) => x >= 6 && x < 14 && y >= 6 && y < 14;

test("un fondo gris parejo queda blanco sin tocar el producto", () => {
  const data = photo(20, 20, [234, 238, 239], (x, y) => (inBox(x, y) ? [30, 40, 90] : null));
  expect(cleanBackground(data, 20, 20)).toBe(true);
  expect(px(data, 20, 0, 0)).toEqual([255, 255, 255]);
  expect(px(data, 20, 5, 10)).toEqual([255, 255, 255]);
  expect(px(data, 20, 10, 10)).toEqual([30, 40, 90]);
});

test("un producto blanco sobre fondo gris no se borra", () => {
  const data = photo(20, 20, [234, 238, 239], (x, y) => (inBox(x, y) ? [252, 252, 252] : null));
  expect(cleanBackground(data, 20, 20)).toBe(true);
  expect(px(data, 20, 10, 10)).toEqual([252, 252, 252]);
  expect(px(data, 20, 1, 1)).toEqual([255, 255, 255]);
});

test("una foto con escena o fondo oscuro no se modifica", () => {
  const scene = photo(20, 20, [0, 0, 0], (x, y) => [(x * 12) % 256, (y * 12) % 256, 120]);
  const before = [...scene];
  expect(cleanBackground(scene, 20, 20)).toBe(false);
  expect([...scene]).toEqual(before);
  const dark = photo(20, 20, [40, 40, 40], () => null);
  expect(cleanBackground(dark, 20, 20)).toBe(false);
});
