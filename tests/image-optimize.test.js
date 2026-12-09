import { afterEach, expect, test } from "bun:test";
import { optimizeImage } from "../src/lib/image-optimize.ts";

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
    getContext: () => ({ fillRect() {}, transform() {}, drawImage(...args) { qualities.draws.push(args.slice(1)); } }),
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
