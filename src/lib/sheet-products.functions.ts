import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { applyInventoryVisibility, validPrice, isStockManagedMarker, type Inventory } from "./stock-r1";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { selectCleanupRows, type CleanupRow } from "@/lib/offer-rule";

const GATEWAY = "https://connector-gateway.lovable.dev/google_sheets/v4";
const SHEET_NAME = "Productos";

function sheetEnv() {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const sheetsKey = process.env.GOOGLE_SHEETS_API_KEY;
  const sheetId = process.env.PRODUCTS_SHEET_ID;
  if (!lovableKey || !sheetsKey || !sheetId) {
    throw new Error("Missing Google Sheets credentials");
  }
  return { lovableKey, sheetsKey, sheetId };
}

function gwHeaders(lovableKey: string, sheetsKey: string) {
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": sheetsKey,
    "Content-Type": "application/json",
  };
}

export type SheetProduct = {
  id: string;
  nombre: string;
  categoria: string;
  precio: string;
  descripcion: string;
  imagen_url: string;
  activo: boolean;
  destacado: boolean;
  imagenes_extra: string; // pipe-separated URLs
  sku: string;
  marca: string;
  color: string;
  ideal_para: string; // pipe-separated
  sellos: string; // pipe-separated
  talles: string; // pipe-separated
  genero: string; // columna P
  precio_anterior: string; // precio tachado para ofertas (columna Q)
  ficha_id: string; // ID de la ficha del panel vinculada (columna R)
  estado_stock?: "sin_relevar" | "agotado" | "pausado" | "disponible" | "error";
  talles_disponibles?: string;
  activo_configurado?: boolean;
  rowIndex: number; // 1-based sheet row (header = 1)
};


async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  const delays = [500, 1200, 2500, 5000];
  let res = await fetch(url, init);
  for (const d of delays) {
    if (res.status !== 429) return res;
    await new Promise((r) => setTimeout(r, d + Math.floor(Math.random() * 300)));
    res = await fetch(url, init);
  }
  return res;
}

export const listSheetProducts = createServerFn({ method: "GET" }).handler(
  async (): Promise<SheetProduct[]> => {
    const { lovableKey, sheetsKey, sheetId } = sheetEnv();
    const res = await fetchWithRetry(
      `${GATEWAY}/spreadsheets/${sheetId}/values/${SHEET_NAME}!A1:S1000`,
      { headers: gwHeaders(lovableKey, sheetsKey) },
    );
    if (!res.ok) {
      throw new Error(`Sheets read failed [${res.status}]: ${await res.text()}`);
    }

    const json = (await res.json()) as { values?: string[][] };
    const rows = json.values ?? [];
    if (rows.length < 2) return [];
    // Filtrar filas basura (sin ID ni nombre) para no ensuciar panel ni landing
    let inventories = new Map<string, Inventory>();
    // No convertir inventario desconocido en stock cero de registros históricos.
    // Un producto gestionado R1 falla cerrado si no podemos verificarlo.
    try {
      const { inventoryFor } = await import("./stock-r1.server");
      inventories = await inventoryFor(rows.slice(1).map(r => r[0]).filter(Boolean));
    } catch { /* modo degradado: los productos R1 no se ofrecen */ }
    return rows.slice(1)
      .map((r, i) => ({ r, rowIndex: i + 2 }))
      .filter(({ r }) => (r[0] ?? "").trim() !== "" || (r[1] ?? "").trim() !== "")
      .map(({ r, rowIndex }) => ({
      id: r[0] ?? "",
      nombre: r[1] ?? "",
      categoria: r[2] ?? "",
      precio: r[3] ?? "",
      descripcion: r[4] ?? "",
      imagen_url: r[5] ?? "",
      activo_configurado: (r[6] ?? "").toUpperCase() === "TRUE",
      ...applyInventoryVisibility((r[6] ?? "").toUpperCase() === "TRUE", isStockManagedMarker(r[18]), inventories.get(r[0]), r[14] ?? ""),
      destacado: (r[7] ?? "").toUpperCase() === "TRUE",
      imagenes_extra: r[8] ?? "",
      sku: r[9] ?? "",
      marca: r[10] ?? "",
      color: r[11] ?? "",
      ideal_para: r[12] ?? "",
      sellos: r[13] ?? "",
      talles: r[14] ?? "",
      genero: r[15] ?? "",
      precio_anterior: r[16] ?? "",
      ficha_id: (r[17] ?? "").trim(),
      rowIndex,
    }));

  },
);

const UpdateInput = z.object({
  id: z.string().min(1).max(160),
  rowIndex: z.number().int().min(2).max(1001),
  nombre: z.string().min(1).max(200),
  categoria: z.string().min(1).max(100),
  precio: z.string().max(50),
  descripcion: z.string().max(2000),
  imagen_url: z.string().max(500),
  activo: z.boolean(),
  destacado: z.boolean(),
  imagenes_extra: z.string().max(3000).default(""),
  sku: z.string().max(80).default(""),
  marca: z.string().max(80).default(""),
  color: z.string().max(80).default(""),
  ideal_para: z.string().max(300).default(""),
  sellos: z.string().max(300).default(""),
  talles: z.string().max(200).default(""),
  genero: z.string().max(40).default(""),
  precio_anterior: z.string().max(50).default(""),
});

export const updateSheetProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => UpdateInput.parse(data))
  .handler(async ({ data, context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error || !admin) throw new Error("No autorizado");
    const { lovableKey, sheetsKey, sheetId } = sheetEnv();
    const currentResponse = await fetchWithRetry(`${GATEWAY}/spreadsheets/${sheetId}/values/${SHEET_NAME}!A${data.rowIndex}:S${data.rowIndex}`, {headers: gwHeaders(lovableKey,sheetsKey)});
    if (!currentResponse.ok) throw new Error("No se pudo verificar el producto.");
    const current = ((await currentResponse.json()) as {values?:string[][]}).values?.[0];
    if (!current?.[0] || current[0] !== data.id) throw new Error("La fila cambió. Refrescá el panel.");
    // Una ficha activa histórica puede corregir sus datos; una activación nueva no elude el stock.
    if (data.activo && (current[6] ?? "").toUpperCase() !== "TRUE") {
      const { ensurePublishInventory } = await import("./stock-r1.server");
      await ensurePublishInventory({id:current[0],actor:context.userId,category:data.categoria,talles:data.talles,price:data.precio,managed:true});
    }
    if (data.activo && !validPrice(data.precio)) throw new Error("El precio debe ser válido.");
    const range = `${SHEET_NAME}!B${data.rowIndex}:Q${data.rowIndex}`;
    const body = {
      range,
      majorDimension: "ROWS",
      values: [[
        data.nombre,
        data.categoria,
        data.precio,
        data.descripcion,
        data.imagen_url,
        data.activo ? "TRUE" : "FALSE",
        data.destacado ? "TRUE" : "FALSE",
        data.imagenes_extra,
        data.sku,
        data.marca,
        data.color,
        data.ideal_para,
        data.sellos,
        data.talles,
        data.genero,
        data.precio_anterior,
      ]],
    };

    const res = await fetch(
      `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        headers: gwHeaders(lovableKey, sheetsKey),
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      throw new Error(`Sheets update failed [${res.status}]: ${await res.text()}`);
    }
    return { ok: true };
  });

const Categorias = z.array(z.string().min(1).max(60)).min(1).max(20);

async function readProductosRows(): Promise<string[][]> {
  const { lovableKey, sheetsKey, sheetId } = sheetEnv();
  const res = await fetchWithRetry(
    `${GATEWAY}/spreadsheets/${sheetId}/values/${SHEET_NAME}!A1:S1000`,
    { headers: gwHeaders(lovableKey, sheetsKey) },
  );
  if (!res.ok) throw new Error(`Sheets read [${res.status}]: ${await res.text()}`);
  const json = (await res.json()) as { values?: string[][] };
  return json.values ?? [];
}

/** Vista previa: qué filas borraría la limpieza (misma regla de ofertas que la tienda). No borra nada. */
export const previewBulkDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => z.object({ categorias: Categorias }).parse(data))
  .handler(async ({ data }): Promise<{ rows: CleanupRow[] }> => {
    return { rows: selectCleanupRows(await readProductosRows(), data.categorias) };
  });

const BulkDelInput = z.object({
  categorias: Categorias,
  // Filas confirmadas en la vista previa: solo se borran estas.
  rows: z
    .array(
      z.object({
        rowIndex: z.number().int().min(2).max(1000),
        id: z.string().max(120),
        nombre: z.string().max(200),
      }),
    )
    .min(1)
    .max(999),
});

export const bulkDeleteByCategories = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => BulkDelInput.parse(data))
  .handler(async ({ data }) => {
    const { lovableKey, sheetsKey, sheetId } = sheetEnv();
    // Releer y validar: cada fila confirmada debe seguir siendo la misma y seguir calificando.
    const current = new Map(
      selectCleanupRows(await readProductosRows(), data.categorias).map((r) => [r.rowIndex, r]),
    );
    const ranges: string[] = [];
    for (const row of data.rows) {
      const now = current.get(row.rowIndex);
      if (!now || now.id !== row.id.trim() || now.nombre !== row.nombre.trim()) {
        throw new Error("La planilla cambió desde la vista previa. Volvé a abrir la limpieza y revisá la lista.");
      }
      ranges.push(`${SHEET_NAME}!A${row.rowIndex}:S${row.rowIndex}`);
    }
    const clearRes = await fetchWithRetry(
      `${GATEWAY}/spreadsheets/${sheetId}/values:batchClear`,
      {
        method: "POST",
        headers: gwHeaders(lovableKey, sheetsKey),
        body: JSON.stringify({ ranges }),
      },
    );
    if (!clearRes.ok) throw new Error(`Sheets clear [${clearRes.status}]: ${await clearRes.text()}`);
    return { ok: true, cleared: ranges.length };
  });
