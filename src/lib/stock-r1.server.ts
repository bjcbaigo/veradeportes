import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { stockCountsSchema, validateInitial, stockTotal, validPrice, type Counts, type Inventory } from "./stock-r1";

// Solo servidor. Las tablas y RPC conceden permisos exclusivamente a service_role.
// Cada llamada de escritura debe pasar por una comprobación de administrador.
const db = () => supabaseAdmin as any;
export async function inventoryFor(ids: string[]): Promise<Map<string, Inventory>> {
  if (!ids.length) return new Map();
  const result = new Map<string, Inventory>();
  for (let i=0; i<ids.length; i+=100) {
    const {data,error} = await db().from("vd_inventory_r1").select("product_id,counts,paused").in("product_id",ids.slice(i,i+100));
    if (error) throw new Error("No se pudo verificar el stock. Reintentá.");
    for (const row of data ?? []) result.set(row.product_id, {...row,counts:stockCountsSchema.parse(row.counts)});
  }
  return result;
}
export async function oneInventory(id:string) { return (await inventoryFor([id])).get(id); }
export async function inventoryCommand(input: {id:string; request:string; actor:string; action:"init"|"sale"|"restock"|"resume"; counts?:Counts; size?:string; quantity?:number}) {
  const {data,error} = await db().rpc("vd_stock_command_r1",{
    p_id:input.id,p_request:input.request,p_actor:input.actor,p_action:input.action,
    p_counts:input.counts??null,p_size:input.size??null,p_quantity:input.quantity??null,
  });
  if (error) throw new Error(error.message);
  return data as Inventory;
}
export async function ensurePublishInventory(input: {id:string;actor:string;category:string;talles:string;price:string;counts?:Counts;managed?:boolean;beforeInit?:()=>Promise<void>}) {
  if (!validPrice(input.price)) throw new Error("Ingresá un precio válido mayor a cero.");
  let inventory = await oneInventory(input.id);
  if (!inventory) {
    if (input.managed) throw new Error("No se puede verificar el stock registrado. No se publicó.");
    const counts = validateInitial(input.category,input.talles,input.counts??{});
    // Para republicaciones históricas, marcar la hoja antes de inicializar el inventario.
    // No se escribe nada si precio, talles o cantidades no superaron la validación.
    await input.beforeInit?.();
    inventory = await inventoryCommand({id:input.id,request:crypto.randomUUID(),actor:input.actor,action:"init",counts});
  }
  if (stockTotal(inventory.counts)<1 || inventory.paused) throw new Error("Sin stock disponible o publicación pausada. Reponé y reactivá desde Stock.");
  return inventory;
}
export async function inventoryHistory(id:string) {
  const {data,error} = await db().from("vd_inventory_events_r1").select("request_id,action,size,quantity,created_at,counts_before,counts_after").eq("product_id",id).order("created_at",{ascending:false}).limit(30);
  if(error) throw new Error("No se pudo leer el historial.");
  return data??[];
}
