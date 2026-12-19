import { expect, test } from "bun:test";
import { matchesStudioSearch } from "../src/lib/studio-search.ts";

const fields = ["Adidas", "Questar 4", "Zapatillas", "SKU-41", "Gris", "41.5|43.5"];

test("el buscador encuentra marca, modelo, SKU, categoría y talles", () => {
  expect(matchesStudioSearch("adidas questar", fields)).toBe(true);
  expect(matchesStudioSearch("sku-41", fields)).toBe(true);
  expect(matchesStudioSearch("zapatillas 43.5", fields)).toBe(true);
  expect(matchesStudioSearch("nike", fields)).toBe(false);
});

test("el buscador ignora mayúsculas y acentos", () => {
  expect(matchesStudioSearch("CAMARA deportiva", ["Cámara", "Deportiva"])).toBe(true);
  expect(matchesStudioSearch("", ["Cualquier ficha"])).toBe(true);
});
