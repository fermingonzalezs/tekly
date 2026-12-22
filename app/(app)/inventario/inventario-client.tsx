"use client";

import { useCategorias } from "@/components/categorias-provider";
import { condicionLabel as condicionVarianteLabel } from "@/lib/variantes";
import {
  categoriasConPestana,
  categoriasEnOtros,
  categoriasOtros,
  GARANTIA_PRODUCTO_MAX,
  indiceColorCategoria,
  nombreCategoria,
  nombreTipo,
  serializadoDeCategoria,
} from "@/lib/categorias";
import { vendible } from "@/lib/carrito-venta";
import { Fragment, useEffect, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  ClipboardCheck,
  Search,
  ChevronDown,
  Laptop,
  Package,
  Settings2,
  Tag,
  Trash2,
  Pencil,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { CategoriaDialog } from "@/components/configuracion/categorias-inventario";
import { Tabs } from "@/components/ui/tabs";
import { Dialog } from "@/components/ui/dialog";
import { Field, GrillaCampos, Input, Select, Textarea } from "@/components/ui/field";
import { StatCard } from "@/components/ui/stat-card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ConfirmarAltaDialog } from "@/components/ui/confirmar-alta-dialog";
import { SeccionTabla } from "@/components/ui/seccion-tabla";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { GraficoDona, GraficoRanking } from "@/components/seccion/graficos";
import {
  CONDICIONES_CELULAR,
  bateriaCelular,
  esCelularNuevo,
  celularStatus,
  repuestoEstado,
  dotClass,
  ALMACENAMIENTOS_CELULAR,
} from "@/lib/status";
import { filterPill, thDivider } from "@/lib/ui-styles";
import { GHOST_STRIPES, chartColor } from "@/lib/chart";
import { fmtUsd, fmtArs, fmtPorc, plural } from "@/lib/format";
import { useDolar } from "@/lib/dolar";
import { precioOtroLabel } from "@/lib/precios";
import {
  coincideCelular,
  coincideNotebook,
  coincideRepuesto,
  pestanaConResultados,
  resultadosPorPestana,
} from "@/lib/inventario-busqueda";
import {
  ESTADOS_UNIDAD_OTRO,
  coincideBusquedaOtro,
  coincideEstadoOtro,
  estadoUnidad,
  otroCantidad,
  otroCostoPromedio,
  unidadEnStock,
  serialesQueCoinciden,
  seriesEnStock,
} from "@/lib/otros";
import {
  CELULAR_ESTADOS,
  agingCelulares,
  celularesPorEstado,
  notebooksPorEstado,
  resumenCelulares,
  resumenNotebooks,
  resumenOtros,
  resumenRepuestos,
  stockVsMinimo,
  unidadesPorCategoria,
  valorPorCategoria,
  valorPorProveedor,
  coincideCondicion,
  opcionesCondicionCelular,
  diasEnStock,
  porPrecioDesc,
  resumenStockOtros,
  resumenStockUnidades,
  type ResumenStock,
} from "@/lib/inventario";
import { useRealtime } from "@/components/notifications/realtime-provider";
import { cn } from "@/lib/utils";
import type {
  CategoriaInventario,
  Celular,
  CelularStatus,
  Movimiento,
  Notebook,
  NotebookCondicion,
  OtroItem,
  OtroUnidad,
  OtroUnidadEstado,
  Repuesto,
  Variante,
} from "@/lib/types";
import {
  updateCelularAction,
  deleteCelularAction,
  crearRecuentoCelularesAction,
  updateRepuestoAction,
  crearRecuentoRepuestosAction,
  deleteRepuestoAction,
  updateOtroAction,
  setEstadoUnidadOtroAction,
  crearRecuentoOtrosAction,
  deleteOtroAction,
  getMovimientosAction,
  updateNotebookAction,
  deleteNotebookAction,
  setVarianteActivaAction,
  deleteVarianteAction,
} from "./actions";
import type { CelularInput, RepuestoInput } from "@/lib/db/inventario";
import type { NotebookInput } from "@/lib/db/notebooks";
import { CopiarTexto } from "@/components/copiar-texto";
import { CampoSeries, SelectorLote } from "@/components/compras/varios-iguales";
import { revisarSeries, type SeriesOcupadas } from "@/lib/series-lote";
import { BotonCarrito } from "@/components/ventas/carrito-venta";
import { SelectorVariante } from "@/components/inventario/selector-variante";
import {
  BandaVariante,
  BotonVenderEquipo,
  CampoBateria,
  ChipEstado,
  CampoEd,
  CampoMonto,
  CampoTexto,
  Grilla4,
  PieEdicion,
  SelectEstado,
  TituloSeccion,
  VerEquipo,
} from "@/components/inventario/detalle-equipo";
import { VarianteDialog } from "@/components/inventario/variante-dialog";
import { VariantesTabla } from "@/components/inventario/variantes-tabla";
import { OtrosAgrupados } from "@/components/inventario/otros-agrupados";
import { RepuestosAgrupados } from "@/components/inventario/repuestos-agrupados";
import {
  RenombrarGrupoDialog,
  UnirVariantesDialog,
} from "@/components/inventario/variantes-dialogs";
import {
  cruzoMinimo,
  esVarianteUsada,
  precioPropioPorDefecto,
  nombreVariante,
  stockDeVariante,
  type UnidadDeVariante,
} from "@/lib/variantes";
import { copyCelular, copyNotebook } from "@/lib/difusion";
import { CopiarSeleccion } from "@/components/copiar-texto";
import { CheckSeleccion } from "@/components/ui/check-seleccion";
import type { MovimientoStockBulk } from "@/lib/db/inventario";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";

type Tab = "celulares" | "notebooks" | "repuestos" | "otros";
/** Plan 030: cada categoría de Otros con «pestaña propia» es una pestaña
 * (`cat-<id>`) que muestra la misma tabla de Otros filtrada; la pestaña
 * «Otros» (`resto`) muestra las demás, con un selector de categoría. */
type CatOtros = "resto" | string;
type TabVista = Tab | `cat-${string}`;
/** `?tab=cat-<id>` o la clave de una categoría con pestaña (`?tab=ipad`). */
/** N.º de serie de un producto de Otros en la tabla: la unidad en stock (la
 * buscada primero) + «+N» con el resto en el `title`. «—» si es por
 * cantidad o no le quedan unidades. */
function SeriesOtro({ o, busqueda }: { o: OtroItem; busqueda: string }) {
  const { principal, mas, todas } = seriesEnStock(o, busqueda);
  if (!principal) return <span className="text-neutral-500">—</span>;
  return (
    <span className="inline-flex items-center gap-1.5" title={todas.join(", ")}>
      <span className="font-mono text-xs text-neutral-700">{principal}</span>
      {mas > 0 && (
        <span className="rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] tabular-nums text-neutral-600">
          +{mas}
        </span>
      )}
    </span>
  );
}

/** «Serializado» de un producto de Otros: lo decide su categoría, así que
 * se muestra (no se elige). */
function ModoDeCategoria({ serializado }: { serializado: boolean }) {
  return (
    <div className="flex h-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-[13px] text-neutral-600">
      {serializado ? "Sí, con N.º de serie" : "No, por cantidad"}
    </div>
  );
}

function catOtrosDeParam(t: string | null, categorias: CategoriaInventario[]): CatOtros | null {
  if (!t) return null;
  const conPestana = categoriasConPestana(categorias);
  const id = t.startsWith("cat-") ? t.slice(4) : t;
  return conPestana.find((c) => c.id === id || c.clave === id)?.id ?? null;
}
function enCatOtros(o: OtroItem, cat: CatOtros, conPestana: Set<string>): boolean {
  return cat === "resto" ? !conPestana.has(o.categoriaId) : o.categoriaId === cat;
}

function MovimientosLog({ movimientos }: { movimientos: Movimiento[] | null }) {
  return (
    <div>
      <p className="mb-2 border-b border-neutral-200 pb-2 text-start text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
        Movimientos
      </p>

      {/* Mobile: 204px de columnas fijas (fecha+usuario) no dejan lugar al
          detalle -- se apila en su lugar. */}
      <div className="overflow-hidden rounded-xl border border-neutral-200 font-mono md:hidden">
        {movimientos === null ? (
          <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
            Cargando…
          </p>
        ) : movimientos.length === 0 ? (
          <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
            Sin movimientos registrados.
          </p>
        ) : (
          movimientos.map((m, i) => (
            <div
              key={i}
              className="border-t border-neutral-100 px-4 py-2 text-[12px] first:border-t-0"
            >
              <p className="truncate text-neutral-800">{m.detalle}</p>
              <p className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-neutral-500">
                <span>
                  {m.fecha} · {m.hora}
                </span>
                <span className="truncate text-accent">{m.usuario}</span>
              </p>
            </div>
          ))
        )}
      </div>

      <div className="hidden overflow-hidden rounded-xl border border-neutral-200 font-mono md:block">
        <div className="grid grid-cols-[1fr_120px_84px] gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          <span>Movimiento</span>
          <span>Fecha y hora</span>
          <span>Usuario</span>
        </div>
        {movimientos === null ? (
          <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
            Cargando…
          </p>
        ) : movimientos.length === 0 ? (
          <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
            Sin movimientos registrados.
          </p>
        ) : (
          movimientos.map((m, i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_120px_84px] items-center gap-2 border-t border-neutral-100 px-4 py-2 text-[12px] first:border-t-0"
            >
              <span className="truncate text-start text-neutral-800">
                {m.detalle}
              </span>
              <span className="text-center text-neutral-500">
                {m.fecha} · {m.hora}
              </span>
              <span className="truncate text-center text-accent">
                {m.usuario}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

/** Trae el historial de movimientos de un ítem cuando su diálogo se abre. */
function useMovimientos(
  itemType: "celular" | "notebook" | "repuesto" | "otro",
  itemId: string | null,
  /** Cambia cuando hay que volver a pedir el historial. */
  version?: unknown,
) {
  const [movimientos, setMovimientos] = useState<Movimiento[] | null>(null);
  useEffect(() => {
    if (!itemId) {
      setMovimientos(null);
      return;
    }
    let cancelado = false;
    setMovimientos(null);
    getMovimientosAction(itemType, itemId).then((m) => {
      if (!cancelado) setMovimientos(m);
    });
    return () => {
      cancelado = true;
    };
  }, [itemType, itemId, version]);
  return movimientos;
}

export function InventarioClient({
  initialCelulares,
  initialNotebooks,
  initialRepuestos,
  initialOtros,
  initialVariantes,
  movimientos,
  hoy,
  user,
}: {
  initialCelulares: Celular[];
  initialNotebooks: Notebook[];
  initialRepuestos: Repuesto[];
  initialOtros: OtroItem[];
  /** Variantes de celulares, incluidas las desactivadas (la vista agrupada
   * las muestra con «Ver desactivadas»). */
  initialVariantes: Variante[];
  /** Movimientos de stock de la org (ingreso/egreso/baja) -- alimentan el
   *  gráfico de antigüedad de Celulares. */
  movimientos: MovimientoStockBulk[];
  /** "Hoy" en hora de Argentina (server) -- pasarlo evita el mismatch de
   *  hidratación al medir antigüedad con `new Date()` en cada lado. */
  hoy: string;
  user: SessionUser;
}) {
  const { publish } = useRealtime();
  const router = useRouter();
  const esAdmin = tieneRol(user, "admin");
  // Vendedor no ve precios de compra de ítems ya cargados (Costo, Margen,
  // "Valor de stock") -- sí puede seguir cargando un costo al dar de alta
  // o ingresar stock nuevo, porque ahí es él quien lo escribe.
  const puedeVerCosto = tieneRol(user, "admin", "tecnico");
  const [, startDeleteTransition] = useTransition();
  // ?tab=/?q= (búsqueda global de la CommandPalette): la tab inicial y el
  // prefill del buscador se leen de la URL (un resultado de "Celulares" linkea
  // /inventario?tab=celulares&q=...). Acá arriba porque el useState de `q`
  // (más abajo) ya los usa.
  const urlParams = useSearchParams();
  const tabParam = urlParams.get("tab");
  // Categorías de la tienda (plan 030): nombres y pestañas.
  const categorias = useCategorias();
  const catParam = catOtrosDeParam(tabParam, categorias);
  const [tab, setTab] = useState<Tab>(
    tabParam === "notebooks" || tabParam === "repuestos" || tabParam === "otros"
      ? tabParam
      : catParam
        ? "otros"
        : "celulares",
  );
  const [otrosCat, setOtrosCat] = useState<CatOtros>(catParam ?? "resto");
  /** Dentro de la pestaña «Otros»: filtro por categoría ("" = todas). */
  const [catFiltroOtros, setCatFiltroOtros] = useState("");
  const [celulares, setCelulares] = useState<Celular[]>(initialCelulares);
  const [notebooks, setNotebooks] = useState<Notebook[]>(initialNotebooks);
  const [repuestos, setRepuestos] = useState<Repuesto[]>(initialRepuestos);
  const [otros, setOtros] = useState<OtroItem[]>(initialOtros);
  const [variantes, setVariantes] = useState<Variante[]>(initialVariantes);

  // Vista de Celulares/Notebooks: agrupada por grupo › variante o la tabla
  // plana de unidades. Siempre abre agrupada (por variantes); el toggle no
  // se persiste entre visitas.
  const [vistaCelulares, setVistaCelulares] = useState<"agrupado" | "unidades">("agrupado");
  const [vistaNotebooks, setVistaNotebooks] = useState<"agrupado" | "unidades">("agrupado");
  const [vistaRepuestos, setVistaRepuestos] = useState<"agrupado" | "lista">("agrupado");
  const [vistaOtros, setVistaOtros] = useState<"agrupado" | "lista">("agrupado");
  const [verVariantesDesactivadas, setVerVariantesDesactivadas] = useState(false);
  const [varianteEditando, setVarianteEditando] = useState<Variante | null>(null);
  const [grupoRenombrando, setGrupoRenombrando] = useState<string | null>(null);
  const [varianteUniendo, setVarianteUniendo] = useState<Variante | null>(null);
  const [varianteEliminando, setVarianteEliminando] = useState<Variante | null>(null);
  const [errorEliminarVariante, setErrorEliminarVariante] = useState<string | null>(null);

  function cambiarVistaNotebooks(vista: "agrupado" | "unidades") {
    setVistaNotebooks(vista);
  }

  function cambiarVistaCelulares(vista: "agrupado" | "unidades") {
    setVistaCelulares(vista);
  }

  // Tras editar/unir/borrar una variante se llama `router.refresh()`: los
  // props de la página llegan nuevos pero el `useState` no se reinicia solo.
  useEffect(() => {
    setCelulares(initialCelulares);
  }, [initialCelulares]);
  useEffect(() => {
    setNotebooks(initialNotebooks);
  }, [initialNotebooks]);
  useEffect(() => {
    setVariantes(initialVariantes);
  }, [initialVariantes]);

  // Recuento (Celulares/Repuestos/Otros) siempre en un modal aparte
  // (`recuentoModalTipo` + `RecuentoCelularesModalDialog`/`RecuentoModalDialog`,
  // al final del archivo) -- la tabla nunca cambia de forma al hacer un
  // recuento, todo el conteo se anota en el modal.
  const [recuentoModalTipo, setRecuentoModalTipo] = useState<
    "celulares" | "repuestos" | "otros" | null
  >(null);
  const [q, setQ] = useState(urlParams.get("q") ?? "");
  const [celularFiltro, setCelularFiltro] = useState<"todos" | CelularStatus>(
    "todos",
  );
  const [notebookFiltro, setNotebookFiltro] = useState<"todos" | CelularStatus>(
    "todos",
  );
  // Condición del equipo (Celulares y Notebooks): "todas", "usado" (cualquier
  // grado) o una condición puntual -- ver `coincideCondicion`.
  const [condicionFiltro, setCondicionFiltro] = useState("todas");
  const [repuestoFiltro, setRepuestoFiltro] = useState<
    "todos" | "bajo" | "sin"
  >("todos");
  const [otroEstado, setOtroEstado] = useState<"todos" | OtroUnidadEstado>("todos");
  const [otroFiltro, setOtroFiltro] = useState<"todos" | "serializado">(
    "todos",
  );

  // Selección múltiple para copiar varios textos «para publicar» a la vez.
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  function toggleSel(id: string) {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleTodos(ids: string[]) {
    setSeleccion((prev) =>
      ids.every((id) => prev.has(id)) ? new Set() : new Set(ids),
    );
  }
  const [openCelularId, setOpenCelularId] = useState<string | null>(null);
  const [openNotebookId, setOpenNotebookId] = useState<string | null>(null);
  const [openRepuestoId, setOpenRepuestoId] = useState<string | null>(null);
  const [openOtroId, setOpenOtroId] = useState<string | null>(null);
  const [expandedOtros, setExpandedOtros] = useState<Set<string>>(new Set());
  const openCelular = celulares.find((e) => e.id === openCelularId) ?? null;
  const openNotebook = notebooks.find((n) => n.id === openNotebookId) ?? null;
  const openRepuesto = repuestos.find((r) => r.id === openRepuestoId) ?? null;
  const openOtro = otros.find((o) => o.id === openOtroId) ?? null;

  function toggleExpandOtro(id: string) {
    setExpandedOtros((p) => {
      const next = new Set(p);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  /** Reponer = cargar una compra (plan 025). */
  function reponer(_id: string) {
    router.push("/compras?accion=nueva-compra");
  }

  /** Aviso de stock bajo: solo cuando la variante **cruza** su mínimo hacia
   * abajo con este cambio (se dispara después de que la action confirmó). */
  function avisarStockBajo(
    ids: string[],
    antes: UnidadDeVariante[],
    despues: UnidadDeVariante[],
  ) {
    for (const id of new Set(ids.filter(Boolean))) {
      const variante = variantes.find((v) => v.id === id);
      if (!variante) continue;
      const disponiblesAntes = stockDeVariante(variante, antes).disponibles;
      const disponiblesAhora = stockDeVariante(variante, despues).disponibles;
      if (cruzoMinimo(disponiblesAntes, disponiblesAhora, variante.stockMinimo)) {
        publish({
          type: "low_stock",
          actor: user.nombre,
          part: nombreVariante(variante, { cualquierColor: true }),
          qty: disponiblesAhora,
        });
      }
    }
  }

  function switchTab(t: Tab) {
    setRecuentoModalTipo(null);
    setSeleccion(new Set());
    // La búsqueda NO se limpia: busca en todas las categorías y sigue al
    // cambiar de pestaña (ver `resultadosPorPestana`).
    setCelularFiltro("todos");
    setNotebookFiltro("todos");
    setCondicionFiltro("todas");
    setRepuestoFiltro("todos");
    setOtroFiltro("todos");
    setTab(t);
  }

  // Sync con ?tab=/?q= (búsqueda global): como efecto, además del useState
  // inicial, para que también funcione ya parado en /inventario (el
  // componente no se remonta en la misma ruta). setTab directo (NO
  // switchTab): switchTab limpia el buscador, y el `q` de la URL es
  // justamente lo que hay que mostrar.
  useEffect(() => {
    const tabParam = urlParams.get("tab");
    const qParam = urlParams.get("q");
    const celularParam = urlParams.get("celular");
    if (celularParam) {
      // Deep link al detalle de un celular (ej. "Ver celular" desde el
      // detalle de una venta con canje, plan 020).
      setTab("celulares");
      setOpenCelularId(celularParam);
    }
    const notebookParam = urlParams.get("notebook");
    if (notebookParam) {
      // Deep link desde el historial de Compras / Ingresos (plan 025).
      setTab("notebooks");
      setOpenNotebookId(notebookParam);
    }
    if (
      tabParam === "celulares" ||
      tabParam === "notebooks" ||
      tabParam === "repuestos" ||
      tabParam === "otros"
    ) {
      setTab(tabParam);
      setOtrosCat("resto");
    } else if (catOtrosDeParam(tabParam, categorias)) {
      setTab("otros");
      setOtrosCat(catOtrosDeParam(tabParam, categorias)!);
    } else if (tabParam === "equipos") {
      // Links viejos (?tab=equipos) -> Celulares.
      setTab("celulares");
    }
    if (qParam) setQ(qParam);
  }, [urlParams]);

  const needle = q.trim().toLowerCase();
  // Vista Unidades: el más caro primero (`porPrecioDesc`).
  const celularesFiltrados = porPrecioDesc(
    celulares.filter(
      (e) =>
        (celularFiltro === "todos" || e.estado === celularFiltro) &&
        coincideCondicion(e.condicion, condicionFiltro) &&
        coincideCelular(e, q),
    ),
  );
  const notebooksFiltrados = notebooks.filter(
    (n) =>
      (notebookFiltro === "todos" || n.estado === notebookFiltro) &&
      coincideCondicion(n.condicion, condicionFiltro) &&
      coincideNotebook(n, q),
  );
  const repuestosFiltrados = repuestos.filter(
    (r) =>
      (repuestoFiltro === "todos" ||
        (repuestoFiltro === "bajo"
          ? r.stock > 0 && r.stock <= r.stockMin
          : r.stock <= 0)) &&
      coincideRepuesto(r, q),
  );
  const estadoOtros = otroEstado === "todos" ? undefined : otroEstado;
  const conPestana = new Set(categoriasConPestana(categorias).map((c) => c.id));
  const catsEnOtros = categoriasEnOtros(categorias);
  const otrosVista = otros.filter((o) => enCatOtros(o, otrosCat, conPestana));
  const otrosFiltrados = otrosVista.filter(
    (o) =>
      (otroFiltro === "todos" || o.serializado) &&
      (!estadoOtros || coincideEstadoOtro(o, estadoOtros)) &&
      (otrosCat !== "resto" || !catFiltroOtros || o.categoriaId === catFiltroOtros) &&
      coincideBusquedaOtro(o, q),
  );
  // Búsqueda por número de serie: el producto se abre solo y muestra solo las
  // unidades que coinciden, resaltadas.
  const serialesBuscados = new Map(
    otrosFiltrados
      .map((o) => [o.id, new Set(serialesQueCoinciden(o, q))] as const)
      .filter(([, set]) => set.size > 0),
  );
  const unidadesVisibles = (o: OtroItem & { serializado: true }) => {
    const buscados = serialesBuscados.get(o.id);
    return o.unidades.filter(
      (u) =>
        (!buscados || buscados.has(u.serial)) &&
        (!estadoOtros || estadoUnidad(u) === estadoOtros),
    );
  };
  // Columna «N.º de serie» de Otros: solo en pestañas de categorías
  // serializadas (Configuración → Categorías). En «Otros» (varias
  // categorías), si la filtrada —o alguna de las que agrupa— lo es.
  const esCatSerializada = (id: string) => serializadoDeCategoria(categorias, id) === true;
  const serieEnOtros =
    otrosCat !== "resto"
      ? esCatSerializada(otrosCat)
      : catFiltroOtros
        ? esCatSerializada(catFiltroOtros)
        : catsEnOtros.some((c) => esCatSerializada(c.id));
  const columnasOtros = (puedeVerCosto ? 6 : 5) + (serieEnOtros ? 1 : 0);

  // Lápiz «Editar categoría» (solo admin): la categoría de la pestaña activa
  // —en «Otros», la filtrada— abre ahí mismo el dialog de Configuración.
  const [categoriaEditando, setCategoriaEditando] = useState<CategoriaInventario | null>(null);
  const idCategoriaDeTab =
    tab === "celulares"
      ? categorias.find((c) => c.tipo === "celular")?.id
      : tab === "notebooks"
        ? categorias.find((c) => c.tipo === "notebook")?.id
        : tab === "otros"
          ? otrosCat !== "resto"
            ? otrosCat
            : catFiltroOtros || undefined
          : undefined;
  const categoriaDeTab = categorias.find((c) => c.id === idCategoriaDeTab) ?? null;
  // Si desde el lápiz la categoría deja de tener pestaña propia (o se borra),
  // se vuelve a «Otros» filtrada por ella en vez de quedar en un tab que ya
  // no existe.
  useEffect(() => {
    if (otrosCat === "resto" || conPestana.has(otrosCat)) return;
    setOtrosCat("resto");
    setCatFiltroOtros(categorias.some((c) => c.id === otrosCat) ? otrosCat : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categorias, otrosCat]);

  // Celulares · Notebooks · categorías con pestaña propia · Repuestos ·
  // Otros (el resto; se oculta si no queda ninguna categoría ni producto ahí).
  const enResto = otros.filter((o) => enCatOtros(o, "resto", conPestana)).length;
  const tabOptionsBase: { value: TabVista; label: string; count: number }[] = [
    { value: "celulares", label: nombreTipo(categorias, "celular"), count: celulares.length },
    { value: "notebooks", label: nombreTipo(categorias, "notebook"), count: notebooks.length },
    ...categoriasConPestana(categorias).map((c) => ({
      value: `cat-${c.id}` as TabVista,
      label: c.nombre,
      count: otros.filter((o) => o.categoriaId === c.id).length,
    })),
    { value: "repuestos", label: "Repuestos", count: repuestos.length },
    ...(catsEnOtros.length > 0 || enResto > 0
      ? [{ value: "otros" as TabVista, label: "Otros", count: enResto }]
      : []),
  ];
  const tabVista: TabVista = tab === "otros" && otrosCat !== "resto" ? `cat-${otrosCat}` : tab;

  // Buscador de todo el inventario: con algo escrito, cada pestaña muestra
  // cuántos resultados tiene (la activa, lo que se ve en su tabla, con sus
  // filtros; las demás, solo por texto, porque sus filtros se limpian al
  // entrar) y las que no tienen ninguno quedan atenuadas.
  const resultadosBusqueda = needle
    ? resultadosPorPestana(
        { celulares, notebooks, repuestos, otros },
        q,
        categoriasConPestana(categorias).map((c) => c.id),
      )
    : null;
  const resultadosActiva =
    tab === "celulares"
      ? celularesFiltrados.length
      : tab === "notebooks"
        ? notebooksFiltrados.length
        : tab === "repuestos"
          ? repuestosFiltrados.length
          : otrosFiltrados.length;
  const tabOptions = tabOptionsBase.map((o) => {
    if (!resultadosBusqueda) return o;
    const count = o.value === tabVista ? resultadosActiva : (resultadosBusqueda.get(o.value) ?? 0);
    return { ...o, count, atenuado: count === 0 };
  });
  // Si la pestaña activa no tiene nada, dónde sí hay (aviso arriba de la tabla).
  const otrasConResultados =
    resultadosBusqueda && resultadosActiva === 0
      ? tabOptions.filter((o) => o.value !== tabVista && o.count > 0)
      : [];
  const etiquetaTabActiva = tabOptionsBase.find((o) => o.value === tabVista)?.label ?? "esta pestaña";

  // Salto automático: si la pestaña activa no tiene ningún resultado y hay una
  // sola que sí, se pasa a esa. Con una pausa, para no saltar a mitad de una
  // palabra; solo al cambiar lo escrito (no al tocar un filtro o una pestaña).
  useEffect(() => {
    if (!resultadosBusqueda) return;
    const t = setTimeout(() => {
      const destino = pestanaConResultados(resultadosBusqueda, tabVista);
      if (destino) cambiarTabVista(destino as TabVista);
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needle]);
  function cambiarTabVista(v: TabVista) {
    setCatFiltroOtros("");
    if (v.startsWith("cat-")) {
      switchTab("otros");
      setOtrosCat(v.slice(4));
    } else {
      switchTab(v as Tab);
      setOtrosCat("resto");
    }
  }

  // Derivados de la tab activa. Las tarjetas y los gráficos son una foto del
  // inventario completo (no de la búsqueda): el buscador filtra la tabla, no
  // los KPIs.
  const eq = resumenCelulares(celulares);
  const nb = resumenNotebooks(notebooks);
  const notebookSlices = notebooksPorEstado(notebooks);
  const notebookValorPorEstado = CELULAR_ESTADOS.map((estado) => ({
    label: celularStatus[estado].label,
    value: notebooks
      .filter((n) => n.estado === estado)
      .reduce((a, n) => a + n.costoUsd, 0),
  })).filter((b) => b.value > 0);
  const rep = resumenRepuestos(repuestos);
  const ot = resumenOtros(otrosVista);
  const stockCel = resumenStockUnidades(celulares);
  const stockNb = resumenStockUnidades(notebooks);
  const stockOt = resumenStockOtros(otrosVista);
  const estadoSlices = celularesPorEstado(celulares);
  const agingRows = agingCelulares(celulares, movimientos, hoy);
  const stockMinRows = stockVsMinimo(repuestos);
  const proveedorRows = valorPorProveedor(repuestos);
  const categoriaUnidades = unidadesPorCategoria(otrosVista, categorias);
  const categoriaValor = valorPorCategoria(otrosVista, categorias);

  /** Acciones de variante de la vista agrupada (Celulares y Notebooks). */
  function cambiarActivaVariante(v: Variante, activa: boolean) {
    setVariantes((p) => p.map((x) => (x.id === v.id ? { ...x, activa } : x)));
    startDeleteTransition(async () => {
      await setVarianteActivaAction(v.id, activa);
      router.refresh();
    });
  }
  const accionesVariante = {
    onEditar: (v: Variante) => setVarianteEditando(v),
    onRenombrarGrupo: (grupo: string) => setGrupoRenombrando(grupo),
    onUnir: (v: Variante) => setVarianteUniendo(v),
    onDesactivar: (v: Variante) => cambiarActivaVariante(v, false),
    onReactivar: (v: Variante) => cambiarActivaVariante(v, true),
    onEliminar: (v: Variante) => setVarianteEliminando(v),
  };

  const busqueda = (
    <div className="relative w-full md:w-64">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Buscar en el inventario…"
        title="Busca en todas las categorías: modelo, color, IMEI, N.º de serie, CPU, SKU o proveedor"
        className={cn("w-full pl-9", filterPill)}
        aria-label="Buscar en todo el inventario"
      />
    </div>
  );

  const accion = (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
      {tab !== "notebooks" && (
        <Button
          icon={ClipboardCheck}
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          onClick={() =>
            setRecuentoModalTipo(tab as "celulares" | "repuestos" | "otros")
          }
        >
          Recuento
        </Button>
      )}
      {/* Plan 025: toda entrada de stock pasa por una compra. */}
      <ButtonLink
        href={
          // Desde la pestaña de una categoría de Otros, la compra abre el alta
          // de un producto de esa categoría (plan 030).
          tab === "otros" && otrosCat !== "resto"
            ? `/compras?accion=nueva-compra&categoria=${otrosCat}`
            : tab === "celulares" || tab === "notebooks"
              ? `/compras?accion=nueva-compra&tipo=${tab === "celulares" ? "celular" : "notebook"}`
              : "/compras?accion=nueva-compra"
        }
        icon={Plus}
        variant="tonal"
        fullOnMobile
      >
        Ingresar equipo
      </ButtonLink>
    </div>
  );

  const filtrosTab =
    tab === "celulares" ? (
      <>
        <Tabs
          value={vistaCelulares}
          onChange={(v) => cambiarVistaCelulares(v)}
          options={[
            { value: "agrupado" as const, label: "Agrupado" },
            { value: "unidades" as const, label: "Unidades" },
          ]}
        />
        <Select
          value={celularFiltro}
          onChange={(e) =>
            setCelularFiltro(e.target.value as "todos" | CelularStatus)
          }
          className={cn("w-full md:w-52", filterPill)}
          aria-label="Filtrar por estado"
        >
          <option value="todos">Todos los estados</option>
          {ESTADOS.map((s) => (
            <option key={s} value={s}>
              {celularStatus[s].label}
            </option>
          ))}
        </Select>
        <Select
          value={condicionFiltro}
          onChange={(e) => setCondicionFiltro(e.target.value)}
          className={cn("w-full md:w-56", filterPill)}
          aria-label="Filtrar por condición"
        >
          <option value="todas">Todas las condiciones</option>
          {opcionesCondicionCelular(
            CONDICIONES_CELULAR,
            celulares.map((c) => c.condicion),
          ).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </>
    ) : tab === "notebooks" ? (
      <>
        <Tabs
          value={vistaNotebooks}
          onChange={(v) => cambiarVistaNotebooks(v)}
          options={[
            { value: "agrupado" as const, label: "Agrupado" },
            { value: "unidades" as const, label: "Unidades" },
          ]}
        />
        <Select
          value={notebookFiltro}
          onChange={(e) =>
            setNotebookFiltro(e.target.value as "todos" | CelularStatus)
          }
          className={cn("w-full md:w-52", filterPill)}
          aria-label="Filtrar por estado"
        >
          <option value="todos">Todos los estados</option>
          {ESTADOS.map((s) => (
            <option key={s} value={s}>
              {celularStatus[s].label}
            </option>
          ))}
        </Select>
        <Select
          value={condicionFiltro}
          onChange={(e) => setCondicionFiltro(e.target.value)}
          className={cn("w-full md:w-48", filterPill)}
          aria-label="Filtrar por condición"
        >
          <option value="todas">Todas las condiciones</option>
          <option value="nuevo">Nuevas</option>
          <option value="usado">Usadas</option>
        </Select>
      </>
    ) : tab === "repuestos" ? (
      <>
        <Tabs
          value={vistaRepuestos}
          onChange={setVistaRepuestos}
          options={[
            { value: "agrupado" as const, label: "Agrupado" },
            { value: "lista" as const, label: "Lista" },
          ]}
        />
        <Select
          value={repuestoFiltro}
          onChange={(e) =>
            setRepuestoFiltro(e.target.value as "todos" | "bajo" | "sin")
          }
          className={cn("w-full md:w-52", filterPill)}
          aria-label="Filtrar por stock"
        >
          <option value="todos">Todo el stock</option>
          <option value="bajo">Bajo mínimo</option>
          <option value="sin">Sin stock</option>
        </Select>
      </>
    ) : (
      <>
        <Tabs
          value={vistaOtros}
          onChange={setVistaOtros}
          options={[
            { value: "agrupado" as const, label: "Agrupado" },
            { value: "lista" as const, label: "Lista" },
          ]}
        />
        {otrosCat === "resto" && catsEnOtros.length > 1 && (
          <Select
            value={catFiltroOtros}
            onChange={(e) => setCatFiltroOtros(e.target.value)}
            className={cn("w-full md:w-52", filterPill)}
            aria-label="Filtrar por categoría"
          >
            <option value="">Todas las categorías</option>
            {catsEnOtros.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </Select>
        )}
        <Select
          value={otroFiltro}
          onChange={(e) =>
            setOtroFiltro(e.target.value as "todos" | "serializado")
          }
          className={cn("w-full md:w-52", filterPill)}
          aria-label="Filtrar por tipo"
        >
          <option value="todos">Todos los productos</option>
          <option value="serializado">Serializados</option>
        </Select>
        {(estadoOtros || otrosVista.some((o) => o.serializado)) && (
          <Select
            value={otroEstado}
            onChange={(e) => setOtroEstado(e.target.value as "todos" | OtroUnidadEstado)}
            className={cn("w-full md:w-52", filterPill)}
            aria-label="Filtrar por estado"
          >
            <option value="todos">Todos los estados</option>
            {[...ESTADOS_UNIDAD_OTRO, "vendido" as const].map((s) => (
              <option key={s} value={s}>
                {celularStatus[s].label}
              </option>
            ))}
          </Select>
        )}
      </>
    );

  const filtrosActivos =
    (tab === "celulares"
      ? celularFiltro !== "todos"
      : tab === "notebooks"
        ? notebookFiltro !== "todos"
        : tab === "repuestos"
          ? repuestoFiltro !== "todos"
          : otroFiltro !== "todos" || !!catFiltroOtros || !!estadoOtros)
      ? 1
      : 0;
  const filtrosActivosTotal =
    filtrosActivos +
    ((tab === "celulares" || tab === "notebooks") && condicionFiltro !== "todas" ? 1 : 0);

  return (
    <>
      <SeccionTabla
        id="inventario"
        graficos={
          tab === "celulares" ? (
            <>
              <GraficoDona
                title="Estado de los celulares"
                sub="unidades por estado"
                data={estadoSlices}
                vacio="Sin celulares cargados."
              />
              <GraficoRanking
                title="Antigüedad del stock"
                sub="celulares sin vender, por días desde el ingreso"
                rows={agingRows}
                vacio="Sin registros de ingreso para medir la antigüedad."
              />
            </>
          ) : tab === "notebooks" ? (
            <>
              <GraficoDona
                title="Estado de las notebooks"
                sub="unidades por estado"
                data={notebookSlices}
                vacio="Sin notebooks cargadas."
              />
              <GraficoRanking
                title="Valor por estado"
                sub="a costo"
                rows={notebookValorPorEstado}
                fmt={fmtUsd}
                vacio="Sin notebooks cargadas."
              />
            </>
          ) : tab === "repuestos" ? (
            <>
              <GraficoRanking
                title="Stock vs mínimo"
                sub="unidades en stock · el mínimo va en cada fila"
                rows={stockMinRows}
                vacio="Sin repuestos con stock mínimo definido."
              />
              <GraficoRanking
                title="Valor por proveedor"
                sub="a costo"
                rows={proveedorRows}
                fmt={fmtUsd}
                vacio="Sin repuestos cargados."
              />
            </>
          ) : (
            <>
              <GraficoDona
                title="Unidades por categoría"
                sub="unidades en stock"
                data={categoriaUnidades}
                vacio="Sin productos cargados."
              />
              <GraficoRanking
                title="Valor por categoría"
                sub="a costo"
                rows={categoriaValor}
                fmt={fmtUsd}
                vacio="Sin productos cargados."
              />
            </>
          )
        }
        tarjetas={
          tab === "celulares" ? (
            <TarjetasStock r={stockCel} puedeVerCosto={puedeVerCosto} />
          ) : tab === "notebooks" ? (
            <TarjetasStock r={stockNb} puedeVerCosto={puedeVerCosto} />
          ) : tab === "repuestos" ? (
            <>
              <StatCard
                align="left"
                label="Unidades"
                value={rep.unidades}
                hint={`${rep.total} repuestos`}
              />
              {puedeVerCosto ? (
                <StatCard
                  align="left"
                  label="Costo"
                  value={fmtUsd(rep.valor)}
                  hint="sin precio de venta"
                />
              ) : (
                <StatCard
                  align="left"
                  label="Repuestos"
                  value={rep.total}
                  hint="distintos"
                />
              )}
              <StatCard
                align="left"
                label="Bajo mínimo"
                value={rep.bajoMinimo}
                hint="≤ punto de reposición"
              />
              <StatCard
                align="left"
                label="Sin stock"
                value={rep.sinStock}
                hint="reponer ya"
              />
            </>
          ) : (
            <TarjetasStock r={stockOt} puedeVerCosto={puedeVerCosto} />
          )
        }
        filtros={
          <BarraFiltros
            contadorFiltros={filtrosActivosTotal + (q ? 1 : 0)}
            tabs={
              <Tabs
                value={tabVista}
                onChange={cambiarTabVista}
                className="w-full md:w-auto"
                options={tabOptions}
                // Engranaje «Editar categoría» dentro del tab activo (solo
                // admin). Celulares, Notebooks y las categorías de Otros
                // reservan su lugar; «Otros» lo muestra con una categoría
                // filtrada.
                reservaAccion={
                  esAdmin
                    ? (v) => v === "celulares" || v === "notebooks" || v === "otros" || v.startsWith("cat-")
                    : undefined
                }
                accionActiva={
                  esAdmin && categoriaDeTab
                    ? {
                        label: `Editar categoría ${categoriaDeTab.nombre}`,
                        icon: Settings2,
                        onClick: () => setCategoriaEditando(categoriaDeTab),
                      }
                    : null
                }
              />
            }
            busqueda={busqueda}
            filtros={filtrosTab}
            accion={accion}
          />
        }
      >
        {otrasConResultados.length > 0 && (
          <div
            role="status"
            className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl border border-accent/20 bg-accent-soft px-4 py-2.5 text-[13px] text-neutral-700"
          >
            <span>
              No hay resultados en <span className="font-semibold">{etiquetaTabActiva}</span>
              {" · "}hay
            </span>
            {otrasConResultados.map((o, i) => (
              <span key={o.value}>
                <button
                  type="button"
                  onClick={() => cambiarTabVista(o.value)}
                  className="font-semibold text-accent underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                >
                  <span className="tabular-nums">{o.count}</span> en {o.label}
                </button>
                {i < otrasConResultados.length - 1 ? "," : ""}
              </span>
            ))}
          </div>
        )}
        {/* ── Celulares ───────────────────────────── */}
        {tab === "celulares" &&
          (() => {
            if (vistaCelulares === "agrupado") {
              const desactivadas = variantes.filter(
                (v) => !v.activa && v.categoria === "celular",
              ).length;
              return (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setVerVariantesDesactivadas((v) => !v)}
                    >
                      {verVariantesDesactivadas
                        ? "Ver activas"
                        : `Ver desactivadas (${desactivadas})`}
                    </Button>
                  </div>
                  <VariantesTabla
                    variantes={variantes}
                    celulares={celulares}
                    unidadesFiltradas={celularesFiltrados}
                    hayFiltro={needle !== "" || celularFiltro !== "todos" || condicionFiltro !== "todas"}
                    verDesactivadas={verVariantesDesactivadas}
                    esAdmin={esAdmin}
                    puedeVerCosto={puedeVerCosto}
                    hoy={hoy}
                    onAbrirUnidad={(id) => setOpenCelularId(id)}
                    onAgregarUnidad={(v) => {
                      router.push(`/compras?accion=nueva-compra&variante=${v.id}`);
                    }}
                    {...accionesVariante}
                  />
                </div>
              );
            }
            return (
              <>
                {celularesFiltrados.some((e) => seleccion.has(e.id)) && (
                  <CopiarSeleccion
                    textos={() =>
                      celularesFiltrados
                        .filter((e) => seleccion.has(e.id))
                        .map(copyCelular)
                    }
                    onLimpiar={() => setSeleccion(new Set())}
                  />
                )}
                <div className="space-y-2 md:hidden">
                  {celularesFiltrados.map((e) => (
                    <Card
                      key={e.id}
                      onClick={() => setOpenCelularId(e.id)}
                      className="cursor-pointer overflow-hidden p-0"
                    >
                      <div className="flex items-center gap-2.5 bg-table-header px-4 py-2 text-white">
                        <CheckSeleccion
                          tono="oscuro"
                          label={`Seleccionar ${e.modelo}`}
                          checked={seleccion.has(e.id)}
                          onChange={() => toggleSel(e.id)}
                        />
                        <p className="truncate text-sm font-semibold">
                          {e.modelo} {e.almacenamiento}
                        </p>
                      </div>
                      <div className="flex items-stretch gap-3 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs text-neutral-500">
                            {e.color} ·{" "}
                            <span className="font-mono">{e.imei || "Sin IMEI"}</span>
                          </p>
                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                            <span>Batería {e.bateria}%</span>
                            {puedeVerCosto && (
                              <span>Costo {fmtUsd(e.costoUsd)}</span>
                            )}
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  dotClass[celularStatus[e.estado].tone],
                                )}
                              />
                              {celularStatus[e.estado].label}
                            </span>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-neutral-100 pl-3">
                          <p className="text-base font-semibold tabular-nums">
                            {fmtUsd(e.precioUsd)}
                          </p>
                          {vendible(e.estado) && (
                            <BotonCarrito tipo="celular" id={e.id} nombre={[e.modelo, e.almacenamiento, e.color].filter(Boolean).join(" ")} precioUsd={e.precioUsd} />
                          )}
                          <CopiarTexto texto={copyCelular(e)} />
                        </div>
                      </div>
                    </Card>
                  ))}
                  {celularesFiltrados.length === 0 && (
                    <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
                      Sin celulares para esta búsqueda.
                    </p>
                  )}
                </div>
                <Card className="hidden overflow-hidden md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                        <th className="w-px py-3 pl-4 pr-0 text-center">
                          <CheckSeleccion
                            label="Seleccionar todos los celulares"
                            tono="oscuro"
                            parcial={celularesFiltrados.some((e) =>
                              seleccion.has(e.id),
                            )}
                            checked={
                              celularesFiltrados.length > 0 &&
                              celularesFiltrados.every((e) =>
                                seleccion.has(e.id),
                              )
                            }
                            onChange={() =>
                              toggleTodos(celularesFiltrados.map((e) => e.id))
                            }
                          />
                        </th>
                        <th
                          className={cn("px-3 py-3", thDivider)}
                          style={{ textAlign: "left" }}
                        >
                          Celular
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Color
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Almacenamiento
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          IMEI/Serial
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Batería
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Condición
                        </th>
                        {puedeVerCosto && (
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Costo
                          </th>
                        )}
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Venta
                        </th>
                        {puedeVerCosto && (
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Margen
                          </th>
                        )}
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Estado
                        </th>
                        <th
                          className={cn("whitespace-nowrap px-3 py-3 text-center", thDivider)}
                          title="Días desde que entró al stock"
                        >
                          Días
                        </th>
                        <th className="w-px px-3 py-3 text-center">
                          <span className="sr-only">
                            Copiar texto para publicar
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {celularesFiltrados.map((e) => (
                        <tr
                          key={e.id}
                          onClick={() => setOpenCelularId(e.id)}
                          className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
                        >
                          <td
                            className="w-px py-2 pl-4 pr-0"
                            onClick={(ev) => ev.stopPropagation()}
                          >
                            <CheckSeleccion
                              label={`Seleccionar ${e.modelo}`}
                              checked={seleccion.has(e.id)}
                              onChange={() => toggleSel(e.id)}
                            />
                          </td>
                          <td
                            className="max-w-[200px] truncate px-5 py-2 font-medium"
                            style={{ textAlign: "left" }}
                            title={e.modelo}
                          >
                            {e.modelo}
                          </td>
                          <td className="max-w-[110px] truncate px-3 py-2 text-center text-neutral-500">
                            {e.color}
                          </td>
                          <td className="px-3 py-2 text-center tabular-nums">
                            {e.almacenamiento}
                          </td>
                          <td className="px-3 py-2 text-center font-mono text-xs text-neutral-500">
                            {e.imei || "—"}
                          </td>
                          <td className="px-3 py-2 text-center tabular-nums">
                            {e.bateria}%
                          </td>
                          <td className="px-3 py-2 text-center text-neutral-500">
                            {e.condicion}
                          </td>
                          {puedeVerCosto && (
                            <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-neutral-500">
                              {fmtUsd(e.costoUsd)}
                            </td>
                          )}
                          <td className="whitespace-nowrap px-3 py-2 text-center font-semibold tabular-nums">
                            {fmtUsd(e.precioUsd)}
                          </td>
                          {puedeVerCosto && (
                            <td className="px-3 py-2 text-center tabular-nums text-emerald-700">
                              {(
                                ((e.precioUsd - e.costoUsd) / e.precioUsd) *
                                100
                              ).toFixed(0)}
                              %
                            </td>
                          )}
                          <td className="px-3 py-2 text-center">
                            <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                              <span
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  dotClass[celularStatus[e.estado].tone],
                                )}
                              />
                              {celularStatus[e.estado].label}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-neutral-600">
                            {diasEnStock(e, hoy) ?? "—"}
                          </td>
                          <td className="w-px whitespace-nowrap px-3 py-2 text-center">
                            <div className="inline-flex items-center gap-1">
                              {vendible(e.estado) && (
                                <BotonCarrito tipo="celular" id={e.id} nombre={[e.modelo, e.almacenamiento, e.color].filter(Boolean).join(" ")} precioUsd={e.precioUsd} />
                              )}
                              <CopiarTexto texto={copyCelular(e)} />
                            </div>
                          </td>
                        </tr>
                      ))}
                      {celularesFiltrados.length === 0 && (
                        <tr>
                          <td
                            colSpan={puedeVerCosto ? 13 : 11}
                            className="px-5 py-10 text-center text-sm text-neutral-500"
                          >
                            Sin celulares para esta búsqueda.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Card>
              </>
            );
          })()}

        {/* ── Notebooks ─────────────────────────── */}
        {tab === "notebooks" && vistaNotebooks === "agrupado" && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVerVariantesDesactivadas((v) => !v)}
              >
                {verVariantesDesactivadas
                  ? "Ver activas"
                  : `Ver desactivadas (${
                      variantes.filter((v) => !v.activa && v.categoria === "notebook").length
                    })`}
              </Button>
            </div>
            <VariantesTabla
              categoria="notebook"
              variantes={variantes}
              notebooks={notebooks}
              unidadesFiltradas={notebooksFiltrados}
              hayFiltro={needle !== "" || notebookFiltro !== "todos" || condicionFiltro !== "todas"}
              verDesactivadas={verVariantesDesactivadas}
              esAdmin={esAdmin}
              puedeVerCosto={puedeVerCosto}
              hoy={hoy}
              onAbrirUnidad={(id) => setOpenNotebookId(id)}
              onAgregarUnidad={(v) => {
                router.push(`/compras?accion=nueva-compra&variante=${v.id}`);
              }}
              {...accionesVariante}
            />
          </div>
        )}
        {tab === "notebooks" && vistaNotebooks === "unidades" && (
          <>
            {notebooksFiltrados.some((n) => seleccion.has(n.id)) && (
              <CopiarSeleccion
                textos={() =>
                  notebooksFiltrados
                    .filter((n) => seleccion.has(n.id))
                    .map(copyNotebook)
                }
                onLimpiar={() => setSeleccion(new Set())}
              />
            )}
            <div className="space-y-2 md:hidden">
              {notebooksFiltrados.map((n) => (
                <Card
                  key={n.id}
                  onClick={() => setOpenNotebookId(n.id)}
                  className="cursor-pointer overflow-hidden p-0"
                >
                  <div className="flex items-center gap-2.5 bg-table-header px-4 py-2 text-white">
                    <CheckSeleccion
                      tono="oscuro"
                      label={`Seleccionar ${n.modelo}`}
                      checked={seleccion.has(n.id)}
                      onChange={() => toggleSel(n.id)}
                    />
                    <p className="truncate text-sm font-semibold">{n.modelo}</p>
                  </div>
                  <div className="flex items-stretch gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-neutral-500">
                        {[n.cpu, n.memoria, n.almacenamiento]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <p className="truncate font-mono text-xs text-neutral-500">
                        {n.numeroSerie || "Sin número de serie"}
                      </p>
                      <p className="truncate text-xs text-neutral-500">
                        {condicionLabel(n)}
                        {n.condicion === "usado" && n.bateria !== null
                          ? ` · Batería ${n.bateria}%`
                          : ""}
                        {n.condicion === "usado" && n.ciclosBateria != null
                          ? ` · ${n.ciclosBateria} ciclos`
                          : ""}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                        {puedeVerCosto && (
                          <span>Costo {fmtUsd(n.costoUsd)}</span>
                        )}
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              dotClass[celularStatus[n.estado].tone],
                            )}
                          />
                          {celularStatus[n.estado].label}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-neutral-100 pl-3">
                      <p className="text-base font-semibold tabular-nums">
                        {fmtUsd(n.precioUsd)}
                      </p>
                      {vendible(n.estado) && (
                        <BotonCarrito tipo="notebook" id={n.id} nombre={[n.modelo, n.cpu, n.memoria].filter(Boolean).join(" ")} precioUsd={n.precioUsd} />
                      )}
                      <CopiarTexto texto={copyNotebook(n)} />
                    </div>
                  </div>
                </Card>
              ))}
              {notebooksFiltrados.length === 0 && (
                <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
                  Sin notebooks para esta búsqueda.
                </p>
              )}
            </div>
            <Card className="hidden overflow-hidden md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-neutral-100 text-xs">
                    <th className="w-px py-3 pl-4 pr-0 text-center">
                      <CheckSeleccion
                        label="Seleccionar todas las notebooks"
                        tono="oscuro"
                        parcial={notebooksFiltrados.some((n) =>
                          seleccion.has(n.id),
                        )}
                        checked={
                          notebooksFiltrados.length > 0 &&
                          notebooksFiltrados.every((n) => seleccion.has(n.id))
                        }
                        onChange={() =>
                          toggleTodos(notebooksFiltrados.map((n) => n.id))
                        }
                      />
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Modelo
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      N.º de serie
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      CPU
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Memoria
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Almacenamiento
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Placa de video
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Pantalla
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Condición
                    </th>
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Estado
                    </th>
                    {puedeVerCosto && (
                      <th className={cn("px-3 py-3 text-center", thDivider)}>
                        Costo
                      </th>
                    )}
                    <th className={cn("px-3 py-3 text-center", thDivider)}>
                      Precio
                    </th>
                    <th className="w-px px-3 py-3 text-center">
                      <span className="sr-only">
                        Copiar texto para publicar
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {notebooksFiltrados.map((n) => (
                    <tr
                      key={n.id}
                      onClick={() => setOpenNotebookId(n.id)}
                      className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
                    >
                      <td
                        className="w-px py-2 pl-4 pr-0"
                        onClick={(ev) => ev.stopPropagation()}
                      >
                        <CheckSeleccion
                          label={`Seleccionar ${n.modelo}`}
                          checked={seleccion.has(n.id)}
                          onChange={() => toggleSel(n.id)}
                        />
                      </td>
                      <td className="max-w-[220px] truncate px-5 py-2 font-medium">
                        {n.modelo}
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-xs text-neutral-500">
                        {n.numeroSerie || "—"}
                      </td>
                      <td className="px-3 py-2 text-center text-neutral-500">
                        {n.cpu || "—"}
                      </td>
                      <td className="px-3 py-2 text-center text-neutral-500">
                        {n.memoria || "—"}
                      </td>
                      <td className="px-3 py-2 text-center text-neutral-500">
                        {n.almacenamiento || "—"}
                      </td>
                      <td className="px-3 py-2 text-center text-neutral-500">
                        {n.gpu || "—"}
                      </td>
                      <td className="px-3 py-2 text-center text-neutral-500">
                        {n.pantalla || "—"}
                        {n.resolucion && (
                          <p className="text-xs tabular-nums text-neutral-500">{n.resolucion}</p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <p className="text-neutral-700">{condicionLabel(n)}</p>
                        {n.condicion === "usado" && n.bateria !== null && (
                          <p className="text-xs tabular-nums text-neutral-500">
                            Batería {n.bateria}%
                          </p>
                        )}
                        {n.condicion === "usado" && n.ciclosBateria != null && (
                          <p className="text-xs tabular-nums text-neutral-500">
                            {n.ciclosBateria} ciclos
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              dotClass[celularStatus[n.estado].tone],
                            )}
                          />
                          {celularStatus[n.estado].label}
                        </span>
                      </td>
                      {puedeVerCosto && (
                        <td className="whitespace-nowrap px-3 py-2 text-center tabular-nums text-neutral-500">
                          {fmtUsd(n.costoUsd)}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-3 py-2 text-center font-semibold tabular-nums">
                        {fmtUsd(n.precioUsd)}
                      </td>
                      <td className="w-px whitespace-nowrap px-3 py-2 text-center">
                        <div className="inline-flex items-center gap-1">
                          {vendible(n.estado) && (
                            <BotonCarrito tipo="notebook" id={n.id} nombre={[n.modelo, n.cpu, n.memoria].filter(Boolean).join(" ")} precioUsd={n.precioUsd} />
                          )}
                          <CopiarTexto texto={copyNotebook(n)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {notebooksFiltrados.length === 0 && (
                    <tr>
                      <td
                        colSpan={puedeVerCosto ? 13 : 12}
                        className="px-5 py-10 text-center text-sm text-neutral-500"
                      >
                        Sin notebooks para esta búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card>
          </>
        )}

        {/* ── Repuestos ─────────────────────────── */}
        {tab === "repuestos" && vistaRepuestos === "agrupado" && (
          <RepuestosAgrupados
            repuestos={repuestosFiltrados}
            hayFiltro={needle !== "" || repuestoFiltro !== "todos"}
            puedeVerCosto={puedeVerCosto}
            onAbrir={setOpenRepuestoId}
            onIngreso={(r) => reponer(r.id)}
          />
        )}
        {tab === "repuestos" && vistaRepuestos === "lista" &&
          (() => {
            const reponerList = repuestos
              .filter((r) => r.stock <= r.stockMin)
              .sort((a, b) => a.stock / a.stockMin - b.stock / b.stockMin);

            return (
              <>
                <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
                  <div className="space-y-2 md:hidden">
                    {repuestosFiltrados.map((r) => {
                      const est = repuestoEstado(r.stock, r.stockMin);
                      const frac = Math.max(
                        0,
                        Math.min(1, r.stock / (r.stockMin * 2)),
                      );
                      const barColor =
                        r.stock <= 0
                          ? "bg-red-500"
                          : r.stock <= r.stockMin
                            ? "bg-amber-500"
                            : "bg-emerald-500";
                      return (
                        <Card
                          key={r.id}
                          onClick={() => setOpenRepuestoId(r.id)}
                          className="cursor-pointer overflow-hidden p-0"
                        >
                          <div className="bg-table-header px-4 py-2 text-white">
                            <p className="truncate text-sm font-semibold">
                              {r.nombre}
                            </p>
                          </div>
                          <div
                            className={cn(
                              "p-3",
                              r.stock <= 0 && "bg-red-50/50",
                              r.stock > 0 &&
                                r.stock <= r.stockMin &&
                                "bg-amber-50/40",
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="truncate text-xs text-neutral-500">
                                {r.sku} · {r.modelo}
                              </p>
                              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                                <span
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full",
                                    dotClass[est.tone],
                                  )}
                                />
                                {est.label}
                              </span>
                            </div>

                            <div className="mt-2.5 flex items-center gap-2 border-t border-neutral-100 pt-2.5">
                              <div className="min-w-0 flex-1">
                                <p className="text-xs tabular-nums text-neutral-500">
                                  <span className="font-semibold text-neutral-900">
                                    {r.stock}
                                  </span>{" "}
                                  / mín {r.stockMin}
                                  {puedeVerCosto && ` · ${fmtUsd(r.costoUsd)}`}
                                </p>
                                <div
                                  className="mt-1 h-1.5 overflow-hidden rounded-full"
                                  style={{ background: GHOST_STRIPES }}
                                >
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      barColor,
                                    )}
                                    style={{ width: `${frac * 100}%` }}
                                  />
                                </div>
                              </div>
                              <Button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  reponer(r.id);
                                }}
                                variant="tonal"
                                size="sm"
                              >
                                Reponer
                              </Button>
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                    {repuestosFiltrados.length === 0 && (
                      <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
                        Sin repuestos para esta búsqueda.
                      </p>
                    )}
                  </div>
                  <Card className="hidden overflow-hidden md:block">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Repuesto
                          </th>
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Modelo
                          </th>
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Stock
                          </th>
                          {puedeVerCosto && (
                            <th
                              className={cn("px-3 py-3 text-center", thDivider)}
                            >
                              Costo
                            </th>
                          )}
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Estado
                          </th>
                          <th className="px-3 py-3 text-center">Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {repuestosFiltrados.map((r) => {
                          const est = repuestoEstado(r.stock, r.stockMin);
                          const frac = Math.max(
                            0,
                            Math.min(1, r.stock / (r.stockMin * 2)),
                          );
                          const barColor =
                            r.stock <= 0
                              ? "bg-red-500"
                              : r.stock <= r.stockMin
                                ? "bg-amber-500"
                                : "bg-emerald-500";
                          return (
                            <tr
                              key={r.id}
                              onClick={() => setOpenRepuestoId(r.id)}
                              className={cn(
                                "cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50",
                                r.stock <= 0 && "bg-red-50/50",
                                r.stock > 0 &&
                                  r.stock <= r.stockMin &&
                                  "bg-amber-50/40",
                              )}
                            >
                              <td className="max-w-[160px] truncate px-3 py-2 text-center">
                                <span className="font-medium">{r.nombre}</span>
                                <span className="block truncate text-xs text-neutral-500">
                                  {r.sku}
                                </span>
                              </td>
                              <td className="max-w-[120px] truncate px-3 py-2 text-center text-neutral-500">
                                {r.modelo}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <div className="mx-auto w-24">
                                  <p className="tabular-nums">
                                    <span className="font-semibold">
                                      {r.stock}
                                    </span>
                                    <span className="text-xs text-neutral-500">
                                      {" "}
                                      / mín {r.stockMin}
                                    </span>
                                  </p>
                                  <div
                                    className="mt-1 h-1.5 overflow-hidden rounded-full"
                                    style={{ background: GHOST_STRIPES }}
                                  >
                                    <div
                                      className={cn(
                                        "h-full rounded-full",
                                        barColor,
                                      )}
                                      style={{ width: `${frac * 100}%` }}
                                    />
                                  </div>
                                </div>
                              </td>
                              {puedeVerCosto && (
                                <td className="px-3 py-2 text-center tabular-nums text-neutral-500">
                                  {fmtUsd(r.costoUsd)}
                                </td>
                              )}
                              <td className="px-3 py-2 text-center">
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                                  <span
                                    className={cn(
                                      "h-1.5 w-1.5 rounded-full",
                                      dotClass[est.tone],
                                    )}
                                  />
                                  {est.label}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-center">
                                <Button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    reponer(r.id);
                                  }}
                                  variant="tonal"
                                  size="sm"
                                >
                                  Reponer
                                </Button>
                              </td>
                            </tr>
                          );
                        })}
                        {repuestosFiltrados.length === 0 && (
                          <tr>
                            <td
                              colSpan={puedeVerCosto ? 6 : 5}
                              className="px-5 py-10 text-center text-sm text-neutral-500"
                            >
                              Sin repuestos para esta búsqueda.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </Card>

                  <Card className="p-5">
                    <div className="flex items-baseline justify-between border-b border-neutral-100 pb-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        Reponer pronto
                      </p>
                      <span className="text-xs text-neutral-500">
                        {reponerList.length} bajo el mínimo
                      </span>
                    </div>
                    {reponerList.length === 0 ? (
                      <p className="mt-4 text-sm text-neutral-500">
                        Todo por encima del mínimo.
                      </p>
                    ) : (
                      <ul className="mt-3 space-y-3">
                        {reponerList.map((r) => {
                          const pct = Math.round((r.stock / r.stockMin) * 100);
                          return (
                            <li
                              key={r.id}
                              className="border-b border-neutral-100 pb-3 last:border-b-0 last:pb-0"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-medium">
                                  {r.nombre}
                                </span>
                                <Button
                                  onClick={() => reponer(r.id)}
                                  variant="primary"
                                >
                                  Reponer
                                </Button>
                              </div>
                              <p className="text-[11px] text-neutral-500">
                                {r.sku} · {r.proveedor}
                              </p>
                              <div className="mt-1.5 flex items-center gap-2">
                                <span className="text-xs font-semibold tabular-nums">
                                  {r.stock} / {r.stockMin}
                                </span>
                                <div
                                  className="h-1.5 flex-1 overflow-hidden rounded-full"
                                  style={{ background: GHOST_STRIPES }}
                                >
                                  <div
                                    className={cn(
                                      "h-full rounded-full",
                                      r.stock <= 0
                                        ? "bg-red-500"
                                        : "bg-amber-500",
                                    )}
                                    style={{ width: `${Math.min(100, pct)}%` }}
                                  />
                                </div>
                                <span className="text-[11px] text-neutral-500">
                                  {pct}%
                                </span>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </Card>
                </div>
              </>
            );
          })()}

        {/* ── Otros ─────────────────────────────── */}
        {tab === "otros" && vistaOtros === "agrupado" && (
          <OtrosAgrupados
            otros={otrosFiltrados}
            categorias={categorias}
            agrupar={otrosCat === "resto"}
            hayFiltro={
              needle !== "" || otroFiltro !== "todos" || !!catFiltroOtros || !!estadoOtros
            }
            estado={estadoOtros}
            puedeVerCosto={puedeVerCosto}
            onAbrir={setOpenOtroId}
            onIngreso={(o) =>
              router.push(
                `/compras?accion=nueva-compra&categoria=${encodeURIComponent(o.categoriaId)}`,
              )
            }
          />
        )}
        {tab === "otros" && vistaOtros === "lista" &&
          (() => {
            return (
              <>
                <div className="space-y-2 md:hidden">
                  {otrosFiltrados.map((o) => {
                    const cantidad = otroCantidad(o);
                    const expanded = expandedOtros.has(o.id) || serialesBuscados.has(o.id) || !!estadoOtros;
                    return (
                      <Card
                        key={o.id}
                        onClick={() => setOpenOtroId(o.id)}
                        className="cursor-pointer overflow-hidden p-0"
                      >
                        <div className="flex items-center justify-between gap-2 bg-table-header px-4 py-2 text-white">
                          <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                            {o.nombre}
                          </p>
                          {o.serializado && (
                            <IconButton
                              aria-label="Expandir"
                              icon={ChevronDown}
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleExpandOtro(o.id);
                              }}
                            />
                          )}
                        </div>

                        <div className="p-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="min-w-0 flex-1 truncate text-xs text-neutral-500">
                              {o.descripcion ?? "—"}
                            </p>
                            {serieEnOtros && o.serializado && <SeriesOtro o={o} busqueda={q} />}
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: chartColor(indiceColorCategoria(categorias, o.categoriaId)) }}
                              />
                              {nombreCategoria(categorias, o.categoriaId)}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                            {puedeVerCosto && (
                              <span>
                                Costo {fmtUsd(otroCostoPromedio(o))}
                                {o.serializado && (
                                  <span className="ml-1 text-[10px]">
                                    prom.
                                  </span>
                                )}
                              </span>
                            )}
                            <span className="font-semibold text-neutral-900">
                              {precioOtroLabel(o)}
                            </span>
                            {o.serializado ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-neutral-700">
                                {cantidad}
                                <Tag className="h-3 w-3 text-neutral-400" />
                              </span>
                            ) : (
                              <span className="font-semibold text-neutral-900">
                                {cantidad}
                              </span>
                            )}
                          </div>

                          {o.serializado && expanded && (
                            <div
                              className="animate-fade-in mt-2.5 overflow-hidden rounded-lg border border-neutral-200 font-mono"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div
                                className={cn(
                                  "grid gap-2 border-b border-neutral-200 bg-neutral-100 px-3 py-1.5 text-start text-[10px] font-semibold uppercase tracking-wider text-neutral-500",
                                  puedeVerCosto
                                    ? "grid-cols-[1fr_1fr_104px_84px]"
                                    : "grid-cols-[1fr_1fr_104px]",
                                )}
                              >
                                <span>Serial</span>
                                <span>Color</span>
                                <span>Estado</span>
                                {puedeVerCosto && (
                                  <span className="text-end">Costo</span>
                                )}
                              </div>
                              {unidadesVisibles(o).map((u, i) => (
                                <div
                                  key={`${u.serial}-${i}`}
                                  className={cn(
                                    "grid items-center gap-2 border-t border-neutral-100 px-3 py-1.5 text-[12px] first:border-t-0",
                                    serialesBuscados.has(o.id) ? "bg-accent-soft" : "bg-white",
                                    puedeVerCosto
                                      ? "grid-cols-[1fr_1fr_104px_84px]"
                                      : "grid-cols-[1fr_1fr_104px]",
                                  )}
                                >
                                  <span className="truncate text-neutral-700">
                                    {u.serial}
                                  </span>
                                  <span className="truncate text-neutral-500">
                                    {u.color ?? "—"}
                                  </span>
                                  <span className="font-sans">
                                    <ChipEstado estado={estadoUnidad(u)} />
                                  </span>
                                  {puedeVerCosto && (
                                    <span className="text-end tabular-nums text-neutral-500">
                                      {fmtUsd(u.costoUsd)}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                  {otrosFiltrados.length === 0 && (
                    <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
                      Sin productos para esta búsqueda.
                    </p>
                  )}
                </div>
                <Card className="hidden overflow-hidden md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Producto
                        </th>
                        {serieEnOtros && (
                          <th className={cn("px-3 py-3 text-center", thDivider)}>
                            N.º de serie
                          </th>
                        )}
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Descripción
                        </th>
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Categoría
                        </th>
                        {puedeVerCosto && (
                          <th
                            className={cn("px-3 py-3 text-center", thDivider)}
                          >
                            Costo
                          </th>
                        )}
                        <th className={cn("px-3 py-3 text-center", thDivider)}>
                          Precio
                        </th>
                        <th className="px-3 py-3 text-center">Cantidad</th>
                      </tr>
                    </thead>
                    <tbody>
                      {otrosFiltrados.map((o) => {
                        const cantidad = otroCantidad(o);
                        const expanded = expandedOtros.has(o.id) || serialesBuscados.has(o.id) || !!estadoOtros;
                        return (
                          <Fragment key={o.id}>
                            <tr
                              onClick={() => setOpenOtroId(o.id)}
                              className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
                            >
                              <td className="max-w-[180px] truncate px-5 py-2 font-medium">
                                <span className="inline-flex items-center gap-1">
                                  <span className="flex w-3.5 shrink-0 justify-center">
                                    {o.serializado && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          toggleExpandOtro(o.id);
                                        }}
                                        className="text-neutral-400 hover:text-accent"
                                      >
                                        <ChevronDown
                                          className={cn(
                                            "h-3.5 w-3.5 transition-transform",
                                            expanded && "rotate-180",
                                          )}
                                        />
                                      </button>
                                    )}
                                  </span>
                                  <span className="truncate">{o.nombre}</span>
                                </span>
                              </td>
                              {serieEnOtros && (
                                <td className="px-3 py-2 text-center">
                                  <SeriesOtro o={o} busqueda={q} />
                                </td>
                              )}
                              <td className="max-w-[220px] truncate px-5 py-2 text-neutral-500">
                                {o.descripcion ?? "—"}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                                  <span
                                    className="h-1.5 w-1.5 rounded-full"
                                    style={{ background: chartColor(indiceColorCategoria(categorias, o.categoriaId)) }}
                                  />
                                  {nombreCategoria(categorias, o.categoriaId)}
                                </span>
                              </td>
                              {puedeVerCosto && (
                                <td className="px-3 py-2 text-center tabular-nums text-neutral-500">
                                  {fmtUsd(otroCostoPromedio(o))}
                                  {o.serializado && (
                                    <span className="ml-1 text-[10px] text-neutral-500">
                                      prom.
                                    </span>
                                  )}
                                </td>
                              )}
                              <td className="whitespace-nowrap px-3 py-2 text-center font-semibold tabular-nums">
                                {precioOtroLabel(o)}
                              </td>
                              <td className="whitespace-nowrap px-3 py-2 text-center font-semibold tabular-nums">
                                {o.serializado ? (
                                  <span className="inline-flex items-center gap-1 text-neutral-700">
                                    {cantidad}
                                    <Tag className="h-3 w-3 text-neutral-400" />
                                  </span>
                                ) : (
                                  cantidad
                                )}
                              </td>
                            </tr>
                            {o.serializado && expanded && (
                              <tr className="bg-neutral-50">
                                <td
                                  colSpan={columnasOtros}
                                  className="px-3 py-3"
                                >
                                  <div className="animate-fade-in overflow-hidden rounded-lg border border-neutral-200 font-mono">
                                    <div
                                      className={cn(
                                        "grid gap-2 border-b border-neutral-200 bg-neutral-100 px-3 py-1.5 text-start text-[10px] font-semibold uppercase tracking-wider text-neutral-500",
                                        puedeVerCosto
                                          ? "grid-cols-[1fr_1fr_104px_84px]"
                                          : "grid-cols-[1fr_1fr_104px]",
                                      )}
                                    >
                                      <span>Serial</span>
                                      <span>Color</span>
                                      <span>Estado</span>
                                      {puedeVerCosto && (
                                        <span className="text-end">Costo</span>
                                      )}
                                    </div>
                                    {unidadesVisibles(o).map((u, i) => (
                                      <div
                                        key={`${u.serial}-${i}`}
                                        className={cn(
                                          "grid items-center gap-2 border-t border-neutral-100 px-3 py-1.5 text-[12px] first:border-t-0",
                                    serialesBuscados.has(o.id) ? "bg-accent-soft" : "bg-white",
                                          puedeVerCosto
                                            ? "grid-cols-[1fr_1fr_104px_84px]"
                                            : "grid-cols-[1fr_1fr_104px]",
                                        )}
                                      >
                                        <span className="truncate text-neutral-700">
                                          {u.serial}
                                        </span>
                                        <span className="truncate text-neutral-500">
                                          {u.color ?? "—"}
                                        </span>
                                        <span className="font-sans">
                                          <ChipEstado estado={estadoUnidad(u)} />
                                        </span>
                                        {puedeVerCosto && (
                                          <span className="text-end tabular-nums text-neutral-500">
                                            {fmtUsd(u.costoUsd)}
                                          </span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                      {otrosFiltrados.length === 0 && (
                        <tr>
                          <td
                            colSpan={columnasOtros}
                            className="px-5 py-10 text-center text-sm text-neutral-500"
                          >
                            Sin productos para esta búsqueda.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </Card>
              </>
            );
          })()}
      </SeccionTabla>

      {/* Editar la categoría de la pestaña (mismo dialog que Configuración) */}
      <CategoriaDialog
        key={categoriaEditando?.id ?? "categoria-inv-none"}
        categoria={categoriaEditando}
        categorias={categorias}
        onClose={() => setCategoriaEditando(null)}
        onGuardada={() => {
          setCategoriaEditando(null);
          router.refresh();
        }}
      />

      {/* Ver / editar celular */}
      <CelularFormDialog
        key={openCelularId ?? "celular-none"}
        celular={openCelular}
        hoy={hoy}
        variantes={variantes}
        unidades={celulares}
        open={!!openCelular}
        onClose={() => setOpenCelularId(null)}
        onVarianteCreada={(v) => setVariantes((p) => [...p, v])}
        puedeVerCosto={puedeVerCosto}
        onSubmit={async (data) => {
          const antes = celulares;
          const actualizado = await updateCelularAction(openCelular!.id, data);
          const despues = celulares.map((x) =>
            x.id === actualizado.id ? actualizado : x,
          );
          setCelulares(despues);
          avisarStockBajo([actualizado.varianteId], antes, despues);
          setOpenCelularId(null);
        }}
        onDelete={
          esAdmin
            ? () => {
                const id = openCelular!.id;
                const modelo = openCelular!.modelo;
                const varianteId = openCelular!.varianteId;
                const antes = celulares;
                const despues = celulares.filter((x) => x.id !== id);
                setCelulares(despues);
                setOpenCelularId(null);
                avisarStockBajo([varianteId], antes, despues);
                startDeleteTransition(async () => {
                  await deleteCelularAction(id);
                });
                publish({
                  type: "item_deleted",
                  actor: user.nombre,
                  entity: "Celular",
                  label: modelo,
                });
              }
            : undefined
        }
      />

      {/* Variantes: editar / renombrar grupo / unir / eliminar */}
      {varianteEditando && (
        <VarianteDialog
          key={`variante-${varianteEditando.id}`}
          open
          variante={varianteEditando}
          grupos={Array.from(
            new Set(
              variantes
                .filter((v) => v.categoria === varianteEditando.categoria)
                .map((v) => v.grupo),
            ),
          )}
          skus={variantes.map((v) => v.sku)}
          onClose={() => setVarianteEditando(null)}
          onSaved={(v) => {
            setVariantes((p) => p.map((x) => (x.id === v.id ? v : x)));
            setVarianteEditando(null);
            router.refresh();
          }}
        />
      )}

      {grupoRenombrando !== null && (
        <RenombrarGrupoDialog
          key={`grupo-${grupoRenombrando}`}
          open
          grupo={grupoRenombrando}
          categoria={tab === "notebooks" ? "notebook" : "celular"}
          onClose={() => setGrupoRenombrando(null)}
          onSaved={() => router.refresh()}
        />
      )}

      {varianteUniendo && (
        <UnirVariantesDialog
          key={`unir-${varianteUniendo.id}`}
          open
          origen={varianteUniendo}
          variantes={variantes}
          celulares={varianteUniendo.categoria === "notebook" ? notebooks : celulares}
          onClose={() => setVarianteUniendo(null)}
          onDone={() => router.refresh()}
        />
      )}

      {varianteEliminando && (
        <ConfirmDialog
          open
          onClose={() => {
            setVarianteEliminando(null);
            setErrorEliminarVariante(null);
          }}
          onConfirm={() => {
            const variante = varianteEliminando;
            startDeleteTransition(async () => {
              const res = await deleteVarianteAction(variante.id);
              if (!res.ok) {
                setErrorEliminarVariante(res.error ?? "No se pudo eliminar la variante.");
                return;
              }
              setVariantes((p) => p.filter((x) => x.id !== variante.id));
              setVarianteEliminando(null);
              setErrorEliminarVariante(null);
              router.refresh();
            });
          }}
          title={`¿Eliminar ${varianteEliminando.sku}?`}
          confirmLabel="Eliminar variante"
        >
          <>
            Se elimina la variante. Solo es posible si no tiene ningún equipo: si tiene, desactivala.
            {errorEliminarVariante && (
              <p className="text-xs text-red-600">{errorEliminarVariante}</p>
            )}
          </>
        </ConfirmDialog>
      )}

      {/* Ver / editar notebook */}
      <NotebookFormDialog
        key={openNotebookId ?? "notebook-none"}
        notebook={openNotebook}
        hoy={hoy}
        variantes={variantes}
        unidades={notebooks}
        onVarianteCreada={(v) => setVariantes((p) => [...p, v])}
        open={!!openNotebook}
        onClose={() => setOpenNotebookId(null)}
        puedeVerCosto={puedeVerCosto}
        onSubmit={async (data) => {
          const res = await updateNotebookAction(openNotebook!.id, data);
          if (!res.ok) throw new Error(res.error);
          const antes = notebooks;
          const despues = notebooks.map((x) => (x.id === res.notebook.id ? res.notebook : x));
          setNotebooks(despues);
          avisarStockBajo([res.notebook.varianteId], antes, despues);
          setOpenNotebookId(null);
        }}
        onDelete={
          esAdmin
            ? () => {
                const id = openNotebook!.id;
                const modelo = openNotebook!.modelo;
                const varianteId = openNotebook!.varianteId;
                const antes = notebooks;
                const despues = notebooks.filter((x) => x.id !== id);
                setNotebooks(despues);
                setOpenNotebookId(null);
                avisarStockBajo([varianteId], antes, despues);
                startDeleteTransition(async () => {
                  await deleteNotebookAction(id);
                });
                publish({
                  type: "item_deleted",
                  actor: user.nombre,
                  entity: "Notebook",
                  label: modelo,
                });
              }
            : undefined
        }
      />


      {/* Ver / editar repuesto */}
      <RepuestoFormDialog
        key={openRepuestoId ?? "repuesto-none"}
        repuesto={openRepuesto}
        open={!!openRepuesto}
        puedeVerCosto={puedeVerCosto}
        onClose={() => setOpenRepuestoId(null)}
        onSubmit={async (data) => {
          const actualizado = await updateRepuestoAction(
            openRepuesto!.id,
            data,
          );
          setRepuestos((p) =>
            p.map((x) => (x.id === actualizado.id ? actualizado : x)),
          );
          setOpenRepuestoId(null);
        }}
        onDelete={
          esAdmin
            ? () => {
                const id = openRepuesto!.id;
                const nombre = openRepuesto!.nombre;
                setRepuestos((p) => p.filter((x) => x.id !== id));
                setOpenRepuestoId(null);
                startDeleteTransition(async () => {
                  await deleteRepuestoAction(id);
                });
                publish({
                  type: "item_deleted",
                  actor: user.nombre,
                  entity: "Repuesto",
                  label: nombre,
                });
              }
            : undefined
        }
      />

      {/* Ver / editar producto de "Otros" */}
      <OtroFormDialog
        key={openOtroId ?? "otro-none"}
        item={openOtro}
        open={!!openOtro}
        onClose={() => setOpenOtroId(null)}
        puedeVerCosto={puedeVerCosto}
        onSubmit={async (o) => {
          const actualizado = await updateOtroAction(o.id, o);
          setOtros((p) =>
            p.map((x) => (x.id === actualizado.id ? actualizado : x)),
          );
          setOpenOtroId(null);
        }}
        onCambio={(o) => setOtros((p) => p.map((x) => (x.id === o.id ? o : x)))}
        onDelete={
          esAdmin
            ? () => {
                const id = openOtro!.id;
                const nombre = openOtro!.nombre;
                setOtros((p) => p.filter((x) => x.id !== id));
                setOpenOtroId(null);
                startDeleteTransition(async () => {
                  await deleteOtroAction(id);
                });
                publish({
                  type: "item_deleted",
                  actor: user.nombre,
                  entity: "Producto",
                  label: nombre,
                });
              }
            : undefined
        }
      />

      {/* Recuento -- siempre en un modal aparte, la tabla no cambia de forma */}
      <RecuentoCelularesModalDialog
        key={
          recuentoModalTipo === "celulares"
            ? "celulares"
            : "recuento-celulares-none"
        }
        open={recuentoModalTipo === "celulares"}
        items={celulares
          .filter((e) => e.estado !== "vendido")
          .map((e) => ({
            id: e.id,
            nombre: `${e.modelo} ${e.almacenamiento} · ${e.color} · ${e.imei}`,
          }))}
        onClose={() => setRecuentoModalTipo(null)}
        onSubmit={async (draft, comentarios, comentarioGeneral) => {
          await crearRecuentoCelularesAction(
            draft,
            comentarios,
            comentarioGeneral,
          );
          setRecuentoModalTipo(null);
        }}
      />
      <RecuentoModalDialog
        key={
          recuentoModalTipo === "repuestos" || recuentoModalTipo === "otros"
            ? recuentoModalTipo
            : "recuento-modal-none"
        }
        tipo={recuentoModalTipo === "otros" ? "otros" : "repuestos"}
        open={
          recuentoModalTipo === "repuestos" || recuentoModalTipo === "otros"
        }
        items={
          recuentoModalTipo === "repuestos"
            ? repuestos.map((r) => ({
                id: r.id,
                nombre: r.nombre,
                sistema: r.stock,
              }))
            : otrosVista.flatMap((o) =>
                o.serializado
                  ? []
                  : [{ id: o.id, nombre: o.nombre, sistema: o.cantidad }],
              )
        }
        onClose={() => setRecuentoModalTipo(null)}
        onSubmit={async (draft, comentarios, comentarioGeneral) => {
          if (recuentoModalTipo === "repuestos") {
            await crearRecuentoRepuestosAction(
              draft,
              comentarios,
              comentarioGeneral,
            );
          } else {
            await crearRecuentoOtrosAction(
              draft,
              comentarios,
              comentarioGeneral,
            );
          }
          setRecuentoModalTipo(null);
        }}
      />
    </>
  );
}

// ─────────────────────────── Dialogs ───────────────────────────

type RecuentoModalItem = { id: string; nombre: string; sistema: number };

const RECUENTO_MODAL_TITULO: Record<"repuestos" | "otros", string> = {
  repuestos: "Recuento de repuestos",
  otros: "Recuento de otros productos",
};

/** Modal de recuento para Repuestos/Otros (ver `RecuentoCelularesModalDialog`
 * más abajo para Celulares, que es un checklist en vez de cantidades). Una
 * fila por ítem: Sistema (de referencia, no editable) + Cantidad real +
 * comentario opcional, más un comentario general de todo el recuento al
 * pie. La tabla de Inventario no cambia de forma al abrir esto -- antes el
 * modo inline mutaba las filas de la tabla en el lugar, que era justamente
 * la parte confusa. Un ítem que se deja en blanco en "Cantidad real" no
 * entra en el recuento, mismo criterio que tenía el modo inline viejo. */
function RecuentoModalDialog({
  tipo,
  items,
  open,
  onClose,
  onSubmit,
}: {
  tipo: "repuestos" | "otros";
  items: RecuentoModalItem[];
  open: boolean;
  onClose: () => void;
  onSubmit: (
    draft: Record<string, number>,
    comentarios: Record<string, string>,
    comentarioGeneral: string | undefined,
  ) => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [contados, setContados] = useState<Record<string, string>>({});
  const [comentarios, setComentarios] = useState<Record<string, string>>({});
  const [comentarioGeneral, setComentarioGeneral] = useState("");
  const [pending, startTransition] = useTransition();

  const needle = q.trim().toLowerCase();
  const filtrados = items.filter(
    (i) => !needle || i.nombre.toLowerCase().includes(needle),
  );
  const contadosCount = Object.values(contados).filter(
    (v) => v.trim() !== "",
  ).length;

  function guardar() {
    startTransition(async () => {
      const draft: Record<string, number> = {};
      const coms: Record<string, string> = {};
      for (const [id, raw] of Object.entries(contados)) {
        if (raw.trim() === "") continue;
        draft[id] = Number(raw) || 0;
        const c = comentarios[id]?.trim();
        if (c) coms[id] = c;
      }
      await onSubmit(draft, coms, comentarioGeneral.trim() || undefined);
    });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="2xl"
      title={RECUENTO_MODAL_TITULO[tipo]}
      description={`Anotá la cantidad real al lado de cada producto — lo que dejes en blanco no entra en el recuento. El stock no se ajusta solo, queda pendiente de revisión en «Recuentos».`}
      footer={
        <>
          <Button
            onClick={onClose}
            disabled={pending}
            variant="outline"
            fullOnMobile
          >
            Cancelar
          </Button>
          <Button loading={pending}
            onClick={guardar}
            disabled={pending || contadosCount === 0}
            variant="primary"
            fullOnMobile
          >
            {pending ? "Guardando…" : "Guardar recuento"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar producto…"
            className={cn("w-full pl-9", filterPill)}
          />
        </div>

        <div className="overflow-x-auto rounded-xl border border-neutral-200">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="px-3 py-2">Producto</th>
                <th className="px-3 py-2 text-center">Sistema</th>
                <th className="px-3 py-2 text-center">Cantidad real</th>
                <th className="px-3 py-2">Comentario</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-1.5 font-medium">{item.nombre}</td>
                  <td className="px-3 py-1.5 text-center tabular-nums text-neutral-500">
                    {item.sistema}
                  </td>
                  <td className="px-3 py-1.5 text-center">
                    <Input
                      type="number"
                      min={0}
                      placeholder="Cant."
                      value={contados[item.id] ?? ""}
                      onChange={(e) =>
                        setContados((c) => ({
                          ...c,
                          [item.id]: e.target.value,
                        }))
                      }
                      className="mx-auto h-8 w-20 text-center"
                    />
                  </td>
                  <td className="px-3 py-1.5">
                    <Input
                      value={comentarios[item.id] ?? ""}
                      onChange={(e) =>
                        setComentarios((c) => ({
                          ...c,
                          [item.id]: e.target.value,
                        }))
                      }
                      placeholder="Opcional"
                      className="h-8 text-sm"
                    />
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="px-3 py-6 text-center text-neutral-500"
                  >
                    Sin productos para esta búsqueda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <Field label="Comentario general (opcional)">
          <Textarea
            value={comentarioGeneral}
            onChange={(e) => setComentarioGeneral(e.target.value)}
            placeholder="Notas generales de este recuento…"
            rows={2}
          />
        </Field>
      </div>
    </Dialog>
  );
}

type RecuentoCelularItem = { id: string; nombre: string };

/** Modal de recuento para Celulares -- un checklist "Encontrado" en vez de
 * cantidades (ver `RecuentoModalDialog` arriba para Repuestos/Otros). Todos
 * arrancan tildados como encontrados; destildar uno abre un comentario
 * opcional para esa fila, igual criterio que tenía el modo inline viejo
 * (comentario libre solo tiene sentido para lo que no se encontró). No
 * ajusta `celulares.estado` al guardar -- queda pendiente hasta que un admin
 * lo revise en «Recuentos» (`resolverRecuento`). */
function RecuentoCelularesModalDialog({
  items,
  open,
  onClose,
  onSubmit,
}: {
  items: RecuentoCelularItem[];
  open: boolean;
  onClose: () => void;
  onSubmit: (
    draft: Record<string, boolean>,
    comentarios: Record<string, string>,
    comentarioGeneral: string | undefined,
  ) => Promise<void>;
}) {
  const [q, setQ] = useState("");
  const [encontrados, setEncontrados] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(items.map((i) => [i.id, true])),
  );
  const [comentarios, setComentarios] = useState<Record<string, string>>({});
  const [comentarioGeneral, setComentarioGeneral] = useState("");
  const [pending, startTransition] = useTransition();

  const needle = q.trim().toLowerCase();
  const filtrados = items.filter(
    (i) => !needle || i.nombre.toLowerCase().includes(needle),
  );

  function guardar() {
    startTransition(async () => {
      await onSubmit(
        encontrados,
        comentarios,
        comentarioGeneral.trim() || undefined,
      );
    });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="2xl"
      title="Recuento de celulares"
      description="Tildá los celulares que encontraste físicamente — las diferencias quedan pendientes de revisión en «Recuentos», no se marcan extraviados al toque. Los celulares vendidos no entran en el recuento."
      footer={
        <>
          <Button
            onClick={onClose}
            disabled={pending}
            variant="outline"
            fullOnMobile
          >
            Cancelar
          </Button>
          <Button loading={pending}
            onClick={guardar}
            disabled={pending}
            variant="primary"
            fullOnMobile
          >
            {pending ? "Guardando…" : "Guardar recuento"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por modelo, color o IMEI…"
            className={cn("w-full pl-9", filterPill)}
          />
        </div>

        <div className="space-y-2">
          {filtrados.map((item) => {
            const found = encontrados[item.id] ?? true;
            return (
              <Card key={item.id} className="p-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium text-neutral-900">
                    {item.nombre}
                  </p>
                  <label className="flex shrink-0 items-center gap-2 text-[11px] font-medium text-neutral-500">
                    Encontrado
                    <input
                      type="checkbox"
                      checked={found}
                      onChange={(e) =>
                        setEncontrados((d) => ({
                          ...d,
                          [item.id]: e.target.checked,
                        }))
                      }
                      className="h-5 w-5 rounded border-neutral-300 text-accent focus:ring-accent"
                    />
                  </label>
                </div>
                {!found && (
                  <Input
                    value={comentarios[item.id] ?? ""}
                    onChange={(e) =>
                      setComentarios((c) => ({
                        ...c,
                        [item.id]: e.target.value,
                      }))
                    }
                    placeholder="¿Qué pasó con este celular? (opcional)"
                    className="mt-2 text-sm"
                  />
                )}
              </Card>
            );
          })}
          {filtrados.length === 0 && (
            <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
              No hay celulares para auditar con esta búsqueda.
            </p>
          )}
        </div>

        <Field label="Comentario general (opcional)">
          <Textarea
            value={comentarioGeneral}
            onChange={(e) => setComentarioGeneral(e.target.value)}
            placeholder="Notas generales de este recuento…"
            rows={2}
          />
        </Field>
      </div>
    </Dialog>
  );
}

const ESTADOS: CelularStatus[] = [
  "en_revision",
  "disponible",
  "deposito",
  "reservado",
  "vendido",
  "extraviado",
];

const SIN_OCUPADAS: SeriesOcupadas = { enStock: [], enCompra: [] };

const botonCompra = (varios: boolean, n: number) =>
  varios && n > 0 ? `Agregar ${n} a la compra` : "Agregar a la compra";

export function CelularFormDialog({
  celular,
  variantes,
  unidades = [],
  varianteInicialId,
  open,
  onClose,
  onSubmit,
  onSubmitVarios,
  ocupadas = SIN_OCUPADAS,
  onDelete,
  onVarianteCreada,
  puedeVerCosto,
  modoCompra = false,
  inicial,
  textos,
  hoy,
}: {
  celular: Celular | null;
  variantes: Variante[];
  /** Para mostrar stock disponible en el selector (opcional). */
  unidades?: Celular[];
  /** Alta desde una variante puntual (menú «Agregar unidad»). */
  varianteInicialId?: string | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (e: CelularInput) => void | Promise<void>;
  /** Nueva compra: habilita «Varios iguales» (los datos una vez y la lista de
   * series). Recibe uno por serie. */
  onSubmitVarios?: (xs: CelularInput[]) => void;
  /** Series que no se pueden repetir (stock + lo ya cargado en la compra). */
  ocupadas?: SeriesOcupadas;
  onDelete?: () => void;
  onVarianteCreada?: (variante: Variante) => void;
  /** false para vendedor -- oculta el costo de un celular YA cargado (no el
   * campo al dar de alta uno nuevo, ahí lo escribe la misma persona). */
  puedeVerCosto: boolean;
  /** Plan 025: el formulario se usa para armar el carrito de una compra.
   * `onSubmit` solo agrega el ítem (no guarda) y el dialog se cierra, sin el
   * paso de «Confirmar ingreso al stock». */
  modoCompra?: boolean;
  /** Precarga del alta (ej. «Pasar al stock» un canje con sus datos). */
  inicial?: Partial<Celular>;
  /** Pisa título, descripción y botón del alta (con `modoCompra`). */
  textos?: { titulo: string; descripcion: string; boton: string };
  /** «Hoy» del server, para los días en stock del modo Ver. */
  hoy?: string;
}) {
  const edit = !!celular;
  // Equipo ya cargado: abre en modo Ver (solo lectura) y «Editar» muestra las
  // casillas. El alta (celular null) sigue siendo el formulario de siempre.
  const [modo, setModo] = useState<"ver" | "editar">("ver");
  const [cambiandoVariante, setCambiandoVariante] = useState(false);
  const [f, setF] = useState<Celular>(
    celular ?? {
      id: "",
      modelo: "",
      almacenamiento: "128GB",
      color: "",
      imei: "",
      bateria: 100,
      condicion: "A",
      costoUsd: 0,
      estado: "en_revision",
      varianteId: varianteInicialId ?? "",
      // Usados: precio propio por defecto (cada equipo vale según su estado).
      precioPropio: precioPropioPorDefecto(
        variantes.find((v) => v.id === varianteInicialId) ?? null,
      ),
      precioUsd: variantes.find((v) => v.id === varianteInicialId)?.precioUsd ?? 0,
      ...inicial,
    },
  );
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmAlta, setConfirmAlta] = useState(false);
  const [altaOk, setAltaOk] = useState(false);
  const set = <K extends keyof Celular>(k: K, v: Celular[K]) =>
    setF((p) => ({ ...p, [k]: v }));
  const [varios, setVarios] = useState(false);
  const [textoSeries, setTextoSeries] = useState("");
  const lote = revisarSeries(textoSeries, ocupadas);
  const loteOk = lote.series.length > 0 && lote.problemas.length === 0;
  const variante = variantes.find((v) => v.id === f.varianteId) ?? null;
  // El precio efectivo: el de la variante salvo que la unidad tenga el propio.
  const precioEfectivo = variante && !f.precioPropio ? variante.precioUsd : f.precioUsd;
  const imeiOk = f.imei.trim() !== "" && f.imei.trim() !== "—";
  const valid = !!variante && (varios ? loteOk : imeiOk) && f.costoUsd > 0 && precioEfectivo > 0;
  const margen =
    precioEfectivo > 0 ? ((precioEfectivo - f.costoUsd) / precioEfectivo) * 100 : 0;

  /** Los datos clave (y el precio si no es propio) salen de la variante. */
  function elegirVariante(v: Variante | null) {
    setF((p) => {
      // En el alta, los usados arrancan con precio propio (precargado con el
      // de la variante); al editar se respeta lo que ya tiene el equipo.
      const propio = edit ? p.precioPropio : precioPropioPorDefecto(v);
      return {
        ...p,
        varianteId: v?.id ?? "",
        modelo: v?.modelo ?? p.modelo,
        almacenamiento: v?.almacenamiento || p.almacenamiento,
        condicion: v?.condicion || p.condicion,
        color: v?.color || p.color,
        precioPropio: propio,
        precioUsd: v && (!propio || !p.precioUsd) ? v.precioUsd : p.precioUsd,
      };
    });
  }

  const movimientos = useMovimientos("celular", edit ? celular!.id : null);

  const datosCelular = (imei: string): CelularInput => ({
    varianteId: f.varianteId,
    // De la variante: entrando con «Agregar unidad» el formulario no la elige a
    // mano y `f` queda con los valores de arranque.
    modelo: variante?.modelo ?? f.modelo.trim(),
    almacenamiento: variante?.almacenamiento || f.almacenamiento,
    color: variante?.color || f.color.trim() || "—",
    imei: imei.trim(),
    bateria: bateriaCelular(variante?.condicion || f.condicion, f.bateria),
    condicion: variante?.condicion || f.condicion,
    costoUsd: f.costoUsd,
    precioUsd: precioEfectivo,
    estado: f.estado,
    precioPropio: f.precioPropio,
    precioMayoristaUsd: f.precioMayoristaUsd ?? null,
  });

  function guardar() {
    startTransition(async () => {
      try {
        if (varios) onSubmitVarios!(lote.series.map(datosCelular));
        else await onSubmit(datosCelular(f.imei));
        if (modoCompra) onClose();
        else if (!edit) setAltaOk(true);
      } catch (e) {
        setConfirmAlta(false);
        throw e;
      }
    });
  }

  const confirmarBorrado = onDelete && (
    <ConfirmDialog
      open={confirmDelete}
      onClose={() => setConfirmDelete(false)}
      onConfirm={() => {
        setConfirmDelete(false);
        onDelete();
      }}
      title="¿Eliminar celular?"
      confirmLabel="Eliminar celular"
    >
      Se eliminará «{celular?.modelo}» del inventario. Esta acción no se
      puede deshacer.
    </ConfirmDialog>
  );

  if (edit) {
    const c = celular!;
    const nuevo = esCelularNuevo(variante?.condicion || f.condicion);
    const varC = variantes.find((v) => v.id === c.varianteId) ?? null;
    const dias = diasEnStock(c, hoy);
    const borrar = onDelete && (
      <IconButton
        icon={Trash2}
        aria-label="Eliminar celular"
        title="Eliminar celular"
        variant="danger-ghost"
        className="sm:mr-auto"
        onClick={() => setConfirmDelete(true)}
      />
    );
    return (
      <Fragment>
        <Dialog
          open={open}
          onClose={onClose}
          size={modo === "ver" ? "lg" : "xl"}
          title={modo === "ver" ? "Celular" : "Editar celular"}
          footer={
            modo === "ver" ? (
              <>
                {borrar}
                <CopiarTexto texto={copyCelular(c)} conTexto fullOnMobile />
                {vendible(c.estado) && (
                  <BotonVenderEquipo
                    tipo="celular"
                    id={c.id}
                    nombre={[c.modelo, c.almacenamiento, c.color].filter(Boolean).join(" ")}
                    precioUsd={c.precioUsd}
                  />
                )}
                <Button variant="primary" icon={Pencil} fullOnMobile onClick={() => setModo("editar")}>
                  Editar
                </Button>
              </>
            ) : (
              <>
                {borrar}
                <Button
                  variant="outline"
                  fullOnMobile
                  onClick={() => {
                    setF(c);
                    setCambiandoVariante(false);
                    setModo("ver");
                  }}
                >
                  Cancelar
                </Button>
                <Button loading={pending} disabled={!valid || pending} onClick={guardar} variant="primary" fullOnMobile>
                  {pending ? "Guardando…" : "Guardar"}
                </Button>
              </>
            )
          }
        >
          {modo === "ver" ? (
            <VerEquipo
              sku={varC?.sku ?? [c.modelo, c.almacenamiento].filter(Boolean).join(" ")}
              estado={c.estado}
              ventaUsd={c.precioUsd}
              mayoristaUsd={c.precioMayoristaUsd ?? varC?.precioMayoristaUsd ?? null}
              costoUsd={puedeVerCosto ? c.costoUsd : null}
              datos={[
                { label: "Color", valor: c.color && c.color !== "—" ? c.color : "—" },
                { label: "Batería", valor: esCelularNuevo(c.condicion) ? "—" : `${c.bateria}%` },
                { label: "IMEI", valor: c.imei || "—", mono: true },
                { label: "Condición", valor: c.condicion || "—" },
                { label: "Almacenamiento", valor: c.almacenamiento || "—" },
                { label: "En stock", valor: dias == null ? "—" : `${dias} ${dias === 1 ? "día" : "días"}` },
              ]}
              movimientos={movimientos}
            />
          ) : (
            <div className="text-start">
              {cambiandoVariante || !variante ? (
                <SelectorVariante
                  variantes={variantes}
                  unidades={unidades}
                  value={f.varianteId || null}
                  onChange={(v) => {
                    elegirVariante(v);
                    if (v) setCambiandoVariante(false);
                  }}
                  onVarianteCreada={onVarianteCreada}
                />
              ) : (
                <BandaVariante
                  sku={variante.sku}
                  datos={[
                    ["Modelo", variante.modelo],
                    ["Almac.", variante.almacenamiento],
                    ["Cond.", variante.condicion],
                    ["Color", variante.color],
                  ]}
                  onCambiar={() => setCambiandoVariante(true)}
                />
              )}
              <TituloSeccion>Detalles</TituloSeccion>
              <Grilla4>
                <CampoEd label="Color">
                  <CampoTexto
                    value={variante?.color || f.color}
                    disabled={!!variante?.color}
                    onChange={(e) => set("color", e.target.value)}
                  />
                </CampoEd>
                <CampoEd label="IMEI / serial" className="sm:col-span-2">
                  <CampoTexto
                    className="font-mono"
                    value={f.imei === "—" ? "" : f.imei}
                    onChange={(e) => set("imei", e.target.value)}
                    placeholder="Obligatorio"
                    aria-required="true"
                  />
                </CampoEd>
                <CampoEd label="Batería">
                  <CampoBateria
                    value={nuevo ? null : f.bateria}
                    disabled={nuevo}
                    placeholder={nuevo ? "No aplica" : undefined}
                    onChange={(v) => set("bateria", v ?? 0)}
                  />
                </CampoEd>
              </Grilla4>
              <TituloSeccion>Costos y precios</TituloSeccion>
              <Grilla4>
                {puedeVerCosto && (
                  <CampoEd label="Costo">
                    <CampoMonto ariaLabel="Costo" value={f.costoUsd || null} onChange={(v) => set("costoUsd", v ?? 0)} />
                  </CampoEd>
                )}
                <CampoEd label="Venta">
                  <CampoMonto
                    ariaLabel="Precio de venta"
                    disabled={!!variante && !f.precioPropio}
                    value={precioEfectivo || null}
                    onChange={(v) => set("precioUsd", v ?? 0)}
                  />
                </CampoEd>
                <CampoEd label="Mayorista">
                  <CampoMonto
                    ariaLabel="Precio mayorista"
                    value={f.precioMayoristaUsd ?? null}
                    placeholder={
                      variante?.precioMayoristaUsd != null
                        ? fmtUsd(variante.precioMayoristaUsd)
                        : "Opcional"
                    }
                    title="Precio para ventas mayoristas. Vacío = el de la variante."
                    onChange={(v) => set("precioMayoristaUsd", v)}
                  />
                </CampoEd>
                <CampoEd label="Estado">
                  <SelectEstado value={f.estado} onChange={(v) => set("estado", v)} opciones={ESTADOS} />
                </CampoEd>
              </Grilla4>
              <PieEdicion
                precioPropio={f.precioPropio}
                onPrecioPropio={
                  variante
                    ? (propio) =>
                        setF((p) => ({
                          ...p,
                          precioPropio: propio,
                          precioUsd: propio ? p.precioUsd || variante.precioUsd : variante.precioUsd,
                        }))
                    : undefined
                }
                ventaUsd={precioEfectivo}
                costoUsd={puedeVerCosto ? f.costoUsd : null}
              />
            </div>
          )}
        </Dialog>
        {confirmarBorrado}
      </Fragment>
    );
  }

  return (
    <Fragment>
      <Dialog
        open={open}
        onClose={onClose}
        size="3xl"
        formulario={!edit}
        title={textos?.titulo ?? (modoCompra ? "Agregar celular a la compra" : "Agregar celular")}
        description={
          edit
            ? puedeVerCosto
              ? `Margen ${fmtPorc(margen)}`
              : undefined
            : textos
              ? textos.descripcion
              : modoCompra
                ? "Entra al stock «En revisión» al guardar la compra. El costo es el unitario, antes de los costos adicionales."
                : "Ingresa en estado «En revisión»."
        }
        footer={
          <>
            {onDelete && (
              <Button
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
                variant="danger-outline"
                fullOnMobile
                className="sm:mr-auto"
              >
                Eliminar celular
              </Button>
            )}
            {celular && (
              <CopiarTexto texto={copyCelular(celular)} conTexto fullOnMobile />
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button loading={pending}
              disabled={!valid || pending}
              onClick={() => (edit || modoCompra ? guardar() : setConfirmAlta(true))}
              variant="primary"
              fullOnMobile
            >
              {pending ? "Guardando…" : edit ? "Guardar" : textos?.boton ?? (modoCompra ? botonCompra(varios, lote.series.length) : "Agregar")}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {onSubmitVarios && <SelectorLote varios={varios} onCambiar={setVarios} />}
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Variante
            </p>
            <SelectorVariante
              variantes={variantes}
              unidades={unidades}
              value={f.varianteId || null}
              onChange={elegirVariante}
              onVarianteCreada={onVarianteCreada}
            />
            <p className="mt-1.5 text-[11px] text-neutral-500">
              {variante
                ? `Definido por la variante ${variante.sku}: el modelo, almacenamiento, condición y (si aplica) el color salen de acá.`
                : "Obligatoria: elegí una variante o creá una nueva."}
            </p>
          </div>

          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Información general
            </p>
            <GrillaCampos>
              <Field label="Modelo">
                <Input
                  value={variante?.modelo ?? f.modelo}
                  disabled={!!variante}
                  placeholder="iPhone 13"
                />
              </Field>
              <Field label="Almacenamiento">
                <Select
                  value={variante?.almacenamiento || f.almacenamiento}
                  disabled={!!variante}
                >
                  {Array.from(
                    new Set(
                      ([...ALMACENAMIENTOS_CELULAR] as string[]).concat(
                        variante?.almacenamiento ? [variante.almacenamiento] : [],
                        f.almacenamiento ? [f.almacenamiento] : [],
                      ),
                    ),
                  ).map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Color">
                <Input
                  value={variante?.color || f.color}
                  disabled={!!variante?.color}
                  onChange={(e) => set("color", e.target.value)}
                />
              </Field>
              {!varios && (
                <Field label="IMEI/Serial">
                  <Input
                    value={f.imei === "—" ? "" : f.imei}
                    onChange={(e) => set("imei", e.target.value)}
                    placeholder="Obligatorio"
                    aria-required="true"
                  />
                </Field>
              )}
              <Field label="Batería (%)">
                {esCelularNuevo(variante?.condicion || f.condicion) ? (
                  <Input value="" placeholder="No aplica (nuevo)" disabled aria-label="Batería: no aplica en un celular nuevo" />
                ) : (
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={f.bateria}
                    onChange={(e) => set("bateria", Number(e.target.value) || 0)}
                  />
                )}
              </Field>
              <Field label="Condición">
                <Select
                  value={variante?.condicion || f.condicion}
                  disabled={!!variante}
                >
                  {CONDICIONES_CELULAR.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              {(!edit || puedeVerCosto) && (
                <Field label="Costo (U$)">
                  <Input
                    type="number"
                    min={0}
                    value={f.costoUsd || ""}
                    onChange={(e) =>
                      set("costoUsd", Number(e.target.value) || 0)
                    }
                  />
                </Field>
              )}
              <Field label="Venta (U$)">
                <Input
                  type="number"
                  min={0}
                  disabled={!!variante && !f.precioPropio}
                  value={precioEfectivo || ""}
                  onChange={(e) =>
                    set("precioUsd", Number(e.target.value) || 0)
                  }
                />
              </Field>
              <Field label="Mayorista (U$)">
                <Input
                  type="number"
                  min={0}
                  value={f.precioMayoristaUsd ?? ""}
                  placeholder={
                    variante?.precioMayoristaUsd != null
                      ? `De la variante: ${fmtUsd(variante.precioMayoristaUsd)}`
                      : "Opcional"
                  }
                  title="Precio para ventas mayoristas. Vacío = el de la variante."
                  onChange={(e) =>
                    set(
                      "precioMayoristaUsd",
                      e.target.value === "" ? null : Number(e.target.value) || 0,
                    )
                  }
                />
              </Field>
              {edit && (
                <Field label="Estado">
                  <Select
                    value={f.estado}
                    onChange={(e) =>
                      set("estado", e.target.value as CelularStatus)
                    }
                  >
                    {ESTADOS.map((s) => (
                      <option key={s} value={s}>
                        {celularStatus[s].label}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </GrillaCampos>
            {variante && (
              <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-[13px] text-neutral-700">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-accent"
                  checked={f.precioPropio}
                  onChange={(e) => {
                    const propio = e.target.checked;
                    setF((p) => ({
                      ...p,
                      precioPropio: propio,
                      precioUsd: propio
                        ? p.precioUsd || variante.precioUsd
                        : variante.precioUsd,
                    }));
                  }}
                />
                {varios ? "Precio propio para estos equipos" : "Precio propio para este equipo"}
                <span className="text-[11px] text-neutral-500">
                  {esVarianteUsada(variante)
                    ? "(usado: cada equipo vale según su estado)"
                    : "(si no, sigue al de la variante)"}
                </span>
              </label>
            )}
          </div>

          {varios && (
            <CampoSeries
              etiqueta="IMEI / serial"
              texto={textoSeries}
              onTexto={setTextoSeries}
              revision={lote}
              costoUsd={f.costoUsd}
            />
          )}

          {edit && <MovimientosLog movimientos={movimientos} />}
        </div>
      </Dialog>
      {!edit && !modoCompra && (
        <ConfirmarAltaDialog
          open={confirmAlta}
          onClose={() => setConfirmAlta(false)}
          onConfirm={guardar}
          pending={pending}
          exito={altaOk}
          onExitoTerminado={onClose}
          title="Confirmar ingreso al stock"
          pregunta="¿Agregar este celular al inventario? Ingresa en estado «En revisión»."
          confirmLabel="Agregar al stock"
          filas={[
            { label: "Variante", value: variante?.sku ?? "—" },
            { label: "Modelo", value: `${variante?.modelo ?? f.modelo} ${variante?.almacenamiento ?? f.almacenamiento}`.trim() },
            { label: "Color", value: variante?.color || f.color.trim() || "—" },
            { label: "IMEI", value: f.imei.trim() || "—" },
            { label: "Costo", value: fmtUsd(f.costoUsd) },
            { label: "Precio", value: fmtUsd(variante && !f.precioPropio ? variante.precioUsd : f.precioUsd) },
          ]}
        />
      )}
    </Fragment>
  );
}

function condicionLabel(n: Pick<Notebook, "condicion">): string {
  return n.condicion === "usado" ? "Usada" : "Nueva";
}

export function NotebookFormDialog({
  notebook,
  variantes,
  unidades,
  varianteInicialId,
  onVarianteCreada,
  open,
  onClose,
  onSubmit,
  onSubmitVarios,
  ocupadas = SIN_OCUPADAS,
  onDelete,
  puedeVerCosto,
  modoCompra = false,
  hoy,
}: {
  notebook: Notebook | null;
  /** Todas las variantes (el selector se queda con las de notebooks). */
  variantes: Variante[];
  unidades: Notebook[];
  /** Alta desde una variante puntual (menú «Agregar unidad»). */
  varianteInicialId?: string | null;
  onVarianteCreada?: (variante: Variante) => void;
  open: boolean;
  onClose: () => void;
  onSubmit: (n: NotebookInput) => void | Promise<void>;
  /** Nueva compra: habilita «Varios iguales» (los datos una vez y la lista de
   * series). Recibe uno por serie. */
  onSubmitVarios?: (xs: NotebookInput[]) => void;
  /** Series que no se pueden repetir (stock + lo ya cargado en la compra). */
  ocupadas?: SeriesOcupadas;
  onDelete?: () => void;
  puedeVerCosto: boolean;
  /** Plan 025: el formulario se usa para armar el carrito de una compra.
   * `onSubmit` solo agrega el ítem (no guarda) y el dialog se cierra, sin el
   * paso de «Confirmar ingreso al stock». */
  modoCompra?: boolean;
  /** «Hoy» del server, para los días en stock del modo Ver. */
  hoy?: string;
}) {
  const edit = !!notebook;
  // Notebook ya cargada: modo Ver y «Editar» (igual que CelularFormDialog).
  const [modo, setModo] = useState<"ver" | "editar">("ver");
  const [cambiandoVariante, setCambiandoVariante] = useState(false);
  const [f, setF] = useState<Notebook>(
    notebook ?? {
      id: "",
      modelo: "",
      cpu: "",
      memoria: "",
      almacenamiento: "",
      pantalla: variantes.find((v) => v.id === varianteInicialId)?.pantalla ?? "",
      resolucion: "",
      gpu: "",
      color: "",
      idioma: "",
      numeroSerie: "",
      garantia: "",
      notas: "",
      costoUsd: 0,
      precioUsd: variantes.find((v) => v.id === varianteInicialId)?.precioUsd ?? 0,
      estado: "en_revision",
      condicion: "nuevo",
      bateria: null,
      ciclosBateria: null,
      varianteId: varianteInicialId ?? "",
      // Usadas: precio propio por defecto.
      precioPropio: precioPropioPorDefecto(
        variantes.find((v) => v.id === varianteInicialId) ?? null,
      ),
    },
  );
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const [confirmAlta, setConfirmAlta] = useState(false);
  const [altaOk, setAltaOk] = useState(false);
  const set = <K extends keyof Notebook>(k: K, v: Notebook[K]) =>
    setF((p) => ({ ...p, [k]: v }));
  const [varios, setVarios] = useState(false);
  const [textoSeries, setTextoSeries] = useState("");
  const lote = revisarSeries(textoSeries, ocupadas);
  const loteOk = lote.series.length > 0 && lote.problemas.length === 0;
  const variante = variantes.find((v) => v.id === f.varianteId) ?? null;
  // Modelo, memoria, almacenamiento y condición salen de la variante; el
  // precio también, salvo que la unidad tenga el propio.
  const condicion: NotebookCondicion = variante
    ? variante.condicion === "nuevo"
      ? "nuevo"
      : "usado"
    : f.condicion;
  const precioEfectivo = variante && !f.precioPropio ? variante.precioUsd : f.precioUsd;
  const usado = condicion === "usado";
  const bateriaOk =
    !usado || (f.bateria !== null && f.bateria >= 0 && f.bateria <= 100);
  const serieOk = f.numeroSerie.trim() !== "";
  const valid = !!variante && bateriaOk && (varios ? loteOk && f.costoUsd > 0 : serieOk);
  const margen =
    precioEfectivo > 0 ? ((precioEfectivo - f.costoUsd) / precioEfectivo) * 100 : 0;

  function elegirVariante(v: Variante | null) {
    setF((p) => ({
      ...p,
      varianteId: v?.id ?? "",
      modelo: v?.modelo ?? p.modelo,
      memoria: v?.memoria ?? p.memoria,
      almacenamiento: v?.almacenamiento ?? p.almacenamiento,
      pantalla: v?.pantalla || p.pantalla,
      ...precioAlElegir(p, v),
    }));
  }

  /** En el alta, las usadas arrancan con precio propio (precargado con el de
   * la variante); al editar se respeta lo que ya tiene la notebook. */
  function precioAlElegir(p: Notebook, v: Variante | null) {
    const propio = edit ? p.precioPropio : precioPropioPorDefecto(v);
    return {
      precioPropio: propio,
      precioUsd: v && (!propio || !p.precioUsd) ? v.precioUsd : p.precioUsd,
    };
  }

  const movimientos = useMovimientos("notebook", edit ? notebook!.id : null);

  const datosNotebook = (numeroSerie: string): NotebookInput => ({
    varianteId: variante?.id ?? "",
    precioPropio: f.precioPropio,
    precioMayoristaUsd: f.precioMayoristaUsd ?? null,
    modelo: variante?.modelo ?? f.modelo.trim(),
    cpu: f.cpu,
    memoria: variante?.memoria ?? f.memoria,
    almacenamiento: variante?.almacenamiento ?? f.almacenamiento,
    pantalla: variante?.pantalla || f.pantalla,
    resolucion: f.resolucion,
    gpu: f.gpu,
    color: f.color,
    idioma: f.idioma,
    numeroSerie: numeroSerie.trim(),
    garantia: f.garantia,
    notas: f.notas,
    costoUsd: f.costoUsd,
    precioUsd: precioEfectivo,
    estado: f.estado,
    condicion,
    bateria: usado ? f.bateria : null,
    ciclosBateria: usado ? f.ciclosBateria : null,
  });

  function submit() {
    if (!valid || pending) return;
    setError("");
    startTransition(async () => {
      try {
        if (varios) onSubmitVarios!(lote.series.map(datosNotebook));
        else await onSubmit(datosNotebook(f.numeroSerie));
        if (modoCompra) onClose();
        else if (!edit) setAltaOk(true);
      } catch (e) {
        setConfirmAlta(false);
        setError(e instanceof Error ? e.message : "No se pudo guardar.");
      }
    });
  }

  if (edit) {
    const n = notebook!;
    const varN = variantes.find((v) => v.id === n.varianteId) ?? null;
    const dias = diasEnStock(n, hoy);
    const usadaN = n.condicion === "usado";
    const borrar = onDelete && (
      <IconButton
        icon={Trash2}
        aria-label="Eliminar notebook"
        title="Eliminar notebook"
        variant="danger-ghost"
        className="sm:mr-auto"
        onClick={() => setConfirmDelete(true)}
      />
    );
    const datos = [
      { label: "N.º de serie", valor: n.numeroSerie, mono: true },
      { label: "Color", valor: n.color },
      { label: "CPU", valor: n.cpu },
      { label: "Placa de video", valor: n.gpu },
      { label: "Memoria", valor: n.memoria },
      { label: "Almacenamiento", valor: n.almacenamiento },
      { label: "Pantalla", valor: n.pantalla },
      { label: "Resolución", valor: n.resolucion },
      { label: "Batería", valor: usadaN && n.bateria != null ? `${n.bateria}%` : "" },
      { label: "Ciclos", valor: usadaN && n.ciclosBateria != null ? String(n.ciclosBateria) : "" },
      { label: "Idioma", valor: n.idioma },
      { label: "Garantía", valor: n.garantia },
      { label: "Condición", valor: condicionLabel(n) },
      { label: "En stock", valor: dias == null ? "" : `${dias} ${dias === 1 ? "día" : "días"}` },
    ].filter((d) => d.valor && d.valor.trim() !== "");
    return (
      <Fragment>
        <Dialog
          open={open}
          onClose={onClose}
          size={modo === "ver" ? "lg" : "xl"}
          title={modo === "ver" ? "Notebook" : "Editar notebook"}
          footer={
            modo === "ver" ? (
              <>
                {borrar}
                <CopiarTexto texto={copyNotebook(n)} conTexto fullOnMobile />
                {vendible(n.estado) && (
                  <BotonVenderEquipo
                    tipo="notebook"
                    id={n.id}
                    nombre={[n.modelo, n.cpu, n.memoria].filter(Boolean).join(" ")}
                    precioUsd={n.precioUsd}
                  />
                )}
                <Button variant="primary" icon={Pencil} fullOnMobile onClick={() => setModo("editar")}>
                  Editar
                </Button>
              </>
            ) : (
              <>
                {borrar}
                <Button
                  variant="outline"
                  fullOnMobile
                  onClick={() => {
                    setF(n);
                    setError("");
                    setCambiandoVariante(false);
                    setModo("ver");
                  }}
                >
                  Cancelar
                </Button>
                <Button loading={pending} disabled={!valid || pending} onClick={submit} variant="primary" fullOnMobile>
                  {pending ? "Guardando…" : "Guardar"}
                </Button>
              </>
            )
          }
        >
          {modo === "ver" ? (
            <VerEquipo
              sku={varN?.sku ?? n.modelo}
              estado={n.estado}
              ventaUsd={n.precioUsd}
              mayoristaUsd={n.precioMayoristaUsd ?? varN?.precioMayoristaUsd ?? null}
              costoUsd={puedeVerCosto ? n.costoUsd : null}
              datos={datos}
              notas={n.notas}
              movimientos={movimientos}
            />
          ) : (
            <div className="text-start">
              {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
              {cambiandoVariante || !variante ? (
                <SelectorVariante
                  categoria="notebook"
                  variantes={variantes}
                  unidades={unidades}
                  value={variante?.id ?? null}
                  onChange={(v) => {
                    elegirVariante(v);
                    if (v) setCambiandoVariante(false);
                  }}
                  onVarianteCreada={onVarianteCreada}
                />
              ) : (
                <BandaVariante
                  sku={variante.sku}
                  datos={[
                    ["Mem.", variante.memoria],
                    ["Almac.", variante.almacenamiento],
                    ["Pantalla", variante.pantalla],
                    ["Cond.", condicionVarianteLabel(variante.condicion)],
                  ]}
                  onCambiar={() => setCambiandoVariante(true)}
                />
              )}
              <TituloSeccion>Detalles</TituloSeccion>
              <Grilla4>
                <CampoEd label="N.º de serie" className="sm:col-span-2">
                  <CampoTexto
                    className="font-mono"
                    value={f.numeroSerie}
                    onChange={(e) => set("numeroSerie", e.target.value)}
                    placeholder="Obligatorio"
                    aria-required="true"
                  />
                </CampoEd>
                <CampoEd label="Color">
                  <CampoTexto value={f.color} onChange={(e) => set("color", e.target.value)} />
                </CampoEd>
                <CampoEd label="Idioma">
                  <CampoTexto value={f.idioma} onChange={(e) => set("idioma", e.target.value)} />
                </CampoEd>
                <CampoEd label="CPU">
                  <CampoTexto value={f.cpu} onChange={(e) => set("cpu", e.target.value)} />
                </CampoEd>
                <CampoEd label="Placa de video">
                  <CampoTexto value={f.gpu} onChange={(e) => set("gpu", e.target.value)} />
                </CampoEd>
                <CampoEd label="Resolución">
                  <CampoTexto value={f.resolucion} onChange={(e) => set("resolucion", e.target.value)} placeholder="2560 × 1664" />
                </CampoEd>
                <CampoEd label="Garantía">
                  <CampoTexto value={f.garantia} onChange={(e) => set("garantia", e.target.value)} placeholder="6 meses" />
                </CampoEd>
                {!variante?.pantalla && (
                  <CampoEd label="Pantalla">
                    <CampoTexto value={f.pantalla} onChange={(e) => set("pantalla", e.target.value)} placeholder="13.6''" />
                  </CampoEd>
                )}
                {usado && (
                  <CampoEd label="Batería">
                    <CampoBateria value={f.bateria} onChange={(v) => set("bateria", v)} />
                  </CampoEd>
                )}
                {usado && (
                  <CampoEd label="Ciclos">
                    <CampoTexto
                      inputMode="numeric"
                      value={f.ciclosBateria ?? ""}
                      onChange={(e) => {
                        const d = e.target.value.replace(/\D/g, "");
                        set("ciclosBateria", d === "" ? null : Number(d));
                      }}
                    />
                  </CampoEd>
                )}
                <CampoEd label="Notas" className="col-span-2 sm:col-span-4">
                  <textarea
                    value={f.notas}
                    onChange={(e) => set("notas", e.target.value)}
                    className="h-14 w-full resize-none !rounded-xl border !border-neutral-300 !bg-white/70 px-3 py-2 text-[13px] outline-none focus:!border-accent"
                  />
                </CampoEd>
              </Grilla4>
              <TituloSeccion>Costos y precios</TituloSeccion>
              <Grilla4>
                {puedeVerCosto && (
                  <CampoEd label="Costo">
                    <CampoMonto ariaLabel="Costo" value={f.costoUsd || null} onChange={(v) => set("costoUsd", v ?? 0)} />
                  </CampoEd>
                )}
                <CampoEd label="Venta">
                  <CampoMonto
                    ariaLabel="Precio de venta"
                    disabled={!!variante && !f.precioPropio}
                    value={precioEfectivo || null}
                    onChange={(v) => set("precioUsd", v ?? 0)}
                  />
                </CampoEd>
                <CampoEd label="Mayorista">
                  <CampoMonto
                    ariaLabel="Precio mayorista"
                    value={f.precioMayoristaUsd ?? null}
                    placeholder={
                      variante?.precioMayoristaUsd != null
                        ? fmtUsd(variante.precioMayoristaUsd)
                        : "Opcional"
                    }
                    title="Precio para ventas mayoristas. Vacío = el de la variante."
                    onChange={(v) => set("precioMayoristaUsd", v)}
                  />
                </CampoEd>
                <CampoEd label="Estado">
                  <SelectEstado value={f.estado} onChange={(v) => set("estado", v)} opciones={ESTADOS} />
                </CampoEd>
              </Grilla4>
              <PieEdicion
                precioPropio={f.precioPropio}
                onPrecioPropio={
                  variante
                    ? (propio) =>
                        setF((p) => ({
                          ...p,
                          precioPropio: propio,
                          precioUsd: propio ? p.precioUsd || variante.precioUsd : variante.precioUsd,
                        }))
                    : undefined
                }
                ventaUsd={precioEfectivo}
                costoUsd={puedeVerCosto ? f.costoUsd : null}
              />
            </div>
          )}
        </Dialog>
        {onDelete && (
          <ConfirmDialog
            open={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            onConfirm={() => {
              setConfirmDelete(false);
              onDelete();
            }}
            title="¿Eliminar notebook?"
            confirmLabel="Eliminar notebook"
          >
            Se eliminará «{n.modelo}» del inventario. Esta acción no se puede
            deshacer.
          </ConfirmDialog>
        )}
      </Fragment>
    );
  }

  return (
    <Fragment>
      <Dialog
        open={open}
        onClose={onClose}
        size="3xl"
        formulario={!edit}
        title={modoCompra ? "Agregar notebook a la compra" : "Agregar notebook"}
        description={
          edit
            ? puedeVerCosto
              ? `Margen ${fmtPorc(margen)}`
              : undefined
            : modoCompra
              ? "Entra al stock «En revisión» al guardar la compra. El costo es el unitario, antes de los costos adicionales."
              : "Ingresa en estado «En revisión»."
        }
        footer={
          <>
            {onDelete && (
              <Button
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
                variant="danger-outline"
                fullOnMobile
                className="sm:mr-auto"
              >
                Eliminar notebook
              </Button>
            )}
            {notebook && (
              <CopiarTexto
                texto={copyNotebook(notebook)}
                conTexto
                fullOnMobile
              />
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button
              onClick={() => (edit || modoCompra ? submit() : setConfirmAlta(true))}
              loading={pending}
              disabled={!valid}
              fullOnMobile
            >
              {edit ? "Guardar cambios" : modoCompra ? botonCompra(varios, lote.series.length) : "Agregar notebook"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {onSubmitVarios && <SelectorLote varios={varios} onCambiar={setVarios} icon={Laptop} />}
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Variante
            </p>
            <SelectorVariante
              categoria="notebook"
              variantes={variantes}
              unidades={unidades}
              value={variante?.id ?? null}
              onChange={elegirVariante}
              onVarianteCreada={onVarianteCreada}
            />
            <p className="mt-1.5 text-[11px] text-neutral-500">
              {variante
                ? `Definido por la variante ${variante.sku}: el modelo, la memoria, el almacenamiento, la pantalla y la condición salen de acá.`
                : "Obligatoria: elegí una variante o creá una nueva."}
            </p>
          </div>
          <GrillaCampos>
            <Field label="Modelo">
              <Input value={variante?.modelo ?? f.modelo} disabled placeholder="MacBook Air M2" />
            </Field>
            {!varios && (
              <Field label="N.º de serie">
                <Input
                  value={f.numeroSerie}
                  onChange={(e) => set("numeroSerie", e.target.value)}
                  placeholder="Obligatorio (ej. C02XXXXXXX)"
                  aria-required="true"
                />
              </Field>
            )}
            <Field label="CPU">
              <Input
                value={f.cpu}
                onChange={(e) => set("cpu", e.target.value)}
              />
            </Field>
            <Field label="Memoria">
              <Input value={variante?.memoria ?? f.memoria} disabled placeholder="8 GB" />
            </Field>
            <Field label="Almacenamiento">
              <Input
                value={variante?.almacenamiento ?? f.almacenamiento}
                disabled
                placeholder="256 GB SSD"
              />
            </Field>
            <Field label="Placa de video">
              <Input
                value={f.gpu}
                onChange={(e) => set("gpu", e.target.value)}
                placeholder="NVIDIA RTX 4050 6 GB"
              />
            </Field>
            <Field label="Pantalla">
              <Input
                value={variante?.pantalla || f.pantalla}
                disabled={!!variante?.pantalla}
                onChange={(e) => set("pantalla", e.target.value)}
                placeholder="13.6''"
              />
            </Field>
            <Field label="Resolución">
              <Input
                value={f.resolucion}
                onChange={(e) => set("resolucion", e.target.value)}
                placeholder="2560 × 1664"
              />
            </Field>
            <Field label="Color">
              <Input
                value={f.color}
                onChange={(e) => set("color", e.target.value)}
              />
            </Field>
            <Field label="Idioma">
              <Input
                value={f.idioma}
                onChange={(e) => set("idioma", e.target.value)}
              />
            </Field>
            <Field label="Estado">
              <Select
                value={f.estado}
                onChange={(e) => set("estado", e.target.value as CelularStatus)}
              >
                {ESTADOS.map((s) => (
                  <option key={s} value={s}>
                    {celularStatus[s].label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Condición">
              <Select value={condicion} disabled>
                <option value="nuevo">Nueva</option>
                <option value="usado">Usada</option>
              </Select>
            </Field>
            {usado && (
              <Field label="Batería (% de salud)">
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={f.bateria ?? ""}
                  onChange={(e) =>
                    set(
                      "bateria",
                      e.target.value === ""
                        ? null
                        : Math.min(
                            100,
                            Math.max(0, Math.round(Number(e.target.value))),
                          ),
                    )
                  }
                  placeholder="Ej. 87"
                />
              </Field>
            )}
            {usado && (
              <Field label="Ciclos de batería">
                <Input
                  type="number"
                  min={0}
                  value={f.ciclosBateria ?? ""}
                  onChange={(e) =>
                    set(
                      "ciclosBateria",
                      e.target.value === ""
                        ? null
                        : Math.max(0, Math.round(Number(e.target.value))),
                    )
                  }
                  placeholder="Ej. 120"
                />
              </Field>
            )}
            <Field label="Garantía">
              <Input
                value={f.garantia}
                onChange={(e) => set("garantia", e.target.value)}
                placeholder="6 meses"
              />
            </Field>
            <Field label="Costo USD">
              <Input
                type="number"
                value={f.costoUsd}
                onChange={(e) => set("costoUsd", Number(e.target.value))}
              />
            </Field>
            <Field label="Precio USD">
              <Input
                type="number"
                disabled={!!variante && !f.precioPropio}
                value={precioEfectivo}
                onChange={(e) => set("precioUsd", Number(e.target.value))}
              />
            </Field>
            <Field label="Mayorista (U$)">
              <Input
                type="number"
                min={0}
                value={f.precioMayoristaUsd ?? ""}
                placeholder={
                  variante?.precioMayoristaUsd != null
                    ? `De la variante: ${fmtUsd(variante.precioMayoristaUsd)}`
                    : "Opcional"
                }
                title="Precio para ventas mayoristas. Vacío = el de la variante."
                onChange={(e) =>
                  set(
                    "precioMayoristaUsd",
                    e.target.value === "" ? null : Number(e.target.value) || 0,
                  )
                }
              />
            </Field>
          </GrillaCampos>
          {variante && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-neutral-700">
              <input
                type="checkbox"
                className="h-4 w-4 accent-accent"
                checked={f.precioPropio}
                onChange={(e) => {
                  const propio = e.target.checked;
                  setF((p) => ({
                    ...p,
                    precioPropio: propio,
                    precioUsd: propio ? p.precioUsd || variante.precioUsd : variante.precioUsd,
                  }));
                }}
              />
              {varios ? "Precio propio para estas notebooks" : "Precio propio para esta notebook"}
              <span className="text-[11px] text-neutral-500">
                {usado
                  ? "(usada: cada notebook vale según su estado)"
                  : "(si no, sigue al de la variante)"}
              </span>
            </label>
          )}
          {varios && (
            <CampoSeries
              etiqueta="N.º de serie"
              texto={textoSeries}
              onTexto={setTextoSeries}
              revision={lote}
              costoUsd={f.costoUsd}
            />
          )}
          <Field label="Notas">
            <Textarea
              value={f.notas}
              onChange={(e) => set("notas", e.target.value)}
            />
          </Field>
          {edit && <MovimientosLog movimientos={movimientos} />}
        </div>
      </Dialog>
      {!edit && !modoCompra && (
        <ConfirmarAltaDialog
          open={confirmAlta}
          onClose={() => setConfirmAlta(false)}
          onConfirm={submit}
          pending={pending}
          exito={altaOk}
          onExitoTerminado={onClose}
          title="Confirmar ingreso al stock"
          pregunta="¿Agregar esta notebook al inventario? Ingresa en estado «En revisión»."
          confirmLabel="Agregar al stock"
          filas={[
            { label: "Variante", value: variante?.sku ?? "—" },
            { label: "Modelo", value: variante?.modelo ?? f.modelo.trim() },
            { label: "N.º de serie", value: f.numeroSerie.trim() || "—" },
            {
              label: "Condición",
              value: usado
                ? `Usada · batería ${f.bateria ?? "—"}%${f.ciclosBateria != null ? ` · ${f.ciclosBateria} ciclos` : ""}`
                : "Nueva",
            },
            { label: "Costo", value: fmtUsd(f.costoUsd) },
            { label: "Precio", value: fmtUsd(precioEfectivo) },
          ]}
        />
      )}
    </Fragment>
  );
}

function RepuestoFormDialog({
  repuesto,
  open,
  onClose,
  onSubmit,
  onDelete,
  puedeVerCosto,
}: {
  repuesto: Repuesto | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (r: RepuestoInput) => void | Promise<void>;
  onDelete?: () => void;
  /** false para vendedor -- este dialog es siempre "editar un repuesto ya
   * cargado" (el alta/ingreso va por `IngresoDialog`, que no muestra costo
   * existente). */
  puedeVerCosto: boolean;
}) {
  const [f, setF] = useState<Repuesto>(
    repuesto ?? {
      id: "",
      sku: "",
      nombre: "",
      modelo: "",
      stock: 0,
      stockMin: 2,
      costoUsd: 0,
      proveedor: "",
    },
  );
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Repuesto>(k: K, v: Repuesto[K]) =>
    setF((p) => ({ ...p, [k]: v }));
  const valid = !!f.nombre.trim() && f.costoUsd > 0;
  const movimientos = useMovimientos("repuesto", repuesto?.id ?? null);

  return (
    <Fragment>
      <Dialog
        open={open}
        onClose={onClose}
        size="3xl"
        title={repuesto ? `Repuesto · ${repuesto.nombre}` : "Repuesto"}
        description={repuesto ? `${repuesto.modelo} · ${repuesto.sku}` : ""}
        footer={
          <>
            {onDelete && (
              <Button
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
                variant="danger-outline"
                fullOnMobile
                className="sm:mr-auto"
              >
                Eliminar repuesto
              </Button>
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button loading={pending}
              disabled={!valid || pending}
              onClick={() =>
                startTransition(async () => {
                  await onSubmit({
                    sku: f.sku,
                    nombre: f.nombre.trim(),
                    modelo: f.modelo,
                    stock: f.stock,
                    stockMin: f.stockMin,
                    costoUsd: f.costoUsd,
                    proveedor: f.proveedor,
                  });
                })
              }
              variant="primary"
              fullOnMobile
            >
              {pending ? "Guardando…" : "Guardar"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Información general
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Nombre">
                <Input
                  value={f.nombre}
                  onChange={(e) => set("nombre", e.target.value)}
                />
              </Field>
              <Field label="SKU">
                <Input
                  value={f.sku}
                  onChange={(e) => set("sku", e.target.value)}
                />
              </Field>
              <Field label="Modelo">
                <Input
                  value={f.modelo}
                  onChange={(e) => set("modelo", e.target.value)}
                />
              </Field>
              <Field label="Proveedor">
                <Input
                  value={f.proveedor}
                  onChange={(e) => set("proveedor", e.target.value)}
                />
              </Field>
              <Field label="Stock">
                <Input
                  type="number"
                  min={0}
                  value={f.stock}
                  onChange={(e) => set("stock", Number(e.target.value) || 0)}
                />
              </Field>
              <Field label="Stock mínimo">
                <Input
                  type="number"
                  min={0}
                  value={f.stockMin}
                  onChange={(e) => set("stockMin", Number(e.target.value) || 0)}
                />
              </Field>
              {puedeVerCosto && (
                <Field label="Costo (U$)">
                  <Input
                    type="number"
                    min={0}
                    value={f.costoUsd || ""}
                    onChange={(e) =>
                      set("costoUsd", Number(e.target.value) || 0)
                    }
                  />
                </Field>
              )}
            </div>
          </div>

          {repuesto && <MovimientosLog movimientos={movimientos} />}
        </div>
      </Dialog>
      {onDelete && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            onDelete();
          }}
          title="¿Eliminar repuesto?"
          confirmLabel="Eliminar repuesto"
        >
          Se eliminará «{repuesto?.nombre}» del inventario. Esta acción no se
          puede deshacer.
        </ConfirmDialog>
      )}
    </Fragment>
  );
}

function OtroFormDialog({
  item,
  open,
  onClose,
  onSubmit,
  onCambio,
  onDelete,
  puedeVerCosto,
}: {
  item: OtroItem | null;
  open: boolean;
  onClose: () => void;
  onSubmit: (o: OtroItem) => void | Promise<void>;
  /** El producto ya guardado después de cambiar el estado de una unidad. */
  onCambio: (o: OtroItem) => void;
  onDelete?: () => void;
  /** false para vendedor -- este dialog es siempre "editar un producto ya
   * cargado" (el alta/ingreso va por `IngresoDialog`, que no muestra costo
   * existente). Sumar unidades serializadas nuevas desde acá también se
   * oculta -- para eso ya está "Agregar / ingresar producto". */
  puedeVerCosto: boolean;
}) {
  // Producto ya cargado: abre en modo Ver; «Editar» pasa al formulario.
  const [modo, setModo] = useState<"ver" | "editar">("ver");
  const [nombre, setNombre] = useState(item?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(item?.descripcion ?? "");
  const [garantia, setGarantia] = useState(item?.garantia ?? "");
  const categorias = useCategorias();
  // La propia aunque esté desactivada; si no, las activas de Otros.
  const opcionesCategoria = categoriasOtros(categorias).filter(
    (c) => c.activa || c.id === item?.categoriaId,
  );
  const [categoria, setCategoria] = useState<string>(
    item?.categoriaId ?? opcionesCategoria[0]?.id ?? "",
  );
  const pideBateria = !!categorias.find((c) => c.id === categoria)?.pideBateria;
  const serializadoEsperado = serializadoDeCategoria(categorias, categoria);
  const [condicion, setCondicion] = useState(
    (item && !item.serializado ? item.condicion : undefined) ?? "NUEVO",
  );
  const [precioUsd, setPrecioUsd] = useState(item?.precioUsd ?? 0);
  // Categoría con precios en pesos: se edita el precio fijo en $ (el server
  // guarda además su U$ de hoy como referencia).
  const precioEnPesos = categorias.find((c) => c.id === categoria)?.monedaPrecio === "ars";
  const dolarHoy = useDolar().venta;
  const [precioArs, setPrecioArs] = useState(
    item?.precioArs ?? (item ? Math.round(item.precioUsd * dolarHoy) : 0),
  );
  const [serializado, setSerializado] = useState(item?.serializado ?? false);
  const [cantidad, setCantidad] = useState(
    item && !item.serializado ? item.cantidad : 1,
  );
  const [costoUsd, setCostoUsd] = useState(
    item && !item.serializado ? item.costoUsd : 0,
  );
  const [unidadesManual, setUnidadesManual] = useState<DraftUnidad[]>(
    item && item.serializado
      ? item.unidades.map((u) => ({
          serial: u.serial,
          color: u.color ?? "",
          costoUsd: u.costoUsd,
          condicion: u.condicion ?? "NUEVO",
          bateria: u.bateria != null ? String(u.bateria) : "",
          notas: u.notas ?? "",
          estado: u.estado,
        }))
      : [emptyUnidad()],
  );
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkColor, setBulkColor] = useState("");
  const [bulkCosto, setBulkCosto] = useState(0);
  const [pending, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const unidadesLimpias: OtroUnidad[] = unidadesManual
    .filter((u) => u.serial.trim())
    .map((u) => ({
      serial: u.serial.trim(),
      color: u.color.trim() || undefined,
      costoUsd: u.costoUsd,
      condicion: u.condicion,
      bateria: bateriaUnidad(u, pideBateria),
      notas: u.notas.trim() || undefined,
      // Sin esto una unidad vendida o reservada volvía a «disponible» al guardar.
      ...(u.estado ? { estado: u.estado } : {}),
    }));
  const costoPromedio = unidadesLimpias.length
    ? Math.round(
        unidadesLimpias.reduce((a, u) => a + u.costoUsd, 0) /
          unidadesLimpias.length,
      )
    : 0;
  const [cambiando, setCambiando] = useState<{ serial: string; estado: OtroUnidadEstado } | null>(null);
  const [errorEstado, setErrorEstado] = useState<string | null>(null);
  // Se vuelve a pedir el historial cuando cambia el producto (un cambio de
  // estado deja su registro).
  const movimientos = useMovimientos("otro", item?.id ?? null, item);

  async function cambiarEstado(u: OtroUnidad, estado: OtroUnidadEstado) {
    if (!item || cambiando || estado === estadoUnidad(u)) return;
    setErrorEstado(null);
    setCambiando({ serial: u.serial, estado });
    try {
      const r = await setEstadoUnidadOtroAction(item.id, u.serial, estado);
      if (r.ok) {
        onCambio(r.otro);
        // El formulario de «Editar» arranca de estas unidades.
        setUnidadesManual((p) => p.map((x) => (x.serial === u.serial ? { ...x, estado } : x)));
      } else setErrorEstado(r.error);
    } catch {
      setErrorEstado("No se pudo cambiar el estado. Probá de nuevo.");
    } finally {
      setCambiando(null);
    }
  }

  function toggleSerializado(v: boolean) {
    if (v === serializado) return;
    if (v) {
      setUnidadesManual(
        Array.from({ length: Math.max(cantidad, 1) }, () => ({
          ...emptyUnidad(condicion),
          costoUsd,
        })),
      );
    } else {
      setCantidad(Math.max(unidadesLimpias.length, 1));
      setCostoUsd(costoPromedio || 1);
    }
    setSerializado(v);
  }
  const updUnidad = (i: number, patch: Partial<DraftUnidad>) =>
    setUnidadesManual((p) =>
      p.map((u, idx) => (idx === i ? { ...u, ...patch } : u)),
    );
  const addUnidad = () => setUnidadesManual((p) => [...p, emptyUnidad()]);
  const rmUnidad = (i: number) =>
    setUnidadesManual((p) =>
      p.length > 1 ? p.filter((_, idx) => idx !== i) : p,
    );
  const loteBulk = revisarSeries(bulkText, {
    enStock: unidadesLimpias.filter((u) => u.estado !== "vendido").map((u) => u.serial),
    enCompra: [],
  });
  function aplicarBulk() {
    const nuevas = loteBulk.series
      .map((serial) => ({ ...emptyUnidad(), serial, color: bulkColor, costoUsd: bulkCosto }));
    if (!nuevas.length || loteBulk.problemas.length > 0) return;
    setUnidadesManual((p) => [...p.filter((u) => u.serial.trim()), ...nuevas]);
    setBulkText("");
    setBulkOpen(false);
  }

  const valid =
    !!nombre.trim() &&
    (precioEnPesos ? precioArs > 0 : precioUsd > 0) &&
    (serializado
      ? unidadesLimpias.length > 0 &&
        unidadesLimpias.every((u) => u.costoUsd > 0)
      : cantidad > 0 && costoUsd > 0);

  if (item && modo === "ver") {
    const cat = nombreCategoria(categorias, item.categoriaId);
    const enStock = item.serializado ? item.unidades.filter(unidadEnStock) : [];
    const stock = item.serializado ? enStock.length : item.cantidad;
    const costoU = item.serializado
      ? enStock.length
        ? enStock.reduce((a, u) => a + u.costoUsd, 0) / enStock.length
        : 0
      : item.costoUsd;
    const conBateria = item.serializado && item.unidades.some((u) => u.bateria != null);
    return (
      <Dialog
        open={open}
        onClose={onClose}
        size="lg"
        title="Producto"
        footer={
          <>
            <Button variant="outline" fullOnMobile onClick={onClose}>
              Cerrar
            </Button>
            <Button variant="primary" icon={Pencil} fullOnMobile onClick={() => setModo("editar")}>
              Editar
            </Button>
          </>
        }
      >
        <VerEquipo
          sku={item.nombre}
          subtitulo={`${cat} · ${item.serializado ? "serializado" : "por cantidad"}`}
          chip={
            <span className="whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium tabular-nums text-neutral-700">
              {stock} {stock === 1 ? "ud" : "uds"}
            </span>
          }
          ventaUsd={item.precioUsd}
          ventaHint={item.precioArs != null ? `${fmtArs(item.precioArs)} fijo · por unidad` : "por unidad"}
          costoUsd={puedeVerCosto ? costoU : null}
          costoHint={item.serializado ? "promedio" : "por unidad"}
          tituloDatos="Datos del producto"
          datos={[
            { label: "Categoría", valor: cat },
            ...(item.serializado ? [] : [{ label: "Condición", valor: item.condicion || "—" }]),
            { label: "Garantía", valor: item.garantia?.trim() || "La del negocio" },
            { label: "Stock", valor: `${stock} ${stock === 1 ? "ud" : "uds"}` },
            ...(puedeVerCosto ? [{ label: "Costo", valor: fmtUsd(costoU * stock) }] : []),
            { label: "Venta", valor: fmtUsd(item.precioUsd * stock) },
          ]}
          notas={item.descripcion}
          movimientos={movimientos}
        >
          {item.serializado && item.unidades.length > 0 && (
            <>
              <TituloSeccion>Unidades</TituloSeccion>
              <p className="mb-2 text-xs text-neutral-600">Tocá el estado de una unidad para cambiarlo.</p>
              {errorEstado && (
                <p role="alert" className="mb-2 text-[13px] text-red-600">
                  {errorEstado}
                </p>
              )}
              <div className="overflow-x-auto rounded-xl border border-neutral-200">
                <table className="w-full text-[12.5px]">
                  <thead>
                    <tr className="text-[10px]">
                      <th className="px-2 py-1.5">Serie</th>
                      <th className="px-2 py-1.5">Estado</th>
                      <th className="px-2 py-1.5">Cond.</th>
                      {conBateria && <th className="px-2 py-1.5">Bat.</th>}
                      <th className="px-2 py-1.5">Color</th>
                      {puedeVerCosto && <th className="px-2 py-1.5">Costo</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {item.unidades.map((u, i) => (
                      <tr key={`${u.serial}-${i}`} title={u.notas || undefined}>
                        <td className="px-2 py-1.5 font-mono text-xs">{u.serial}</td>
                        <td className="px-2 py-1.5">
                          {estadoUnidad(u) === "vendido" ? (
                            <ChipEstado estado="vendido" />
                          ) : (
                            <SelectEstado
                              compacto
                              etiqueta={`Estado de ${u.serial}`}
                              value={cambiando?.serial === u.serial ? cambiando.estado : estadoUnidad(u)}
                              disabled={cambiando !== null}
                              opciones={ESTADOS_UNIDAD_OTRO}
                              onChange={(e) => cambiarEstado(u, e)}
                            />
                          )}
                        </td>
                        <td className="px-2 py-1.5">{u.condicion || "—"}</td>
                        {conBateria && <td className="px-2 py-1.5 tabular-nums">{u.bateria != null ? `${u.bateria}%` : "—"}</td>}
                        <td className="px-2 py-1.5">{u.color || "—"}</td>
                        {puedeVerCosto && <td className="whitespace-nowrap px-2 py-1.5 tabular-nums">{fmtUsd(u.costoUsd)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </VerEquipo>
      </Dialog>
    );
  }

  return (
    <Fragment>
      <Dialog
        open={open}
        onClose={onClose}
        size="3xl"
        title={item ? `Producto · ${item.nombre}` : "Producto"}
        description={item ? nombreCategoria(categorias, item.categoriaId) : ""}
        footer={
          <>
            {onDelete && (
              <Button
                icon={Trash2}
                onClick={() => setConfirmDelete(true)}
                variant="danger-outline"
                fullOnMobile
                className="sm:mr-auto"
              >
                Eliminar producto
              </Button>
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button loading={pending}
              disabled={!valid || !item || pending}
              onClick={() =>
                item &&
                startTransition(async () => {
                  await onSubmit({
                    id: item.id,
                    nombre: nombre.trim(),
                    descripcion: descripcion.trim() || undefined,
                    garantia: garantia.trim(),
                    categoriaId: categoria,
                    condicion: serializado ? undefined : condicion,
                    precioUsd,
                    precioArs: precioEnPesos ? precioArs : undefined,
                    ...(serializado
                      ? { serializado: true, unidades: unidadesLimpias }
                      : { serializado: false, cantidad, costoUsd }),
                  });
                })
              }
              variant="primary"
              fullOnMobile
            >
              {pending ? "Guardando…" : "Guardar"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Información general
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Nombre">
                <Input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                />
              </Field>
              <Field label="Categoría">
                <Select
                  value={categoria}
                  onChange={(e) => {
                    setCategoria(e.target.value);
                    const esperado = serializadoDeCategoria(categorias, e.target.value);
                    if (esperado !== undefined) toggleSerializado(esperado);
                  }}
                >
                  {opcionesCategoria.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                      {c.activa ? "" : " (desactivada)"}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Serializado">
                {/* Lo decide la categoría: cambiar de categoría a una del otro
                    modo convierte el producto (hay que completar las series).
                    Un producto viejo que no sigue a su categoría se puede
                    ajustar desde acá. */}
                {serializadoEsperado === undefined || serializadoEsperado === serializado ? (
                  <ModoDeCategoria serializado={serializado} />
                ) : (
                  <Button
                    variant="tonal"
                    size="sm"
                    className="h-9 w-full"
                    onClick={() => toggleSerializado(serializadoEsperado)}
                  >
                    {serializadoEsperado ? "Pasar a serializado" : "Pasar a por cantidad"}
                  </Button>
                )}
              </Field>
              <Field
                label="Descripción"
                className="col-span-1 sm:col-span-2 lg:col-span-3"
              >
                <Input
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Opcional"
                />
              </Field>
              <Field label="Garantía">
                <Input
                  value={garantia}
                  maxLength={GARANTIA_PRODUCTO_MAX}
                  onChange={(e) => setGarantia(e.target.value)}
                  placeholder="Del negocio"
                />
              </Field>
              {puedeVerCosto && (
                <Field label="Costo (U$)">
                  {serializado ? (
                    <div className="flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-500">
                      {fmtUsd(costoPromedio)} prom.
                    </div>
                  ) : (
                    <Input
                      type="number"
                      min={0}
                      value={costoUsd || ""}
                      onChange={(e) => setCostoUsd(Number(e.target.value) || 0)}
                    />
                  )}
                </Field>
              )}
              {precioEnPesos ? (
                <Field label="Venta ($)">
                  <Input
                    type="number"
                    min={0}
                    value={precioArs || ""}
                    onChange={(e) => setPrecioArs(Math.round(Number(e.target.value)) || 0)}
                  />
                </Field>
              ) : (
                <Field label="Venta (U$)">
                  <Input
                    type="number"
                    min={0}
                    value={precioUsd || ""}
                    onChange={(e) => setPrecioUsd(Number(e.target.value) || 0)}
                  />
                </Field>
              )}
              <Field label="Cantidad">
                {serializado ? (
                  <div className="flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-500">
                    {unidadesLimpias.length}
                  </div>
                ) : (
                  <Input
                    type="number"
                    min={0}
                    value={cantidad}
                    onChange={(e) => setCantidad(Number(e.target.value) || 0)}
                  />
                )}
              </Field>
              {!serializado && (
                <Field label="Condición">
                  <Select value={condicion} onChange={(e) => setCondicion(e.target.value)}>
                    {CONDICIONES_CELULAR.map((c) => (
                      <option key={c} value={c}>
                        {condicionVarianteLabel(c)}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {serializado && (
                <Field
                  label="Unidades"
                  className="col-span-1 sm:col-span-2 lg:col-span-3"
                >
                  <div className="space-y-2">
                    <div className="hidden items-center gap-2 px-1 sm:flex text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                      <span className="flex-1">Serial</span>
                      <span className="w-28 text-center">Color</span>
                      <span className="w-24 text-center">Condición</span>
                      {pideBateria && <span className="w-20 text-center">Batería %</span>}
                      {puedeVerCosto && (
                        <span className="w-24 text-center">Costo</span>
                      )}
                      <span className="w-9" />
                    </div>
                    {unidadesManual.map((u, i) => (
                      <div key={i} className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                        <Input
                          className="w-full sm:w-auto sm:min-w-0 sm:flex-1"
                          value={u.serial}
                          onChange={(e) =>
                            updUnidad(i, { serial: e.target.value })
                          }
                          placeholder={`Serial ${i + 1}`}
                        />
                        <Input
                          className="min-w-0 flex-1 basis-28 sm:w-28 sm:flex-none"
                          value={u.color}
                          onChange={(e) =>
                            updUnidad(i, { color: e.target.value })
                          }
                          placeholder="Color"
                        />
                        <Select
                          className="w-24 shrink-0"
                          value={u.condicion}
                          aria-label={`Condición de la unidad ${i + 1}`}
                          onChange={(e) => updUnidad(i, { condicion: e.target.value })}
                        >
                          {CONDICIONES_CELULAR.map((c) => (
                            <option key={c} value={c}>
                              {condicionVarianteLabel(c)}
                            </option>
                          ))}
                        </Select>
                        {pideBateria && (
                          <Input
                            className="w-20 shrink-0"
                            type="number"
                            min={0}
                            max={100}
                            value={esCelularNuevo(u.condicion) ? "" : u.bateria}
                            disabled={esCelularNuevo(u.condicion)}
                            placeholder={esCelularNuevo(u.condicion) ? "—" : "%"}
                            aria-label={`Batería de la unidad ${i + 1}`}
                            onChange={(e) => updUnidad(i, { bateria: e.target.value })}
                          />
                        )}
                        {puedeVerCosto && (
                          <Input
                            className="w-24"
                            type="number"
                            min={0}
                            value={u.costoUsd || ""}
                            placeholder="U$"
                            onChange={(e) =>
                              updUnidad(i, {
                                costoUsd: Number(e.target.value) || 0,
                              })
                            }
                          />
                        )}
                        <IconButton
                          aria-label="Quitar"
                          icon={Trash2}
                          variant="danger-ghost"
                          size="lg"
                          onClick={() => rmUnidad(i)}
                          disabled={unidadesManual.length === 1}
                        />
                      </div>
                      <Input
                        value={u.notas}
                        onChange={(e) => updUnidad(i, { notas: e.target.value })}
                        placeholder="Observaciones (opcional)"
                        aria-label={`Observaciones de la unidad ${i + 1}`}
                      />
                      </div>
                    ))}
                  </div>
                  {puedeVerCosto ? (
                    <div className="mt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={addUnidad}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        + Agregar unidad
                      </button>
                      <button
                        type="button"
                        onClick={() => setBulkOpen((v) => !v)}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        {bulkOpen ? "Cerrar varios iguales" : "+ Varios iguales"}
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-neutral-500">
                      Para sumar unidades nuevas usá «Agregar / ingresar
                      producto».
                    </p>
                  )}
                  {puedeVerCosto && bulkOpen && (
                    <div className="mt-2 space-y-2 rounded-lg border border-dashed border-neutral-200 p-3">
                      <CampoSeries
                        etiqueta="N.º de serie"
                        texto={bulkText}
                        onTexto={setBulkText}
                        revision={loteBulk}
                        costoUsd={bulkCosto}
                      />
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Input
                          value={bulkColor}
                          onChange={(e) => setBulkColor(e.target.value)}
                          placeholder="Color (opcional)"
                        />
                        <Input
                          type="number"
                          min={0}
                          value={bulkCosto || ""}
                          onChange={(e) =>
                            setBulkCosto(Number(e.target.value) || 0)
                          }
                          placeholder="Costo c/u (U$)"
                        />
                        <Button
                          type="button"
                          onClick={aplicarBulk}
                          disabled={!loteBulk.series.length || loteBulk.problemas.length > 0}
                        >
                          Agregar unidades
                        </Button>
                      </div>
                    </div>
                  )}
                </Field>
              )}
            </div>
          </div>

          {item && <MovimientosLog movimientos={movimientos} />}
        </div>
      </Dialog>
      {onDelete && (
        <ConfirmDialog
          open={confirmDelete}
          onClose={() => setConfirmDelete(false)}
          onConfirm={() => {
            setConfirmDelete(false);
            onDelete();
          }}
          title="¿Eliminar producto?"
          confirmLabel="Eliminar producto"
        >
          Se eliminará «{item?.nombre}» del inventario. Esta acción no se puede
          deshacer.
        </ConfirmDialog>
      )}
    </Fragment>
  );
}

type DraftUnidad = {
  serial: string;
  color: string;
  costoUsd: number;
  condicion: string;
  /** "" = sin dato; solo si la categoría pide batería y no es NUEVO. */
  bateria: string;
  notas: string;
  /** Al editar: el estado de la unidad (vendida/reservada) se conserva. */
  estado?: OtroUnidad["estado"];
};
const emptyUnidad = (condicion = "NUEVO"): DraftUnidad => ({
  serial: "",
  color: "",
  costoUsd: 0,
  condicion,
  bateria: "",
  notas: "",
});
/** Batería de una unidad de Otros: solo si la categoría la pide y no es
 * NUEVO (plan 030). `undefined` = no aplica o sin dato. */
const bateriaUnidad = (u: Pick<DraftUnidad, "bateria" | "condicion">, pide: boolean) =>
  pide && !esCelularNuevo(u.condicion) && u.bateria.trim() !== ""
    ? Math.max(0, Math.min(100, Math.round(Number(u.bateria) || 0)))
    : undefined;

/** Valores del selector de categoría de `IngresoDialog` para las categorías
 * fijas (no son ids de `categorias_inventario` de Otros). */
const TIPO_FIJO = { celular: "tipo:celular", notebook: "tipo:notebook" } as const;

export function IngresoDialog({
  open,
  onClose,
  titulo,
  categoria,
  defaultId,
  existentes,
  onIngreso,
  onNuevo,
  modoCompra = false,
  categoriaInicial,
  onTipoFijo,
  ocupadas = SIN_OCUPADAS,
}: {
  open: boolean;
  onClose: () => void;
  titulo: string;
  categoria?: boolean;
  defaultId?: string;
  existentes: { id: string; label: string; serializado?: boolean; categoriaId?: string }[];
  /** Otros: categoría con la que arranca un producto nuevo (desde la pestaña
   * de esa categoría). */
  categoriaInicial?: string;
  onIngreso: (
    id: string,
    cantidad: number,
    precioCompra: number,
    unidades?: OtroUnidad[],
  ) => void | Promise<void>;
  onNuevo: (
    nombre: string,
    precioCompra: number,
    cantidad: number,
    /** Otros: `CategoriaInventario.id`. */
    cat?: string,
    unidades?: OtroUnidad[],
    precioVenta?: number,
    /** Otros por cantidad: condición del producto. */
    condicion?: string,
    /** Otros: garantía del producto ("" = la del negocio). */
    garantia?: string,
  ) => void | Promise<void>;
  /** Plan 025: el formulario se usa para armar el carrito de una compra.
   * `onSubmit` solo agrega el ítem (no guarda) y el dialog se cierra, sin el
   * paso de «Confirmar ingreso al stock». */
  modoCompra?: boolean;
  /** Compras: suma Celulares/Notebooks (con el nombre de la tienda) al
   * selector de categoría; elegirlas abre su propio formulario. Sin esto el
   * usuario no las encuentra ahí (reporte 03/12: «no aparece Macbooks»). */
  onTipoFijo?: (tipo: "celular" | "notebook") => void;
  /** Series que no se pueden repetir en «Varios iguales». */
  ocupadas?: SeriesOcupadas;
}) {
  const [modo, setModo] = useState<"nuevo" | "existente">(
    existentes.length ? "existente" : "nuevo",
  );
  const [sel, setSel] = useState(defaultId ?? existentes[0]?.id ?? "");
  const [nombre, setNombre] = useState("");
  // Otros (plan 030): categorías activas de la tienda; la elegida define si
  // arranca por unidad con serie y si pide batería.
  const todasCategorias = useCategorias();
  const categoriasActivas = categoriasOtros(todasCategorias, true);
  const catInicial =
    categoriasActivas.find((c) => c.id === categoriaInicial) ?? categoriasActivas[0];
  const [cat, setCat] = useState<string>(catInicial?.id ?? "");
  const [serializadoNuevo, setSerializadoNuevo] = useState(
    categoria ? catInicial?.vendePor === "unidad" : false,
  );
  const [condicionNuevo, setCondicionNuevo] = useState("NUEVO");
  const [cantidad, setCantidad] = useState(1);
  const [precio, setPrecio] = useState(0);
  const [precioVenta, setPrecioVenta] = useState(0);
  const [garantiaNuevo, setGarantiaNuevo] = useState("");
  // Categoría con precios en pesos: el precio de venta se carga en $ (fijo).
  const precioVentaEnPesos =
    categoriasActivas.find((c) => c.id === cat)?.monedaPrecio === "ars";
  const [pending, startTransition] = useTransition();
  const [confirmIngreso, setConfirmIngreso] = useState(false);
  const [ingresoOk, setIngresoOk] = useState(false);

  const [varios, setVarios] = useState(false);
  const [unidadesManual, setUnidadesManual] = useState<DraftUnidad[]>([
    emptyUnidad(),
  ]);
  const [bulkSeriales, setBulkSeriales] = useState("");
  const [bulkColor, setBulkColor] = useState("");
  const [bulkCosto, setBulkCosto] = useState(0);

  const [bulkCondicion, setBulkCondicion] = useState("NUEVO");
  const [bulkBateria, setBulkBateria] = useState("");
  const lote = revisarSeries(bulkSeriales, ocupadas);

  const locked = !!defaultId;
  const existenteSel = existentes.find((x) => x.id === sel);
  const esSerializado =
    modo === "existente" ? !!existenteSel?.serializado : serializadoNuevo;
  const categoriaElegida = categoriasActivas.find(
    (c) => c.id === (modo === "existente" ? existenteSel?.categoriaId : cat),
  );
  const pideBateria = !!categoria && !!categoriaElegida?.pideBateria;

  const unidadesFinal: OtroUnidad[] =
    varios
      ? lote.series.map((serial) => ({
          serial,
          color: bulkColor.trim() || undefined,
          costoUsd: bulkCosto,
          ...(categoria
            ? {
                condicion: bulkCondicion,
                bateria: bateriaUnidad({ condicion: bulkCondicion, bateria: bulkBateria }, pideBateria),
              }
            : {}),
        }))
      : unidadesManual
          .filter((u) => u.serial.trim())
          .map((u) => ({
            serial: u.serial.trim(),
            color: u.color.trim() || undefined,
            costoUsd: u.costoUsd,
            ...(categoria
              ? {
                  condicion: u.condicion,
                  bateria: bateriaUnidad(u, pideBateria),
                  notas: u.notas.trim() || undefined,
                }
              : {}),
          }));
  const costoPromedioNuevos = unidadesFinal.length
    ? Math.round(
        unidadesFinal.reduce((a, u) => a + u.costoUsd, 0) /
          unidadesFinal.length,
      )
    : 0;

  const updUnidad = (i: number, patch: Partial<DraftUnidad>) =>
    setUnidadesManual((p) =>
      p.map((u, idx) => (idx === i ? { ...u, ...patch } : u)),
    );
  const addUnidad = () => setUnidadesManual((p) => [...p, emptyUnidad()]);
  const rmUnidad = (i: number) =>
    setUnidadesManual((p) =>
      p.length > 1 ? p.filter((_, idx) => idx !== i) : p,
    );

  // Batería obligatoria en las usadas si la categoría la pide (mismo
  // criterio que celulares).
  const faltaBateria =
    pideBateria &&
    (varios
      ? !esCelularNuevo(bulkCondicion) && bulkBateria.trim() === ""
      : unidadesManual.some(
          (u) => u.serial.trim() && !esCelularNuevo(u.condicion) && u.bateria.trim() === "",
        ));
  const valid =
    (modo === "existente" ? !!sel : !!nombre.trim() && (!categoria || !!cat)) &&
    (modo === "nuevo" && categoria ? precioVenta > 0 : true) &&
    !faltaBateria &&
    (esSerializado
      ? unidadesFinal.length > 0 &&
        unidadesFinal.every((u) => u.costoUsd > 0) &&
        (!varios || lote.problemas.length === 0)
      : cantidad > 0 && precio > 0);

  const unidadesTotal = esSerializado ? unidadesFinal.length : cantidad;
  const costoTotal = esSerializado
    ? unidadesFinal.reduce((a, u) => a + u.costoUsd, 0)
    : cantidad * precio;

  async function ingresar() {
    if (modo === "existente") {
      await onIngreso(
        sel,
        esSerializado ? unidadesFinal.length : cantidad,
        esSerializado ? costoPromedioNuevos : precio,
        esSerializado ? unidadesFinal : undefined,
      );
    } else {
      await onNuevo(
        nombre.trim(),
        esSerializado ? costoPromedioNuevos : precio,
        esSerializado ? unidadesFinal.length : cantidad,
        categoria ? cat : undefined,
        esSerializado ? unidadesFinal : undefined,
        categoria ? precioVenta : undefined,
        categoria && !esSerializado ? condicionNuevo : undefined,
        categoria ? garantiaNuevo : undefined,
      );
    }
  }

  function submit() {
    startTransition(async () => {
      try {
        await ingresar();
        if (modoCompra) onClose();
        else setIngresoOk(true);
      } catch (e) {
        setConfirmIngreso(false);
        throw e;
      }
    });
  }

  return (
    <Fragment>
    <Dialog
      open={open}
      onClose={onClose}
      size="3xl"
      formulario
      title={
        modoCompra
          ? `Agregar ${titulo} a la compra`
          : locked
            ? "Reponer stock"
            : `Agregar / ingresar ${titulo}`
      }
      description={
        locked
          ? (existenteSel?.label ?? "")
          : "Sumá unidades a un ítem existente o creá uno nuevo."
      }
      footer={
        <>
          <Button onClick={onClose} variant="outline" fullOnMobile>
            Cancelar
          </Button>
          <Button
            disabled={!valid || pending}
            onClick={() => (modoCompra ? submit() : setConfirmIngreso(true))}
            variant="primary"
            fullOnMobile
          >
            {pending
              ? "Guardando…"
              : modoCompra
                ? botonCompra(esSerializado && varios, unidadesFinal.length)
                : locked
                ? "Reponer"
                : modo === "existente"
                  ? "Ingresar stock"
                  : "Crear"}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {!locked && (
          <div className="flex rounded-lg border border-neutral-200 p-0.5">
            {(["existente", "nuevo"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={m === "existente" && existentes.length === 0}
                onClick={() => setModo(m)}
                className={cn(
                  "flex-1 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors disabled:opacity-40",
                  modo === m
                    ? "bg-accent-soft text-accent"
                    : "text-neutral-500 hover:bg-neutral-50",
                )}
              >
                {m === "existente" ? "Sumar a existente" : "Nuevo"}
              </button>
            ))}
          </div>
        )}

        {modo === "existente" ? (
          <Field label={titulo}>
            {locked ? (
              <div className="flex h-9 items-center rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-700">
                {existenteSel?.label}
                {existenteSel?.serializado ? " (serializado)" : ""}
              </div>
            ) : (
              <Select value={sel} onChange={(e) => setSel(e.target.value)}>
                {existentes.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                    {x.serializado ? " (serializado)" : ""}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        ) : (
          <>
            <Field label="Nombre">
              <Input
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder={
                  categoria ? "iPad 10ma gen 64GB" : "Pantalla OLED iPhone 14"
                }
              />
            </Field>
            {categoria && (
              <GrillaCampos>
                <Field label="Categoría">
                  <Select
                    value={cat}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (onTipoFijo && (v === TIPO_FIJO.celular || v === TIPO_FIJO.notebook)) {
                        onTipoFijo(v === TIPO_FIJO.celular ? "celular" : "notebook");
                        return;
                      }
                      setCat(v);
                      const c = categoriasActivas.find((x) => x.id === v);
                      if (c) setSerializadoNuevo(c.vendePor === "unidad");
                    }}
                  >
                    {onTipoFijo &&
                      (["celular", "notebook"] as const).map((t) => (
                        <option key={t} value={TIPO_FIJO[t]}>
                          {nombreTipo(todasCategorias, t)}
                        </option>
                      ))}
                    {categoriasActivas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Serializado">
                  {/* Lo decide la categoría (Configuración → Categorías). */}
                  <ModoDeCategoria serializado={serializadoNuevo} />
                </Field>
                <Field label={precioVentaEnPesos ? "Precio de venta ($)" : "Precio de venta (U$)"}>
                  <Input
                    type="number"
                    min={0}
                    value={precioVenta || ""}
                    onChange={(e) =>
                      setPrecioVenta(Number(e.target.value) || 0)
                    }
                    placeholder="Lo que paga el cliente"
                  />
                </Field>
                <Field label="Garantía">
                  <Input
                    value={garantiaNuevo}
                    maxLength={GARANTIA_PRODUCTO_MAX}
                    onChange={(e) => setGarantiaNuevo(e.target.value)}
                    placeholder="Del negocio"
                  />
                </Field>
                {!serializadoNuevo && (
                  <Field label="Condición">
                    <Select value={condicionNuevo} onChange={(e) => setCondicionNuevo(e.target.value)}>
                      {CONDICIONES_CELULAR.map((c) => (
                        <option key={c} value={c}>
                          {condicionVarianteLabel(c)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                )}
              </GrillaCampos>
            )}
          </>
        )}

        {esSerializado ? (
          <div className="space-y-3">
            <SelectorLote
              varios={varios}
              onCambiar={setVarios}
              icon={Package}
              uno={{ titulo: "Uno por uno", detalle: "Cada unidad con sus propios datos" }}
            />

            {!varios ? (
              <Field label="Unidades">
                <div className="space-y-2">
                  <div className="hidden items-center gap-2 px-1 sm:flex text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
                    <span className="flex-1">Serial</span>
                    <span className="w-28 text-center">Color</span>
                    {categoria && <span className="w-24 text-center">Condición</span>}
                    {pideBateria && <span className="w-20 text-center">Batería %</span>}
                    <span className="w-24 text-center">Costo</span>
                    <span className="w-9" />
                  </div>
                  {unidadesManual.map((u, i) => (
                    <div key={i} className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <Input
                        className="w-full sm:w-auto sm:min-w-0 sm:flex-1"
                        value={u.serial}
                        onChange={(e) =>
                          updUnidad(i, { serial: e.target.value })
                        }
                        placeholder={`Serial ${i + 1}`}
                      />
                      <Input
                        className="min-w-0 flex-1 basis-28 sm:w-28 sm:flex-none"
                        value={u.color}
                        onChange={(e) =>
                          updUnidad(i, { color: e.target.value })
                        }
                        placeholder="Color"
                      />
                      {categoria && (
                        <Select
                          className="w-24 shrink-0"
                          value={u.condicion}
                          aria-label={`Condición de la unidad ${i + 1}`}
                          onChange={(e) => updUnidad(i, { condicion: e.target.value })}
                        >
                          {CONDICIONES_CELULAR.map((c) => (
                            <option key={c} value={c}>
                              {condicionVarianteLabel(c)}
                            </option>
                          ))}
                        </Select>
                      )}
                      {pideBateria && (
                        <Input
                          className="w-20 shrink-0"
                          type="number"
                          min={0}
                          max={100}
                          value={esCelularNuevo(u.condicion) ? "" : u.bateria}
                          disabled={esCelularNuevo(u.condicion)}
                          placeholder={esCelularNuevo(u.condicion) ? "—" : "%"}
                          aria-label={`Batería de la unidad ${i + 1}`}
                          onChange={(e) => updUnidad(i, { bateria: e.target.value })}
                        />
                      )}
                      <Input
                        className="w-24"
                        type="number"
                        min={0}
                        value={u.costoUsd || ""}
                        placeholder="U$"
                        onChange={(e) =>
                          updUnidad(i, {
                            costoUsd: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <IconButton
                        aria-label="Quitar"
                        icon={Trash2}
                        variant="danger-ghost"
                        size="lg"
                        onClick={() => rmUnidad(i)}
                        disabled={unidadesManual.length === 1}
                      />
                    </div>
                    {categoria && (
                      <Input
                        value={u.notas}
                        onChange={(e) => updUnidad(i, { notas: e.target.value })}
                        placeholder="Observaciones (opcional)"
                        aria-label={`Observaciones de la unidad ${i + 1}`}
                      />
                    )}
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={addUnidad}
                  className="mt-2 text-xs font-medium text-accent hover:underline"
                >
                  + Agregar unidad
                </button>
              </Field>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <Field label="Color (para todos)">
                    <Input
                      value={bulkColor}
                      onChange={(e) => setBulkColor(e.target.value)}
                      placeholder="Opcional"
                    />
                  </Field>
                  {categoria && (
                    <Field label="Condición (para todos)">
                      <Select value={bulkCondicion} onChange={(e) => setBulkCondicion(e.target.value)}>
                        {CONDICIONES_CELULAR.map((c) => (
                          <option key={c} value={c}>
                            {condicionVarianteLabel(c)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {pideBateria && (
                    <Field label="Batería (para todos)">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={esCelularNuevo(bulkCondicion) ? "" : bulkBateria}
                        disabled={esCelularNuevo(bulkCondicion)}
                        placeholder={esCelularNuevo(bulkCondicion) ? "No aplica" : "%"}
                        onChange={(e) => setBulkBateria(e.target.value)}
                      />
                    </Field>
                  )}
                  <Field label="Costo c/u (U$)">
                    <Input
                      type="number"
                      min={0}
                      value={bulkCosto || ""}
                      onChange={(e) =>
                        setBulkCosto(Number(e.target.value) || 0)
                      }
                    />
                  </Field>
                </div>
                <CampoSeries
                  etiqueta="N.º de serie"
                  texto={bulkSeriales}
                  onTexto={setBulkSeriales}
                  revision={lote}
                  costoUsd={bulkCosto}
                />
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <Field label="Cantidad">
              <Input
                type="number"
                min={1}
                value={cantidad}
                onChange={(e) => setCantidad(Number(e.target.value) || 1)}
              />
            </Field>
            <Field label="Precio compra (U$)">
              <Input
                type="number"
                min={0}
                value={precio || ""}
                onChange={(e) => setPrecio(Number(e.target.value) || 0)}
              />
            </Field>
          </div>
        )}
      </div>
    </Dialog>
    {!modoCompra && (
    <ConfirmarAltaDialog
      open={confirmIngreso}
      onClose={() => setConfirmIngreso(false)}
      onConfirm={submit}
      pending={pending}
      exito={ingresoOk}
      onExitoTerminado={onClose}
      title="Confirmar ingreso al stock"
      pregunta={
        modo === "existente"
          ? `¿Sumar ${unidadesTotal} unidad${unidadesTotal === 1 ? "" : "es"} al stock?`
          : `¿Crear «${nombre.trim()}» y cargar ${unidadesTotal} unidad${unidadesTotal === 1 ? "" : "es"}?`
      }
      confirmLabel={locked ? "Reponer" : "Confirmar ingreso"}
      filas={[
        {
          label: titulo.charAt(0).toUpperCase() + titulo.slice(1),
          value:
            modo === "existente" ? (existenteSel?.label ?? "—") : nombre.trim(),
        },
        ...(modo === "nuevo" && categoria
          ? [
              { label: "Categoría", value: categoriaElegida?.nombre ?? "—" },
              {
                label: "Precio de venta",
                value: precioVentaEnPesos ? fmtArs(precioVenta) : fmtUsd(precioVenta),
              },
            ]
          : []),
        { label: "Unidades", value: unidadesTotal },
        { label: "Costo total", value: fmtUsd(costoTotal) },
      ]}
    />
    )}
    </Fragment>
  );
}

/** Las 4 tarjetas de Celulares / Notebooks / Otros: Unidades · Costo ·
 * Venta · Ganancia, sobre lo que está en stock (`ResumenStock`). Sin permiso
 * de costo (vendedor): Unidades · Venta · Disponibles · Reservados. */
function TarjetasStock({ r, puedeVerCosto }: { r: ResumenStock; puedeVerCosto: boolean }) {
  return (
    <>
      <StatCard
        align="left"
        label="Unidades"
        value={r.unidades}
        hint={r.reservados ? `${plural(r.disponibles, "disponible")} · ${plural(r.reservados, "reservada")}` : "en stock"}
      />
      {puedeVerCosto && (
        <StatCard
          align="left"
          label="Costo"
          value={fmtUsd(r.costo)}
          hint={r.sinCosto ? `${r.sinCosto} sin costo cargado` : "del stock"}
        />
      )}
      <StatCard align="left" label="Venta" value={fmtUsd(r.venta)} hint="precio de lista" />
      {puedeVerCosto ? (
        <StatCard
          align="left"
          label="Ganancia"
          value={fmtUsd(r.ganancia)}
          hint={r.margenPct === null ? "si se vende todo" : `margen ${fmtPorc(r.margenPct, 1)}`}
          valueClassName={r.ganancia < 0 ? "text-red-600" : undefined}
        />
      ) : (
        <>
          <StatCard align="left" label="Disponibles" value={r.disponibles} hint="para vender" />
          <StatCard align="left" label="Reservados" value={r.reservados} hint="turno pendiente" />
        </>
      )}
    </>
  );
}
