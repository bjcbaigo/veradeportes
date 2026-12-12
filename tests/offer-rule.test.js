import { expect, test } from "bun:test";
import { isOffer, selectCleanupRows } from "../src/lib/offer-rule.ts";

const header = ["id", "nombre", "categoria", "precio"];
const row = (id, nombre, categoria, precio, sellos = "", anterior = "") => {
  const r = Array(17).fill("");
  r[0] = id; r[1] = nombre; r[2] = categoria; r[3] = precio; r[6] = "TRUE"; r[13] = sellos; r[16] = anterior;
  return r;
};

test("Limpiar Ofertas alcanza todo lo que la tienda muestra como oferta", () => {
  const rows = [
    header,
    row("L-1", "Con sello", "Zapatillas", "100000", "Liviana|Oferta"),
    row("L-2", "Con rebaja", "Zapatillas", "$89.000", "", "99000"),
    row("L-3", "Oferta de medias", "Accesorios", "5000"),
    row("L-4", "Precio normal", "Zapatillas", "100000", "Nuevo", "100000"),
  ];
  const picked = selectCleanupRows(rows, ["Ofertas"]);
  expect(picked.map((r) => r.id)).toEqual(["L-1", "L-2", "L-3"]);
  expect(picked.map((r) => r.rowIndex)).toEqual([2, 3, 4]);
  for (const r of rows.slice(1)) {
    const shown = isOffer({ category: r[2], name: r[1], seals: r[13].split("|"), price: r[3], priceOld: r[16] });
    expect(shown).toBe(picked.some((p) => p.id === r[0]));
  }
});

test("limpiar una categoría no arrastra ofertas de otras", () => {
  const rows = [header, row("L-1", "Remera", "Indumentaria", "100", "Oferta"), row("L-2", "Zapa", "Zapatillas", "100")];
  expect(selectCleanupRows(rows, ["Zapatillas"]).map((r) => r.id)).toEqual(["L-2"]);
});
