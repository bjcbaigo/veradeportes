import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import type { Product } from "@/lib/products";
import { listSheetProducts, type SheetProduct } from "@/lib/sheet-products.functions";
import { matchesCategory, type CategoryKey } from "@/lib/category-filter";
import { splitTags } from "@/lib/product-taxonomy";
import { catalogPhotoDisplay } from "@/lib/catalog-photo-display";
import { displayPrice } from "@/lib/money";
import { isOffer } from "@/lib/offer-rule";


const fmt = displayPrice;

export function sheetToProduct(s: SheetProduct): Product {
  const parts = s.nombre.split(" ");
  const brand = (s.marca || "").trim() || parts[0] || s.categoria;
  const extras = (s.imagenes_extra || "")
    .split("|")
    .map((u) => u.trim())
    .filter(Boolean);
  const seals = splitTags(s.sellos);
  const isNew = seals.some((seal) => seal.toLowerCase().startsWith("nuevo"));
  const image = catalogPhotoDisplay(s.imagen_url || "", isNew);
  const images = [image, ...extras.map((url) => catalogPhotoDisplay(url, isNew))].filter(Boolean);
  const ideal = splitTags(s.ideal_para);
  return {
    id: s.id || String(s.rowIndex),
    sku: s.sku || `SHEET-${s.id || s.rowIndex}`,
    name: s.nombre,
    brand,
    category: s.categoria,
    color: s.color || undefined,
    price: fmt(s.precio),
    priceOld: s.precio_anterior ? fmt(s.precio_anterior) : undefined,
    image,
    images,
    badge: s.destacado ? "Destacado" : undefined,
    description: s.descripcion,
    idealFor: ideal.length ? ideal.join(", ") : undefined,
    seals,
    sizes: splitTags(s.talles_disponibles ?? s.talles),
    stockManaged: !!s.estado_stock && s.estado_stock !== "sin_relevar",
    ...(s.ficha_id ? { fichaId: s.ficha_id } : {}),
  };
}


export function isOfferProduct(product: Product) {
  // Regla compartida con Limpiar Ofertas del panel (src/lib/offer-rule.ts).
  return isOffer({
    category: product.category,
    name: product.name,
    badge: product.badge,
    seals: product.seals,
    price: product.price,
    priceOld: product.priceOld,
  });
}

export function useProductsData() {
  const fetchSheet = useServerFn(listSheetProducts);
  const {
    data: sheetRows,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ["sheet-products"],
    queryFn: () => fetchSheet(),
    staleTime: 15_000,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const products = useMemo<Product[]>(() => {
    if (!sheetRows || sheetRows.length === 0) return [];
    const active = sheetRows.filter((r) => r.activo && r.nombre);
    if (active.length === 0) return [];
    return active
      .map(sheetToProduct)
      .sort((a, b) => Number(b.badge === "Destacado") - Number(a.badge === "Destacado"));
  }, [sheetRows]);

  return { products, isLoading, isError };
}

export function isNewProduct(product: Product) {
  return (product.seals ?? []).some((s) => {
    const v = s.toLowerCase();
    return v === "nuevo" || v === "nuevos" || v.startsWith("nuevo");
  });
}

export function filterProducts(products: Product[], cat: CategoryKey) {
  if (cat === "Ofertas") return products.filter(isOfferProduct);
  if (cat === "Nuevos") return products.filter(isNewProduct);
  return products.filter((p) => matchesCategory(p.category, p.name, p.badge, cat));
}
