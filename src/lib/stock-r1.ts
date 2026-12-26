import { z } from "zod";
import { parseMoney } from "./money";
import { detectTipoFromCategoria, splitTags, TALLE_UNICO } from "./product-taxonomy";

export const stockCountsSchema = z.record(z.string().trim().min(1).max(24), z.number().int().min(0).max(100000)).refine(
  v => Object.keys(v).length > 0 && Object.keys(v).length <= 100, "Ingresá cantidades por talle",
);
export type Counts = Record<string, number>;
export type Inventory = { product_id: string; counts: Counts; paused: boolean };
// Una ficha marcada para iniciar un relevamiento nunca vuelve a ofrecerse como histórica
// si falla la base de inventario después de escribir la marca.
export const STOCK_PENDING_MARKER = "R1-PENDIENTE";
export const isStockManagedMarker = (marker: string | undefined) => marker === "R1" || marker === STOCK_PENDING_MARKER;
export const stockTotal = (counts: Counts) => Object.values(counts).reduce((a,b) => a+b, 0);
export function stockSizes(category: string, talles: string) {
  const sizes = Array.from(new Set(splitTags(talles)));
  const tipo = detectTipoFromCategoria(category);
  if (tipo === "Calzado") return sizes.filter(s => /^\d{2}(?:\.5)?$/.test(s) && Number(s)>=25 && Number(s)<=50);
  if (tipo === "Indumentaria") return sizes.filter(s => s !== TALLE_UNICO);
  return sizes.length ? sizes : [TALLE_UNICO];
}
export function validPrice(price: string) {
  return /^\s*\$?\s*\d+(?:[.,]\d+)*\s*$/.test(price) && parseMoney(price) > 0;
}
export function validateInitial(category: string, talles: string, counts: Counts, requirePositive = true) {
  const sizes = stockSizes(category, talles);
  const parsed = stockCountsSchema.parse(counts);
  if (!sizes.length || sizes.length !== Object.keys(parsed).length || sizes.some(s => !Object.hasOwn(parsed,s))) {
    throw new Error("Completá el stock real de cada talle seleccionado (cero si no hay).");
  }
  if (requirePositive && stockTotal(parsed) < 1) throw new Error("Para publicar se necesita al menos una unidad disponible.");
  return parsed;
}
export function applyInventoryVisibility(active: boolean, managed: boolean, inventory: Inventory | undefined, talles: string) {
  if (!managed && !inventory) return { activo: active, talles_disponibles: talles, estado_stock: "sin_relevar" as const };
  if (!inventory) return { activo: false, talles_disponibles: "", estado_stock: "error" as const };
  const total = stockTotal(inventory.counts);
  const available = Object.entries(inventory.counts).filter(([,q]) => q > 0).map(([s]) => s).join("|");
  return { activo: active && !inventory.paused && total > 0, talles_disponibles: available,
    estado_stock: total === 0 ? "agotado" as const : inventory.paused ? "pausado" as const : "disponible" as const };
}
