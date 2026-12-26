import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SheetProduct } from "@/lib/sheet-products.functions";
import { getStockR1, changeStockR1 } from "@/lib/stock-r1.functions";
import { stockSizes, stockTotal, validateInitial, type Counts } from "@/lib/stock-r1";

export function StockGrid({category,talles,counts,setCounts}:{category:string;talles:string;counts:Counts;setCounts:(c:Counts)=>void}) {
  const sizes=stockSizes(category,talles);
  const entered=sizes.filter(s=>Object.hasOwn(counts,s));
  return <section className="rounded-xl border border-orange-200 bg-orange-50 p-3 space-y-2">
    <h3 className="font-bold text-sm">Stock real por talle *</h3>
    <p className="text-xs text-neutral-600">Indicá cuántas unidades físicas hay. Ingresá 0 si un talle no tiene stock.</p>
    {!sizes.length&&<p className="text-sm text-red-700">Seleccioná los talles primero.</p>}
    {sizes.map(size=><label className="flex items-center justify-between gap-3 text-sm" key={size}>
      <span>{size}</span><input type="number" min="0" max="100000" step="1" placeholder="Sin relevar" aria-label={`Stock talle ${size}`} className="w-28 border rounded bg-white px-2 py-1" value={counts[size]??""} onChange={e=>{
        const next={...counts}; if(e.target.value==="") delete next[size]; else next[size]=Number(e.target.value); setCounts(next);
      }}/></label>)}
    <p className="font-bold text-sm">Total: {stockTotal(Object.fromEntries(entered.map(s=>[s,counts[s]])))} · {entered.length}/{sizes.length} talles relevados</p>
  </section>
}
type PendingMovement = {action:"init"|"sale"|"restock"|"resume";request:string;counts?:Counts;size?:string;quantity?:number};
export function StockR1Dialog({product,onClose}:{product:SheetProduct;onClose:()=>void}) {
  const get=useServerFn(getStockR1),change=useServerFn(changeStockR1);
  const qc=useQueryClient();
  const q=useQuery({queryKey:["inventory-r1",product.id],queryFn:()=>get({data:{id:product.id}}),retry:false});
  const [counts,setCounts]=useState<Counts>({});
  const [size,setSize]=useState("");
  const [quantity,setQuantity]=useState("1");
  const [busy,setBusy]=useState(false);
  // Conserva identificador mientras el resultado sea incierto para no duplicar una venta.
  const pendingKey=`vera-stock-r1-pending:${product.id}`;
  const [pending,setPendingState]=useState<PendingMovement|null>(()=>{try{return JSON.parse(window.sessionStorage.getItem(pendingKey)||"null");}catch{return null;}});
  function setPending(value:PendingMovement|null){
    setPendingState(value);
    try{if(value)window.sessionStorage.setItem(pendingKey,JSON.stringify(value));else window.sessionStorage.removeItem(pendingKey);}catch{}
  }
  const inv=q.data?.inventory;
  useEffect(()=>{if(inv&&!size)setSize(Object.keys(inv.counts)[0]??"")},[inv,size]);
  // El evento de base de datos no confirma la escritura en Google Sheets.
  // Conservar el identificador aunque la consulta ya muestre el movimiento.
  async function submit(action:"init"|"sale"|"restock"|"resume") {
    if(busy)return;
    if(pending && action!==pending.action) return;
    let request=pending;
    try{
      if(!request){
        request={action,request:crypto.randomUUID()};
        if(action==="init")request.counts=validateInitial(product.categoria,product.talles,counts,false);
        if(action==="sale"||action==="restock"){
          const qty=Number(quantity);
          if(!size||!Number.isInteger(qty)||qty<1||qty>100000)throw Error("Completá talle y cantidad válida.");
          if(action==="sale"&&qty>(inv?.counts[size]??0))throw Error("Stock insuficiente.");
          request.size=size;request.quantity=qty;
        }
      }
      setPending(request);setBusy(true);
      await change({data:{id:product.id,...request}});
      setPending(null); // El servidor confirmó base de datos Y planilla.
      await Promise.all([q.refetch(),qc.invalidateQueries({queryKey:["sheet-products"]})]);
      toast.success(action==="sale"?"Venta registrada":action==="restock"?"Stock repuesto":action==="resume"?"Publicación reactivada":"Stock relevado");
    }catch(e){
      const message=(e as Error).message;
      toast.error(message);
      // Solo errores de rechazo de negocio conocidos; un fallo Sheets o de red es incierto.
      if(/^(Stock insuficiente para registrar la venta\.|Talle o cantidad inválidos\.|Cantidad máxima excedida\.|No se puede reactivar sin stock\.|Movimiento inválido\.|No autorizado\.?$)/i.test(message))setPending(null);
      await q.refetch();
    }
    finally{setBusy(false)}
  }
  const button=(action:"init"|"sale"|"restock"|"resume",label:string,disabled=false)=><button disabled={busy||disabled||Boolean(pending)} onClick={()=>submit(action)} className="rounded-lg bg-orange-600 text-white px-3 py-2 text-sm font-semibold disabled:opacity-40">{label}</button>;
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"><div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl bg-white p-4 space-y-3">
    <h2 className="font-bold text-lg">Control de stock</h2><p className="text-sm">{product.nombre}</p>
    {pending && <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 space-y-2">
      <p className="text-xs text-amber-700">Hay un movimiento pendiente de confirmar. Puede estar registrado en la base, pero falta verificar la planilla. Reintentá el mismo movimiento para no duplicarlo.</p>
      <button disabled={busy} onClick={()=>submit(pending.action)} className="rounded-lg bg-orange-600 text-white px-3 py-2 text-sm font-semibold disabled:opacity-40">Reintentar mismo movimiento</button>
    </div>}
    {q.isLoading ? <p>Consultando stock…</p> : q.isError ? <p className="text-red-700">No se pudo verificar el inventario. No se habilitan cambios.</p> : !inv ? <>
      <StockGrid category={product.categoria} talles={product.talles} counts={counts} setCounts={setCounts}/>
      <p className="text-xs text-neutral-500">El relevamiento no supone ventas anteriores. Si cargás cero, la publicación quedará pausada.</p>
      {button("init","Guardar relevamiento")}
    </> : <>
      <div className="rounded-lg bg-neutral-100 p-3 text-sm"><strong>{stockTotal(inv.counts)} unidades · {inv.paused?"Pausado por stock":"Stock disponible"}</strong>
        <div className="grid grid-cols-3 gap-1 mt-2">{Object.entries(inv.counts).map(([s,n])=><span key={s} className="bg-white rounded p-1 text-center">{s}: {n}</span>)}</div></div>
      <label className="block text-sm">Talle <select disabled={Boolean(pending)} className="border rounded p-1" value={size} onChange={e=>setSize(e.target.value)}>{Object.keys(inv.counts).map(s=><option key={s}>{s}</option>)}</select></label>
      <label className="block text-sm">Cantidad <input disabled={Boolean(pending)} className="border rounded p-1 w-24" type="number" min="1" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label>
      <div className="flex gap-2 flex-wrap">{button("sale","Registrar venta",stockTotal(inv.counts)===0)}{button("restock","Reponer stock")}{(inv.paused||!product.activo_configurado)&&button("resume","Reactivar",stockTotal(inv.counts)===0)}</div>
      <p className="text-xs text-neutral-500">Registrar venta solo cuando se confirme. La consulta por WhatsApp no descuenta stock.</p>
      <h3 className="font-bold text-sm">Últimos movimientos</h3>
      {q.data?.history.map((e:any,i:number)=><div key={i} className="border-b pb-1 text-xs">{new Date(e.created_at).toLocaleString("es-AR")} · {({init:"Relevamiento",sale:"Venta",restock:"Reposición",resume:"Reactivación"} as Record<string,string>)[e.action]} {e.size? `· Talle ${e.size} · ${e.quantity} u.`:""}</div>)}
    </>}
    <button disabled={busy} onClick={onClose} className="border rounded-lg px-3 py-2 text-sm">Cerrar</button>
  </div></div>
}
