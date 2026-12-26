import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { checkPublicStockR1 } from "@/lib/stock-r1.functions";
import { createFileRoute } from "@tanstack/react-router";
import { Minus, Plus, Trash2 } from "lucide-react";
import { BottomNav } from "@/components/landing/BottomNav";
import { Header } from "@/components/landing/Header";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import { clearCart, formatPrice, removeFromCart, updateCartQty, useCart } from "@/lib/cart";
import { waLink } from "@/lib/site";

export const Route = createFileRoute("/carrito")({
  head: () => ({
    meta: [
      { title: "Carrito - Vera Deportes" },
      { name: "description", content: "Resumen de compra Vera Deportes." },
      { property: "og:title", content: "Carrito - Vera Deportes" },
      { property: "og:description", content: "Resumen de compra Vera Deportes." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CartPage,
});

function CartPage() {
  const { items, subtotal } = useCart();
  const checkStock=useServerFn(checkPublicStockR1);
  const [checking,setChecking]=useState(false);
  const [stockError,setStockError]=useState("");
  const itemVariantText = (item: { size?: string; color?: string }) =>
    [item.size && `Talle ${item.size}`, item.color && `Color ${item.color}`]
      .filter(Boolean)
      .join(" - ");
  const shipping = items.length > 0 ? "A coordinar" : "$0";
  const message = [
    "Hola! Quiero finalizar esta compra:",
    ...items.map((item) => {
      const variant = itemVariantText(item);
      return `- ${item.qty} x ${item.name}${variant ? ` - ${variant}` : ""} (${item.price})`;
    }),
    `Subtotal: ${formatPrice(subtotal)}`,
    "Envio/retiro: a coordinar",
  ].join("\n");
  const checkoutHref = waLink(message);

  async function checkout(event:React.MouseEvent<HTMLAnchorElement>){
    event.preventDefault();
    if(checking)return;
    setChecking(true);setStockError("");
    try{const r=await checkStock({data:items.map(i=>({id:i.productId??i.id,size:i.size,quantity:i.qty}))});if(!r.ok){setStockError(r.message);return;}window.location.assign(checkoutHref);}catch{setStockError("No se pudo verificar el stock. Reintentá.");}finally{setChecking(false);}
  }
  return (
    <div id="top" className="min-h-screen bg-page pb-20 text-foreground font-sans">
      <Header />
      <main className="mx-auto max-w-3xl px-4 py-5">
        <h1 className="text-2xl font-black uppercase text-foreground">Carrito</h1>

        {items.length === 0 ? (
          <div className="mt-4 rounded-[14px] border border-border bg-white p-8 text-center">
            <p className="text-sm text-muted-foreground">Tu carrito esta vacio.</p>
            <a
              href="/tienda#productos"
              className="mt-4 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground"
            >
              Ver productos
            </a>
          </div>
        ) : (
          <div className="mt-4 grid gap-4">
            <div className="grid gap-3">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="flex gap-3 rounded-[14px] border border-border bg-white p-3 shadow-[0_2px_10px_rgba(7,27,59,0.04)]"
                >
                  <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-secondary">
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="line-clamp-2 text-sm font-bold leading-tight">{item.name}</h2>
                    <p className="mt-1 text-xs text-muted-foreground">{item.category}</p>
                    {itemVariantText(item) && (
                      <p className="mt-1 text-xs font-bold text-foreground">
                        {itemVariantText(item)}
                      </p>
                    )}
                    <p className="mt-1 max-w-full whitespace-nowrap font-display text-sm font-black text-primary">
                      {item.price}
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, item.qty - 1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-7 text-center text-sm font-bold">{item.qty}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.id, item.qty + 1)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.id)}
                        className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-xl border border-border text-muted-foreground"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <section className="rounded-[14px] border border-border bg-white p-4">
              <div className="flex min-w-0 justify-between gap-3 text-sm">
                <span>Subtotal</span>
                <strong className="shrink-0 whitespace-nowrap">{formatPrice(subtotal)}</strong>
              </div>
              <div className="mt-2 flex min-w-0 justify-between gap-3 text-sm">
                <span>Envio</span>
                <strong className="shrink-0 whitespace-nowrap">{shipping}</strong>
              </div>
              <div className="mt-3 flex min-w-0 justify-between gap-3 border-t border-border pt-3 text-lg font-black">
                <span>Total</span>
                <span className="shrink-0 whitespace-nowrap">{formatPrice(subtotal)}</span>
              </div>
              {stockError&&<p role="alert" className="text-sm font-bold text-red-700 mt-2">{stockError}</p>}
              <a
                href={checkoutHref}
                onClick={checkout} aria-disabled={checking}
                target="_blank"
                rel="noopener"
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-extrabold uppercase text-primary-foreground"
              >
                <WhatsAppIcon className="h-5 w-5" />
                Finalizar compra
              </a>
              <button
                type="button"
                onClick={clearCart}
                className="mt-2 inline-flex h-10 w-full items-center justify-center rounded-xl border border-border text-sm font-bold"
              >
                Vaciar carrito
              </button>
            </section>
          </div>
        )}
      </main>
      <BottomNav active="Carrito" />
    </div>
  );
}
