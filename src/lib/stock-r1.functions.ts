import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { stockCountsSchema, validateInitial, validPrice, STOCK_PENDING_MARKER, isStockManagedMarker } from "./stock-r1";

async function assertAdmin(context: any) {
  const {data,error} = await context.supabase.rpc("has_role",{_user_id:context.userId,_role:"admin"});
  if(error || !data) throw new Error("No autorizado");
}
const idSchema = z.string().min(1).max(160);
export const getStockR1 = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((value:unknown)=>z.object({id:idSchema}).parse(value))
  .handler(async ({data,context})=>{
    await assertAdmin(context);
    const { oneInventory, inventoryHistory } = await import("./stock-r1.server");
    return {inventory:await oneInventory(data.id) ?? null,history:await inventoryHistory(data.id)};
  });
export const changeStockR1 = createServerFn({method:"POST"})
  .middleware([requireSupabaseAuth])
  .inputValidator((value:unknown)=> z.object({id:idSchema,request:z.string().uuid(),
    action:z.enum(["init","sale","restock","resume"]), counts:stockCountsSchema.optional(),
    size:z.string().min(1).max(24).optional(),quantity:z.number().int().min(1).max(100000).optional(),
  }).parse(value))
  .handler(async ({data,context})=>{
    await assertAdmin(context);
    const {readRange,updateCell} = await import("./mcp/helpers");
    const rows = await readRange("Productos!A1:S1000");
    const index=rows.findIndex((row,i)=>i>0 && row[0] === data.id);
    if(index<1) throw new Error("La publicación ya no existe.");
    const row=rows[index];
    const {oneInventory,inventoryCommand} = await import("./stock-r1.server");
    const existing=await oneInventory(data.id);
    if(data.action==="init") {
      if(row[18]==="R1" && !existing) throw new Error("No se puede verificar el inventario anterior.");
      validateInitial(row[2]??"",row[14]??"",data.counts??{},false);
    } else if(!existing) throw new Error("Primero relevá el stock.");
    if(data.action==="resume" && !validPrice(row[3]??"")) throw new Error("Corregí primero el precio.");
    // Marca persistente antes de tocar el inventario de una ficha previamente histórica.
    // Si la escritura falla, no se comitea el movimiento; si falla la BD luego,
    // la tienda no vuelve al modo histórico. PENDIENTE permite reintentar el primer relevamiento.
    if(!isStockManagedMarker(row[18])) {
      await updateCell("Productos","S1","Control_Stock");
      await updateCell("Productos",`S${index+1}`,STOCK_PENDING_MARKER);
    }
    const result=await inventoryCommand({...data,actor:context.userId});
    if(row[18]!=="R1") {
      await updateCell("Productos","S1","Control_Stock");
      await updateCell("Productos",`S${index+1}`,"R1");
    }
    // La reposición no reactiva una ficha pausada; requiere acción expresa.
    if(data.action==="resume") await updateCell("Productos",`G${index+1}`,"TRUE");
    return result;
  });

// Consultar antes de abrir WhatsApp / carrito. No reserva ni modifica existencias.
export const checkPublicStockR1 = createServerFn({method:"POST"})
  .inputValidator((value:unknown)=>z.array(z.object({id:idSchema,size:z.string().max(24).optional(),quantity:z.number().int().min(1).max(100000)})).min(1).max(100).parse(value))
  .handler(async ({data})=>{
    const {readRange} = await import("./mcp/helpers");
    const rows = await readRange("Productos!A1:S1000");
    const {inventoryFor}=await import("./stock-r1.server");
    // Si falla el inventario, jamás se afirma que un artículo gestionado está disponible.
    let inventories: Awaited<ReturnType<typeof inventoryFor>> | undefined;
    try { inventories=await inventoryFor([...new Set(data.map(i=>i.id))]); } catch { /* legacy solo */ }
    const totals = new Map<string,number>();
    for(const item of data) {
      const row=rows.find((r,i)=>i>0 && r[0]===item.id);
      const name=row?.[1] || "El artículo";
      if(!row || (row[6]??"").toUpperCase()!=="TRUE")return {ok:false,message:`${name} ya no está publicado.`};
      const inventory=inventories?.get(item.id);
      if(!inventory && !isStockManagedMarker(row[18]))continue;
      if(!inventory || inventory.paused)return {ok:false,message:`${name} está pausado o su stock no se pudo verificar.`};
      const size=item.size || "Único";
      const key=JSON.stringify([item.id,size]);
      const requested=(totals.get(key)??0)+item.quantity;
      totals.set(key,requested);
      if(requested>(inventory.counts[size]??0))return {ok:false,message:`${name}: stock insuficiente para el talle ${size}.`};
    }
    return {ok:true,message:""};
  });
