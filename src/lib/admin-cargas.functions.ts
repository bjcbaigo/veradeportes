import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { stockCountsSchema, isStockManagedMarker, STOCK_PENDING_MARKER } from "./stock-r1";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const GATEWAY = "https://connector-gateway.lovable.dev/google_sheets/v4";

function env() {
  const lovableKey = process.env.LOVABLE_API_KEY;
  const sheetsKey = process.env.GOOGLE_SHEETS_API_KEY;
  const sheetId = process.env.PRODUCTS_SHEET_ID;
  if (!lovableKey || !sheetsKey || !sheetId) {
    throw new Error("Faltan credenciales de Google Sheets");
  }
  return { lovableKey, sheetsKey, sheetId };
}

// Letra de columna 1-indexed (1=A … 26=Z, 27=AA … 30=AD).
function colLetter(n: number): string {
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function headers(lovableKey: string, sheetsKey: string) {
  return {
    Authorization: `Bearer ${lovableKey}`,
    "X-Connection-Api-Key": sheetsKey,
    "Content-Type": "application/json",
  };
}

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId, _role: "admin",
  });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("No autorizado");
}

async function fetchWithRetry(url: string, init: RequestInit): Promise<Response> {
  const delays = [500, 1200, 2500, 5000, 9000];
  let res = await fetch(url, init);
  for (const d of delays) {
    if (res.status !== 429 && res.status < 500) return res;
    await new Promise((r) => setTimeout(r, d + Math.floor(Math.random() * 400)));
    res = await fetch(url, init);
  }
  return res;
}

// TTL cache + in-flight dedupe to keep Sheets read quota under control.
const READ_TTL_MS = 60_000;
const readCache = new Map<string, { at: number; data: string[][] }>();
const inFlight = new Map<string, Promise<string[][]>>();

function invalidateReadCache(sheetName?: string) {
  if (!sheetName) { readCache.clear(); return; }
  for (const k of readCache.keys()) if (k.startsWith(`${sheetName}!`)) readCache.delete(k);
}

async function readRange(range: string): Promise<string[][]> {
  const now = Date.now();
  const hit = readCache.get(range);
  if (hit && now - hit.at < READ_TTL_MS) return hit.data;
  const existing = inFlight.get(range);
  if (existing) return existing;

  const p = (async () => {
    const { lovableKey, sheetsKey, sheetId } = env();
    const res = await fetchWithRetry(
      `${GATEWAY}/spreadsheets/${sheetId}/values/${range}`,
      { headers: headers(lovableKey, sheetsKey) },
    );
    if (res.status === 400 || res.status === 404) return [];
    if (!res.ok) {
      const body = await res.text();
      // Quota/temporary failures: serve stale cache instead of breaking the UI.
      if ((res.status === 429 || res.status >= 500) && hit) return hit.data;
      if (res.status === 429) return [];
      throw new Error(`Sheets read [${res.status}]: ${body}`);
    }
    const json = (await res.json()) as { values?: string[][] };
    const data = json.values ?? [];
    readCache.set(range, { at: Date.now(), data });
    return data;
  })().finally(() => inFlight.delete(range));

  inFlight.set(range, p);
  return p;
}


async function appendRow(sheetName: string, cols: string, values: (string | number)[], retry = true) {
  const { lovableKey, sheetsKey, sheetId } = env();
  // Anclar a A1: con rangos anchos (A:T) la API detecta mal la "tabla" cuando
  // el encabezado tiene menos columnas que los datos y anexa la fila corrida a la derecha.
  void cols;
  const range = `${sheetName}!A1`;
  const res = await (retry ? fetchWithRetry : fetch)(
    `${GATEWAY}/spreadsheets/${sheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: headers(lovableKey, sheetsKey),
      body: JSON.stringify({ range, majorDimension: "ROWS", values: [values] }),
    },
  );
  if (!res.ok) throw new Error(`Sheets append [${res.status}]: ${await res.text()}`);
  invalidateReadCache(sheetName);
}

async function updateCell(sheetName: string, cell: string, value: string) {
  await updateRange(sheetName, cell, [[value]]);
}

// Escritura de rango exacto (una fila). Nunca hace append: edita celdas existentes.
async function updateRange(sheetName: string, rangeOnly: string, values: (string | number)[][]) {
  const { lovableKey, sheetsKey, sheetId } = env();
  const range = `${sheetName}!${rangeOnly}`;
  const res = await fetchWithRetry(
    `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: headers(lovableKey, sheetsKey),
      body: JSON.stringify({ range, majorDimension: "ROWS", values }),
    },
  );
  if (!res.ok) throw new Error(`Sheets update [${res.status}]: ${await res.text()}`);
  invalidateReadCache(sheetName);
}

/* ============ URL pública de la planilla ============ */
export const getSheetUrl = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ url: string }> => {
    await assertAdmin(context as any);
    const sheetId = process.env.PRODUCTS_SHEET_ID;
    if (!sheetId) throw new Error("Falta PRODUCTS_SHEET_ID");
    return { url: `https://docs.google.com/spreadsheets/d/${sheetId}/edit` };
  });

/* ============ Inicializar pestañas ============ */
const TAB_HEADERS = {
  CARGAS_USUARIOS: ["ID","Fecha","Usuario","URL_Imagen","Marca_Sugerida","Categoria_Sugerida","Comentario","Estado","URL_Drive","Modelo_Sugerido","Color","Ideal_Para","Sellos","Talles"],
  PRODUCTOS_ADMIN: ["ID","Fecha_Revision","URL_Imagen","Marca","Modelo","Categoria","Subcategoria","Descripcion_Comercial","Caracteristicas","Uso_Recomendado","Hashtags","Texto_Instagram","Texto_WhatsApp","Estado_Publicacion","Carga_ID","Imagenes_Extra","Color","Ideal_Para","Sellos","Talles","SKU","Genero","Fuente_Imagen","Fuente_Imagen_Extra","Estado_Imagenes","Validacion_Modelo","Observaciones_Studio","Slug","SEO_Titulo","SEO_Descripcion"],
  CALENDARIO_PUBLICACIONES: ["ID","Producto_ID","Fecha_Publicacion","Canal","Tipo_Publicacion","Estado"],
} as const;

export const initAdminSheets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as any);
    const { lovableKey, sheetsKey, sheetId } = env();

    // Listar pestañas existentes
    const meta = await fetch(
      `${GATEWAY}/spreadsheets/${sheetId}?fields=sheets(properties(title))`,
      { headers: headers(lovableKey, sheetsKey) },
    );
    if (!meta.ok) throw new Error(`meta [${meta.status}]: ${await meta.text()}`);
    const metaJson = (await meta.json()) as { sheets?: { properties?: { title?: string } }[] };
    const existing = new Set((metaJson.sheets ?? []).map(s => s.properties?.title).filter(Boolean) as string[]);

    const toCreate = Object.keys(TAB_HEADERS).filter(n => !existing.has(n));
    if (toCreate.length > 0) {
      const requests = toCreate.map(title => ({ addSheet: { properties: { title } } }));
      const bu = await fetch(`${GATEWAY}/spreadsheets/${sheetId}:batchUpdate`, {
        method: "POST",
        headers: headers(lovableKey, sheetsKey),
        body: JSON.stringify({ requests }),
      });
      if (!bu.ok) throw new Error(`batchUpdate [${bu.status}]: ${await bu.text()}`);
    }

    // Escribir encabezados en cada pestaña (si la primer celda está vacía)
    for (const [name, cols] of Object.entries(TAB_HEADERS)) {
      const first = await readRange(`${name}!A1:A1`);
      if (!first[0] || !first[0][0]) {
        const endCol = colLetter(cols.length);
        const range = `${name}!A1:${endCol}1`;
        const res = await fetch(
          `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
          {
            method: "PUT",
            headers: headers(lovableKey, sheetsKey),
            body: JSON.stringify({ range, majorDimension: "ROWS", values: [cols as unknown as string[]] }),
          },
        );
        if (!res.ok) throw new Error(`headers ${name} [${res.status}]: ${await res.text()}`);
      }
    }

    // Asegurar encabezados U–AD en PRODUCTOS_ADMIN (Fase 2 — Product Studio).
    // Las filas históricas ya tienen A1:T1, así que este bloque escribe solo lo nuevo.
    const paHead = await readRange("PRODUCTOS_ADMIN!U1:AD1");
    if ((paHead[0] ?? []).filter(Boolean).length < 10) {
      const range = "PRODUCTOS_ADMIN!U1:AD1";
      const res = await fetch(
        `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
        {
          method: "PUT",
          headers: headers(lovableKey, sheetsKey),
          body: JSON.stringify({
            range,
            majorDimension: "ROWS",
            values: [["SKU","Genero","Fuente_Imagen","Fuente_Imagen_Extra","Estado_Imagenes","Validacion_Modelo","Observaciones_Studio","Slug","SEO_Titulo","SEO_Descripcion"]],
          }),
        },
      );
      if (!res.ok) throw new Error(`headers PRODUCTOS_ADMIN U:AD [${res.status}]: ${await res.text()}`);
      invalidateReadCache("PRODUCTOS_ADMIN");
    }

    // Asegurar encabezados J–Q en la pestaña Productos (landing).
    // Esquema vigente: P = Genero, Q = Precio_Anterior.
    // NUNCA sobrescribir P con Precio_Anterior (layout histórico ya corregido).
    const prodHead = await readRange("Productos!J1:Q1");
    const ph = prodHead[0] ?? [];
    // J:O históricos — completar solo si faltan.
    if (ph.slice(0, 6).filter(Boolean).length < 6) {
      const range = "Productos!J1:O1";
      const res = await fetch(
        `${GATEWAY}/spreadsheets/${sheetId}/values/${range}?valueInputOption=RAW`,
        {
          method: "PUT",
          headers: headers(lovableKey, sheetsKey),
          body: JSON.stringify({
            range,
            majorDimension: "ROWS",
            values: [["SKU", "Marca", "Color", "Ideal_Para", "Sellos", "Talles"]],
          }),
        },
      );
      if (!res.ok) throw new Error(`headers Productos J:O [${res.status}]: ${await res.text()}`);
      invalidateReadCache("Productos");
    }
    if ((ph[6] ?? "") !== "Genero") await updateCell("Productos", "P1", "Genero");
    if ((ph[7] ?? "") !== "Precio_Anterior") await updateCell("Productos", "Q1", "Precio_Anterior");
    // R = Ficha_ID: vínculo persistente con la ficha de PRODUCTOS_ADMIN.
    const fichaHead = await readRange("Productos!R1:R1");
    if ((fichaHead[0]?.[0] ?? "") !== "Ficha_ID") await updateCell("Productos", "R1", "Ficha_ID");

    return { ok: true, created: toCreate };
  });


/* ============ Tipos ============ */
export type Carga = {
  rowIndex: number;
  id: string; fecha: string; usuario: string;
  url_imagen: string; marca: string; categoria: string;
  comentario: string; estado: string; url_drive: string;
  modelo: string; color: string; idealPara: string; sellos: string; talles: string;
};
export type Producto = {
  rowIndex: number;
  id: string; fecha_revision: string; url_imagen: string;
  marca: string; modelo: string; categoria: string; subcategoria: string;
  descripcion: string; caracteristicas: string; uso: string;
  hashtags: string; texto_ig: string; texto_wsp: string;
  estado: string; carga_id: string; imagenes_extra: string;
  color: string; ideal_para: string; sellos: string; talles: string;
  // Fase 2 — Product Studio (columnas U:AD). Defaults seguros "" para filas históricas.
  sku: string; genero: string;
  fuente_imagen: string; fuente_imagen_extra: string; estado_imagenes: string;
  validacion_modelo: string; observaciones_studio: string;
  slug: string; seo_titulo: string; seo_descripcion: string;
};
export type Agenda = {
  rowIndex: number;
  id: string; producto_id: string; fecha: string;
  canal: string; tipo: string; estado: string;
};

/* ============ Cargas ============ */
export const listCargas = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Carga[]> => {
    await assertAdmin(context as any);
    const rows = await readRange("CARGAS_USUARIOS!A2:N2000");
    return rows.map((r, i) => ({
      rowIndex: i + 2,
      id: r[0] ?? "", fecha: r[1] ?? "", usuario: r[2] ?? "",
      url_imagen: r[3] ?? "", marca: r[4] ?? "", categoria: r[5] ?? "",
      comentario: r[6] ?? "", estado: (r[7] ?? "PENDIENTE").toUpperCase(),
      url_drive: r[8] ?? "",
      modelo: r[9] ?? "", color: r[10] ?? "", idealPara: r[11] ?? "",
      sellos: r[12] ?? "", talles: r[13] ?? "",
    }));
  });

const ESTADOS_CARGA = ["PENDIENTE","EN_REVISION","ANALIZADO","APROBADO","PUBLICADO","DESCARTADO"] as const;

export const updateCargaEstado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    rowIndex: z.number().int().min(2).max(2000),
    estado: z.enum(ESTADOS_CARGA),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    await updateCell("CARGAS_USUARIOS", `H${data.rowIndex}`, data.estado);
    return { ok: true };
  });

/* ============ Productos Admin ============ */
const ProductoInput = z.object({
  url_imagen: z.string().max(500),
  marca: z.string().min(1).max(80),
  modelo: z.string().max(120).default(""),
  categoria: z.string().max(80).default(""),
  subcategoria: z.string().max(80).default(""),
  descripcion: z.string().max(2000).default(""),
  caracteristicas: z.string().max(2000).default(""),
  uso: z.string().max(500).default(""),
  hashtags: z.string().max(500).default(""),
  texto_ig: z.string().max(2200).default(""),
  texto_wsp: z.string().max(2000).default(""),
  estado: z.enum(["APROBADO","PUBLICADO","DESCARTADO"]).default("APROBADO"),
  carga_id: z.string().max(80).default(""),
  carga_rowIndex: z.number().int().min(2).max(2000).optional(),
  imagenes_extra: z.string().max(3000).default(""),
  color: z.string().max(80).default(""),
  ideal_para: z.string().max(300).default(""),
  sellos: z.string().max(300).default(""),
  talles: z.string().max(200).default(""),
  // Fase 2 — Product Studio (columnas U:AD)
  sku: z.string().max(80).default(""),
  genero: z.string().max(40).default(""),
  fuente_imagen: z.string().max(500).default(""),
  fuente_imagen_extra: z.string().max(3000).default(""),
  estado_imagenes: z.string().max(80).default(""),
  validacion_modelo: z.string().max(80).default(""),
  observaciones_studio: z.string().max(2000).default(""),
  slug: z.string().max(200).default(""),
  seo_titulo: z.string().max(200).default(""),
  seo_descripcion: z.string().max(300).default(""),
});

export const aprobarYCrearProducto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProductoInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    const id = `P-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
    const fecha = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false,
    }).format(new Date());

    await appendRow("PRODUCTOS_ADMIN", "A:AD", [
      id, fecha, data.url_imagen, data.marca, data.modelo,
      data.categoria, data.subcategoria, data.descripcion,
      data.caracteristicas, data.uso, data.hashtags,
      data.texto_ig, data.texto_wsp, data.estado, data.carga_id,
      data.imagenes_extra, data.color, data.ideal_para, data.sellos, data.talles,
      data.sku, data.genero, data.fuente_imagen, data.fuente_imagen_extra,
      data.estado_imagenes, data.validacion_modelo, data.observaciones_studio,
      data.slug, data.seo_titulo, data.seo_descripcion,
    ]);

    if (data.carga_rowIndex) {
      await updateCell("CARGAS_USUARIOS", `H${data.carga_rowIndex}`, data.estado);
    }
    return { ok: true, id };
  });

export const listProductosAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Producto[]> => {
    await assertAdmin(context as any);
    const rows = await readRange("PRODUCTOS_ADMIN!A2:AD2000");
    // Filtrar filas basura (sin ID): evita tarjetas vacías en el panel
    return rows.map((r, i) => ({ rowIndex: i + 2, r }))
      .filter(({ r }) => (r[0] ?? "").trim() !== "")
      .map(({ rowIndex, r }) => ({
      rowIndex,
      id: r[0] ?? "", fecha_revision: r[1] ?? "", url_imagen: r[2] ?? "",
      marca: r[3] ?? "", modelo: r[4] ?? "", categoria: r[5] ?? "",
      subcategoria: r[6] ?? "", descripcion: r[7] ?? "",
      caracteristicas: r[8] ?? "", uso: r[9] ?? "", hashtags: r[10] ?? "",
      texto_ig: r[11] ?? "", texto_wsp: r[12] ?? "",
      estado: (r[13] ?? "APROBADO").toUpperCase(), carga_id: r[14] ?? "",
      imagenes_extra: r[15] ?? "",
      color: r[16] ?? "", ideal_para: r[17] ?? "", sellos: r[18] ?? "", talles: r[19] ?? "",
      sku: r[20] ?? "", genero: r[21] ?? "",
      fuente_imagen: r[22] ?? "", fuente_imagen_extra: r[23] ?? "",
      estado_imagenes: r[24] ?? "", validacion_modelo: r[25] ?? "",
      observaciones_studio: r[26] ?? "",
      slug: r[27] ?? "", seo_titulo: r[28] ?? "", seo_descripcion: r[29] ?? "",
    }));
  });

export const updateProductoEstado = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    rowIndex: z.number().int().min(2).max(2000),
    estado: z.enum(["APROBADO","PUBLICADO","DESCARTADO"]),
  }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    await updateCell("PRODUCTOS_ADMIN", `N${data.rowIndex}`, data.estado);
    return { ok: true };
  });

/* ============ Product Studio — edición completa del registro existente ============
   Escribe B:AD de la fila indicada (nunca append). A (ID) no se toca:
   1 Carga_ID = 1 registro administrativo activo. */
/* ============ Eliminación definitiva (solo fichas ARCHIVADAS / DESCARTADO) ============
   No borra archivos de Drive/Storage: las imágenes pueden estar compartidas.
   Vacía la fila de PRODUCTOS_ADMIN (no elimina la fila física para no correr
   los rowIndex de las demás fichas), la fila publicada en Productos si existe,
   la agenda del producto y el borrador social asociado. */
async function batchClear(ranges: string[]) {
  if (ranges.length === 0) return;
  const { lovableKey, sheetsKey, sheetId } = env();
  const res = await fetchWithRetry(`${GATEWAY}/spreadsheets/${sheetId}/values:batchClear`, {
    method: "POST",
    headers: headers(lovableKey, sheetsKey),
    body: JSON.stringify({ ranges }),
  });
  if (!res.ok && res.status !== 400 && res.status !== 404) {
    throw new Error(`Sheets batchClear [${res.status}]: ${await res.text()}`);
  }
  invalidateReadCache();
}

const DeleteProductoInput = z.object({
  rowIndex: z.number().int().min(2).max(2000),
  id: z.string().min(1).max(120),
  confirm: z.literal("ELIMINAR"),
});

export const deleteProductoDefinitivo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => DeleteProductoInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);

    // 1. Verificación server-side: la fila existe, coincide el ID y está ARCHIVADA.
    invalidateReadCache("PRODUCTOS_ADMIN");
    const rows = await readRange("PRODUCTOS_ADMIN!A2:AD2000");
    const row = rows[data.rowIndex - 2];
    if (!row || (row[0] ?? "").trim() === "") throw new Error("La ficha ya no existe.");
    if ((row[0] ?? "").trim() !== data.id.trim()) {
      throw new Error("La ficha cambió de posición. Refrescá el panel e intentá de nuevo.");
    }
    if ((row[13] ?? "").toUpperCase() !== "DESCARTADO") {
      throw new Error("Solo se pueden eliminar fichas archivadas.");
    }

    const marca = (row[3] ?? "").trim();
    const modelo = (row[4] ?? "").trim();
    const sku = (row[20] ?? "").trim().toLowerCase();
    const nombre = `${marca} ${modelo}`.trim().toLowerCase();

    // 2. Fila publicada en la Sheet pública (Productos): primero por vínculo (R = Ficha_ID).
    //    Solo las filas sin vínculo usan la coincidencia histórica por SKU o nombre.
    const pubRanges: string[] = [];
    invalidateReadCache("Productos");
    const pub = await readRange("Productos!A1:S1000");
    for (let i = 1; i < pub.length; i++) {
      const r = pub[i] ?? [];
      const rFicha = (r[17] ?? "").trim();
      const rSku = (r[9] ?? "").trim().toLowerCase();
      const rNombre = (r[1] ?? "").trim().toLowerCase();
      const match = rFicha
        ? rFicha === data.id.trim()
        : sku ? rSku === sku : rNombre !== "" && rNombre === nombre;
      if (match) pubRanges.push(`Productos!A${i + 1}:S${i + 1}`);
    }

    // 3. Agenda del producto (evita registros huérfanos).
    const agendaRanges: string[] = [];
    const agenda = await readRange("CALENDARIO_PUBLICACIONES!A2:F500");
    agenda.forEach((r, i) => {
      if ((r[1] ?? "").trim() === data.id.trim()) {
        agendaRanges.push(`CALENDARIO_PUBLICACIONES!A${i + 2}:F${i + 2}`);
      }
    });

    await batchClear([
      `PRODUCTOS_ADMIN!A${data.rowIndex}:AD${data.rowIndex}`,
      ...pubRanges,
      ...agendaRanges,
    ]);

    // 4. Borradores de publicación social (no toca posts ya publicados en Instagram).
    const { error: socialErr } = await context.supabase
      .from("social_publications")
      .delete()
      .eq("source_ref", data.id);
    if (socialErr) {
      return { ok: true, publicadas: pubRanges.length, agenda: agendaRanges.length, warning: socialErr.message };
    }

    return { ok: true, publicadas: pubRanges.length, agenda: agendaRanges.length };
  });

const ProductoUpdateInput = z.object({
  rowIndex: z.number().int().min(2).max(2000),
  url_imagen: z.string().max(500),
  marca: z.string().min(1).max(80),
  modelo: z.string().max(120).default(""),
  categoria: z.string().max(80).default(""),
  subcategoria: z.string().max(80).default(""),
  descripcion: z.string().max(2000).default(""),
  caracteristicas: z.string().max(2000).default(""),
  uso: z.string().max(500).default(""),
  hashtags: z.string().max(500).default(""),
  texto_ig: z.string().max(2200).default(""),
  texto_wsp: z.string().max(2000).default(""),
  estado: z.enum(["APROBADO","PUBLICADO","DESCARTADO"]),
  carga_id: z.string().max(80).default(""),
  imagenes_extra: z.string().max(3000).default(""),
  color: z.string().max(80).default(""),
  ideal_para: z.string().max(300).default(""),
  sellos: z.string().max(300).default(""),
  talles: z.string().max(200).default(""),
  sku: z.string().max(80).default(""),
  genero: z.string().max(40).default(""),
  fuente_imagen: z.string().max(500).default(""),
  fuente_imagen_extra: z.string().max(3000).default(""),
  estado_imagenes: z.string().max(80).default(""),
  validacion_modelo: z.string().max(80).default(""),
  observaciones_studio: z.string().max(2000).default(""),
  slug: z.string().max(200).default(""),
  seo_titulo: z.string().max(200).default(""),
  seo_descripcion: z.string().max(300).default(""),
});

export const updateProductoAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => ProductoUpdateInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    // C:AD = 28 columnas (url_imagen … seo_descripcion), incluida O = Carga_ID.
    // A (ID) y B (fecha_revision) quedan intactas: edición in-place, nunca append.
    await updateRange("PRODUCTOS_ADMIN", `C${data.rowIndex}:AD${data.rowIndex}`, [[
      data.url_imagen, data.marca, data.modelo,
      data.categoria, data.subcategoria, data.descripcion,
      data.caracteristicas, data.uso, data.hashtags,
      data.texto_ig, data.texto_wsp, data.estado, data.carga_id,
      data.imagenes_extra, data.color, data.ideal_para, data.sellos, data.talles,
      data.sku, data.genero, data.fuente_imagen, data.fuente_imagen_extra,
      data.estado_imagenes, data.validacion_modelo, data.observaciones_studio,
      data.slug, data.seo_titulo, data.seo_descripcion,
    ]]);
    return { ok: true };
  });

/* ============ Calendario ============ */
const AgendaInput = z.object({
  producto_id: z.string().min(1).max(80),
  fecha: z.string().min(1).max(40),
  canal: z.enum(["Instagram","WhatsApp","Facebook","Otro"]),
  tipo: z.string().max(80).default("Post"),
});

export const agendarPublicacion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => AgendaInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    const id = `A-${Date.now()}-${Math.random().toString(36).slice(2,6)}`;
    await appendRow("CALENDARIO_PUBLICACIONES", "A:F", [
      id, data.producto_id, data.fecha, data.canal, data.tipo, "PROGRAMADO",
    ]);
    return { ok: true, id };
  });

export const listAgenda = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Agenda[]> => {
    await assertAdmin(context as any);
    const rows = await readRange("CALENDARIO_PUBLICACIONES!A2:F500");
    return rows.map((r, i) => ({
      rowIndex: i + 2,
      id: r[0] ?? "", producto_id: r[1] ?? "", fecha: r[2] ?? "",
      canal: r[3] ?? "", tipo: r[4] ?? "", estado: (r[5] ?? "PROGRAMADO").toUpperCase(),
    }));
  });

/* ============ Publicar en landing (pestaña Productos) ============ */
const PublicarInput = z.object({
  stock: stockCountsSchema.optional(),
  producto_rowIndex: z.number().int().min(2).max(2000),
  nombre: z.string().min(1).max(200),
  categoria: z.string().min(1).max(100),
  precio: z.string().min(1).max(50),
  descripcion: z.string().max(2000).default(""),
  imagen_url: z.string().min(1).max(500),
  destacado: z.boolean().default(false),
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

export const publicarEnLanding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => PublicarInput.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as any);
    // ID de la ficha interna: se guarda en Productos!R para vincular ficha y publicación.
    invalidateReadCache("PRODUCTOS_ADMIN");
    const { readRange: freshRange } = await import("./mcp/helpers");
    const fichaCell = await freshRange(`PRODUCTOS_ADMIN!A${data.producto_rowIndex}:A${data.producto_rowIndex}`);
    const fichaId = (fichaCell[0]?.[0] ?? "").trim();
    if (!fichaId) throw new Error("La ficha ya no existe. Refrescá el panel e intentá de nuevo.");

    // B:R — P = Genero, Q = Precio_Anterior ("" si no hay oferta), R = Ficha_ID.
    const valores = [
      data.nombre, data.categoria, data.precio, data.descripcion,
      data.imagen_url, "TRUE", data.destacado ? "TRUE" : "FALSE",
      data.imagenes_extra, data.sku, data.marca, data.color,
      data.ideal_para, data.sellos, data.talles, data.genero, data.precio_anterior,
      fichaId,
    ];

    // Si la ficha ya tiene publicación vinculada, se actualiza esa fila (mismo ID y mismo enlace).
    invalidateReadCache("Productos");
    const pub = await freshRange("Productos!A1:S1000");
    if (!pub[0]?.[0]) throw new Error("No se pudo verificar la hoja Productos.");
    const linked = pub.findIndex(
      (r, i) => i > 0 && (r[17] ?? "").trim() === fichaId && (r[0] ?? "").trim() !== "",
    );
    const id = linked > 0 ? (pub[linked]?.[0] ?? "").trim() : `L-${fichaId}`;
    // Comprobar antes de tocar la validación, la publicación o la hoja.
    const { ensurePublishInventory } = await import("./stock-r1.server");
    await ensurePublishInventory({ id, actor: context.userId, category: data.categoria,
      talles: data.talles, price: data.precio, counts: data.stock, managed: linked > 0 && pub[linked]?.[18] === "R1",
      beforeInit: linked > 0 && !isStockManagedMarker(pub[linked]?.[18]) ? async()=>{
        await updateCell("Productos","S1","Control_Stock");
        await updateCell("Productos",`S${linked+1}`,STOCK_PENDING_MARKER);
      } : undefined });
    await updateCell("Productos", "S1", "Control_Stock");
    if (linked > 0) {
      await updateRange("Productos", `B${linked + 1}:S${linked + 1}`, [[...valores, "R1"]]);
    } else {
      await appendRow("Productos", "A:S", [id, ...valores, "R1"], false);
    }
    await updateCell("PRODUCTOS_ADMIN", `N${data.producto_rowIndex}`, "PUBLICADO");
    return { ok: true, id, updated: linked > 0 };
  });


/* ============ Reset (vaciar hojas, conservando encabezados) ============ */
async function clearRows(sheetName: string, endCol: string) {
  const { lovableKey, sheetsKey, sheetId } = env();
  const range = `${sheetName}!A2:${endCol}10000`;
  const res = await fetch(
    `${GATEWAY}/spreadsheets/${sheetId}/values/${range}:clear`,
    { method: "POST", headers: headers(lovableKey, sheetsKey), body: "{}" },
  );
  if (!res.ok && res.status !== 400 && res.status !== 404) {
    throw new Error(`Sheets clear ${sheetName} [${res.status}]: ${await res.text()}`);
  }
  invalidateReadCache(sheetName);
}

export const resetAllSheets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as any);
    await clearRows("CARGAS_USUARIOS", "N");
    await clearRows("PRODUCTOS_ADMIN", "AD");
    await clearRows("Productos", "S");
    return { ok: true };
  });

