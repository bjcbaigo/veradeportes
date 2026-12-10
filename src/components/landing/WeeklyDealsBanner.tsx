import { useState } from "react";
import { ArrowRight, Flame } from "lucide-react";
import { ProductCard } from "@/components/landing/ProductCard";
import { ProductDetailDialog } from "@/components/landing/ProductDetailDialog";
import { Button } from "@/components/ui/button";
import { filterProducts, useProductsData } from "@/lib/product-data";
import type { Product } from "@/lib/products";

export function WeeklyDealsBanner() {
  const { products, isLoading, isError } = useProductsData();
  const offers = filterProducts(products, "Ofertas");
  const [selected, setSelected] = useState<Product | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <section id="ofertas" aria-label="Ofertas de la semana" className="bg-background py-4 sm:py-8">
      <div className="mx-auto max-w-6xl px-3 sm:px-4 xl:max-w-7xl xl:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div className="flex items-center gap-3">
            <Flame className="h-6 w-6 shrink-0 text-primary" />
            <div>
              <h2 className="font-display text-base font-black uppercase text-foreground sm:text-2xl">Ofertas de la semana</h2>
            </div>
          </div>
          <Button asChild variant="link" size="sm"><a href="/ofertas">Ver todas <ArrowRight /></a></Button>
        </div>
        {offers.length ? (
          <div className="flex gap-3 overflow-x-auto pb-3">
            {offers.map(product => (
              <div key={product.id} className="w-[calc((100%-0.75rem)/2)] shrink-0 sm:w-56">
                <ProductCard product={product} compact onSelect={product => { setSelected(product); setOpen(true); }} />
              </div>
            ))}
          </div>
        ) : <p className="py-3 text-sm text-muted-foreground">{isLoading ? "Cargando ofertas…" : isError ? "No pudimos cargar las ofertas. Intentá nuevamente." : "No hay ofertas activas por el momento."}</p>}
      </div>
      <ProductDetailDialog product={selected} open={open} onOpenChange={setOpen} />
    </section>
  );
}
