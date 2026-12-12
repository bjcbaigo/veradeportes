// Regla única de "qué es una oferta": la usan la tienda (Ofertas, Ofertas de la
// semana, carrusel) y la vista previa de Limpiar Ofertas del panel.
import { matchesCategory } from "@/lib/category-filter";
import { discountPercent } from "@/lib/money";

export type OfferFields = {
  category: string;
  name: string;
  badge?: string | undefined;
  seals?: string[] | undefined;
  price?: string | undefined;
  priceOld?: string | undefined;
};

/** Motivos por los que un producto cuenta como oferta; vacío si no lo es. */
export function offerReasons(p: OfferFields): string[] {
  const reasons: string[] = [];
  if ((p.seals ?? []).some((s) => s.trim().toLowerCase() === "oferta")) reasons.push("Sello Oferta");
  if (discountPercent(p.price, p.priceOld) > 0) reasons.push("Precio rebajado");
  if (matchesCategory(p.category, p.name, p.badge, "Ofertas")) reasons.push("Nombre o categoría");
  return reasons;
}

export function isOffer(p: OfferFields): boolean {
  return offerReasons(p).length > 0;
}

export type CleanupRow = {
  rowIndex: number;
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  activo: boolean;
  motivos: string[];
};

/**
 * Filas de la hoja Productos (con encabezado en rows[0]) que una limpieza borraría.
 * "Ofertas" usa la misma regla que la tienda; el resto compara la categoría exacta.
 */
export function selectCleanupRows(rows: string[][], categorias: string[]): CleanupRow[] {
  const wanted = new Set(categorias.map((c) => c.toLowerCase().trim()));
  const out: CleanupRow[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const id = (r[0] ?? "").trim();
    const nombre = (r[1] ?? "").trim();
    if (!id && !nombre) continue;
    const categoria = (r[2] ?? "").trim();
    const motivos: string[] = [];
    if (wanted.has(categoria.toLowerCase())) motivos.push(`Categoría ${categoria}`);
    if (wanted.has("ofertas")) {
      motivos.push(
        ...offerReasons({
          category: categoria,
          name: nombre,
          seals: (r[13] ?? "").split(/\||,/),
          price: r[3] ?? "",
          priceOld: r[16] ?? "",
        }),
      );
    }
    if (motivos.length === 0) continue;
    out.push({
      rowIndex: i + 1,
      id,
      nombre,
      categoria,
      precio: r[3] ?? "",
      activo: (r[6] ?? "").toUpperCase() === "TRUE",
      motivos: [...new Set(motivos)],
    });
  }
  return out;
}
