import { expect, test } from "bun:test";
import { catalogPhotoDisplay } from "../src/lib/catalog-photo-display.ts";

test("las copias de Nuevos no cambian originales ni futuras fotos reemplazadas", () => {
  const source = "https://lh3.googleusercontent.com/d/1qmF7W5ZNp2jamhxCh17lUj22gEx7TGaO";
  expect(catalogPhotoDisplay(source, true)).toContain("catalog-new-1qmF7W5ZNp2jamhxCh17lUj22gEx7TGaO.webp");
  expect(catalogPhotoDisplay(source, false)).toBe(source);
  const replacement = "https://lh3.googleusercontent.com/d/replacement-photo";
  expect(catalogPhotoDisplay(replacement, true)).toBe(replacement);
});