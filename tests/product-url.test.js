import { expect, test } from "bun:test";
import { findProductBySlug, productPath } from "../src/lib/product-url.ts";

const catalogo = [
  { id: "L-100-aaaa", sku: "SHEET-L-100-aaaa", brand: "Adidas", name: "Adidas Questar 4", fichaId: "P-1-abcd" },
  { id: "L-200-bbbb", sku: "ZX-9", brand: "Fila", name: "FILA Court 90", fichaId: "P-2-efgh" },
];

test("el enlace del panel abre la publicación vinculada aunque cambien nombre o código", () => {
  const link = productPath({ brand: "Adidas", name: "Questar 4", id: "P-1-abcd" }).split("/").pop();
  expect(findProductBySlug(catalogo, link)?.id).toBe("L-100-aaaa");
  const renamed = catalogo.map((p) => ({ ...p, name: "Otro nombre", sku: "NUEVO-COD" }));
  expect(findProductBySlug(renamed, link)?.id).toBe("L-100-aaaa");
});

test("los enlaces ya compartidos siguen funcionando", () => {
  expect(findProductBySlug(catalogo, "adidas-adidas-questar-4--sheet-l-100-aaaa")?.id).toBe("L-100-aaaa");
  expect(findProductBySlug(catalogo, "fila-fila-court-90--zx-9")?.id).toBe("L-200-bbbb");
  // Si después cambia el código, el identificador de la publicación sigue resolviendo.
  const recoded = catalogo.map((p) => ({ ...p, sku: "OTRO" }));
  expect(findProductBySlug(recoded, "adidas-adidas-questar-4--sheet-l-100-aaaa")?.id).toBe("L-100-aaaa");
  expect(findProductBySlug(catalogo, "nada--p-9-zzzz")).toBeUndefined();
});
