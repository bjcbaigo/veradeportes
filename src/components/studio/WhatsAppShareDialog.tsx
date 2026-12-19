import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { listSheetProducts } from "@/lib/sheet-products.functions";
import type { Producto } from "@/lib/admin-cargas.functions";
import { productUrl } from "@/lib/product-url";
import { buildWhatsAppProductMessage, whatsAppShareUrl } from "@/lib/product-share";
import { WhatsAppIcon } from "@/components/WhatsAppIcon";

const QUERY_OPTS = { staleTime: 60_000, refetchOnWindowFocus: false } as const;

export function WhatsAppShareDialog({ producto, onClose }: { producto: Producto; onClose: () => void }) {
  const fetchLanding = useServerFn(listSheetProducts);
  const pubQ = useQuery({ queryKey: ["sheet-products"], queryFn: () => fetchLanding(), ...QUERY_OPTS });
  const linked = pubQ.data?.find((row) => row.ficha_id === producto.id);
  const url = productUrl({ brand: producto.marca, name: producto.modelo, id: producto.id });
  const suggestion = useMemo(() => buildWhatsAppProductMessage({
    brand: producto.marca,
    model: producto.modelo,
    savedText: producto.texto_wsp,
    description: producto.descripcion,
    price: linked?.precio ?? "",
    sizes: producto.talles,
    url,
  }), [producto, linked, url]);
  const [draft, setDraft] = useState<string | null>(null);
  const message = draft ?? suggestion;

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success("Mensaje copiado.");
    } catch {
      toast.error("No se pudo copiar el mensaje.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsapp-share-title"
        onClick={(event) => event.stopPropagation()}
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="whatsapp-share-title" className="text-base font-bold text-neutral-900">Compartir por WhatsApp</h2>
            <p className="mt-1 text-xs text-neutral-500">{producto.marca} {producto.modelo}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          {pubQ.isLoading ? (
            <p className="inline-flex items-center gap-2 text-xs text-neutral-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando publicación y precio…</p>
          ) : !linked ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Esta ficha todavía no tiene una publicación vinculada. Podés preparar el mensaje; el enlace funcionará cuando la publiques.
            </p>
          ) : !linked.activo ? (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">La publicación está oculta en la tienda. Activala antes de compartir el enlace.</p>
          ) : (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Mensaje preparado con el precio publicado y el enlace estable del producto.</p>
          )}
        </div>

        <label className="mt-4 block">
          <span className="text-xs font-bold uppercase tracking-wide text-neutral-600">Mensaje editable</span>
          <textarea
            value={message}
            onChange={(event) => setDraft(event.target.value)}
            rows={9}
            className="mt-1 w-full resize-y rounded-md border border-neutral-300 px-3 py-2 text-sm leading-relaxed focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </label>
        <p className="mt-1 break-all text-[11px] text-neutral-500">{url}</p>

        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={copyMessage} className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-neutral-300 bg-white px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">
            <Copy className="h-4 w-4" /> Copiar mensaje
          </button>
          <a
            href={whatsAppShareUrl(message)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-whatsapp px-4 text-sm font-semibold text-whatsapp-foreground hover:brightness-95"
          >
            <WhatsAppIcon className="h-4 w-4" /> Abrir WhatsApp
          </a>
        </div>
        <p className="mt-2 text-center text-[11px] text-neutral-500">Elegís el contacto y confirmás el envío en WhatsApp; no se envía nada automáticamente.</p>
      </div>
    </div>
  );
}
