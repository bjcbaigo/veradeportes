import { StockGrid, StockR1Dialog } from "@/components/studio/StockR1";
import { stockSizes, validateInitial, validPrice, type Counts } from "@/lib/stock-r1";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, CheckCircle2, XCircle, Edit3, Settings, Image as ImageIcon, Calendar, LogOut, Globe, ShoppingBag, Star, Camera, ExternalLink, Copy, Share2, Search, Users, Layers, AlertTriangle, Archive, RotateCcw, Sparkles, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  initAdminSheets, listCargas, updateCargaEstado,
  aprobarYCrearProducto, listProductosAdmin, updateProductoEstado, updateProductoAdmin,
  agendarPublicacion, listAgenda, publicarEnLanding, resetAllSheets,
  getSheetUrl, deleteProductoDefinitivo,
  type Carga, type Producto,
} from "@/lib/admin-cargas.functions";

import { listSheetProducts, updateSheetProduct, bulkDeleteByCategories, previewBulkDelete, type SheetProduct } from "@/lib/sheet-products.functions";
import type { CleanupRow } from "@/lib/offer-rule";
import { parseMoney, displayPrice } from "@/lib/money";
import { listLeads, type Lead } from "@/lib/leads.functions";
import { uploadImageAdmin } from "@/lib/uploads.functions";
import { suggestProductMetadata } from "@/lib/product-studio-ai.functions";
import type { AiSuggestion } from "@/lib/product-studio-ai.server";
import { optimizeImage } from "@/lib/image-optimize";
import {
  IDEAL_PARA_OPTIONS, SELLOS_OPTIONS, GENERO_OPTIONS,
  ESTADO_IMAGENES_OPTIONS, VALIDACION_MODELO_OPTIONS,
  CATEGORIAS_CATALOGO,
  splitTags, observacionEsCritica,
} from "@/lib/product-taxonomy";
import { TallesPicker } from "@/components/TallesPicker";
import { evaluateReadiness, type ReadinessResult } from "@/lib/product-readiness";
import { productPath, productUrl } from "@/lib/product-url";
import { AiContentStudio } from "@/components/studio/AiContentStudio";
import { PanelProductPhoto } from "@/components/studio/PanelProductPhoto";
import { ImageWorkbench } from "@/components/studio/ImageWorkbench";
import { InstagramPublication } from "@/components/studio/InstagramPublication";
import { WhatsAppShareDialog } from "@/components/studio/WhatsAppShareDialog";
import { matchesStudioSearch } from "@/lib/studio-search";
import logoVera from "@/assets/logo-vera.png";



export const Route = createFileRoute("/admin-cargas")({
  ssr: false,
  validateSearch: (search): { q?: string } => ({
    q: typeof search["q"] === "string" ? search["q"] : undefined,
  }),
  head: () => ({ meta: [
    { title: "Product Studio — Vera Deportes" },
    { name: "description", content: "Panel interno de revisión y publicación de productos de Vera Deportes." },
    { property: "og:title", content: "Product Studio — Vera Deportes" },
    { property: "og:description", content: "Panel interno de revisión y publicación de productos de Vera Deportes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: Page,
});

function Page() {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<any>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  async function checkAdmin(userId: string) {
    try {
      const { data } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      setIsAdmin(!!data);
    } catch (e) {
      console.error("[admin-cargas] has_role error", e);
      setIsAdmin(false);
    }
  }

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!mounted) return;
        setSession(data.session);
        if (data.session) await checkAdmin(data.session.user.id);
      } catch (e) {
        console.error("[admin-cargas] getSession error", e);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      if (s) checkAdmin(s.user.id);
      else setIsAdmin(null);
    });
    return () => { mounted = false; sub.subscription.unsubscribe(); };
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <Toaster richColors />
      {!ready ? (
        <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
      ) : !session ? (
        <Login />
      ) : isAdmin === null ? (
        <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
      ) : !isAdmin ? (
        <Centered>
          <div className="text-center">
            <p className="text-base font-semibold text-neutral-900">No tenés permisos de administrador.</p>
            <button className="mt-3 text-sm text-orange-600 underline" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button>
          </div>
        </Centered>
      ) : (
        <AdminUI email={session.user.email} onLogout={() => supabase.auth.signOut()} />
      )}
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center">{children}</div>;
}

function Login() {
  const [mode, setMode] = useState<"in"|"up">("in");
  const [email, setEmail] = useState("");
  const [pwd, setPwd] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pwd });
        if (error) {
          // Usuario inexistente / clave incorrecta → ofrecer registro directo.
          if (/invalid login credentials|email not confirmed/i.test(error.message)) {
            setMode("up");
            toast.info("No encontramos esa cuenta. Completá la contraseña y tocá “Crear cuenta”.");
            return;
          }
          throw error;
        }
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password: pwd, options: { emailRedirectTo: `${window.location.origin}/admin-cargas` }});
        if (error) {
          if (/already registered|already been registered/i.test(error.message)) {
            setMode("in");
            toast.info("Ese email ya tiene cuenta. Ingresá con tu contraseña.");
            return;
          }
          throw error;
        }
        if (!data.session) {
          toast.success("Cuenta creada. Revisá tu email para confirmarla.");
        } else {
          toast.success("Cuenta creada. El admin debe asignarte el rol.");
        }
      }
    } catch (err) { toast.error((err as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#EEF2F6] p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-[#DDE3EA] bg-white p-6 shadow-[0_3px_10px_rgba(7,27,59,0.08)]">
        <div className="flex items-center gap-3">
          <img src={logoVera} alt="Vera Deportes" className="h-11 w-auto shrink-0 md:h-12" />
          <div className="min-w-0">
            <h1 className="text-[17px] font-extrabold leading-tight tracking-tight text-neutral-900 md:text-lg">Panel de administración</h1>
            <p className="text-[12px] font-medium text-neutral-500">Gestión de cargas y catálogo</p>
          </div>
        </div>
        <input type="email" required placeholder="Email" value={email} onChange={e => setEmail(e.target.value)}
          className="h-12 w-full rounded-lg border border-[#DDE3EA] px-3 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200 md:h-11 md:text-sm" />
        <input type="password" required minLength={6} placeholder="Contraseña" value={pwd} onChange={e => setPwd(e.target.value)}
          className="h-12 w-full rounded-lg border border-[#DDE3EA] px-3 text-base focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200 md:h-11 md:text-sm" />
        <button type="submit" disabled={busy} className="h-12 w-full rounded-lg bg-neutral-900 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 md:h-11">
          {busy ? "…" : mode === "in" ? "Ingresar" : "Crear cuenta"}
        </button>
        <button type="button" onClick={() => setMode(mode === "in" ? "up" : "in")} className="block min-h-[40px] w-full text-center text-[12px] text-neutral-500 hover:underline">
          {mode === "in" ? "¿No tenés cuenta? Registrate" : "Ya tengo cuenta"}
        </button>
      </form>
    </div>
  );
}

const ESTADOS = ["PENDIENTE","EN_REVISION","ANALIZADO","APROBADO","PUBLICADO","DESCARTADO"] as const;
type Tab = "studio" | "catalogo" | "landing" | "agenda" | "clientes";

// Miniaturas: las fotos de Drive (lh3.googleusercontent.com) pesan varios MB en
// original; con =s### Google devuelve una versión redimensionada (mucho más rápida).
function thumb(url: string, size = 400): string {
  if (!url) return url;
  if (url.includes("lh3.googleusercontent.com")) {
    return url.replace(/=s\d+$/, "") + `=s${size}`;
  }
  return url;
}

// Las lecturas de Sheets van por un gateway externo (lentas); evitamos refetch
// innecesario: el servidor ya cachea 60s, alineamos el cliente con eso.
const QUERY_OPTS = { staleTime: 60_000, refetchOnWindowFocus: false } as const;

const NAV_ITEMS = [
  { key: "studio", label: "Product Studio", desc: "Revisión y estados", icon: Layers },
  { key: "catalogo", label: "Catálogo", desc: "Fichas internas", icon: CheckCircle2 },
  { key: "landing", label: "Landing", desc: "La vidriera pública", icon: ShoppingBag },
  { key: "agenda", label: "Calendario", desc: "Publicaciones", icon: Calendar },
  { key: "clientes", label: "Clientes", desc: "Registros de la landing", icon: Users },
] as const;

function AdminUI({ email, onLogout }: { email?: string; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("studio");

  const initFn = useServerFn(initAdminSheets);
  const resetFn = useServerFn(resetAllSheets);
  const sheetUrlFn = useServerFn(getSheetUrl);
  const qc = useQueryClient();
  const [initBusy, setInitBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  // Contadores para los badges del menú (comparten cache de React Query con las vistas)
  const fetchCargas = useServerFn(listCargas);
  const fetchProductos = useServerFn(listProductosAdmin);
  const fetchLandingList = useServerFn(listSheetProducts);
  const fetchLeads = useServerFn(listLeads);
  const qCargas = useQuery({ queryKey: ["cargas"], queryFn: () => fetchCargas(), ...QUERY_OPTS });
  const qProductos = useQuery({ queryKey: ["productos"], queryFn: () => fetchProductos(), ...QUERY_OPTS });
  const qLanding = useQuery({ queryKey: ["sheet-products"], queryFn: () => fetchLandingList(), ...QUERY_OPTS });
  const qLeads = useQuery({ queryKey: ["leads"], queryFn: () => fetchLeads(), ...QUERY_OPTS });
  const counts = useMemo<Record<Tab, number>>(() => ({
    studio: new Set(
      (qCargas.data ?? [])
        .filter((c) => c.estado === "PENDIENTE")
        .map((c) => parseGroupId(c.comentario) ?? c.id),
    ).size,
    catalogo: (qProductos.data ?? []).filter((p) => p.id && p.estado !== "DESCARTADO").length,
    landing: (qLanding.data ?? []).filter((p) => p.activo).length,
    agenda: 0,
    clientes: (qLeads.data ?? []).length,
  }), [qCargas.data, qProductos.data, qLanding.data, qLeads.data]);

  async function openSheet() {
    try {
      const { url } = await sheetUrlFn({});
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function doInit() {
    setInitBusy(true);
    try {
      const res = await initFn({});
      toast.success(res.created.length ? `Creadas: ${res.created.join(", ")}` : "Pestañas ya existían");
    } catch (e) { toast.error((e as Error).message); }
    finally { setInitBusy(false); }
  }
  async function doReset() {
    const ok = window.confirm(
      "Esto vaciará TODAS las cargas, productos internos y la landing pública.\n\nLas fotos en Drive NO se borran.\n\n¿Continuar?"
    );
    if (!ok) return;
    setResetBusy(true);
    try {
      await resetFn({});
      await qc.invalidateQueries();
      toast.success("Todo limpio. Podés empezar de cero.");
    } catch (e) { toast.error((e as Error).message); }
    finally { setResetBusy(false); }
  }

  return (
    <div className="min-h-screen bg-neutral-50">
      {/* ===== Sidebar (desktop) ===== */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-vd-navy md:flex">
        <div className="border-b border-white/10 px-5 py-5">
          <p className="text-lg font-extrabold tracking-tight text-primary-foreground">Vera Deportes</p>
          <p className="mt-0.5 text-[12px] font-semibold uppercase tracking-widest text-primary-foreground/70">
            Product Studio
          </p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {NAV_ITEMS.map(({ key, label, desc, icon: Icon }) => {
            const active = tab === key;
            const badge = counts[key];
            return (
              <button key={key} onClick={() => setTab(key)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                  active
                    ? "bg-primary text-primary-foreground shadow-lg"
                    : "text-primary-foreground/75 hover:bg-white/5 hover:text-primary-foreground"
                }`}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight">{label}</span>
                  <span className={`block truncate text-[12px] ${active ? "text-primary-foreground/75" : "text-primary-foreground/60"}`}>
                    {desc}
                  </span>
                </span>
                {badge > 0 && (
                  <span className={`rounded-full px-1.5 py-0.5 text-[12px] font-bold ${
                    active ? "bg-black/25 text-primary-foreground" : "bg-primary/20 text-primary"
                  }`}>
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="space-y-1 border-t border-white/10 px-3 py-3">
          <p className="px-1 pb-1 text-[12px] font-bold uppercase tracking-widest text-primary-foreground/60">
            Herramientas
          </p>
          <Link to="/cargar"
            className="flex items-center gap-2.5 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground transition hover:brightness-110">
            <Camera className="h-3.5 w-3.5" /> Cargar fotos
          </Link>
          <SideTool icon={ExternalLink} label="Abrir planilla" onClick={openSheet} />
          <SideTool icon={Settings} label={initBusy ? "Inicializando…" : "Inicializar"} onClick={doInit} disabled={initBusy} />
          <SideTool icon={XCircle} label={resetBusy ? "Limpiando…" : "Reset total"} onClick={doReset} disabled={resetBusy} danger />
        </div>
        <div className="border-t border-white/10 px-4 py-3">
          <p className="truncate text-[12px] text-primary-foreground/70">{email}</p>
          <button onClick={onLogout}
            className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-foreground/70 hover:text-primary-foreground">
            <LogOut className="h-3.5 w-3.5" /> Salir
          </button>
        </div>
      </aside>

      {/* ===== Header + nav (mobile) ===== */}
      <header className="md:hidden">
        <div className="flex items-center justify-between bg-vd-navy px-4 pt-3">
          <div>
            <p className="text-sm font-extrabold tracking-tight text-primary-foreground">Vera Deportes</p>
            <p className="text-[12px] font-semibold uppercase tracking-widest text-primary-foreground/70">
              Product Studio
            </p>
          </div>
          <button onClick={onLogout} aria-label="Salir"
            className="rounded-lg p-2 text-primary-foreground/70 hover:bg-white/10">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex gap-1.5 overflow-x-auto bg-vd-navy px-3 pb-3 pt-2">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = tab === key;
            const badge = counts[key];
            return (
              <button key={key} onClick={() => setTab(key)}
                className={`flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition ${
                  active ? "bg-primary text-primary-foreground" : "bg-white/10 text-primary-foreground/70"
                }`}>
                <Icon className="h-3.5 w-3.5" /> {label}
                {badge > 0 && (
                  <span className="rounded-full bg-black/25 px-1.5 text-[12px] font-bold">{badge}</span>
                )}
              </button>
            );
          })}
        </nav>
        <div className="flex gap-1.5 overflow-x-auto border-b border-neutral-200 bg-white px-3 py-2">
          <Link to="/cargar"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary px-3.5 text-[13px] font-bold text-primary-foreground">
            <Camera className="h-3 w-3" /> Cargar fotos
          </Link>
          <button onClick={openSheet}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#DDE3EA] bg-white px-3.5 text-[13px] font-medium text-neutral-700">
            <ExternalLink className="h-3 w-3" /> Planilla
          </button>
          <button onClick={doInit} disabled={initBusy}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#DDE3EA] bg-white px-3.5 text-[13px] font-medium text-neutral-700 disabled:opacity-50">
            <Settings className="h-3 w-3" /> Inicializar
          </button>
          <button onClick={doReset} disabled={resetBusy}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-red-300 bg-white px-3.5 text-[13px] font-medium text-red-600 disabled:opacity-50">
            <XCircle className="h-3 w-3" /> Reset
          </button>
        </div>
      </header>

      {/* ===== Contenido ===== */}
      <main className="md:pl-64">
        <div className="mx-auto max-w-6xl px-4 py-5">
          <FlowHint tab={tab} />
          {tab === "studio" && <StudioView />}
          {tab === "catalogo" && <CatalogoView />}
          {tab === "landing" && <LandingView />}
          {tab === "agenda" && <AgendaView />}
          {tab === "clientes" && <ClientesView />}
        </div>
      </main>
    </div>
  );
}

function SideTool({
  icon: Icon, label, onClick, disabled, danger,
}: {
  icon: typeof Settings; label: string; onClick: () => void; disabled?: boolean; danger?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled}
      className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition disabled:opacity-50 ${
        danger
          ? "text-red-300 hover:bg-red-500/10"
          : "text-primary-foreground/75 hover:bg-white/5 hover:text-primary-foreground"
      }`}>
      <Icon className="h-3.5 w-3.5" /> {label}
    </button>
  );
}

// Guía del flujo: 1 Revisar → 2 Preparar → 3 Publicar
function FlowHint({ tab }: { tab: Tab }) {
  if (tab === "agenda" || tab === "clientes") return null;
  const steps = [
    { key: "studio", n: 1, label: "Revisar y procesar" },
    { key: "catalogo", n: 2, label: "Preparar fichas" },
    { key: "landing", n: 3, label: "Publicar y editar" },
  ] as const;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border border-[#DDE3EA] bg-white px-3 py-2.5">
      {steps.map((s, i) => (
        <div key={s.key} className="flex items-center gap-2">
          <span className={`grid h-5 w-5 place-items-center rounded-full text-[12px] font-bold ${
            tab === s.key ? "bg-primary text-primary-foreground" : "bg-neutral-200 text-neutral-500"
          }`}>
            {s.n}
          </span>
          <span className={`text-xs ${tab === s.key ? "font-semibold text-vd-navy" : "text-neutral-500"}`}>
            {s.label}
          </span>
          {i < steps.length - 1 && <span className="text-neutral-300">→</span>}
        </div>
      ))}
    </div>
  );
}

/* ============ Helpers de estado / badges ============ */
function parseGroupId(comment: string): string | null {
  const m = /\[G-([A-Za-z0-9]+)/.exec(comment || "");
  return m ? `G-${m[1]}` : null;
}
function parseGroupPos(comment: string): number {
  const m = /·\s*(\d+)\s*\/\s*\d+\s*\]/.exec(comment || "");
  return m ? parseInt(m[1], 10) : 999;
}

// Filas históricas pueden tener la fecha como serial numérico de Excel (46256.28…);
// en ese caso no mostramos nada (placeholder visual, no se escribe en la Sheet).
function fmtFechaSheet(raw: string): string {
  if (!raw) return "";
  if (/^\d{5}(\.\d+)?$/.test(raw.trim())) return "";
  return raw;
}

function badgeColor(e: string) {
  switch (e) {
    case "PENDIENTE": return "bg-amber-100 text-amber-800";
    case "EN_REVISION": return "bg-blue-100 text-blue-800";
    case "ANALIZADO": return "bg-indigo-100 text-indigo-800";
    case "APROBADO": return "bg-green-100 text-green-800";
    case "PUBLICADO": return "bg-emerald-100 text-emerald-800";
    case "DESCARTADO": return "bg-red-100 text-red-800";
    default: return "bg-neutral-100 text-neutral-700";
  }
}

// Estado imágenes: aprobado → verde; pendiente/revisar → amarillo; error → rojo.
function badgeImagenes(e: string) {
  switch ((e || "PENDIENTE").toUpperCase()) {
    case "APROBADAS": return "bg-green-100 text-green-800";
    case "ERROR": return "bg-red-100 text-red-800";
    case "PENDIENTE":
    case "PROCESANDO":
    case "REVISAR": return "bg-amber-100 text-amber-800";
    default: return "bg-neutral-100 text-neutral-700";
  }
}

// Validación modelo: exacto → verde; probable/pendiente → amarillo; rechazado → rojo.
function badgeValidacion(v: string) {
  switch ((v || "PENDIENTE").toUpperCase()) {
    case "EXACTO": return "bg-green-100 text-green-800";
    case "RECHAZADO": return "bg-red-100 text-red-800";
    case "PROBABLE":
    case "PENDIENTE": return "bg-amber-100 text-amber-800";
    default: return "bg-neutral-100 text-neutral-700";
  }
}

// Un producto "con problemas" suma señales de imágenes, validación u observaciones críticas.
function productoTieneProblema(p: Producto): boolean {
  const ei = (p.estado_imagenes || "").toUpperCase();
  const vm = (p.validacion_modelo || "").toUpperCase();
  return ei === "ERROR" || ei === "REVISAR" || vm === "RECHAZADO" || observacionEsCritica(p.observaciones_studio);
}

/* ===== Readiness: indicadores derivados (solo lectura, no escriben datos) ===== */
function ReadinessChip({ r }: { r: ReadinessResult }) {
  if (r.listo) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[12px] font-bold text-emerald-800">
        <CheckCircle2 className="h-3 w-3" /> Listo para publicar
      </span>
    );
  }
  return (
    <span
      title={`Faltan: ${r.faltantes.map((f) => f.label).join(", ")}`}
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[12px] font-bold text-amber-800"
    >
      <AlertTriangle className="h-3 w-3" /> Faltan datos ({r.faltantes.length})
    </span>
  );
}

function ReadinessChecklist({ r, titulo = "Listo para publicar" }: { r: ReadinessResult; titulo?: string }) {
  return (
    <div className={`rounded-xl border px-3 py-2.5 ${r.listo ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
      <p className={`text-[12px] font-bold uppercase tracking-wide ${r.listo ? "text-emerald-700" : "text-amber-700"}`}>{titulo}</p>
      <ul className="mt-1 space-y-0.5">
        {r.items.map((i) => (
          <li key={i.key} className="flex items-center gap-1.5 text-xs text-neutral-700">
            {i.ok
              ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              : <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />}
            <span className={i.ok ? "" : "font-semibold"}>{i.label}</span>
            {!i.ok && (
              <span className="text-[12px] text-neutral-500">
                {i.critico ? "· obligatorio" : "· recomendado"}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* Contenido IA: implementado en @/components/studio/AiContentStudio (Fase 2). */


/* ============ Product Studio (pipeline unificado) ============ */
type StudioFilter = "todos" | "pendientes" | "revision" | "aprobados" | "publicados" | "problemas";

const STUDIO_FILTERS: { key: StudioFilter; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "pendientes", label: "Pendientes" },
  { key: "revision", label: "Para revisar" },
  { key: "aprobados", label: "Aprobados" },
  { key: "publicados", label: "Publicados" },
  { key: "problemas", label: "Con problemas" },
];

function StudioView() {
  const qc = useQueryClient();
  const fetchCargas = useServerFn(listCargas);
  const fetchProductos = useServerFn(listProductosAdmin);
  const updEstado = useServerFn(updateCargaEstado);
  const [filter, setFilter] = useState<StudioFilter>("todos");
  const [editingCarga, setEditingCarga] = useState<Carga[] | null>(null);
  const { q: search = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const searching = search.trim().length > 0;

  const qCargas = useQuery({ queryKey: ["cargas"], queryFn: () => fetchCargas(), ...QUERY_OPTS });
  const qProductos = useQuery({ queryKey: ["productos"], queryFn: () => fetchProductos(), ...QUERY_OPTS });

  // Grupos de cargas (mismo criterio que siempre: [G-xxx] en el comentario)
  const cargaGroups = useMemo(() => {
    const map = new Map<string, Carga[]>();
    for (const c of qCargas.data ?? []) {
      const key = parseGroupId(c.comentario) ?? `single:${c.id}`;
      const arr = map.get(key) ?? [];
      arr.push(c);
      map.set(key, arr);
    }
    return Array.from(map.entries()).map(([key, items]) => ({
      key,
      items: items.sort((a, b) => parseGroupPos(a.comentario) - parseGroupPos(b.comentario)),
    }));
  }, [qCargas.data]);

  const gruposPendientes = useMemo(
    () => cargaGroups.filter((g) => g.items[0].estado === "PENDIENTE"),
    [cargaGroups],
  );
  const gruposRevision = useMemo(
    () => cargaGroups.filter((g) => g.items[0].estado === "EN_REVISION" || g.items[0].estado === "ANALIZADO"),
    [cargaGroups],
  );

  const productos = useMemo(() => (qProductos.data ?? []).filter((p) => p.id), [qProductos.data]);
  const aprobados = productos.filter((p) => p.estado === "APROBADO");
  const publicados = productos.filter((p) => p.estado === "PUBLICADO");
  const conProblemas = productos.filter((p) => p.estado !== "DESCARTADO" && productoTieneProblema(p));

  const productosBusqueda = useMemo(() => searching
    ? productos.filter((p) => matchesStudioSearch(search, [
      p.marca, p.modelo, p.sku, p.categoria, p.subcategoria, p.color,
      p.talles, p.sellos, p.descripcion, p.estado, p.id,
    ]))
    : [], [productos, searching, search]);
  const cargasBusqueda = useMemo(() => searching
    ? cargaGroups.filter((group) => {
      const estado = group.items[0]?.estado ?? "";
      if (estado !== "PENDIENTE" && estado !== "EN_REVISION" && estado !== "ANALIZADO") return false;
      return matchesStudioSearch(search, group.items.flatMap((c) => [
        c.marca, c.modelo, c.categoria, c.color, c.talles, c.sellos,
        c.comentario, c.usuario, c.estado, c.id,
      ]));
    })
    : [], [cargaGroups, searching, search]);
  const resultadosBusqueda = productosBusqueda.length + cargasBusqueda.length;

  function updateSearch(value: string) {
    if (value.trim()) setFilter("todos");
    void navigate({
      to: ".",
      search: (prev) => {
        const next = { ...prev };
        if (value) next.q = value;
        else delete next.q;
        return next;
      },
      replace: true,
      resetScroll: false,
    });
  }

  function selectFilter(value: StudioFilter) {
    setFilter(value);
    if (searching) updateSearch("");
  }

  // Dashboard compacto: se calcula de los datasets ya cacheados (sin lecturas extra).
  const dashboard: { key: StudioFilter; label: string; count: number; tone: string }[] = [
    { key: "pendientes", label: "Pendientes", count: gruposPendientes.length, tone: "text-amber-700" },
    { key: "revision", label: "Para revisar", count: gruposRevision.length, tone: "text-blue-700" },
    { key: "aprobados", label: "Aprobados", count: aprobados.length, tone: "text-green-700" },
    { key: "publicados", label: "Publicados", count: publicados.length, tone: "text-emerald-700" },
    { key: "problemas", label: "Con problemas", count: conProblemas.length, tone: "text-red-700" },
  ];

  const mutCarga = useMutation({
    mutationFn: (v: { rowIndex: number; estado: typeof ESTADOS[number] }) => updEstado({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cargas"] }); toast.success("Estado actualizado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  async function descartarGrupo(items: Carga[]) {
    for (const c of items) await mutCarga.mutateAsync({ rowIndex: c.rowIndex, estado: "DESCARTADO" });
  }

  const showCargasPend = filter === "todos" || filter === "pendientes";
  const showCargasRev = filter === "todos" || filter === "revision";
  const showAprobados = filter === "todos" || filter === "aprobados";
  const showPublicados = filter === "todos" || filter === "publicados";
  const showProblemas = filter === "problemas";

  const isLoading = qCargas.isLoading || qProductos.isLoading;
  const vacio = searching
    ? !isLoading && resultadosBusqueda === 0
    : !isLoading &&
      (showCargasPend ? gruposPendientes.length : 0) +
        (showCargasRev ? gruposRevision.length : 0) +
        (showProblemas ? conProblemas.length : (showAprobados ? aprobados.length : 0) + (showPublicados ? publicados.length : 0)) === 0;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DDE3EA] bg-white p-3">
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar productos cargados</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => updateSearch(event.target.value)}
              placeholder="Buscar por marca, modelo, SKU, categoría, color o talle"
              className="h-11 w-full rounded-lg border border-neutral-300 bg-white pl-9 pr-3 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
            />
          </label>
          {searching && (
            <button type="button" onClick={() => updateSearch("")} className="min-h-[44px] shrink-0 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-600 hover:bg-neutral-50">
              Limpiar
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-neutral-500">
          {searching
            ? `${resultadosBusqueda} resultado${resultadosBusqueda === 1 ? "" : "s"} en fichas y cargas pendientes; incluye fichas archivadas.`
            : "Buscá en todas las fichas y en las cargas pendientes, incluidas las archivadas."}
        </p>
      </div>

      {/* Dashboard compacto */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {dashboard.map((d) => (
          <button key={d.key} onClick={() => selectFilter(d.key)}
            className={`rounded-xl border bg-white px-3 py-2.5 text-left transition hover:shadow-sm ${
              filter === d.key ? "border-primary ring-1 ring-primary/30" : "border-neutral-200"
            }`}>
            <p className={`text-[26px] font-extrabold leading-none sm:text-2xl ${d.tone}`}>{d.count}</p>
            <p className="mt-1.5 text-[12px] font-bold uppercase tracking-wide text-neutral-600">{d.label}</p>
          </button>
        ))}
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => { qCargas.refetch(); qProductos.refetch(); }}
          className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs hover:bg-neutral-50">
          <RefreshCw className={`h-3.5 w-3.5 ${qCargas.isFetching || qProductos.isFetching ? "animate-spin" : ""}`} /> Refrescar
        </button>
        <div className="flex flex-wrap gap-1">
          {STUDIO_FILTERS.map((f) => (
            <button key={f.key} onClick={() => selectFilter(f.key)}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                filter === f.key ? "border-orange-500 bg-orange-50 text-orange-700" : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50"
              }`}>{f.label}</button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
      ) : vacio ? (
        <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-12 text-center text-sm text-neutral-500">
          {searching ? `No encontramos “${search.trim()}” en las cargas.` : "Nada por aquí con este filtro."}
        </div>
      ) : searching ? (
        <div className="space-y-6">
          {productosBusqueda.length > 0 && (
            <StudioSection title={`Fichas encontradas (${productosBusqueda.length})`} tone="text-vd-navy">
              {productosBusqueda.map((p) => <StudioCard key={p.id} producto={p} />)}
            </StudioSection>
          )}
          {cargasBusqueda.length > 0 && (
            <StudioSection title={`Cargas pendientes encontradas (${cargasBusqueda.length})`} tone="text-amber-700">
              {cargasBusqueda.map((group) => (
                <CargaCard key={group.key} items={group.items} onEdit={() => setEditingCarga(group.items)} onDescartar={() => descartarGrupo(group.items)} />
              ))}
            </StudioSection>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {showProblemas && conProblemas.length > 0 && (
            <StudioSection title="Con problemas" tone="text-red-700">
              {conProblemas.map((p) => <StudioCard key={p.id} producto={p} />)}
            </StudioSection>
          )}
          {showCargasPend && gruposPendientes.length > 0 && (
            <StudioSection title="Pendientes" tone="text-amber-700">
              {gruposPendientes.map((g) => (
                <CargaCard key={g.key} items={g.items} onEdit={() => setEditingCarga(g.items)} onDescartar={() => descartarGrupo(g.items)} />
              ))}
            </StudioSection>
          )}
          {showCargasRev && gruposRevision.length > 0 && (
            <StudioSection title="Para revisar" tone="text-blue-700">
              {gruposRevision.map((g) => (
                <CargaCard key={g.key} items={g.items} onEdit={() => setEditingCarga(g.items)} onDescartar={() => descartarGrupo(g.items)} />
              ))}
            </StudioSection>
          )}
          {showAprobados && aprobados.length > 0 && (
            <StudioSection title="Aprobados" tone="text-green-700">
              {aprobados.map((p) => <StudioCard key={p.id} producto={p} />)}
            </StudioSection>
          )}
          {showPublicados && publicados.length > 0 && (
            <StudioSection title="Publicados" tone="text-emerald-700">
              {publicados.map((p) => <StudioCard key={p.id} producto={p} />)}
            </StudioSection>
          )}
        </div>
      )}

      {editingCarga && <ProductoEditor cargas={editingCarga} onClose={() => setEditingCarga(null)} />}
    </div>
  );
}

function StudioSection({ title, tone, children }: { title: string; tone: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className={`mb-2 text-xs font-bold uppercase tracking-widest ${tone}`}>{title}</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>
    </section>
  );
}

/* ============ Tarjeta de carga (inbox del encargado) ============ */
function CargaCard({ items, onEdit, onDescartar }: { items: Carga[]; onEdit: () => void; onDescartar: () => void }) {
  const primary = items[0];
  const isGroup = items.length > 1;
  return (
    <div className="overflow-hidden rounded-xl border border-[#DDE3EA] bg-white shadow-[0_3px_10px_rgba(7,27,59,0.08)]">
      <div className="relative aspect-square bg-product-photo">
        {primary.url_imagen ? (
          <a href={primary.url_drive || primary.url_imagen} target="_blank" rel="noreferrer">
            <PanelProductPhoto src={thumb(primary.url_imagen, 600)} alt="" className="absolute inset-0 h-full w-full object-contain" loading="lazy" />
          </a>
        ) : <div className="grid h-full place-items-center text-xs text-neutral-400">sin imagen</div>}
        {isGroup && (
          <span className="absolute right-2 top-2 rounded-full bg-neutral-900/80 px-2 py-0.5 text-[12px] font-bold text-white">
            {items.length} fotos
          </span>
        )}
      </div>
      {isGroup && (
        <div className="flex gap-1 overflow-x-auto border-t border-neutral-100 bg-product-photo px-2 py-1.5">
          {items.map(c => (
            <PanelProductPhoto key={c.id} src={thumb(c.url_imagen, 200)} alt="" className="h-10 w-10 flex-shrink-0 rounded border border-neutral-200 bg-white object-contain" loading="lazy" />
          ))}
        </div>
      )}
      <div className="space-y-1.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${badgeColor(primary.estado)}`}>{primary.estado}</span>
          <span className="text-[12px] text-neutral-500">{fmtFechaSheet(primary.fecha)}</span>
        </div>
        <p className="text-sm font-semibold text-neutral-900">{primary.marca || "—"} <span className="font-normal text-neutral-500">/ {primary.categoria || "—"}</span></p>
        <p className="text-xs text-neutral-500">por {primary.usuario || "—"}</p>
        {primary.comentario && <p className="text-xs text-neutral-700 line-clamp-2">{primary.comentario}</p>}
        <div className="flex flex-wrap gap-1.5 pt-2">
          <button onClick={onEdit}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-orange-500 px-3 py-2 text-[13px] font-semibold text-white hover:bg-orange-600">
            <Edit3 className="h-3 w-3" /> {isGroup ? "Aprobar grupo" : "Revisar / Aprobar"}
          </button>
          <button onClick={onDescartar}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 py-2 text-[13px] text-red-600 hover:bg-red-50">
            <XCircle className="h-3 w-3" /> Descartar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ Tarjeta Product Studio (PRODUCTOS_ADMIN) ============ */
function StudioCard({ producto: p }: { producto: Producto }) {
  const qc = useQueryClient();
  const upd = useServerFn(updateProductoEstado);
  const agendar = useServerFn(agendarPublicacion);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [scheduling, setScheduling] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [viewingTexts, setViewingTexts] = useState(false);
  const [sharing, setSharing] = useState(false);

  const mut = useMutation({
    mutationFn: (v: { rowIndex: number; estado: "APROBADO"|"PUBLICADO"|"DESCARTADO" }) => upd({ data: v }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["productos"] }); toast.success("Actualizado"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const talles = splitTags(p.talles);
  const idealPara = splitTags(p.ideal_para);
  const critica = observacionEsCritica(p.observaciones_studio);
  const esDuplicado = (p.observaciones_studio || "").toUpperCase().includes("DUPLICADO");
  const archivado = p.estado === "DESCARTADO";
  const readiness = evaluateReadiness(p, "ficha");

  return (
    <div className={`overflow-hidden rounded-xl border bg-white shadow-sm ${archivado ? "border-neutral-200 opacity-60" : "border-neutral-200"}`}>
      <div className="relative aspect-square bg-product-photo">
        {p.url_imagen ? (
          <PanelProductPhoto src={thumb(p.url_imagen, 600)} alt="" className="absolute inset-0 h-full w-full object-contain" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center text-xs font-semibold text-neutral-400">Foto faltante</div>
        )}
        {(critica || esDuplicado) && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[12px] font-bold text-white">
            <AlertTriangle className="h-3 w-3" /> {esDuplicado ? "Posible duplicado" : "Requiere atención"}
          </span>
        )}
      </div>
      <div className="space-y-1.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${badgeColor(p.estado)}`}>{p.estado}</span>
          <span className="text-[12px] text-neutral-500">{fmtFechaSheet(p.fecha_revision)}</span>
        </div>
        <p className="text-sm font-semibold text-neutral-900">{p.marca} {p.modelo}</p>
        <p className="text-[12px] text-neutral-500">
          SKU: <span className="font-mono font-semibold text-neutral-700">{p.sku || "Sin SKU"}</span>
        </p>
        <p className="text-xs text-neutral-600">
          {p.color || "—"} · {p.genero || "Sin género"}
        </p>
        {talles.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {talles.slice(0, 8).map((t) => (
              <span key={t} className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-[12px] font-semibold text-neutral-600">{t}</span>
            ))}
            {talles.length > 8 && <span className="px-1 text-[12px] text-neutral-400">+{talles.length - 8}</span>}
          </div>
        )}
        {idealPara.length > 0 && (
          <p className="text-[12px] text-neutral-500">Ideal para: <span className="font-medium text-neutral-700">{idealPara.join(" · ")}</span></p>
        )}
        <div className="flex flex-wrap gap-1 pt-0.5">
          <ReadinessChip r={readiness} />
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${badgeImagenes(p.estado_imagenes)}`}>
            Img: {(p.estado_imagenes || "PENDIENTE").toUpperCase()}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${badgeValidacion(p.validacion_modelo)}`}>
            {(p.validacion_modelo || "Pendiente de validación").toUpperCase()}
          </span>
        </div>
        {p.observaciones_studio && (
          <p className={`rounded-md px-2 py-1 text-[12px] ${critica ? "bg-red-50 font-semibold text-red-700" : "bg-neutral-50 text-neutral-600"}`}>
            {p.observaciones_studio}
          </p>
        )}

        {/* Acciones según estado */}
        <div className="flex flex-wrap gap-1.5 pt-2">
          <button onClick={() => setEditing(true)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-neutral-900 px-3 py-2 text-[13px] font-semibold text-white hover:bg-neutral-800">
            <Edit3 className="h-3 w-3" /> Ver / Editar
          </button>
          {!archivado && (
            <button onClick={() => setSharing(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#DDE3EA] bg-white px-3 py-2 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50">
              <Share2 className="h-3 w-3" /> Compartir
            </button>
          )}
          {p.estado === "APROBADO" && (
            <>
              <button onClick={() => setPublishing(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-orange-500 px-3 py-2 text-[13px] font-semibold text-white hover:bg-orange-600">
                <Globe className="h-3 w-3" /> Publicar
              </button>
              <button onClick={() => setScheduling(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#DDE3EA] bg-white px-3 py-2 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50">
                <Calendar className="h-3 w-3" /> Agendar
              </button>
            </>
          )}
          {(p.hashtags || p.texto_ig || p.texto_wsp) && !archivado && (
            <button onClick={() => setViewingTexts(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#DDE3EA] bg-white px-3 py-2 text-[13px] font-semibold text-neutral-700 hover:bg-neutral-50">
              <Share2 className="h-3 w-3" /> Textos
            </button>
          )}
          {!archivado ? (
            <button onClick={() => mut.mutate({ rowIndex: p.rowIndex, estado: "DESCARTADO" })}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-2 text-[13px] text-red-700 hover:bg-red-50">
              <Archive className="h-3 w-3" /> Archivar
            </button>
          ) : (
            <>
              <button onClick={() => mut.mutate({ rowIndex: p.rowIndex, estado: "APROBADO" })}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-green-300 bg-white px-3 py-2 text-[13px] font-semibold text-green-700 hover:bg-green-50">
                <RotateCcw className="h-3 w-3" /> Restaurar
              </button>
              <button onClick={() => setDeleting(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-red-700">
                <Trash2 className="h-3 w-3" /> Eliminar definitivamente
              </button>
            </>
          )}
        </div>
      </div>

      {editing && <StudioEditor producto={p} onClose={() => setEditing(false)} />}
      {scheduling && <ScheduleDialog producto={p} onClose={() => setScheduling(false)} agendar={(v) => agendar({ data: v })} />}
      {publishing && <PublishDialog producto={p} onClose={() => setPublishing(false)} />}
      {viewingTexts && <TextsDialog producto={p} onClose={() => setViewingTexts(false)} />}
      {sharing && <WhatsAppShareDialog producto={p} onClose={() => setSharing(false)} />}
      {deleting && <DeleteProductoDialog producto={p} onClose={() => setDeleting(false)} />}
    </div>
  );
}

/* ============ Eliminación definitiva (doble confirmación) ============ */
function DeleteProductoDialog({ producto: p, onClose }: { producto: Producto; onClose: () => void }) {
  const qc = useQueryClient();
  const del = useServerFn(deleteProductoDefinitivo);
  const [step, setStep] = useState<1 | 2>(1);
  const [texto, setTexto] = useState("");
  const [busy, setBusy] = useState(false);
  const nombre = `${p.marca} ${p.modelo}`.trim() || p.id;

  async function confirmar() {
    if (texto.trim().toUpperCase() !== "ELIMINAR") return;
    setBusy(true);
    try {
      const res = await del({ data: { rowIndex: p.rowIndex, id: p.id, confirm: "ELIMINAR" } });
      await qc.invalidateQueries({ queryKey: ["productos"] });
      await qc.invalidateQueries({ queryKey: ["sheet-products"] });
      await qc.invalidateQueries({ queryKey: ["agenda"] });
      qc.invalidateQueries({ queryKey: ["social-publication", p.id] });
      toast.success(
        res.publicadas > 0
          ? `“${nombre}” se eliminó del panel y de la tienda.`
          : `“${nombre}” se eliminó definitivamente.`,
      );
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-3">
      <div className="w-full max-w-md rounded-xl bg-white p-4 shadow-xl">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-neutral-900">Eliminar definitivamente</h3>
            <p className="text-[13px] text-neutral-600">
              Vas a eliminar <span className="font-semibold text-neutral-900">{nombre}</span>
              {p.sku ? <> (SKU <span className="font-mono">{p.sku}</span>)</> : null}. Se borra la ficha del panel,
              su fila publicada en la tienda si existe y su agenda. <span className="font-semibold text-red-700">Esta acción no se puede deshacer.</span>
            </p>
            <p className="text-[12px] text-neutral-500">Las fotos ya subidas no se borran, porque pueden estar usadas en otras publicaciones.</p>
          </div>
        </div>

        {step === 2 && (
          <div className="mt-3 space-y-1">
            <label className="text-[12px] font-semibold text-neutral-700">Escribí ELIMINAR para confirmar</label>
            <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)}
              className="w-full rounded-md border border-red-300 px-3 py-2 text-sm uppercase outline-none focus:border-red-500"
              placeholder="ELIMINAR" />
          </div>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button onClick={onClose} disabled={busy}
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#DDE3EA] bg-white px-4 text-sm font-semibold text-neutral-700 hover:bg-neutral-50">
            Cancelar
          </button>
          {step === 1 ? (
            <button onClick={() => setStep(2)}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700">
              <Trash2 className="h-4 w-4" /> Sí, continuar
            </button>
          ) : (
            <button onClick={confirmar} disabled={busy || texto.trim().toUpperCase() !== "ELIMINAR"}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Eliminar definitivamente
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============ Catálogo (todas las fichas internas) ============ */
function CatalogoView() {
  const fetch = useServerFn(listProductosAdmin);
  const q = useQuery({ queryKey: ["productos"], queryFn: () => fetch(), ...QUERY_OPTS });
  const [verArchivados, setVerArchivados] = useState(false);

  const productos = (q.data ?? []).filter((p) => p.id);
  const activos = productos.filter((p) => p.estado !== "DESCARTADO");
  const archivados = productos.filter((p) => p.estado === "DESCARTADO");
  const visibles = verArchivados ? archivados : activos;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={() => q.refetch()} className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs hover:bg-neutral-50">
          <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Refrescar
        </button>
        <button onClick={() => setVerArchivados(!verArchivados)}
          className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
            verArchivados ? "border-red-400 bg-red-50 text-red-700" : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50"
          }`}>
          {verArchivados ? `Archivados (${archivados.length})` : `Ver archivados (${archivados.length})`}
        </button>
        <span className="ml-auto text-xs text-neutral-500">{visibles.length} ficha{visibles.length !== 1 ? "s" : ""}</span>
      </div>
      {q.isLoading ? <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
        : !visibles.length ? (
          <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-12 text-center text-sm text-neutral-500">
            {verArchivados ? "No hay fichas archivadas." : "Sin productos aprobados todavía."}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibles.map(p => <StudioCard key={p.id} producto={p} />)}
          </div>
        )}
    </div>
  );
}

/* ============ Editor / aprobador (desde cargas) ============ */
function ProductoEditor({ cargas, onClose }: { cargas: Carga[]; onClose: () => void }) {
  const qc = useQueryClient();
  const aprobar = useServerFn(aprobarYCrearProducto);
  const updEstado = useServerFn(updateCargaEstado);
  const [primaryIdx, setPrimaryIdx] = useState(0);
  const primary = cargas[primaryIdx] ?? cargas[0];
  const isGroup = cargas.length > 1;

  const [v, setV] = useState({
    marca: primary.marca, modelo: primary.modelo ?? "", categoria: primary.categoria, subcategoria: "",
    descripcion: (primary.comentario || "").replace(/\s*\[G-[^\]]+\]\s*/g, "").trim(),
    caracteristicas: "", uso: "",
    hashtags: "", texto_ig: "", texto_wsp: "",
    estado: "APROBADO" as "APROBADO"|"PUBLICADO"|"DESCARTADO",
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!v.marca.trim()) { toast.error("Marca obligatoria"); return; }
    setBusy(true);
    try {
      const extras = cargas
        .filter((c) => c.rowIndex !== primary.rowIndex)
        .map((c) => c.url_imagen)
        .filter(Boolean)
        .join("|");
      await aprobar({ data: {
        url_imagen: primary.url_imagen, marca: v.marca, modelo: v.modelo,
        categoria: v.categoria, subcategoria: v.subcategoria,
        descripcion: v.descripcion, caracteristicas: v.caracteristicas,
        uso: v.uso, hashtags: v.hashtags, texto_ig: v.texto_ig, texto_wsp: v.texto_wsp,
        estado: v.estado, carga_id: primary.id, carga_rowIndex: primary.rowIndex,
        imagenes_extra: extras,
        color: primary.color ?? "", ideal_para: primary.idealPara ?? "",
        sellos: primary.sellos ?? "", talles: primary.talles ?? "",
      }});
      // Marcar el resto del grupo con el mismo estado
      for (const c of cargas) {
        if (c.rowIndex === primary.rowIndex) continue;
        await updEstado({ data: { rowIndex: c.rowIndex, estado: v.estado } });
      }
      toast.success(isGroup ? `Producto creado (${cargas.length} fotos agrupadas)` : "Producto creado");
      qc.invalidateQueries({ queryKey: ["cargas"] });
      qc.invalidateQueries({ queryKey: ["productos"] });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  function suggest() {
    const hash = [v.marca, v.categoria, "VeraDeportes"].filter(Boolean).map(t => `#${t.replace(/\s+/g, "")}`).join(" ");
    const ig = `${v.marca} ${v.modelo}\n${v.descripcion}\n\n📍 Vera Deportes\n${hash}`.trim();
    const wsp = `Hola! 👋\nTenemos: *${v.marca} ${v.modelo}*\n${v.descripcion}\n¿Te interesa?`;
    setV(s => ({ ...s, hashtags: hash, texto_ig: ig, texto_wsp: wsp }));
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-200 bg-white px-5 py-3">
          <h2 className="text-base font-bold text-neutral-900">
            {isGroup ? `Revisar y aprobar (${cargas.length} fotos)` : "Revisar y aprobar"}
          </h2>
          <button onClick={onClose} className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">✕</button>
        </div>
        <div className="grid gap-4 p-5 md:grid-cols-[220px_1fr]">
          <div className="space-y-2">
            {primary.url_imagen && <PanelProductPhoto src={thumb(primary.url_imagen, 1200)} alt="" className="aspect-square w-full rounded-lg border border-neutral-200 object-contain bg-product-photo" />}
            {isGroup && (
              <>
                <p className="text-[12px] font-semibold text-neutral-700">Elegí la foto principal:</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {cargas.map((c, i) => (
                    <button key={c.id} type="button" onClick={() => setPrimaryIdx(i)}
                      className={`aspect-square overflow-hidden rounded-md border-2 bg-product-photo ${
                        i === primaryIdx ? "border-orange-500 ring-2 ring-orange-200" : "border-neutral-200 hover:border-neutral-400"
                      }`}>
                      <PanelProductPhoto src={thumb(c.url_imagen, 200)} alt="" className="h-full w-full object-contain" loading="lazy" />
                    </button>
                  ))}
                </div>
                <p className="text-[12px] text-neutral-500">Solo la principal aparece en la landing. Las demás quedan archivadas con el mismo estado.</p>
              </>
            )}
            <p className="text-[12px] text-neutral-500">{primary.fecha} · {primary.usuario}</p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Inp label="Marca *" v={v.marca} onC={x => setV(s => ({ ...s, marca: x }))} />
            <Inp label="Modelo" v={v.modelo} onC={x => setV(s => ({ ...s, modelo: x }))} />
            <Inp label="Categoría" v={v.categoria} onC={x => setV(s => ({ ...s, categoria: x }))} />
            <Inp label="Subcategoría" v={v.subcategoria} onC={x => setV(s => ({ ...s, subcategoria: x }))} />
            <TA label="Descripción comercial" v={v.descripcion} onC={x => setV(s => ({ ...s, descripcion: x }))} span />
            <TA label="Características" v={v.caracteristicas} onC={x => setV(s => ({ ...s, caracteristicas: x }))} span />
            <Inp label="Uso recomendado" v={v.uso} onC={x => setV(s => ({ ...s, uso: x }))} span />
            <div className="sm:col-span-2">
              <button type="button" onClick={suggest}
                className="rounded-md border border-orange-300 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100">
                Sugerir textos para redes
              </button>
            </div>
            <Inp label="Hashtags" v={v.hashtags} onC={x => setV(s => ({ ...s, hashtags: x }))} span />
            <TA label="Texto Instagram" v={v.texto_ig} onC={x => setV(s => ({ ...s, texto_ig: x }))} span rows={4} />
            <TA label="Texto WhatsApp" v={v.texto_wsp} onC={x => setV(s => ({ ...s, texto_wsp: x }))} span rows={4} />
            <label className="sm:col-span-2 block">
              <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">Estado</span>
              <select value={v.estado} onChange={e => setV(s => ({ ...s, estado: e.target.value as any }))}
                className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
                <option value="APROBADO">APROBADO</option>
                <option value="PUBLICADO">PUBLICADO</option>
                <option value="DESCARTADO">DESCARTADO</option>
              </select>
            </label>
          </div>
        </div>
        <div className="sticky bottom-0 flex justify-end gap-2 border-t border-neutral-200 bg-white px-5 py-3">
          <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50">Cancelar</button>
          <button onClick={save} disabled={busy}
            className="inline-flex items-center gap-2 rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Guardar producto
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ Editor Product Studio (ficha completa, edición in-place) ============ */
function EditorSection({ letra, titulo, children }: { letra: string; titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200">
      <header className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2">
        <span className="grid h-5 w-5 place-items-center rounded-md bg-vd-navy text-[12px] font-extrabold text-primary-foreground">{letra}</span>
        <h3 className="text-xs font-bold uppercase tracking-widest text-neutral-700">{titulo}</h3>
      </header>
      <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function Sel({ label, v, onC, options, placeholder }: { label: string; v: string; onC: (x: string) => void; options: readonly string[]; placeholder?: string }) {
  return (
    <label className="block">
      <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">{label}</span>
      <select value={v} onChange={(e) => onC(e.target.value)}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200">
        <option value="">{placeholder ?? "— Sin definir —"}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
}

function LinkFuente({ url }: { url: string }) {
  if (!url) return null;
  return (
    <a href={url} target="_blank" rel="noreferrer"
      className="mt-1 inline-flex items-center gap-1 text-[12px] font-semibold text-blue-600 hover:underline">
      <ExternalLink className="h-3 w-3" /> Abrir fuente
    </a>
  );
}

/** Enlace público estable: usa el ID de la ficha, vinculado a su publicación (no cambia con nombre ni SKU). */
function EnlaceProducto({ marca, modelo, id }: { marca: string; modelo: string; id: string }) {
  const url = productUrl({ brand: marca, name: modelo, id });
  const path = productPath({ brand: marca, name: modelo, id });
  const fetchLanding = useServerFn(listSheetProducts);
  const pub = useQuery({ queryKey: ["sheet-products"], queryFn: () => fetchLanding(), ...QUERY_OPTS });
  const linked = pub.data?.find((r) => r.ficha_id === id);
  const estado = !pub.data
    ? ""
    : !linked
      ? "Esta ficha todavía no tiene una publicación vinculada: el enlace funcionará cuando la publiques."
      : linked.activo
        ? `Vinculado a la publicación “${linked.nombre}”: el enlace sigue funcionando aunque cambies el nombre o el código.`
        : `Vinculado a “${linked.nombre}”, que está oculta en la tienda: el enlace funcionará cuando la actives.`;
  return (
    <div className="col-span-full rounded-lg border border-neutral-200 bg-neutral-50 p-3">
      <p className="text-xs font-semibold text-neutral-700">Enlace del producto</p>
      <p className="mt-1 break-all text-[11px] text-neutral-500">{url}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              toast.success("Enlace copiado.");
            } catch {
              toast.error("No se pudo copiar el enlace.");
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
        >
          <Copy className="h-3.5 w-3.5" /> Copiar enlace
        </button>
        <a
          href={path}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-100"
        >
          <ExternalLink className="h-3.5 w-3.5" /> Abrir ficha
        </a>
      </div>
      {estado && (
        <p className={`mt-2 text-[11px] ${linked?.activo ? "text-emerald-700" : "text-amber-700"}`}>{estado}</p>
      )}
    </div>
  );
}

function StudioEditor({ producto: p, onClose }: { producto: Producto; onClose: () => void }) {
  const qc = useQueryClient();
  const update = useServerFn(updateProductoAdmin);
  const suggestAi = useServerFn(suggestProductMetadata);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiData, setAiData] = useState<AiSuggestion | null>(null);
  const [aiApplied, setAiApplied] = useState<string[]>([]);
  const [baseAprobada, setBaseAprobada] = useState<string | null>(null);

  const [v, setV] = useState({
    url_imagen: p.url_imagen, marca: p.marca, modelo: p.modelo,
    categoria: p.categoria, subcategoria: p.subcategoria,
    descripcion: p.descripcion, caracteristicas: p.caracteristicas, uso: p.uso,
    hashtags: p.hashtags, texto_ig: p.texto_ig, texto_wsp: p.texto_wsp,
    estado: (p.estado === "PUBLICADO" || p.estado === "DESCARTADO" ? p.estado : "APROBADO") as "APROBADO"|"PUBLICADO"|"DESCARTADO",
    carga_id: p.carga_id,
    imagenes_extra: p.imagenes_extra,
    color: p.color, ideal_para: p.ideal_para, sellos: p.sellos, talles: p.talles,
    sku: p.sku, genero: p.genero,
    fuente_imagen: p.fuente_imagen, fuente_imagen_extra: p.fuente_imagen_extra,
    estado_imagenes: p.estado_imagenes, validacion_modelo: p.validacion_modelo,
    observaciones_studio: p.observaciones_studio,
    slug: p.slug, seo_titulo: p.seo_titulo, seo_descripcion: p.seo_descripcion,
  });

  const extraList = v.imagenes_extra.split("|").map((s) => s.trim()).filter(Boolean);
  const critica = observacionEsCritica(v.observaciones_studio);
  const readiness = evaluateReadiness(v, "ficha");

  async function save() {
    if (!v.marca.trim()) { toast.error("Marca obligatoria"); return; }
    setBusy(true);
    try {
      await update({ data: { rowIndex: p.rowIndex, ...v } });
      toast.success("Ficha actualizada");
      qc.invalidateQueries({ queryKey: ["productos"] });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  async function runAi() {
    if (!v.marca.trim()) {
      toast.error("No hay información suficiente para generar una ficha confiable.");
      return;
    }
    setAiBusy(true);
    try {
      const res = await suggestAi({
        data: {
          marca: v.marca, modelo: v.modelo, categoria: v.categoria,
          subcategoria: v.subcategoria, descripcion: v.descripcion,
          caracteristicas: v.caracteristicas, uso: v.uso, color: v.color,
          ideal_para: v.ideal_para, sellos: v.sellos, genero: v.genero,
        },
      });
      setAiData(res);
    } catch (e) {
      console.error(e);
      toast.error("No se pudieron generar sugerencias. La ficha no fue modificada.");
    } finally {
      setAiBusy(false);
    }
  }

  function applyAi(accepted: Record<string, string>, observacion: string, labels: string[]) {
    setV((s) => {
      const next = { ...s, ...accepted };
      if (observacion) {
        next.observaciones_studio = next.observaciones_studio
          ? `${next.observaciones_studio} | ${observacion}`
          : observacion;
      }
      return next;
    });
    setAiApplied((prev) => [...new Set([...prev, ...labels])]);
    setAiData(null);
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-neutral-200 bg-white px-5 py-3">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-neutral-900">{p.marca} {p.modelo}</h2>
            <p className="text-[12px] text-neutral-500">
              <span className="font-mono">{p.id}</span> · fila {p.rowIndex}
            </p>
          </div>
          <button onClick={onClose} className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">✕</button>
        </div>

        <div className="space-y-4 p-4 sm:p-5">
          {critica && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div>
                <p className="text-xs font-bold text-red-700">Requiere atención</p>
                <p className="text-xs text-red-600">{v.observaciones_studio}</p>
              </div>
            </div>
          )}

          {aiApplied.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
              <p className="text-xs text-violet-700">
                <span className="font-bold">Sugerencia IA aplicada:</span> {aiApplied.join(", ")}.
                Revisá los campos y guardá para confirmar.
              </p>
            </div>
          )}

          <ReadinessChecklist r={readiness} />


          {/* A. Identificación */}
          <EditorSection letra="A" titulo="Identificación">
            <Inp label="Marca *" v={v.marca} onC={x => setV(s => ({ ...s, marca: x }))} />
            <Inp label="Modelo" v={v.modelo} onC={x => setV(s => ({ ...s, modelo: x }))} />
            <Inp label="SKU" v={v.sku} onC={x => setV(s => ({ ...s, sku: x }))} />
            <Sel label="Género" v={v.genero} onC={x => setV(s => ({ ...s, genero: x }))} options={GENERO_OPTIONS} placeholder="Sin género" />
            <Inp label="Categoría" v={v.categoria} onC={x => setV(s => ({ ...s, categoria: x }))} />
            <Inp label="Subcategoría" v={v.subcategoria} onC={x => setV(s => ({ ...s, subcategoria: x }))} />
            <Inp label="Color" v={v.color} onC={x => setV(s => ({ ...s, color: x }))} />
          </EditorSection>

          {/* B. Información comercial */}
          <EditorSection letra="B" titulo="Información comercial">
            <div className="sm:col-span-2"><TallesPicker value={v.talles} onC={x => setV(s => ({ ...s, talles: x }))} /></div>
            <div className="sm:col-span-2"><TagPicker label="Ideal para" options={IDEAL_PARA_OPTIONS} value={v.ideal_para} onC={x => setV(s => ({ ...s, ideal_para: x }))} /></div>
            <div className="sm:col-span-2"><TagPicker label="Sellos" options={SELLOS_OPTIONS} value={v.sellos} onC={x => setV(s => ({ ...s, sellos: x }))} /></div>
            <TA label="Descripción comercial" v={v.descripcion} onC={x => setV(s => ({ ...s, descripcion: x }))} span />
            <TA label="Características" v={v.caracteristicas} onC={x => setV(s => ({ ...s, caracteristicas: x }))} span />
            <Inp label="Uso recomendado" v={v.uso} onC={x => setV(s => ({ ...s, uso: x }))} span />
          </EditorSection>

          {/* Mesa de trabajo de imágenes (mejora determinística, sin IA) */}
          <ImageWorkbench
            sourceRef={p.id || `row-${p.rowIndex}`}
            sourceSku={v.sku || undefined}
            category={v.categoria}
            originalUrl={v.url_imagen}
            onApprovedChange={setBaseAprobada}
            onApproveMain={(url) => setV(s => ({ ...s, url_imagen: url }))}
            onApproveSecondary={(url) =>
              setV(s => {
                const arr = s.imagenes_extra.split("|").map(x => x.trim()).filter(Boolean);
                if (arr.includes(url) || s.url_imagen.trim() === url) return s;
                return { ...s, imagenes_extra: [...arr, url].join("|") };
              })
            }
          />

          {/* C. Fotografías */}
          <AiContentStudio
            baseAprobada={baseAprobada}
            producto={{
              imagen_url: v.url_imagen,
              marca: v.marca,
              modelo: v.modelo,
              categoria: v.categoria,
              color: v.color,
              descripcion: v.descripcion,
            }}
            onUseAsSecondary={(url) =>
              setV(s => {
                const arr = s.imagenes_extra.split("|").map(x => x.trim()).filter(Boolean);
                // Deduplicar para evitar repetidos si se aprueba dos veces la misma URL.
                if (arr.includes(url) || s.url_imagen.trim() === url) return s;
                return { ...s, imagenes_extra: [...arr, url].join("|") };
              })
            }
          />

          <InstagramPublication
            producto={{
              source_ref: p.id || `row-${p.rowIndex}`,
              sku: v.sku,
              marca: v.marca,
              modelo: v.modelo,
              categoria: v.categoria,
              subcategoria: v.subcategoria,
              color: v.color,
              descripcion: v.descripcion,
              uso: v.uso,
              ideal_para: v.ideal_para,
              talles: v.talles,
              hashtags: v.hashtags,
              texto_ig: v.texto_ig,
            }}
            mediaOptions={[v.url_imagen, ...extraList]}
          />

          <EditorSection letra="C" titulo="Fotografías">
            <ImagePicker label="Imagen principal" value={v.url_imagen} onChange={x => setV(s => ({ ...s, url_imagen: x }))} />
            <ImagePicker
              label="Imagen secundaria"
              value={extraList[0] ?? ""}
              onChange={(nu) => setV(s => {
                const arr = extraList.slice();
                if (!nu) arr.splice(0, 1); else arr[0] = nu;
                return { ...s, imagenes_extra: arr.join("|") };
              })}
            />
            {extraList.length > 1 && (
              <div className="sm:col-span-2">
                <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">Otras extras ({extraList.length - 1})</span>
                <div className="mt-1 flex gap-1.5 overflow-x-auto">
                  {extraList.slice(1).map((u, i) => (
                    <PanelProductPhoto key={i} src={thumb(u, 200)} alt="" className="h-14 w-14 shrink-0 rounded border border-neutral-200 bg-product-photo object-contain" loading="lazy" />
                  ))}
                </div>
              </div>
            )}
            <div>
              <Inp label="Fuente imagen" v={v.fuente_imagen} onC={x => setV(s => ({ ...s, fuente_imagen: x }))} />
              <LinkFuente url={v.fuente_imagen} />
            </div>
            <div>
              <Inp label="Fuente imagen extra" v={v.fuente_imagen_extra} onC={x => setV(s => ({ ...s, fuente_imagen_extra: x }))} />
              <LinkFuente url={v.fuente_imagen_extra} />
            </div>
            <Sel label="Estado imágenes" v={v.estado_imagenes} onC={x => setV(s => ({ ...s, estado_imagenes: x }))} options={ESTADO_IMAGENES_OPTIONS} placeholder="Pendiente" />
            <Sel label="Validación modelo" v={v.validacion_modelo} onC={x => setV(s => ({ ...s, validacion_modelo: x }))} options={VALIDACION_MODELO_OPTIONS} placeholder="Pendiente de validación" />
            <TA label="Observaciones Studio" v={v.observaciones_studio} onC={x => setV(s => ({ ...s, observaciones_studio: x }))} span rows={2} />
          </EditorSection>

          {/* D. Publicación */}
          <EditorSection letra="D" titulo="Publicación">
            <Inp label="Hashtags" v={v.hashtags} onC={x => setV(s => ({ ...s, hashtags: x }))} span />
            <TA label="Texto Instagram" v={v.texto_ig} onC={x => setV(s => ({ ...s, texto_ig: x }))} span rows={4} />
            <TA label="Texto WhatsApp" v={v.texto_wsp} onC={x => setV(s => ({ ...s, texto_wsp: x }))} span rows={4} />
            <Inp label="Slug" v={v.slug} onC={x => setV(s => ({ ...s, slug: x }))} />
            <Inp label="SEO Título" v={v.seo_titulo} onC={x => setV(s => ({ ...s, seo_titulo: x }))} />
            <TA label="SEO Descripción" v={v.seo_descripcion} onC={x => setV(s => ({ ...s, seo_descripcion: x }))} span rows={2} />
            <EnlaceProducto marca={v.marca} modelo={v.modelo} id={p.id} />
            <Sel label="Estado publicación" v={v.estado} onC={x => setV(s => ({ ...s, estado: x as any }))} options={["APROBADO","PUBLICADO","DESCARTADO"]} />
          </EditorSection>
        </div>

        <div className="sticky bottom-0 flex items-center justify-between gap-2 border-t border-neutral-200 bg-white px-5 py-3">
          <button onClick={runAi} disabled={aiBusy || busy}
            className="inline-flex items-center gap-2 rounded-md border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-60">
            {aiBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {aiBusy ? "Analizando…" : "✨ Completar con IA"}
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-50">Cancelar</button>
            <button onClick={save} disabled={busy || aiBusy}
              className="inline-flex items-center gap-2 rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Guardar cambios
            </button>
          </div>
        </div>
        {aiData && (
          <AiSuggestionsDialog
            sug={aiData}
            current={{ ...v }}
            onApply={applyAi}
            onClose={() => setAiData(null)}
          />
        )}
      </div>
    </div>
  );
}

// ===== Asistente IA (Fase 4A) =====
// Mapeo campo sugerido por IA → campo de la ficha.
// NUNCA incluye sku, precio, precio_anterior, talles ni fotos (la IA no los propone).
const AI_FIELDS = [
  { key: "modelo", label: "Modelo", vKey: "modelo", arr: false },
  { key: "genero", label: "Género", vKey: "genero", arr: false },
  { key: "categoria", label: "Categoría", vKey: "categoria", arr: false },
  { key: "subcategoria", label: "Subcategoría", vKey: "subcategoria", arr: false },
  { key: "color", label: "Color", vKey: "color", arr: false },
  { key: "ideal_para", label: "Ideal para", vKey: "ideal_para", arr: true },
  { key: "sellos", label: "Sellos", vKey: "sellos", arr: true },
  { key: "descripcion_comercial", label: "Descripción comercial", vKey: "descripcion", arr: false },
  { key: "caracteristicas", label: "Características", vKey: "caracteristicas", arr: false },
  { key: "uso_recomendado", label: "Uso recomendado", vKey: "uso", arr: false },
  { key: "slug", label: "Slug", vKey: "slug", arr: false },
  { key: "seo_titulo", label: "SEO Título", vKey: "seo_titulo", arr: false },
  { key: "seo_descripcion", label: "SEO Descripción", vKey: "seo_descripcion", arr: false },
  { key: "hashtags", label: "Hashtags", vKey: "hashtags", arr: false },
  { key: "texto_instagram", label: "Texto Instagram", vKey: "texto_ig", arr: false },
  { key: "texto_whatsapp", label: "Texto WhatsApp", vKey: "texto_wsp", arr: false },
] as const;

function ConfChip({ c }: { c: string }) {
  const styles =
    c === "alta" ? "bg-emerald-100 text-emerald-700"
    : c === "media" ? "bg-amber-100 text-amber-700"
    : "bg-neutral-200 text-neutral-500";
  return <span className={`rounded-full px-1.5 py-0.5 text-[12px] font-bold ${styles}`}>{c}</span>;
}

function AiSuggestionsDialog({
  sug,
  current,
  onApply,
  onClose,
}: {
  sug: AiSuggestion;
  current: Record<string, string>;
  onApply: (accepted: Record<string, string>, observacion: string, labels: string[]) => void;
  onClose: () => void;
}) {
  const rows = AI_FIELDS.map((f) => {
    const raw = (sug as unknown as Record<string, { value?: unknown; confidence?: string } | undefined>)[f.key];
    let vals: string[] = [];
    if (f.arr) {
      vals = Array.isArray(raw?.value) ? (raw.value as string[]).map((s) => String(s).trim()).filter(Boolean) : [];
    } else {
      vals = [String(raw?.value ?? "").trim()];
    }
    // Filtrar tokens fuera de la taxonomía (la IA solo propone; la taxonomía manda)
    let dropped: string[] = [];
    if (f.key === "ideal_para") {
      dropped = vals.filter((s) => !(IDEAL_PARA_OPTIONS as readonly string[]).includes(s));
      vals = vals.filter((s) => (IDEAL_PARA_OPTIONS as readonly string[]).includes(s));
    }
    if (f.key === "sellos") {
      dropped = vals.filter((s) => !(SELLOS_OPTIONS as readonly string[]).includes(s));
      vals = vals.filter((s) => (SELLOS_OPTIONS as readonly string[]).includes(s));
    }
    const val = vals.join("|").trim();
    return { ...f, val, dropped, conf: raw?.confidence ?? "baja", actual: current[f.vKey] ?? "" };
  }).filter((r) => r.val || r.dropped.length > 0);

  const observacion = sug.observacion_sugerida?.value?.trim() ?? "";
  const warnings = (sug.warnings ?? []).filter(Boolean);

  function invalidReason(r: (typeof rows)[number]): string | null {
    if (r.key === "genero" && !(GENERO_OPTIONS as readonly string[]).includes(r.val)) return "Fuera de la lista de géneros";
    if (r.key === "categoria" && !(CATEGORIAS_CATALOGO as readonly string[]).includes(r.val)) return "Fuera del catálogo";
    return null;
  }

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [acceptObs, setAcceptObs] = useState(false);

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });

  const acceptAll = () =>
    setSelected(new Set(rows.filter((r) => !invalidReason(r)).map((r) => r.key)));

  function apply() {
    const accepted: Record<string, string> = {};
    const labels: string[] = [];
    for (const r of rows) {
      if (!selected.has(r.key)) continue;
      accepted[r.vKey] = r.val;
      labels.push(r.label);
    }
    if (labels.length === 0 && !(acceptObs && observacion)) {
      toast.info("No seleccionaste ninguna sugerencia");
      return;
    }
    onApply(accepted, acceptObs ? observacion : "", labels);
    toast.success("Sugerencias aplicadas a la ficha — revisá y guardá para confirmar");
  }

  return (
    <div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="border-b border-neutral-200 px-5 py-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-neutral-900">
            <Sparkles className="h-4 w-4 text-violet-600" /> Sugerencias de IA
          </h3>
          <p className="mt-0.5 text-[12px] text-neutral-500">
            La IA es un copiloto: propone, vos decidís. Aceptar sugerencias solo completa el formulario en pantalla;
            nada queda registrado hasta que presiones <span className="font-semibold">Guardar cambios</span>.
            Nunca se guarda ni se publica de forma automática.
          </p>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {warnings.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
              <p className="text-[12px] font-bold uppercase tracking-wide text-amber-700">Advertencias</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-amber-800">
                {warnings.map((w, i) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}

          {observacion && (
            <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2.5">
              <input type="checkbox" checked={acceptObs} onChange={(e) => setAcceptObs(e.target.checked)} className="mt-0.5 accent-orange-500" />
              <div>
                <p className="text-[12px] font-bold uppercase tracking-wide text-neutral-600">Observación sugerida</p>
                <p className="text-xs text-neutral-700">{observacion}</p>
              </div>
            </label>
          )}

          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-neutral-500">La IA no generó sugerencias para esta ficha.</p>
          )}

          {rows.map((r) => {
            const invalid = invalidReason(r);
            const checked = selected.has(r.key);
            return (
              <label key={r.key} className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 ${invalid ? "border-amber-200 bg-amber-50/40" : checked ? "border-violet-300 bg-violet-50/50" : "border-neutral-200"}`}>
                <input type="checkbox" checked={checked} onChange={() => toggle(r.key)} className="mt-1 accent-violet-600" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-neutral-800">{r.label}</span>
                    <ConfChip c={r.conf} />
                    {invalid && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[12px] font-bold text-amber-700">{invalid}</span>}
                  </div>
                  <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                    <div>
                      <p className="text-[12px] font-bold uppercase tracking-wide text-neutral-400">Actual</p>
                      <p className="whitespace-pre-wrap text-xs text-neutral-500">{r.actual || <span className="italic">vacío</span>}</p>
                    </div>
                    <div>
                      <p className="text-[12px] font-bold uppercase tracking-wide text-violet-500">Sugerido</p>
                      <p className="whitespace-pre-wrap text-xs font-medium text-neutral-800">{r.arr ? r.val.split("|").join(" · ") : r.val || "—"}</p>
                    </div>
                  </div>
                  {r.dropped.length > 0 && (
                    <p className="mt-1 text-[12px] text-amber-600">Ignorado por taxonomía: {r.dropped.join(", ")}</p>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-neutral-50 px-5 py-3">
          <button onClick={acceptAll} className="inline-flex items-center gap-1.5 rounded-md border border-violet-300 px-3 py-2 text-xs font-semibold text-violet-700 hover:bg-violet-50">
            <Check className="h-3.5 w-3.5" /> Aceptar todo
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100">Cancelar</button>
            <button onClick={apply} className="rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700">
              Aceptar seleccionadas{selected.size > 0 ? ` (${selected.size})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Inp({ label, v, onC, span }: { label: string; v: string; onC: (x: string) => void; span?: boolean }) {
  return (
    <label className={`block ${span ? "sm:col-span-2" : ""}`}>
      <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">{label}</span>
      <input value={v} onChange={e => onC(e.target.value)}
        className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200" />
    </label>
  );
}
function TA({ label, v, onC, span, rows = 3 }: { label: string; v: string; onC: (x: string) => void; span?: boolean; rows?: number }) {
  return (
    <label className={`block ${span ? "sm:col-span-2" : ""}`}>
      <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">{label}</span>
      <textarea value={v} onChange={e => onC(e.target.value)} rows={rows}
        className="mt-1 w-full resize-y rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200" />
    </label>
  );
}
// Precio anterior + % de descuento con cálculo automático en ambos sentidos.
// El admin carga uno de los dos y el otro se completa solo.
function OfertaFields({
  precio,
  precioAnterior,
  onChange,
}: {
  precio: string;
  precioAnterior: string;
  onChange: (precioAnterior: string) => void;
}) {
  const [pctDraft, setPctDraft] = useState<string | null>(null);
  const p = parseMoney(precio);
  const pa = parseMoney(precioAnterior);
  const valid = p > 0 && pa > p;
  const pctCalc = valid ? Math.round((1 - p / pa) * 100) : 0;

  function onPctInput(x: string) {
    setPctDraft(x);
    const d = parseMoney(x);
    if (!x.trim()) { onChange(""); return; }
    if (p > 0 && d > 0 && d < 100) {
      onChange(String(Math.round(p / (1 - d / 100))));
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-orange-300 bg-orange-50/50 p-3">
      <span className="block text-[12px] font-bold uppercase tracking-wide text-orange-700">
        Oferta (opcional)
      </span>
      <div className="mt-2 grid grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-[12px] font-medium text-neutral-600">Precio anterior</span>
          <input
            value={precioAnterior}
            onChange={(e) => { setPctDraft(null); onChange(e.target.value); }}
            placeholder="ej: 110000"
            inputMode="numeric"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </label>
        <label className="block">
          <span className="block text-[12px] font-medium text-neutral-600">% descuento</span>
          <input
            value={pctDraft ?? (valid ? String(pctCalc) : "")}
            onChange={(e) => onPctInput(e.target.value)}
            placeholder="ej: 25"
            inputMode="numeric"
            className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </label>
      </div>
      {precioAnterior && !valid && (
        <p className="mt-1.5 text-[12px] text-red-600">
          El precio anterior debe ser mayor al precio actual para mostrar el descuento.
        </p>
      )}
      {valid && (
        <p className="mt-1.5 text-[12px] font-semibold text-orange-700">
          Se muestra: <span className="line-through">${pa.toLocaleString("es-AR")}</span> → ${p.toLocaleString("es-AR")} · −{pctCalc}%
        </p>
      )}
    </div>
  );
}

function TagPicker({
  label,
  options,
  value,
  onC,
}: {
  label: string;
  options: readonly string[];
  value: string;
  onC: (x: string) => void;
}) {
  const selected = splitTags(value);
  const toggle = (tag: string) => {
    const next = selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag];
    onC(next.join("|"));
  };
  return (
    <div className="block">
      <span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">{label}</span>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {options.map((tag) => {
          const on = selected.includes(tag);
          return (
            <button
              key={tag}
              type="button"
              onClick={() => toggle(tag)}
              className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                on
                  ? "border-orange-500 bg-orange-500 text-white"
                  : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-50"
              }`}
            >
              {tag}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ============ Textos para redes (guardados al aprobar) ============ */
function TextsDialog({ producto, onClose }: { producto: Producto; onClose: () => void }) {
  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copiado`);
    } catch {
      toast.error("No se pudo copiar");
    }
  }
  const blocks: { label: string; text: string }[] = [];
  if (producto.texto_ig) blocks.push({ label: "Texto Instagram", text: producto.texto_ig });
  if (producto.texto_wsp) blocks.push({ label: "Texto WhatsApp", text: producto.texto_wsp });
  if (producto.hashtags) blocks.push({ label: "Hashtags", text: producto.hashtags });
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Textos para redes</h2>
          <button onClick={onClose} className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100">✕</button>
        </div>
        <p className="text-xs text-neutral-500">{producto.marca} {producto.modelo} — guardados al aprobar la carga.</p>
        {blocks.length === 0 && <p className="py-6 text-center text-sm text-neutral-500">Este producto no tiene textos guardados.</p>}
        {blocks.map(b => (
          <div key={b.label} className="rounded-lg border border-neutral-200">
            <div className="flex items-center justify-between border-b border-neutral-200 bg-neutral-50 px-3 py-1.5">
              <span className="text-[12px] font-bold uppercase tracking-wide text-neutral-600">{b.label}</span>
              <button onClick={() => copy(b.label, b.text)} className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-[12px] font-semibold hover:bg-neutral-50">
                <Copy className="h-3 w-3" /> Copiar
              </button>
            </div>
            <pre className="whitespace-pre-wrap p-3 text-xs text-neutral-800">{b.text}</pre>
          </div>
        ))}
      </div>
    </div>
  );
}

function PublishDialog({ producto, onClose }: { producto: Producto; onClose: () => void }) {
  const qc = useQueryClient();
  const publicar = useServerFn(publicarEnLanding);
  const [nombre, setNombre] = useState(`${producto.marca} ${producto.modelo}`.trim());
  const [categoria, setCategoria] = useState(producto.categoria || "");
  const [precio, setPrecio] = useState("");
  const [precioAnterior, setPrecioAnterior] = useState("");
  const [descripcion, setDescripcion] = useState(producto.descripcion || "");
  const [imagen, setImagen] = useState(producto.url_imagen || "");
  const [imagenesExtra, setImagenesExtra] = useState(producto.imagenes_extra || "");
  const [destacado, setDestacado] = useState(false);
  // Precargados desde PRODUCTOS_ADMIN (Fase 3): el admin puede corregirlos antes de publicar.
  const [sku, setSku] = useState(producto.sku || "");
  const [marca, setMarca] = useState(producto.marca || "");
  const [color, setColor] = useState(producto.color || "");
  const [genero, setGenero] = useState(producto.genero || "");
  const [idealPara, setIdealPara] = useState(producto.ideal_para || "");
  const [sellos, setSellos] = useState(producto.sellos || "");
  const [talles, setTalles] = useState(producto.talles || "");
  const [busy, setBusy] = useState(false);
  const [counts,setCounts] = useState<Counts>({});

  // Publicación ya vinculada a esta ficha: se actualiza en lugar de crear otra.
  const fetchLanding = useServerFn(listSheetProducts);
  const pubQ = useQuery({ queryKey: ["sheet-products"], queryFn: () => fetchLanding(), ...QUERY_OPTS });
  const linked = pubQ.data?.find((r) => r.ficha_id === producto.id);
  const linkedRow = linked?.rowIndex;
  const managed = Boolean(linked?.estado_stock && linked.estado_stock !== "sin_relevar");
  const canPublish = (()=>{try{ if (!validPrice(precio)) return false; if(managed) return linked?.estado_stock === "disponible"; validateInitial(categoria,talles,Object.fromEntries(Object.entries(counts).filter(([k])=>stockSizes(categoria,talles).includes(k)))); return true;}catch{return false;}})();
  useEffect(() => {
    if (!linked) return;
    // Conserva los valores propios de la tienda (precio, rebaja, destacado) como punto de partida.
    setPrecio((v) => v || linked.precio);
    setPrecioAnterior((v) => v || linked.precio_anterior);
    setDestacado(linked.destacado);
    if(linked.talles) setTalles(linked.talles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedRow]);

  const extraList = imagenesExtra.split("|").map((s) => s.trim()).filter(Boolean);

  async function save() {
    if (!nombre.trim() || !categoria.trim() || !precio.trim() || !imagen.trim()) {
      toast.error("Nombre, categoría, precio e imagen son obligatorios");
      return;
    }
    if(!canPublish) {toast.error("Completá precio y stock o revisá la publicación pausada.");return;}
    setBusy(true);
    try {
      const res = await publicar({ data: {
        producto_rowIndex: producto.rowIndex,
        nombre, categoria, precio, descripcion, imagen_url: imagen, destacado,
        imagenes_extra: extraList.join("|"),
        sku, marca, color, ideal_para: idealPara, sellos, talles,
        genero,
        precio_anterior: precioAnterior,
        stock: managed ? undefined : Object.fromEntries(Object.entries(counts).filter(([k])=>stockSizes(categoria,talles).includes(k))),
      }});

      toast.success(res.updated ? "Publicación actualizada en la tienda" : "Publicado en la landing");
      qc.invalidateQueries({ queryKey: ["productos"] });
      qc.invalidateQueries({ queryKey: ["sheet-products"] });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">{linked ? "Actualizar publicación" : "Publicar en landing"}</h2>
        <p className="text-xs text-neutral-500">
          {linked
            ? `Esta ficha ya está publicada como “${linked.nombre}”. Se actualiza esa misma publicación y su enlace no cambia.`
            : <>Se agrega como fila activa en la pestaña <span className="font-mono">Productos</span>.</>}
        </p>
        <ReadinessChecklist
          r={evaluateReadiness(
            { url_imagen: imagen, categoria, modelo: producto.modelo, validacion_modelo: producto.validacion_modelo, precio, talles, stockReady: canPublish },
            "publicacion",
          )}
          titulo="Chequeo previo a publicar"
        />
        <Inp label="Nombre *" v={nombre} onC={setNombre} />
        <Inp label="Categoría *" v={categoria} onC={setCategoria} />
        <Inp label="Precio * (ej: 89000)" v={precio} onC={setPrecio} />
        <OfertaFields precio={precio} precioAnterior={precioAnterior} onChange={setPrecioAnterior} />
        <Inp label="Imagen principal *" v={imagen} onC={setImagen} />
        <TA
          label={`Imágenes extra (una por línea) — ${extraList.length}`}
          v={imagenesExtra.replace(/\|/g, "\n")}
          onC={(val) => setImagenesExtra(val.split(/\n+/).map((s) => s.trim()).filter(Boolean).join("|"))}
          rows={3}
        />
        {extraList.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto">
            {[imagen, ...extraList].filter(Boolean).map((src, i) => (
              <PanelProductPhoto key={i} src={thumb(src, 200)} alt="" className="h-14 w-14 shrink-0 rounded border border-neutral-200 bg-product-photo object-contain" loading="lazy" />
            ))}
          </div>
        )}
        <TA label="Descripción" v={descripcion} onC={setDescripcion} rows={3} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Inp label="Marca" v={marca} onC={setMarca} />
          <Inp label="SKU" v={sku} onC={setSku} />
          <Inp label="Color" v={color} onC={setColor} />
          <Sel label="Género" v={genero} onC={setGenero} options={GENERO_OPTIONS} placeholder="Sin género" />
        </div>
        <TagPicker label="Ideal para" options={IDEAL_PARA_OPTIONS} value={idealPara} onC={setIdealPara} />
        <TagPicker label="Sellos" options={SELLOS_OPTIONS} value={sellos} onC={setSellos} />
        {!managed && <>
          <TallesPicker value={talles} onC={setTalles} />
          <StockGrid category={categoria} talles={talles} counts={counts} setCounts={setCounts}/>
        </>}
        {managed && <p className="text-xs text-neutral-600">Stock ya gestionado: se conserva. Para registrar ventas o reponer, usá Stock en la pestaña Landing.</p>}

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={destacado} onChange={e => setDestacado(e.target.checked)} />
          Marcar como destacado
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm">Cancelar</button>
          <button onClick={save} disabled={busy || !canPublish || pubQ.isLoading || pubQ.isError} className="inline-flex items-center gap-2 rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Publicar
          </button>
        </div>
      </div>
    </div>
  );
}

function ScheduleDialog({ producto, onClose, agendar }: { producto: Producto; onClose: () => void; agendar: (v: any) => Promise<any> }) {
  const qc = useQueryClient();
  const [fecha, setFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [canal, setCanal] = useState<"Instagram"|"WhatsApp"|"Facebook"|"Otro">("Instagram");
  const [tipo, setTipo] = useState("Post");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await agendar({ producto_id: producto.id, fecha, canal, tipo });
      toast.success("Agendado");
      qc.invalidateQueries({ queryKey: ["agenda"] });
      onClose();
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">Agendar publicación</h2>
        <p className="text-xs text-neutral-500">{producto.marca} {producto.modelo}</p>
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs text-amber-800">
            Esto solo agenda un recordatorio interno. <span className="font-bold">No publica automáticamente</span> en
            Instagram, Facebook ni WhatsApp.
          </p>
        </div>
        <label className="block"><span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">Fecha</span>
          <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" /></label>
        <label className="block"><span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">Canal</span>
          <select value={canal} onChange={e => setCanal(e.target.value as any)} className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm">
            <option>Instagram</option><option>WhatsApp</option><option>Facebook</option><option>Otro</option>
          </select></label>
        <label className="block"><span className="block text-[12px] font-bold uppercase tracking-wide text-neutral-600">Tipo</span>
          <input value={tipo} onChange={e => setTipo(e.target.value)} className="mt-1 w-full rounded-md border border-neutral-300 px-3 py-2 text-sm" /></label>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm">Cancelar</button>
          <button onClick={save} disabled={busy} className="inline-flex items-center gap-2 rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Guardar
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ Agenda ============ */
function AgendaView() {
  const fetch = useServerFn(listAgenda);
  const q = useQuery({ queryKey: ["agenda"], queryFn: () => fetch(), ...QUERY_OPTS });
  return (
    <div>
      <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p className="text-xs text-amber-800">
          <span className="font-bold">Esta agenda no publica sola.</span> Es una planificación interna: no envía nada
          automáticamente a Instagram, Facebook ni WhatsApp. Cada publicación se sigue haciendo a mano.
        </p>
      </div>
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => q.refetch()} className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs hover:bg-neutral-50">
          <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Refrescar
        </button>
      </div>
      {q.isLoading ? <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
        : !q.data?.length ? (
          <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-12 text-center text-sm text-neutral-500">Sin publicaciones agendadas.</div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-neutral-200">
            <table className="w-full text-sm">
              <thead className="bg-neutral-50 text-left text-xs uppercase text-neutral-500">
                <tr><th className="px-3 py-2">Fecha</th><th className="px-3 py-2">Producto</th><th className="px-3 py-2">Canal</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Estado</th></tr>
              </thead>
              <tbody>
                {q.data.map(a => (
                  <tr key={a.id} className="border-t border-neutral-200">
                    <td className="px-3 py-2">{a.fecha}</td>
                    <td className="px-3 py-2 font-mono text-xs">{a.producto_id}</td>
                    <td className="px-3 py-2">{a.canal}</td>
                    <td className="px-3 py-2">{a.tipo}</td>
                    <td className="px-3 py-2"><span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${badgeColor(a.estado)}`}>{a.estado}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}


/* ============ Limpieza con vista previa: solo se borra lo que se ve en la lista ============ */
function CleanupDialog({ cats, label, onClose }: { cats: string[]; label: string; onClose: () => void }) {
  const qc = useQueryClient();
  const previewFn = useServerFn(previewBulkDelete);
  const delFn = useServerFn(bulkDeleteByCategories);
  const preview = useQuery({
    queryKey: ["cleanup-preview", cats.join("|")],
    queryFn: () => previewFn({ data: { categorias: cats } }),
    staleTime: 0, gcTime: 0, refetchOnWindowFocus: false,
  });
  const rows: CleanupRow[] = preview.data?.rows ?? [];
  const del = useMutation({
    mutationFn: () => delFn({ data: {
      categorias: cats,
      rows: rows.map((r) => ({ rowIndex: r.rowIndex, id: r.id, nombre: r.nombre })),
    }}),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["sheet-products"] });
      toast.success(`${r.cleared} productos borrados de la tienda`);
      onClose();
    },
    onError: (e) => { toast.error((e as Error).message); preview.refetch(); },
  });

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Limpiar ${label}`}
        className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">Limpiar {label}</h2>
        <p className="mt-1 text-xs text-neutral-500">
          Revisá la lista: se borran de la tienda exactamente estos productos y no se puede deshacer.
        </p>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto rounded-lg border border-neutral-200">
          {preview.isLoading || preview.isFetching ? (
            <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></div>
          ) : preview.isError ? (
            <p className="p-4 text-sm text-red-700">No se pudo leer la tienda. Probá de nuevo.</p>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-neutral-600">No hay productos para borrar en “{label}”.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {rows.map((r) => (
                <li key={r.rowIndex} data-cleanup-row className="px-3 py-2">
                  <p className="text-sm font-semibold text-neutral-900">
                    {r.nombre || r.id}
                    {!r.activo && <span className="ml-2 rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] font-bold text-neutral-600">OCULTO</span>}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {r.categoria} · {displayPrice(r.precio)} · <span className="text-red-700">{r.motivos.join(", ")}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm hover:bg-neutral-50">Cancelar</button>
          <button
            onClick={() => del.mutate()}
            disabled={rows.length === 0 || del.isPending || preview.isFetching}
            className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
            {del.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Borrar {rows.length} {rows.length === 1 ? "producto" : "productos"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============ Landing (pestaña Productos del Sheet) ============ */
function LandingView() {
  const qc = useQueryClient();
  const fetchLanding = useServerFn(listSheetProducts);
  const updLanding = useServerFn(updateSheetProduct);
  const q = useQuery({ queryKey: ["sheet-products"], queryFn: () => fetchLanding(), ...QUERY_OPTS });
  const [editing, setEditing] = useState<SheetProduct | null>(null);
  const [stockEditing,setStockEditing] = useState<SheetProduct|null>(null);

  const mut = useMutation({
    mutationFn: (v: SheetProduct) => updLanding({ data: {
      id: v.id, rowIndex: v.rowIndex, nombre: v.nombre, categoria: v.categoria, precio: v.precio,
      descripcion: v.descripcion, imagen_url: v.imagen_url, activo: v.activo, destacado: v.destacado,
      imagenes_extra: v.imagenes_extra ?? "",
      sku: v.sku ?? "", marca: v.marca ?? "", color: v.color ?? "",
      ideal_para: v.ideal_para ?? "", sellos: v.sellos ?? "", talles: v.talles ?? "",
      genero: v.genero ?? "",
      precio_anterior: v.precio_anterior ?? "",
    }}),

    onSuccess: () => { qc.invalidateQueries({ queryKey: ["sheet-products"] }); toast.success("Landing actualizada"); },
    onError: (e) => toast.error((e as Error).message),
  });

  const [cleanup, setCleanup] = useState<{ cats: string[]; label: string } | null>(null);

  return (
    <div>
      {cleanup && <CleanupDialog cats={cleanup.cats} label={cleanup.label} onClose={() => setCleanup(null)} />}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button onClick={() => q.refetch()} className="inline-flex items-center gap-1.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1.5 text-xs hover:bg-neutral-50">
          <RefreshCw className={`h-3.5 w-3.5 ${q.isFetching ? "animate-spin" : ""}`} /> Refrescar
        </button>
        <button onClick={() => setCleanup({ cats: ["Zapatillas"], label: "Zapatillas" })}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50">
          Limpiar Zapatillas
        </button>
        <button onClick={() => setCleanup({ cats: ["Ofertas"], label: "Ofertas" })}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-2.5 py-1.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50">
          Limpiar Ofertas
        </button>
        <button onClick={() => setCleanup({ cats: ["Zapatillas", "Ofertas"], label: "Zapatillas + Ofertas" })}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-400 bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50">
          Limpiar Zapatillas + Ofertas
        </button>
        <span className="ml-auto text-xs text-neutral-500">{q.data?.length ?? 0} en el Sheet</span>
      </div>
      {q.isLoading ? <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
        : !q.data?.length ? (
          <div className="rounded-lg border border-dashed border-neutral-300 bg-neutral-50 py-12 text-center text-sm text-neutral-500">La pestaña <span className="font-mono">Productos</span> está vacía.</div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {q.data.map(p => (
              <div key={p.rowIndex} className={`overflow-hidden rounded-xl border bg-white shadow-sm ${p.activo ? "border-neutral-200" : "border-neutral-200 opacity-60"}`}>
                <div className="relative aspect-square bg-product-photo">
                  {p.imagen_url && <PanelProductPhoto src={thumb(p.imagen_url, 600)} alt="" className="absolute inset-0 h-full w-full object-contain" loading="lazy" />}
                </div>
                <div className="space-y-1.5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`rounded-full px-2 py-0.5 text-[12px] font-bold ${p.activo ? "bg-emerald-100 text-emerald-800" : "bg-neutral-200 text-neutral-600"}`}>
                      {p.estado_stock === "agotado" ? "AGOTADO" : p.estado_stock === "pausado" ? "PAUSADO" : p.estado_stock === "error" ? "STOCK NO VERIFICABLE" : p.activo ? "ACTIVO" : "OCULTO"}
                    </span>
                    {p.destacado && <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-2 py-0.5 text-[12px] font-bold text-orange-700"><Star className="h-3 w-3 fill-orange-500" />DESTACADO</span>}
                    {parseMoney(p.precio_anterior) > parseMoney(p.precio) && parseMoney(p.precio) > 0 && (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[12px] font-bold text-red-700">
                        −{Math.round((1 - parseMoney(p.precio) / parseMoney(p.precio_anterior)) * 100)}%
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-semibold text-neutral-900">{p.nombre}</p>
                  <p className="text-xs text-neutral-500">{p.categoria} · <span className="font-semibold text-neutral-700">{p.precio}</span></p>
                  {p.estado_stock==="sin_relevar" && <p className="text-amber-700 text-xs font-bold">Stock pendiente de relevamiento</p>}
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    <button onClick={()=>setStockEditing(p)} className="rounded border border-orange-300 bg-orange-50 text-orange-700 px-3 py-2 text-sm font-bold">Stock</button>
                    <button onClick={() => setEditing(p)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md bg-orange-500 px-3 py-2 text-[13px] font-semibold text-white hover:bg-orange-600">
                      <Edit3 className="h-3 w-3" /> Editar
                    </button>
                    <button onClick={() => p.activo ? mut.mutate({ ...p, activo: false }) : setStockEditing(p)}
                      className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-[12px] hover:bg-neutral-50">
                      {p.activo ? "Ocultar" : "Activar"}
                    </button>
                    <button onClick={() => mut.mutate({ ...p, activo:p.activo_configurado??p.activo, destacado: !p.destacado })}
                      className="rounded-md border border-neutral-300 bg-white px-2 py-1 text-[12px] hover:bg-neutral-50">
                      {p.destacado ? "Quitar destacado" : "Destacar"}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      {stockEditing && <StockR1Dialog product={stockEditing} onClose={()=>setStockEditing(null)}/>}
      {editing && <LandingEditor producto={editing} onClose={() => setEditing(null)} onSave={(v) => { mut.mutate(v); setEditing(null); }} />}
    </div>
  );
}

function ImagePicker({ label, value, onChange }: { label: string; value: string; onChange: (url: string) => void }) {
  const upload = useServerFn(uploadImageAdmin);
  const [busy, setBusy] = useState(false);
  async function onFile(f: File) {
    setBusy(true);
    try {
      const opt = await optimizeImage(f);
      URL.revokeObjectURL(opt.previewUrl);
      if (opt.backgroundCleaned) toast.success("Fondo de la foto limpiado a blanco.");
      if (opt.lowResolution) toast.warning("Foto de baja resolución: usá un original de al menos 1000 px para más nitidez.");
      const buf = await opt.file.arrayBuffer();
      let bin = ""; const bytes = new Uint8Array(buf);
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      const b64 = btoa(bin);
      const res = await upload({ data: { filename: opt.file.name, mime: "image/jpeg", dataBase64: b64 } });
      onChange(res.url);
      toast.success("Foto actualizada");
    } catch (e: any) {
      toast.error(e?.message || "Error al subir");
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-1">
      <label className="text-xs font-medium text-neutral-600">{label}</label>
      <div className="flex items-start gap-2">
        {value ? (
          <PanelProductPhoto src={thumb(value, 200)} alt="" className="h-16 w-16 rounded border border-neutral-200 bg-product-photo object-contain" loading="lazy" />
        ) : (
          <div className="grid h-16 w-16 place-items-center rounded border border-dashed border-neutral-300 bg-neutral-50 text-[12px] font-semibold text-neutral-400">
            Sin foto
          </div>
        )}
        <div className="flex-1 space-y-1">
          <input value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-md border border-neutral-300 px-2 py-1.5 text-xs" placeholder="URL..." />
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-neutral-300 bg-white px-2 py-1 text-xs font-medium hover:bg-neutral-50">
            <Camera className="h-3 w-3" />{busy ? "Subiendo…" : "Cambiar foto"}
            <input type="file" accept="image/*" className="hidden" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.currentTarget.value = ""; }} />
          </label>
        </div>
      </div>
    </div>
  );
}

function LandingEditor({ producto, onClose, onSave }: { producto: SheetProduct; onClose: () => void; onSave: (v: SheetProduct) => void }) {
  const [v, setV] = useState<SheetProduct>({...producto,activo:producto.activo_configurado??producto.activo});
  const extraList = (v.imagenes_extra || "").split("|").filter(Boolean);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="max-h-[92vh] w-full max-w-md space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-base font-bold">Editar producto de landing</h2>
        <Inp label="Nombre" v={v.nombre} onC={x => setV(s => ({ ...s, nombre: x }))} />
        <Inp label="Categoría" v={v.categoria} onC={x => setV(s => ({ ...s, categoria: x }))} />
        <Inp label="Precio" v={v.precio} onC={x => setV(s => ({ ...s, precio: x }))} />
        <OfertaFields precio={v.precio} precioAnterior={v.precio_anterior ?? ""} onChange={x => setV(s => ({ ...s, precio_anterior: x }))} />
        <ImagePicker label="Imagen principal" value={v.imagen_url} onChange={x => setV(s => ({ ...s, imagen_url: x }))} />
        <div className="space-y-1">
          <label className="text-xs font-medium text-neutral-600">Imágenes extra</label>
          {extraList.map((u, i) => (
            <ImagePicker key={i} label={`Extra ${i + 1}`} value={u}
              onChange={(nu) => setV(s => {
                const arr = extraList.slice();
                if (!nu) arr.splice(i, 1); else arr[i] = nu;
                return { ...s, imagenes_extra: arr.join("|") };
              })} />
          ))}
          <ImagePicker label="Agregar extra" value=""
            onChange={(nu) => { if (nu) setV(s => ({ ...s, imagenes_extra: [...extraList, nu].join("|") })); }} />
        </div>
        <TA label="Descripción" v={v.descripcion} onC={x => setV(s => ({ ...s, descripcion: x }))} rows={3} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Inp label="Marca" v={v.marca ?? ""} onC={x => setV(s => ({ ...s, marca: x }))} />
          <Inp label="SKU" v={v.sku ?? ""} onC={x => setV(s => ({ ...s, sku: x }))} />
          <Inp label="Color" v={v.color ?? ""} onC={x => setV(s => ({ ...s, color: x }))} />
        </div>
        <TagPicker label="Ideal para" options={IDEAL_PARA_OPTIONS} value={v.ideal_para ?? ""} onC={x => setV(s => ({ ...s, ideal_para: x }))} />
        <TagPicker label="Sellos" options={SELLOS_OPTIONS} value={v.sellos ?? ""} onC={x => setV(s => ({ ...s, sellos: x }))} />
        <TallesPicker value={v.talles ?? ""} onC={x => setV(s => ({ ...s, talles: x }))} />

        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.activo} onChange={e => setV(s => ({ ...s, activo: e.target.checked }))} />Activo</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={v.destacado} onChange={e => setV(s => ({ ...s, destacado: e.target.checked }))} />Destacado</label>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="rounded-md border border-neutral-300 px-3 py-2 text-sm">Cancelar</button>
          <button onClick={() => onSave(v)} className="rounded-md bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600">Guardar</button>
        </div>
      </div>
    </div>
  );
}


/* ============ Clientes (leads) ============ */
function ClientesView() {
  const fetchLeads = useServerFn(listLeads);
  const q = useQuery({ queryKey: ["leads"], queryFn: () => fetchLeads(), ...QUERY_OPTS });
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  const leads = q.data ?? [];
  const filtrados = useMemo(() => {
    return leads.filter((l) => {
      const d = l.created_at.slice(0, 10); // YYYY-MM-DD
      if (desde && d < desde) return false;
      if (hasta && d > hasta) return false;
      return true;
    });
  }, [leads, desde, hasta]);

  function exportCSV() {
    const rows = [
      ["Nombre", "WhatsApp", "Email", "Fecha"],
      ...filtrados.map((l) => [l.nombre, l.whatsapp ?? "", l.email ?? "", l.created_at]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `clientes-vera-deportes-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const fmtFecha = (iso: string) =>
    new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white p-4">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-vd-navy text-primary-foreground">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-neutral-900">
              {filtrados.length} de {leads.length} clientes
            </p>
            <p className="text-xs text-neutral-500">Registrados desde la landing</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-neutral-600">
            Desde
            <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)}
              className="rounded-lg border border-neutral-300 px-2 py-1.5 text-xs focus:border-primary focus:outline-none" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-neutral-600">
            Hasta
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)}
              className="rounded-lg border border-neutral-300 px-2 py-1.5 text-xs focus:border-primary focus:outline-none" />
          </label>
          {(desde || hasta) && (
            <button onClick={() => { setDesde(""); setHasta(""); }}
              className="rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-500 hover:underline">
              Limpiar
            </button>
          )}
          <button onClick={exportCSV} disabled={!filtrados.length}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-primary-foreground disabled:opacity-50">
            <ExternalLink className="h-3.5 w-3.5" /> Exportar CSV
          </button>
        </div>
      </div>

      {q.isLoading ? (
        <Centered><Loader2 className="h-5 w-5 animate-spin text-neutral-400" /></Centered>
      ) : filtrados.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-500">
          No hay clientes en el rango elegido.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-200 bg-neutral-50 text-left text-[12px] font-bold uppercase tracking-wide text-neutral-500">
                <th className="px-4 py-2.5">Nombre</th>
                <th className="px-4 py-2.5">WhatsApp</th>
                <th className="hidden px-4 py-2.5 sm:table-cell">Email</th>
                <th className="px-4 py-2.5 text-right">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((l) => (
                <tr key={l.id} className="border-b border-neutral-100 last:border-0 hover:bg-neutral-50">
                  <td className="px-4 py-2.5 font-semibold text-neutral-900">{l.nombre}</td>
                  <td className="px-4 py-2.5 text-neutral-600">{l.whatsapp || "—"}</td>
                  <td className="hidden px-4 py-2.5 text-neutral-600 sm:table-cell">{l.email || "—"}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-neutral-500">{fmtFecha(l.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
