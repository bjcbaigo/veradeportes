import { useServerFn } from "@tanstack/react-start";
import { checkPublicStockR1 } from "@/lib/stock-r1.functions";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Truck, ShieldCheck, RefreshCcw, Target, ListChecks, Link2, Check } from "lucide-react";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { Product } from "@/lib/products";
import { addToCart } from "@/lib/cart";
import {
  isCustomerRegistered,
  requireCustomerAccess,
  storePendingAddToCart,
} from "@/lib/customer-access";
import { waLink } from "@/lib/site";
import { matchesCategory } from "@/lib/category-filter";
import { productPath, productUrl } from "@/lib/product-url";
import { discountPercent } from "@/lib/money";

const SHOE_SIZES_DEFAULT = ["38", "39", "40", "41", "42", "43", "44"];

type Props = {
  product: Product | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

export function ProductDetailDialog({ product, open, onOpenChange }: Props) {
  const gallery = (
    product?.images && product.images.length > 0
      ? product.images
      : product?.image
        ? [product.image]
        : []
  ).filter(Boolean);
  const [active, setActive] = useState(0);
  const [hovering, setHovering] = useState(false);
  const [origin, setOrigin] = useState({ x: 50, y: 50 });
  const [selectedSize, setSelectedSize] = useState("");
  const [actionError, setActionError] = useState("");
  const [linkCopied, setLinkCopied] = useState(false);
  const checkStock=useServerFn(checkPublicStockR1);
  const [checking,setChecking]=useState(false);


  useEffect(() => {
    setActive(0);
    setSelectedSize("");
    setActionError("");
  }, [product?.id]);

  if (!product) return null;

  const isShoe = matchesCategory(product.category, product.name, product.badge, "Zapatillas");
  const shoeSizes = product.sizes && product.sizes.length > 0 ? product.sizes : product.stockManaged ? [] : SHOE_SIZES_DEFAULT;
  const needsSize = isShoe || (product.stockManaged && shoeSizes.some(s=>s!=="Único"));
  const mainImage = gallery[active] || product.image;
  const selectedVariantText = selectedSize ? `Talle ${selectedSize}` : "";
  const purchaseHref = waLink(
    `Hola! Quiero comprar: ${product.name}${selectedVariantText ? ` - ${selectedVariantText}` : ""} (${product.price}).`,
  );
  const consultHref = waLink(
    `Hola! Quiero consultar por: ${product.name}${selectedVariantText ? ` - ${selectedVariantText}` : ""}.`,
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setOrigin({ x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) });
  };
  function ensureRequiredSelection() {
    if (needsSize && !selectedSize) {
      setActionError("Elegí un talle para continuar.");
      return false;
    }
    setActionError("");
    return true;
  }

  async function available(){
    if(!product || checking)return false;
    setChecking(true);
    try{ const r=await checkStock({data:[{id:product.id,size:selectedSize||undefined,quantity:1}]}); if(!r.ok)setActionError(r.message);return r.ok;}catch{setActionError("No se pudo verificar el stock. Reintentá.");return false;}finally{setChecking(false);}
  }
  async function handleAddToCart(event: React.MouseEvent<HTMLButtonElement>) {
    if (!product) return;
    if (!ensureRequiredSelection()) return;
    event.preventDefault();
    if(!await available())return;
    if (!isCustomerRegistered()) {
      storePendingAddToCart(product, { size: selectedSize || undefined });
      requireCustomerAccess(event, "agregar-carrito", "/carrito");
      return;
    }
    addToCart(product, { size: selectedSize || undefined });
    onOpenChange(false);
    window.location.href = "/carrito";
  }
  function handleCustomerLink(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (!ensureRequiredSelection()) {
      event.preventDefault();
      return;
    }
    requireCustomerAccess(event, "whatsapp", href);
  }

  async function buy(event:React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if(!ensureRequiredSelection() || !await available())return;
    window.location.assign(purchaseHref);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl overflow-hidden p-0 max-h-[90vh] overflow-y-auto rounded-[18px]">
        <div className="grid bg-white md:grid-cols-2">
          <div className="flex flex-col gap-2 p-3 md:p-4">
            <div
              className="aspect-square cursor-zoom-in overflow-hidden rounded-[14px] bg-product-photo flex items-center justify-center"
              onMouseEnter={() => setHovering(true)}
              onMouseLeave={() => setHovering(false)}
              onMouseMove={handleMouseMove}
            >
              {mainImage ? (
                <img
                  src={mainImage}
                  alt={product.name}
                  className="h-full w-full object-contain p-[10%] transition-transform duration-300 ease-out will-change-transform"
                  style={{
                    transform: hovering ? "scale(1.7)" : "scale(1)",
                    transformOrigin: `${origin.x}% ${origin.y}%`,
                  }}
                />
              ) : (
                <div className="text-xs text-muted-foreground">Sin imagen</div>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="flex gap-1.5 overflow-x-auto">
                {gallery.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActive(i)}
                    className={`h-14 w-14 shrink-0 rounded-md overflow-hidden bg-product-photo border-2 transition ${
                      i === active ? "border-primary" : "border-transparent hover:border-border"
                    }`}
                    aria-label={`Ver foto ${i + 1}`}
                  >
                    <img src={src} alt="" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-3 p-5">
            <DialogHeader className="text-left space-y-1">
              <p className="text-xs text-muted-foreground uppercase tracking-wide">
                {product.category}
              </p>
              <DialogTitle className="text-xl font-black leading-tight text-foreground">
                {product.name}
              </DialogTitle>
              <DialogDescription className="sr-only">
                Detalle del producto {product.name}
              </DialogDescription>
            </DialogHeader>

            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="max-w-full whitespace-nowrap text-2xl font-black text-primary">{product.price}</p>
              {product.priceOld && discountPercent(product.price, product.priceOld) > 0 && (
                <>
                  <p className="max-w-full whitespace-nowrap text-sm text-muted-foreground line-through">{product.priceOld}</p>
                  <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-black text-primary-foreground">
                    -{discountPercent(product.price, product.priceOld)}%
                  </span>
                </>
              )}
            </div>

            <p className="text-sm text-muted-foreground leading-relaxed">
              {product.description ||
                (isShoe
                  ? "Zapatilla cómoda y resistente, ideal para uso diario, training y running. Consultá disponibilidad de talles por WhatsApp."
                  : "Producto deportivo de calidad. Consultá disponibilidad, talles y colores por WhatsApp.")}
            </p>

            <div className="grid gap-2">
              {product.idealFor && (
                <div className="rounded-lg border border-border/60 p-2.5 space-y-1.5">
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Target className="h-3.5 w-3.5 text-primary shrink-0" />
                    Ideal para
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {product.idealFor.split(/,| y /).map((item, i) => {
                      const clean = item.trim().replace(/\.$/, "");
                      if (!clean) return null;
                      return (
                        <span
                          key={i}
                          className="inline-flex items-center rounded-full bg-secondary text-foreground text-[10px] px-2 py-0.5 font-medium"
                        >
                          {clean}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {product.features && (
                <div className="rounded-lg border border-border/60 p-2.5 space-y-1.5">
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <ListChecks className="h-3.5 w-3.5 text-primary shrink-0" />
                    Características clave
                  </p>
                  <div className="flex flex-col gap-1">
                    {product.features.split(",").map((item, i) => {
                      const clean = item
                        .trim()
                        .replace(/^( y )/, "")
                        .replace(/\.$/, "");
                      if (!clean) return null;
                      return (
                        <span
                          key={i}
                          className="text-xs text-muted-foreground flex items-start gap-1.5"
                        >
                          <span className="text-primary mt-0.5 shrink-0">•</span>
                          {clean}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {product.seals && product.seals.length > 0 && (
                <div className="rounded-lg border border-border/60 p-2.5 space-y-1.5">
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <ListChecks className="h-3.5 w-3.5 text-primary shrink-0" />
                    Sellos
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {product.seals.map((s) => (
                      <span
                        key={s}
                        className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 text-primary text-[10px] px-2 py-0.5 font-semibold"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>


            {needsSize && (
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold">Talles disponibles</p>
                  {selectedSize && (
                    <span className="text-[11px] font-bold text-primary">
                      Elegido: {selectedSize}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Elegir talle">
                  {shoeSizes.map((s) => {
                    const isSelected = selectedSize === s;
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedSize(s);
                          setActionError("");
                        }}
                        className={`min-w-10 h-9 px-2 rounded-xl border text-sm font-semibold flex items-center justify-center transition ${
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-white text-foreground hover:border-ink hover:bg-ink hover:text-white"
                        }`}
                      >
                        {s}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {actionError && (
              <p className="rounded-lg bg-primary/10 px-3 py-2 text-xs font-bold text-primary">
                {actionError}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2 text-[10px] text-muted-foreground mt-1">
              <div className="flex flex-col items-center text-center gap-1">
                <Truck className="h-4 w-4 text-primary" />
                Envíos a domicilio
              </div>
              <div className="flex flex-col items-center text-center gap-1">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Producto original
              </div>
              <div className="flex flex-col items-center text-center gap-1">
                <RefreshCcw className="h-4 w-4 text-primary" />
                Cambio de talle
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-1">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={checking}
                className="inline-flex h-12 items-center justify-center rounded-xl bg-primary text-sm font-black text-primary-foreground transition hover:bg-primary/90"
              >
                Agregar al carrito
              </button>
              <a
                href={purchaseHref}
                onClick={buy}
                target="_blank"
                rel="noopener"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-bold text-ink-foreground transition hover:bg-ink/90"
              >
                <WhatsAppIcon className="h-4 w-4" />
                Comprar por WhatsApp
              </a>
              <a
                href={consultHref}
                onClick={(e) => handleCustomerLink(e, consultHref)}
                target="_blank"
                rel="noopener"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm font-bold text-foreground transition hover:border-primary hover:text-primary"
              >
                Consultar talle / stock
              </a>
              <div className="flex items-center justify-between gap-2 pt-1">
                <Link
                  to="/producto/$slug"
                  params={{ slug: productPath(product).split("/").pop()! }}
                  onClick={() => onOpenChange(false)}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-primary hover:underline"
                >
                  <Link2 className="h-3.5 w-3.5" /> Ver ficha completa
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(productUrl(product));
                    } catch {
                      /* portapapeles no disponible */
                    }
                    setLinkCopied(true);
                    window.setTimeout(() => setLinkCopied(false), 2000);
                  }}
                  className="inline-flex min-h-[32px] items-center gap-1 text-xs font-bold text-muted-foreground transition hover:text-primary"
                >
                  {linkCopied ? <Check className="h-3.5 w-3.5" /> : <Link2 className="h-3.5 w-3.5" />}
                  {linkCopied ? "¡Enlace copiado!" : "Copiar enlace"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
