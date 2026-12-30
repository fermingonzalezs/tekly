"use client";

import { AccionIcono } from "@/components/ui/accion-icono";
import { ConNombre } from "@/components/ui/con-nombre";
import { IconoCategoria } from "@/components/ui/icono-categoria";
import { TiendaTag } from "@/components/ui/tienda-tag";

import { InputFecha } from "@/components/ui/input-fecha";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Plus,
  Trash2,
  Check,
  FileText,
  ShieldCheck,
  Printer,
  Search,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Repeat,
  X,
  ArrowRight,
  DollarSign,
  Smartphone,
  Undo2,
} from "lucide-react";
import { registrarCambioAction } from "./actions";
import {
  DESTINO_TEXTO,
  destinoDevuelto,
  diferenciaSugerida,
  errorCambio,
  itemCambiable,
  type DiferenciaTipo,
} from "@/lib/cambios";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, GrillaCampos, Input, Select, Textarea } from "@/components/ui/field";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { SeccionTabla } from "@/components/ui/seccion-tabla";
import {
  GraficoBarrasVerticales,
  GraficoDona,
} from "@/components/seccion/graficos";
import { Pagination } from "@/components/ui/pagination";
import { MenuAcciones, type AccionMenu } from "@/components/ui/menu-acciones";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { VentaConfirmada } from "@/components/ui/venta-confirmada";
import { ChecklistEditor, CHECKLIST_VACIO } from "@/components/ui/checklist-editor";
import {
  ReciboImprimir,
  ReciboLineas,
  ReciboGarantiaItems,
  ReciboNota,
  ReciboNotaLista,
  type ReciboPagina,
} from "@/components/recibos/recibo";
import {
  medioPago as medioPagoCfg,
  dotClass,
  MEDIOS_CAJA,
  CONDICIONES_CELULAR,
  esCelularNuevo,
  ALMACENAMIENTOS_CELULAR,
} from "@/lib/status";
import { erroresCanje, resumenCanje } from "@/lib/canje";
import { CanjeDetalleDialog } from "@/components/compras/canje-detalle-dialog";
import { fmtUsd, fmtArs, fmtNum, fmtDateSlash, fmtPorc } from "@/lib/format";
import { coincideSerie, otroCostoPromedio } from "@/lib/otros";
import {
  esVentaRegalo,
  calcularMargenPct,
  cobradoNeto,
  montoConRecargo,
  recargoDePagos,
  pagosPorItem,
  montoPagoLabel,
  montoCobradoLabel,
  montoDoblePago,
  montosRecibo,
  montoDobleVuelto,
  cotizacionDePago,
  ventaTienePesos,
  margenVenta,
  conRecargoEnItems,
  ingresoItem,
  descuentoSinDiferencia,
  preciosPorCobro,
  partesSegunLista,
  redondearSuma,
  errorCobro,
  TOLERANCIA_LISTA_USD,
  type ModoCobro,
  costoUnitarioItem,
  detalleItemVenta,
  bateriaUsado,
  condicionUsado,
  categoriaDe,
  motivoNoConfirmable,
  OBSERVACIONES_VENTA_MAX,
  RUBRO_ORDEN,
  rubroLabels,
  MODALIDAD_LABEL,
  MODALIDADES,
  type ResumenVentas,
  type GraficosVentas,
} from "@/lib/ventas";
import {
  DATE_PRESETS,
  type DatePreset,
} from "@/lib/date-presets";
import {
  hayFiltrosActivos,
  queryDeFiltros,
  TIENDA_PRINCIPAL,
  type FiltrosVentas,
  type SortVentas,
} from "@/lib/ventas-filtros";
import { useDolar } from "@/lib/dolar";
import { useRealtime } from "@/components/notifications/realtime-provider";
import { cn } from "@/lib/utils";
import { errorClienteNuevo, modalidadDeCliente } from "@/lib/clientes";
import { MontoDoble } from "@/components/ui/monto-doble";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { cruzoMinimo, nombreVariante, stockDeVariante } from "@/lib/variantes";
import { filterPill } from "@/lib/ui-styles";
import type { DeleteVentaOpts, ItemVendido } from "@/lib/db/ventas";
import type {
  Caja,
  CanjeEquipo,
  Checklist,
  ClienteOpcion,
  ClienteSeleccion,
  Celular,
  MedioPago,
  Notebook,
  MedioPagoVenta,
  ModalidadVenta,
  Tienda,
  TiendaSeleccion,
  Vendedor,
  OtroItem,
  Turno,
  Pago,
  Repuesto,
  Servicio,
  Variante,
  Venta,
  VentaItem,
} from "@/lib/types";
import type { Negocio } from "@/lib/db/configuracion";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";
import { ClientePicker } from "@/components/ui/cliente-picker";
import { useOutsideClick } from "@/components/ui/use-outside-click";
import {
  createVentaAction,
  deleteVentaAction,
  setVentaContabilizadaAction,
} from "./actions";
import {
  CheckContable,
  FILA_CONTABILIZADA,
  contabilizadoEfectivo,
} from "@/components/ui/check-contable";
import {
  precioMayoristaDe,
  precioOtroUsd,
  precioSegunModalidad,
} from "@/lib/precios";
import { filtrarDisponibles, vendible } from "@/lib/carrito-venta";
import { useCategorias } from "@/components/categorias-provider";
import { garantiaDeProducto, nombreCategoria, nombreTipo } from "@/lib/categorias";
import {
  PRECARGA_VACIA,
  precargaDeTurno,
  puedePasarAVenta,
  senaEnUsd,
  type PrecargaVenta,
} from "@/lib/turno-venta";
import { leerCarrito, vaciarCarrito } from "@/components/ventas/carrito-venta";

const PROCEDENCIAS = [
  "Local",
  "WhatsApp",
  "Instagram",
  "MercadoLibre",
  "Referido",
  "Otro",
];

/** Costo/ganancia/margen de una venta ya guardada, sobre los ítems con costo
 * cargado (`margenVenta`). "—" cuando ningún ítem tiene costo. */
function ventaCostoLabel(v: Venta): string {
  const m = margenVenta(v.items);
  return m.margenPct === null ? "—" : fmtUsd(m.costoUsd);
}

function ventaGananciaLabel(v: Venta): string {
  const m = margenVenta(v.items);
  return m.margenPct === null ? "—" : fmtUsd(m.gananciaUsd);
}

function ventaMargenLabel(v: Venta): string {
  // Una venta en 0 (regalo) no tiene margen porcentual.
  if (v.totalUsd <= 0) return "—";
  const m = margenVenta(v.items);
  return m.margenPct === null ? "—" : fmtPorc(m.margenPct);
}

function itemGananciaLabel(i: VentaItem): string {
  return i.costoUsd !== undefined ? fmtUsd(ingresoItem(i) - i.costoUsd * i.cantidad) : "—";
}

function itemMargenLabel(i: VentaItem): string {
  // Un regalo (precio 0) no tiene margen: mostrar 0 % mentiría.
  if (i.precioUsd <= 0) return "—";
  return i.costoUsd !== undefined
    ? `${fmtPorc(calcularMargenPct(ingresoItem(i), i.costoUsd * i.cantidad))}`
    : "—";
}

/** Chip «Regalo» de un ítem (plan 026): chip gris neutro + punto, como el
 * resto de las etiquetas de tabla. */
/** «U$850»: dólares sin espacio entre el símbolo y el número (Nueva venta). */
function usdPegado(n: number): string {
  return "U$" + fmtNum(Math.round(n));
}

/** Unidad reservada (p. ej. por un turno): se puede vender igual, solo se avisa. */
function ChipReservado() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.amber)} />
      Reservado
    </span>
  );
}

function ChipRegalo() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.violet)} />
      Regalo
    </span>
  );
}

/** Precio efectivo + precio de lista chico debajo, cuando el descuento tocó
 * la línea. */
function PrecioConLista({
  item,
  className,
}: {
  item: VentaItem;
  className?: string;
}) {
  // Sin decimales: si el prorrateo solo movió centavos, la lista no aporta.
  const lista = item.precioListaUsd;
  const conLista = lista !== undefined && fmtUsd(lista) !== fmtUsd(item.precioUsd);
  return (
    <span className={cn("inline-flex flex-col items-center", className)}>
      <span>{fmtUsd(item.precioUsd)}</span>
      {item.precioArs !== undefined && (
        <span className="text-[11px] font-normal text-neutral-500 tabular-nums">
          en pesos {fmtArs(item.precioArs)}
        </span>
      )}
      {conLista && (
        <span className="text-[11px] font-normal text-neutral-500 tabular-nums">
          lista {fmtUsd(lista)}
        </span>
      )}
    </span>
  );
}

/** Línea chica de la diferencia/regalo debajo del total (lista y mobile). */
function DiferenciaLinea({ venta }: { venta: Venta }) {
  if (venta.regalo) {
    return (
      <span className="block text-[11px] font-normal text-neutral-500">Regalo</span>
    );
  }
  // `ajusteUsd` incluye la diferencia sin cobrar (se reparte como el
  // descuento): acá se muestran por separado.
  const ajuste = descuentoSinDiferencia(venta);
  const diferencia = venta.diferenciaUsd ?? 0;
  const recargo = recargoDePagos(venta.pagos);
  if (ajuste === 0 && diferencia === 0 && recargo === 0) return null;
  return (
    <>
      {ajuste !== 0 && (
        <span className="block text-[11px] font-normal text-neutral-500">
          {ajuste > 0 ? `−${fmtUsd(ajuste)} desc.` : `+${fmtUsd(-ajuste)} rec.`}
        </span>
      )}
      {diferencia > 0 && (
        <span
          className="block text-[11px] font-medium text-red-600"
          title="Faltó cobrar este monto y se aceptó al confirmar la venta"
        >
          −{fmtUsd(diferencia)} sin cobrar
        </span>
      )}
      {diferencia < 0 && (
        <span
          className="block text-[11px] font-medium text-emerald-700"
          title="Se cobró este monto de más y se aceptó al confirmar la venta: suma a la ganancia"
        >
          +{fmtUsd(-diferencia)} cobrado de más
        </span>
      )}
      {recargo > 0 && (
        <span className="block text-[11px] font-normal text-neutral-500">+{fmtUsd(recargo)} recargo</span>
      )}
    </>
  );
}

function pagoResumen(pagos: Pago[]): string {
  return pagos
    .map((p) => `${medioPagoCfg[p.medio].label} ${montoPagoLabel(p)}`)
    .join(" · ");
}

/** Pagos de una venta en la tabla: **uno abajo del otro**, de mayor a menor
 * monto, cada uno con su chip (el monto queda en el `title`). */
function PagoChip({ pagos, className }: { pagos: Pago[]; className?: string }) {
  if (pagos.length === 0) return <span className="text-xs text-neutral-500">—</span>;
  const orden = [...pagos].sort((a, b) => b.montoUsd - a.montoUsd);
  return (
    <span className={cn("inline-flex flex-col items-center gap-1", className)}>
      {orden.map((p, k) => (
        <span
          key={k}
          title={pagoResumen([p])}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700"
        >
          <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[medioPagoCfg[p.medio].tone])} />
          {medioPagoCfg[p.medio].label}
        </span>
      ))}
    </span>
  );
}


/** Payload de "Nueva venta" -- el mismo que recibe `createVentaAction`. Se
 * expone para que la demo pueda inyectar su propia implementación. */
export type CrearVentaInput = {
  cliente: Exclude<ClienteSeleccion, { tipo: "libre" }>;
  vendedorId: string;
  vendedorNombre: string;
  /** Tienda / página. Omitido = la principal. */
  tienda?: TiendaSeleccion;
  procedencia?: string;
  modalidad: ModalidadVenta;
  /** Ítems con precio de lista; la diferencia va aparte. */
  items: VentaItem[];
  /** El valor de venta de cada producto sale de lo cobrado: los pagos de cada
   * uno, o todos juntos repartidos según la lista. */
  cobro: ModoCobro;
  /** Lista − cobrado (solo UI: el server lo recalcula). */
  ajusteUsd: number;
  /** La venta entera es un regalo (total 0, sin pagos). Nueva venta ya no lo
   * ofrece (los regalos son por ítem); queda por compatibilidad. */
  regalo?: boolean;
  /** Solo para la UI/demo: el server recalcula total y margen. */
  totalUsd: number;
  pagos: (Pago & { canje?: CanjeEquipo })[];
  /** Vuelto entregado (caja + U$); el server lee medio/moneda de la caja. */
  vuelto?: { cajaId: string; montoUsd: number; medio: MedioPago; item?: number };
  /** «Pasar a venta» desde un turno: el server toma su seña y su reserva. */
  turnoId?: string;
  /** Aclaraciones libres (uso interno). */
  observaciones?: string;
  margenPct: number;
  tipo: "venta" | "reparacion";
  dolarVenta: number;
};

/** Mutaciones de Ventas inyectables: por defecto van a las server actions
 * reales; la demo (`/demo/ventas`) pasa las suyas contra el store local. */
export type AccionesVentas = {
  crearVenta: (input: CrearVentaInput) => Promise<Venta>;
  eliminarVenta: (id: string, opts: DeleteVentaOpts) => Promise<string | null>;
  refrescar: () => void;
};

export function VentasClient({
  filtros,
  contexto,
  deltaHint,
  resumen,
  resumenAnterior,
  graficos,
  ventas,
  totalVentas,
  items,
  totalItems,
  openId,
  ventaAbierta,
  turnoOrigen = null,
  clientesOpciones,
  celulares,
  notebooks,
  otros,
  servicios,
  repuestos,
  vendedores,
  tiendas = [],
  cajas,
  negocio,
  variantes = [],
  user,
  basePath = "/ventas",
  modoDemo = false,
  acciones,
}: {
  filtros: FiltrosVentas;
  contexto: string;
  deltaHint: string;
  resumen: ResumenVentas;
  resumenAnterior: ResumenVentas | null;
  graficos: GraficosVentas;
  ventas: Venta[];
  totalVentas: number;
  items: ItemVendido[];
  totalItems: number;
  openId: string | null;
  ventaAbierta: Venta | null;
  /** `?turno=<id>` («Pasar a venta» desde la Agenda): el turno a precargar. */
  turnoOrigen?: Turno | null;
  clientesOpciones: ClienteOpcion[];
  celulares: Celular[];
  notebooks: Notebook[];
  otros: OtroItem[];
  servicios: Servicio[];
  repuestos: Repuesto[];
  vendedores: Vendedor[];
  /** Tiendas extra de la organización (la principal es `negocio.nombre`). */
  tiendas?: Tienda[];
  cajas: Caja[];
  negocio: Negocio;
  /** Variantes activas de celulares (canje). */
  variantes?: Variante[];
  user: SessionUser;
  /** Base de las URLs de filtros/deep-links (default `/ventas`). */
  basePath?: string;
  /** Modo demo: oculta cuenta corriente y canje del pago. */
  modoDemo?: boolean;
  /** Mutaciones inyectables (default: las server actions reales). */
  acciones?: AccionesVentas;
}) {
  const { publish } = useRealtime();
  const dolarVenta = useDolar().venta;
  const esAdmin = tieneRol(user, "admin");
  // El vendedor no ve costo/margen de las ventas -- expone el precio de
  // compra (margen = 1 - costo/precio, con el precio visible ya alcanza).
  const puedeVerCosto = tieneRol(user, "admin", "tecnico");

  const searchParams = useSearchParams();
  const router = useRouter();
  const [canjeAbierto, setCanjeAbierto] = useState<string | null>(null);
  // Nombres de Celulares/Notebooks de la tienda (plan 030).
  const categorias = useCategorias();
  const rubros = rubroLabels(categorias);
  const acc: AccionesVentas = acciones ?? {
    crearVenta: createVentaAction,
    eliminarVenta: deleteVentaAction,
    refrescar: () => router.refresh(),
  };
  const [isPending, startTransition] = useTransition();
  /** Check «CONTAB» (optimista, ver `contabilizadoEfectivo`). */
  const [contab, setContab] = useState<Record<string, boolean>>({});
  const toggleContab = (v: Venta, valor: boolean) => {
    setContab((c) => ({ ...c, [v.id]: valor }));
    setVentaContabilizadaAction(v.id, valor).catch(() => {
      setContab((c) => ({ ...c, [v.id]: !valor }));
      window.alert(`No se pudo guardar el check de ${v.id}. Probá de nuevo.`);
    });
  };
  const [creating, setCreating] = useState(false);
  /** Lo que entra ya cargado en Nueva venta: el carrito de Inventario o un
   * turno de la Agenda («Pasar a venta»). */
  const [precarga, setPrecarga] = useState<PrecargaVenta>(PRECARGA_VACIA);
  const [precargaDeCarrito, setPrecargaDeCarrito] = useState(false);
  const [openOverride, setOpenOverride] = useState<string | null | undefined>(
    undefined,
  );
  const [qInput, setQInput] = useState(filtros.q);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cambiando, setCambiando] = useState<Venta | null>(null);
  const [restituirCelulares, setRestituirCelulares] = useState(true);
  const [restituirRepuestos, setRestituirRepuestos] = useState(true);
  const [eliminarMovimientosCaja, setEliminarMovimientosCaja] = useState(true);
  const [eliminarMovimientoCC, setEliminarMovimientoCC] = useState(true);
  const [eliminarCompraCanje, setEliminarCompraCanje] = useState(true);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Resumen de la venta recién confirmada (check grande); `null` = oculto. */
  const [ventaOk, setVentaOk] = useState<string | null>(null);
  const [recibo, setRecibo] = useState<
    | { venta: Venta; tipo: "venta" }
    | { venta: Venta; tipo: "ambos" }
    | { venta: Venta; tipo: "garantia"; item?: VentaItem }
    | null
  >(null);

  const celularesPorId = useMemo(
    () => new Map(celulares.map((e) => [e.id, e])),
    [celulares],
  );
  const notebooksPorId = useMemo(
    () => new Map(notebooks.map((n) => [n.id, n])),
    [notebooks],
  );
  const clientesPorId = useMemo(
    () => new Map(clientesOpciones.map((c) => [c.id, c])),
    [clientesOpciones],
  );

  function navegar(next: FiltrosVentas) {
    const qs = queryDeFiltros(next);
    startTransition(() => {
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    });
  }

  function actualizar(patch: Partial<FiltrosVentas>) {
    const next = { ...filtros, ...patch };
    if (!("page" in patch)) next.page = 1;
    navegar(next);
  }

  function limpiarTodo() {
    navegar({
      preset: "mes",
      desde: "",
      hasta: "",
      vendedor: "",
      tienda: "",
      tipo: "",
      q: "",
      vista: "ventas",
      page: 1,
      sort: "fecha",
      dir: "desc",
    });
  }

  function toggleSort(col: SortVentas) {
    if (filtros.sort === col) {
      actualizar({ dir: filtros.dir === "asc" ? "desc" : "asc" });
    } else {
      actualizar({ sort: col, dir: "desc" });
    }
  }

  // ?accion=nueva-venta: lo usa el CommandPalette. Efecto (no estado inicial)
  // para que también funcione ya parado en /ventas.
  // Con `&carrito=1` (barra del carrito de Inventario) entra con esas unidades
  // ya cargadas: solo las que siguen disponibles; el resto se avisa.
  useEffect(() => {
    if (searchParams.get("accion") !== "nueva-venta") return;
    const avisarAfuera = (nombres: string[]) => {
      if (nombres.length === 0) return;
      setAviso(
        `${nombres.join(", ")} ya no ${nombres.length === 1 ? "está disponible" : "están disponibles"} y no se ${nombres.length === 1 ? "agregó" : "agregaron"} a la venta.`,
      );
    };
    if (searchParams.get("carrito") === "1") {
      const { entran, afuera } = filtrarDisponibles(leerCarrito(), {
        celulares: new Set(celulares.filter((c) => vendible(c.estado)).map((c) => c.id)),
        notebooks: new Set(notebooks.filter((n) => vendible(n.estado)).map((n) => n.id)),
        otros,
      });
      setPrecarga({
        items: entran.map((i) =>
          i.tipo === "otro"
            ? { tipo: "otro", id: i.id, serial: i.serial, cantidad: 1 }
            : { tipo: i.tipo, id: i.id },
        ),
      });
      setPrecargaDeCarrito(true);
      avisarAfuera(afuera.map((i) => i.nombre));
    } else if (searchParams.get("turno")) {
      setPrecargaDeCarrito(false);
      if (turnoOrigen && turnoOrigen.id === searchParams.get("turno") && puedePasarAVenta(turnoOrigen)) {
        const monedaSena = cajas.find((c) => c.id === turnoOrigen.sena?.cajaId)?.moneda;
        const { precarga: p, afuera } = precargaDeTurno(
          turnoOrigen,
          { celulares, otros },
          senaEnUsd(turnoOrigen.sena, monedaSena, dolarVenta),
        );
        setPrecarga(p);
        avisarAfuera(afuera);
      } else {
        setPrecarga(PRECARGA_VACIA);
        setAviso(
          turnoOrigen?.ventaId
            ? `Este turno ya se pasó a la venta ${turnoOrigen.ventaId}.`
            : "No se encontró el turno (o está cancelado): la venta arranca vacía.",
        );
      }
    } else {
      setPrecarga(PRECARGA_VACIA);
      setPrecargaDeCarrito(false);
    }
    setCreating(true);
    router.replace(basePath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, router, basePath]);

  // q está en la URL (fuente de verdad); el input local la sincroniza. El
  // debounce de 300 ms evita una query al server por tecla.
  useEffect(() => {
    setQInput(filtros.q);
  }, [filtros.q]);
  useEffect(() => {
    if (qInput === filtros.q) return;
    const t = setTimeout(() => {
      navegar({ ...filtros, q: qInput.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qInput, filtros.q]);

  // Al cambiar el deep link, descarta la selección local.
  useEffect(() => {
    setOpenOverride(undefined);
  }, [openId]);

  const abierta = useMemo(() => {
    // `undefined` = no hay selección local (manda el `?open=` de la URL);
    // `null` = se cerró explícitamente (aunque la URL todavía lo traiga,
    // mientras el `router.replace` termina).
    const id = openOverride === undefined ? openId : openOverride;
    if (!id) return null;
    return ventas.find((v) => v.id === id) ?? (ventaAbierta?.id === id ? ventaAbierta : null);
  }, [openOverride, openId, ventas, ventaAbierta]);

  function abrirDetalle(id: string) {
    setOpenOverride(id);
  }

  function cerrarDetalle() {
    setOpenOverride(null);
    if (openId) {
      const qs = queryDeFiltros(filtros);
      router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
    }
  }

  function eliminarVenta(venta: Venta) {
    const id = venta.id;
    startTransition(async () => {
      try {
        const avisoEliminar = await acc.eliminarVenta(id, {
          restituirCelulares,
          restituirRepuestos,
          eliminarMovimientosCaja,
          eliminarMovimientoCC,
          eliminarCompraCanje,
        });
        if (avisoEliminar) setAviso(avisoEliminar);
        cerrarDetalle();
        setConfirmDelete(false);
        publish({
          type: "item_deleted",
          actor: user.nombre,
          entity: "Venta",
          label: `${id} · ${venta.cliente}`,
        });
        acc.refrescar();
      } catch {
        setErrorEliminar("No se pudo eliminar la venta. Probá de nuevo.");
      }
    });
  }

  const delta = (actual: number, anterior: number | undefined) =>
    resumenAnterior && anterior ? ((actual - anterior) / anterior) * 100 : undefined;

  const margenDelta =
    resumenAnterior &&
    resumen.margenPct !== null &&
    resumenAnterior.margenPct !== null
      ? resumen.margenPct - resumenAnterior.margenPct
      : undefined;

  // Con tiendas extra, toda venta muestra la suya (la principal también);
  // sin tiendas extra no se muestra nada (hay una sola).
  const nombrePrincipal = negocio.nombre || "Tienda principal";
  const tiendaDe = (v: Venta): string | null =>
    v.tienda ?? (tiendas.length > 0 ? nombrePrincipal : null);
  const nombreFiltroTienda =
    filtros.tienda === TIENDA_PRINCIPAL
      ? nombrePrincipal
      : (tiendas.find((t) => t.id === filtros.tienda)?.nombre ?? "—");

  const filtrosActivos =
    (filtros.q ? 1 : 0) +
    (filtros.vendedor ? 1 : 0) +
    (filtros.tienda ? 1 : 0) +
    (filtros.tipo ? 1 : 0) +
    (filtros.preset !== "mes" ? 1 : 0);

  // Contenido del documento de Garantía -- reusado standalone y embebido.
  function garantiaContenido(itemsVenta: VentaItem[]) {
    return (
      <>
        <ReciboGarantiaItems
          items={itemsVenta.map((i) => ({
            detalle: detalleItemVenta(i),
            serial:
              i.serial ??
              (i.celularId
                ? celularesPorId.get(i.celularId)?.imei
                : i.notebookId
                  ? notebooksPorId.get(i.notebookId)?.numeroSerie
                  : undefined),
            garantia: i.celularId
              ? negocio.garantiaTexto || "—"
              : i.notebookId
                ? notebooksPorId.get(i.notebookId)?.garantia || negocio.garantiaTexto || "—"
                : i.otroId
                  ? // Otros: la del producto, si no la del negocio.
                    (() => {
                      const otro = otros.find((o) => o.id === i.otroId);
                      return garantiaDeProducto(
                        otro,
                        categorias.find((c) => c.id === otro?.categoriaId),
                        negocio.garantiaTexto,
                      );
                    })()
                  : "—",
          }))}
        />
        <ReciboNota titulo="Condiciones de garantía" texto={negocio.garantiaCondiciones} />
        <ReciboNotaLista
          titulo="Causales de anulación de la garantía"
          texto={negocio.garantiaCausales}
        />
        <ReciboNota titulo="Importante" texto={negocio.garantiaImportante} tono="warning" />
      </>
    );
  }

  const paginasVenta: ReciboPagina[] | undefined =
    recibo?.tipo === "venta" || recibo?.tipo === "ambos"
      ? [
          {
            titulo: "Recibo",
            sello: "recibo" as const,
            children: (() => {
              const { venta } = recibo;
              const montos = montosRecibo(venta);
              return (
                <>
                  <ReciboLineas
                    titulo="Detalle"
                    forzarTabla
                    lineas={venta.items.map((i, k) => ({
                      detalle: detalleItemVenta(i),
                      cantidad: i.cantidad,
                      // Precio de lista; lo cobrado va en «Forma de pago».
                      montoUsd: i.cantidad * montos.unitarios[k],
                      montoLabel: i.regalo ? "Regalo" : undefined,
                      serial:
                        i.serial ??
                        (i.celularId
                          ? celularesPorId.get(i.celularId)?.imei
                          : i.notebookId
                            ? notebooksPorId.get(i.notebookId)?.numeroSerie
                            : undefined),
                    }))}
                    ajustes={
                      montos.descuentoUsd > 0
                        ? [{ label: "Descuento", montoUsd: montos.descuentoUsd, resta: true }]
                        : undefined
                    }
                    total={montos.totalUsd}
                  />
                  <ReciboLineas
                    titulo="Forma de pago"
                    lineas={[
                      ...venta.pagos.map((p) => ({
                        detalle:
                          (p.senaTurnoId ? "Seña del turno · " : p.sena ? "Seña · " : "") +
                          medioPagoCfg[p.medio].label,
                        montoUsd: p.montoUsd,
                        montoLabel: montoCobradoLabel(montoDoblePago(p)),
                      })),
                      ...(venta.vuelto
                        ? [
                            {
                              detalle: "Vuelto · " + medioPagoCfg[venta.vuelto.medio].label,
                              montoUsd: -venta.vuelto.montoUsd,
                              montoLabel: "−" + montoCobradoLabel(montoDobleVuelto(venta.vuelto)),
                            },
                          ]
                        : []),
                    ]}
                  />
                </>
              );
            })(),
          },
          // «Recibo y garantía»: la garantía de toda la venta (una tabla con
          // todos los productos) en una hoja aparte del mismo documento.
          ...(recibo.tipo === "ambos"
            ? [
                {
                  titulo: "Garantía",
                  compacto: true,
                  sello: "garantia" as const,
                  children: garantiaContenido(recibo.venta.items),
                },
              ]
            : []),
        ]
      : undefined;

  const garantiaPagina: ReciboPagina[] | undefined =
    recibo?.tipo === "garantia"
      ? [
          {
            titulo: "Garantía",
            compacto: true,
            sello: "garantia" as const,
            children: garantiaContenido(recibo.item ? [recibo.item] : recibo.venta.items),
          },
        ]
      : undefined;

  return (
    <>
      {aviso && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>{aviso}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="shrink-0 font-semibold text-amber-800 hover:underline"
          >
            Cerrar
          </button>
        </div>
      )}
      <SeccionTabla
        id="ventas"
        graficos={
          <>
            <GraficoBarrasVerticales
              title="Facturación por día"
              sub={contexto}
              rows={graficos.porDia}
              fmt={fmtUsd}
              vacio="Sin ventas en el período."
            />
            <GraficoDona
              title="Mix por rubro"
              sub="Facturado del período"
              data={graficos.porRubro}
              fmtValor={fmtUsd}
              vacio="Sin ítems vendidos."
            />
          </>
        }
        tarjetas={
          <>
            <StatCard
              align="left"
              label="Operaciones"
              value={resumen.operaciones}
              delta={delta(resumen.operaciones, resumenAnterior?.operaciones)}
              deltaDecimales={0}
              deltaHint={deltaHint}
            />
            <StatCard
              align="left"
              label="Facturado"
              value={fmtUsd(resumen.facturado)}
              delta={delta(resumen.facturado, resumenAnterior?.facturado)}
              deltaDecimales={0}
              deltaHint={deltaHint}
            />
            {puedeVerCosto && (
              <StatCard
                align="left"
                label="Ganancia"
                value={resumen.gananciaUsd !== null ? fmtUsd(resumen.gananciaUsd) : "—"}
                hint={resumen.gananciaUsd === null ? "sin costos cargados" : undefined}
                delta={
                  resumen.gananciaUsd !== null
                    ? delta(resumen.gananciaUsd, resumenAnterior?.gananciaUsd ?? undefined)
                    : undefined
                }
                deltaDecimales={0}
                deltaHint={deltaHint}
              />
            )}
            {puedeVerCosto ? (
              <StatCard
                align="left"
                label="Margen promedio"
                value={resumen.margenPct !== null ? fmtPorc(resumen.margenPct) : "—"}
                hint={resumen.margenPct === null ? "sin costos cargados" : undefined}
                delta={margenDelta}
                deltaDecimales={0}
                deltaHint={deltaHint}
              />
            ) : (
              <StatCard
                align="left"
                label="Ítems vendidos"
                value={resumen.itemsVendidos}
                delta={delta(resumen.itemsVendidos, resumenAnterior?.itemsVendidos)}
                deltaDecimales={0}
                deltaHint={deltaHint}
              />
            )}
            {!puedeVerCosto && (
              <StatCard
                align="left"
                label="Ticket promedio"
                value={fmtUsd(resumen.ticketPromedio)}
                delta={delta(resumen.ticketPromedio, resumenAnterior?.ticketPromedio)}
                deltaDecimales={0}
                deltaHint={deltaHint}
              />
            )}
          </>
        }
        filtros={
          <BarraFiltros
            contadorFiltros={filtrosActivos}
            tabs={
              <Tabs
                value={filtros.vista}
                onChange={(v) => actualizar({ vista: v })}
                className="w-full md:w-auto"
                options={[
                  { value: "ventas", label: "Ventas", count: totalVentas },
                  { value: "items", label: "Ítems vendidos", count: totalItems },
                ]}
              />
            }
            busqueda={
              <div className="relative w-full md:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                <Input
                  value={qInput}
                  onChange={(e) => setQInput(e.target.value)}
                  placeholder="Cliente, serie o producto…"
                  className={cn("w-full pl-9", filterPill)}
                  aria-label="Buscar ventas"
                />
              </div>
            }
            filtros={
              <>
                <Select
                  value={filtros.preset}
                  onChange={(e) => {
                    const preset = e.target.value as DatePreset;
                    actualizar({ preset, desde: "", hasta: "" });
                  }}
                  className={cn("w-full md:w-44", filterPill)}
                  aria-label="Filtrar por período"
                >
                  {DATE_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </Select>
                {vendedores.length > 1 && (
                  <Select
                    value={filtros.vendedor}
                    onChange={(e) => actualizar({ vendedor: e.target.value })}
                    className={cn("w-full md:w-52", filterPill)}
                    aria-label="Filtrar por vendedor"
                  >
                    <option value="">Todos los vendedores</option>
                    {vendedores.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nombre}
                      </option>
                    ))}
                  </Select>
                )}
                {(tiendas.length > 0 || filtros.tienda) && (
                  <Select
                    value={filtros.tienda}
                    onChange={(e) => actualizar({ tienda: e.target.value })}
                    className={cn("w-full md:w-44", filterPill)}
                    aria-label="Filtrar por tienda"
                  >
                    <option value="">Todas las tiendas</option>
                    <option value={TIENDA_PRINCIPAL}>{nombrePrincipal}</option>
                    {tiendas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nombre}
                      </option>
                    ))}
                    {filtros.tienda &&
                      filtros.tienda !== TIENDA_PRINCIPAL &&
                      !tiendas.some((t) => t.id === filtros.tienda) && (
                        <option value={filtros.tienda}>Tienda desactivada</option>
                      )}
                  </Select>
                )}
                <Select
                  value={filtros.tipo}
                  onChange={(e) => actualizar({ tipo: e.target.value as FiltrosVentas["tipo"] })}
                  className={cn("w-full md:w-40", filterPill)}
                  aria-label="Filtrar por tipo"
                >
                  <option value="">Todo</option>
                  {RUBRO_ORDEN.map((r) => (
                    <option key={r} value={r}>
                      {rubros[r]}
                    </option>
                  ))}
                </Select>
                {filtros.preset === "personalizado" && (
                  <div className="flex items-center gap-2">
                    <InputFecha
                      value={filtros.desde}
                      onChange={(v) => actualizar({ desde: v })}
                      className="w-full md:w-36"
                      inputClassName={filterPill}
                      aria-label="Desde"
                    />
                    <span className="text-xs text-neutral-500">a</span>
                    <InputFecha
                      value={filtros.hasta}
                      onChange={(v) => actualizar({ hasta: v })}
                      className="w-full md:w-36"
                      inputClassName={filterPill}
                      aria-label="Hasta"
                    />
                  </div>
                )}
              </>
            }
            accion={
              <AccionIcono icon={Plus} nombre="Nueva venta" principal onClick={() => setCreating(true)} />
            }
            chips={
              hayFiltrosActivos(filtros) ? (
                <div className="flex flex-wrap items-center gap-2">
                  {filtros.vendedor && (
                    <FiltroChip
                      label={`Vendedor: ${vendedores.find((v) => v.id === filtros.vendedor)?.nombre ?? "—"}`}
                      onClear={() => actualizar({ vendedor: "" })}
                    />
                  )}
                  {filtros.tienda && (
                    <FiltroChip
                      label={`Tienda: ${nombreFiltroTienda}`}
                      onClear={() => actualizar({ tienda: "" })}
                    />
                  )}
                  {filtros.tipo && (
                    <FiltroChip
                      label={`Tipo: ${rubros[filtros.tipo]}`}
                      onClear={() => actualizar({ tipo: "" })}
                    />
                  )}
                  {filtros.q && (
                    <FiltroChip
                      label={`Búsqueda: «${filtros.q}»`}
                      onClear={() => actualizar({ q: "" })}
                    />
                  )}
                  {filtros.preset !== "mes" && (
                    <FiltroChip
                      label={`Período: ${DATE_PRESETS.find((p) => p.value === filtros.preset)?.label ?? ""}`}
                      onClear={() => actualizar({ preset: "mes", desde: "", hasta: "" })}
                    />
                  )}
                  <button
                    type="button"
                    onClick={limpiarTodo}
                    className="text-xs font-semibold text-accent hover:underline"
                  >
                    Limpiar todo
                  </button>
                </div>
              ) : undefined
            }
          />
        }
      >

        <div className={cn("space-y-4", isPending && "opacity-60")}>
          {filtros.vista === "items" ? (
            <ItemsVendidosTabla
              items={items}
              tiendaDe={tiendaDe}
              puedeVerCosto={puedeVerCosto}
              onOpen={abrirDetalle}
              onGarantia={(v, i) => setRecibo({ venta: v, tipo: "garantia", item: i })}
              vacio={totalItems === 0}
              hayFiltros={hayFiltrosActivos(filtros)}
              onLimpiar={limpiarTodo}
              onNueva={() => setCreating(true)}
            />
          ) : (
            <VentasTabla
              ventas={ventas}
              tiendaDe={tiendaDe}
              puedeVerCosto={puedeVerCosto}
              filtros={filtros}
              onSort={toggleSort}
              onOpen={abrirDetalle}
              onImprimir={(v, tipo) => setRecibo({ venta: v, tipo })}
              contab={
                modoDemo
                  ? null
                  : {
                      marcada: (v) => contabilizadoEfectivo(contab, v.id, v.contabilizada),
                      onChange: toggleContab,
                      puedeEditar: esAdmin,
                    }
              }
              vacio={totalVentas === 0}
              hayFiltros={hayFiltrosActivos(filtros)}
              onLimpiar={limpiarTodo}
              onNueva={() => setCreating(true)}
            />
          )}

          <Pagination
            page={filtros.page}
            total={filtros.vista === "items" ? totalItems : totalVentas}
            onPageChange={(page) => actualizar({ page })}
          />
        </div>
      </SeccionTabla>

      <VentaConfirmada detalle={ventaOk} onClose={() => setVentaOk(null)} />

      <NuevaVentaDialog
        key={creating ? "abierto" : "cerrado"}
        open={creating}
        onClose={() => {
          setCreating(false);
          // Cancelar no vacía el carrito (sigue en Inventario), pero el
          // próximo «Nueva venta» arranca vacío.
          setPrecarga(PRECARGA_VACIA);
        }}
        clientesOpciones={clientesOpciones}
        celulares={celulares}
        notebooks={notebooks}
        otros={otros}
        servicios={servicios}
        repuestos={repuestos}
        vendedores={vendedores.filter((v) => v.activo)}
        tiendas={tiendas.filter((t) => t.activa !== false)}
        cajas={cajas}
        negocio={negocio}
        variantes={variantes}
        dolarVenta={dolarVenta}
        user={user}
        crearVenta={acc.crearVenta}
        modoDemo={modoDemo}
        precarga={precarga}
        onCreate={(v) => {
          setCreating(false);
          // La venta salió del carrito: se vacía (si se cancela, queda).
          if (precargaDeCarrito) vaciarCarrito();
          setPrecarga(PRECARGA_VACIA);
          setPrecargaDeCarrito(false);
          setVentaOk(
            [v.id, v.cliente, v.regalo ? "Regalo" : "U$" + fmtNum(Math.round(v.totalUsd))].join(" · "),
          );
          if (v.avisoCanje) setAviso(v.avisoCanje);
          publish({
            type: "sale_confirmed",
            actor: v.vendedor,
            amountUsd: v.totalUsd,
            ref: v.id,
            cliente: v.cliente,
          });
          // Stock bajo: unidades de la venta por variante. `celulares` es la
          // foto previa (la venta las deja vendidas), así el «antes» es el
          // stock actual y el «después» descuenta las vendidas.
          const vendidas = new Map<string, number>();
          for (const item of v.items) {
            const unidad = item.celularId
              ? celulares.find((c) => c.id === item.celularId)
              : item.notebookId
                ? notebooks.find((n) => n.id === item.notebookId)
                : undefined;
            if (!unidad?.varianteId) continue;
            vendidas.set(unidad.varianteId, (vendidas.get(unidad.varianteId) ?? 0) + 1);
          }
          for (const [id, cantidad] of vendidas) {
            const variante = variantes.find((x) => x.id === id);
            if (!variante) continue;
            const unidades = variante.categoria === "notebook" ? notebooks : celulares;
            const antes = stockDeVariante(variante, unidades).disponibles;
            const despues = antes - cantidad;
            if (cruzoMinimo(antes, despues, variante.stockMinimo)) {
              publish({
                type: "low_stock",
                actor: user.nombre,
                part: nombreVariante(variante, { cualquierColor: true }),
                qty: despues,
              });
            }
          }
          acc.refrescar();
        }}
      />

      <Dialog
        open={!!abierta}
        onClose={cerrarDetalle}
        size="2xl"
        title={abierta ? `Venta ${abierta.id}` : ""}
        description={abierta ? abierta.fecha : ""}
        footer={
          abierta && (
            <>
              {esAdmin && (
                <Button icon={Trash2}
                  onClick={() => {
                    setRestituirCelulares(true);
                    setRestituirRepuestos(true);
                    setEliminarMovimientosCaja(true);
                    setEliminarMovimientoCC(true);
                    setEliminarCompraCanje(true);
                    setErrorEliminar(null);
                    setConfirmDelete(true);
                  }}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Eliminar venta
                </Button>
              )}
              <Button
                onClick={cerrarDetalle}
                variant="outline" fullOnMobile
              >
                Cerrar
              </Button>
              {!modoDemo && abierta.items.some(itemCambiable) && (
                <Button
                  icon={Repeat}
                  variant="tonal"
                  fullOnMobile
                  onClick={() => setCambiando(abierta)}
                >
                  Registrar cambio
                </Button>
              )}
              <ImprimirMenu
                onImprimir={(tipo) => setRecibo({ venta: abierta, tipo })}
              />
            </>
          )
        }
      >
        {abierta && (
          <VentaDetalle
            venta={abierta}
            tienda={tiendaDe(abierta)}
            puedeVerCosto={puedeVerCosto}
            cajas={cajas}
            celulares={celularesPorId}
            onVerCanje={setCanjeAbierto}
          />
        )}
      </Dialog>
      <CanjeDetalleDialog
        key={canjeAbierto ?? "canje-detalle-none"}
        compraId={canjeAbierto}
        negocio={negocio}
        onClose={() => setCanjeAbierto(null)}
      />

      {!modoDemo && (
        <CambioDialog
          key={cambiando ? `cambio-${cambiando.id}` : "cambio-none"}
          venta={cambiando}
          celulares={celulares}
          notebooks={notebooks}
          otros={otros}
          cajas={cajas}
          dolarVenta={dolarVenta}
          onClose={() => setCambiando(null)}
          onHecho={() => {
            setCambiando(null);
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => {
          setConfirmDelete(false);
          setErrorEliminar(null);
        }}
        onConfirm={() => abierta && eliminarVenta(abierta)}
        title="¿Eliminar venta?"
        confirmLabel="Eliminar venta"
        pending={isPending}
      >
        {abierta && (
          <>
            <p>
              Se eliminará la venta {abierta.id} de {abierta.cliente}. Esta acción
              no se puede deshacer.
            </p>
            {abierta.items.some((i) => i.celularId || i.notebookId || i.otroId) && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={restituirCelulares}
                  onChange={(e) => setRestituirCelulares(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Devolver al inventario lo vendido o regalado (celulares, notebooks y
                productos de Otros quedan «disponibles» de nuevo)
              </label>
            )}
            {abierta.items.some((i) => i.repuestos?.length) && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={restituirRepuestos}
                  onChange={(e) => setRestituirRepuestos(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Devolver los repuestos usados al stock
              </label>
            )}
            {abierta.tieneMovimientoCaja && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={eliminarMovimientosCaja}
                  onChange={(e) => setEliminarMovimientosCaja(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Eliminar también los movimientos de caja generados por esta
                venta
              </label>
            )}
            {abierta.tieneMovimientoCC && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={eliminarMovimientoCC}
                  onChange={(e) => setEliminarMovimientoCC(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Eliminar también el movimiento de cuenta corriente generado
                por esta venta
              </label>
            )}
            {abierta.pagos.some(
              (p) => p.medio === "canje" && (p.compraId || p.celularId),
            ) && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={eliminarCompraCanje}
                  onChange={(e) => setEliminarCompraCanje(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Eliminar también la compra de canje y el celular recibido (si
                todavía no se movió del inventario)
              </label>
            )}
            {errorEliminar && <p className="text-sm text-red-600">{errorEliminar}</p>}
          </>
        )}
      </ConfirmDialog>

      <ReciboImprimir
        key={
          recibo
            ? `${recibo.tipo}-${recibo.venta.id}-${
                recibo.tipo === "garantia" ? (recibo.item?.celularId ?? "full") : ""
              }`
            : "recibo-none"
        }
        open={!!recibo}
        onClose={() => setRecibo(null)}
        titulo={recibo?.tipo === "garantia" ? "Garantía" : "Recibo"}
        nro={recibo?.venta.id ?? ""}
        fecha={recibo ? fmtDateSlash(recibo.venta.fechaISO) : ""}
        cliente={recibo?.venta.cliente ?? ""}
        clienteTelefono={recibo ? clientesPorId.get(recibo.venta.clienteId)?.telefono : undefined}
        clienteEmail={recibo ? clientesPorId.get(recibo.venta.clienteId)?.email : undefined}
        negocio={negocio}
        paginas={recibo?.tipo === "garantia" ? garantiaPagina : paginasVenta}
      />
    </>
  );
}

// ─────────────────────────── Chips / headers ───────────────────────────

function FiltroChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
      {label}
      <button
        type="button"
        onClick={onClear}
        aria-label={`Quitar filtro ${label}`}
        className="grid h-3.5 w-3.5 place-items-center rounded-full text-neutral-500 hover:bg-neutral-200 hover:text-neutral-700"
      >
        ×
      </button>
    </span>
  );
}

function ThSort({
  label,
  col,
  filtros,
  onSort,
  className,
}: {
  label: string;
  col: SortVentas;
  filtros: FiltrosVentas;
  onSort: (col: SortVentas) => void;
  className?: string;
}) {
  const activo = filtros.sort === col;
  return (
    <th
      className={cn("px-3 py-3", className)}
      aria-sort={
        activo ? (filtros.dir === "asc" ? "ascending" : "descending") : "none"
      }
    >
      <button
        type="button"
        onClick={() => onSort(col)}
        className="-my-2 inline-flex min-h-8 items-center gap-1 uppercase transition-colors hover:text-white/80"
      >
        {label}
        {activo &&
          (filtros.dir === "asc" ? (
            <ArrowUp className="h-3 w-3" />
          ) : (
            <ArrowDown className="h-3 w-3" />
          ))}
      </button>
    </th>
  );
}

// ─────────────────────────── Tabla de ventas ───────────────────────────

function VentasTabla({
  ventas,
  tiendaDe,
  puedeVerCosto,
  filtros,
  onSort,
  onOpen,
  onImprimir,
  contab,
  vacio,
  hayFiltros,
  onLimpiar,
  onNueva,
}: {
  ventas: Venta[];
  tiendaDe: (v: Venta) => string | null;
  puedeVerCosto: boolean;
  filtros: FiltrosVentas;
  onSort: (col: SortVentas) => void;
  onOpen: (id: string) => void;
  onImprimir: (v: Venta, tipo: TipoImpresion) => void;
  /** Columna «CONTAB» (`null` = sin columna, ej. la demo). */
  contab: {
    marcada: (v: Venta) => boolean;
    onChange: (v: Venta, valor: boolean) => void;
    puedeEditar: boolean;
  } | null;
  vacio: boolean;
  hayFiltros: boolean;
  onLimpiar: () => void;
  onNueva: () => void;
}) {
  const colSpan = (puedeVerCosto ? 8 : 6) + (contab ? 1 : 0);
  return (
    <>
      <div className="space-y-2 md:hidden">
        {ventas.map((v) => (
          <VentaCardMobile
            key={v.id}
            venta={v}
            tienda={tiendaDe(v)}
            onOpen={() => onOpen(v.id)}
            onImprimir={(tipo) => onImprimir(v, tipo)}
            puedeVerCosto={puedeVerCosto}
          />
        ))}
        {vacio && (
          <EmptyState
            hayFiltros={hayFiltros}
            onLimpiar={onLimpiar}
            onNueva={onNueva}
          />
        )}
      </div>
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs text-neutral-500">
              {contab && (
                <th className="w-px whitespace-nowrap px-3 py-3">Contab</th>
              )}
              <ThSort label="Venta" col="numero" filtros={filtros} onSort={onSort} />
              <th className="px-3 py-3">Cliente</th>
              <th className="px-3 py-3">Detalle</th>
              <th className="px-3 py-3">Pago</th>
              {puedeVerCosto && (
                <th className={cn("px-3 py-3", COL_MONTO)}>Ganancia</th>
              )}
              {puedeVerCosto && (
                <ThSort
                  label="Margen"
                  col="margen_pct"
                  filtros={filtros}
                  onSort={onSort}
                  className={COL_MONTO}
                />
              )}
              <ThSort
                label="Total"
                col="total_usd"
                filtros={filtros}
                onSort={onSort}
                className={COL_MONTO}
              />
              <th className="w-px px-3 py-3" aria-label="Acciones" />
            </tr>
          </thead>
          <tbody>
            {ventas.map((v) => (
              <tr
                key={v.id}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onOpen(v.id);
                }}
                onClick={() => onOpen(v.id)}
                className={cn(
                  "cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40",
                  contab?.marcada(v) && FILA_CONTABILIZADA,
                )}
              >
                {contab && (
                  <td className="w-px whitespace-nowrap px-3 py-2 text-center">
                    <CheckContable
                      marcado={contab.marcada(v)}
                      onChange={(valor) => contab.onChange(v, valor)}
                      puedeEditar={contab.puedeEditar}
                      label={`Venta ${v.id}`}
                    />
                  </td>
                )}
                <td className="w-px whitespace-nowrap px-3 py-2 font-medium text-neutral-700">
                  {v.id}
                  <span className="block text-xs font-normal text-neutral-500">
                    {v.fecha}
                  </span>
                </td>
                <td className="w-[150px] min-w-[150px] max-w-[150px] px-3 py-2 text-center text-[13px]">
                  <ClienteConTienda cliente={v.cliente} tienda={tiendaDe(v)} />
                </td>
                {/* Ancho acotado: trunca con «…» (el texto entero va en el
                    flotante) en vez de quedarse con todo el espacio. */}
                <td className="w-[320px] min-w-[220px] max-w-[320px] px-3 py-2 text-neutral-600" style={AL_PRINCIPIO}>
                  <ItemsConSerie items={v.items} flotante />
                </td>
                <td className="w-px px-3 py-2">
                  <PagoChip pagos={v.pagos} />
                </td>
                {puedeVerCosto && (
                  <td className={cn("whitespace-nowrap px-3 py-2 text-center tabular-nums text-neutral-700", COL_MONTO)}>
                    {ventaGananciaLabel(v)}
                  </td>
                )}
                {puedeVerCosto && (
                  <td className={cn("whitespace-nowrap px-3 py-2 text-center tabular-nums text-neutral-500", COL_MONTO)}>
                    {ventaMargenLabel(v)}
                  </td>
                )}
                <td className={cn("px-3 py-2 text-center font-semibold tabular-nums", COL_MONTO)}>
                  <span className="whitespace-nowrap">{fmtUsd(v.totalUsd)}</span>
                  <DiferenciaLinea venta={v} />
                </td>
                <td className="w-px whitespace-nowrap px-3 py-2 text-center">
                  <MenuAcciones
                    label={`Imprimir documentos de ${v.id}`}
                    acciones={accionesImpresion((tipo) => onImprimir(v, tipo))}
                  />
                </td>
              </tr>
            ))}
            {vacio && (
              <tr>
                <td colSpan={colSpan} className="px-5 py-10">
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-sm text-neutral-500">
                      {hayFiltros
                        ? "Sin ventas para estos filtros."
                        : "Todavía no hay ventas."}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={hayFiltros ? onLimpiar : onNueva}
                    >
                      {hayFiltros ? "Limpiar filtros" : "Nueva venta"}
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function EmptyState({
  hayFiltros,
  onLimpiar,
  onNueva,
}: {
  hayFiltros: boolean;
  onLimpiar: () => void;
  onNueva: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-neutral-200 px-4 py-10">
      <p className="text-sm text-neutral-500">
        {hayFiltros ? "Sin ventas para estos filtros." : "Todavía no hay ventas."}
      </p>
      <Button
        variant="outline"
        size="sm"
        onClick={hayFiltros ? onLimpiar : onNueva}
      >
        {hayFiltros ? "Limpiar filtros" : "Nueva venta"}
      </Button>
    </div>
  );
}

// ─────────────────────── Tabla de ítems vendidos ───────────────────────

function ItemsVendidosTabla({
  tiendaDe,
  items,
  puedeVerCosto,
  onOpen,
  onGarantia,
  vacio,
  hayFiltros,
  onLimpiar,
  onNueva,
}: {
  tiendaDe: (v: Venta) => string | null;
  items: ItemVendido[];
  puedeVerCosto: boolean;
  onOpen: (id: string) => void;
  onGarantia: (v: Venta, i: VentaItem) => void;
  vacio: boolean;
  hayFiltros: boolean;
  onLimpiar: () => void;
  onNueva: () => void;
}) {
  const rubros = rubroLabels(useCategorias());
  const colSpan = puedeVerCosto ? 8 : 6;
  return (
    <>
      <div className="space-y-2 md:hidden">
        {items.map(({ venta: v, item: i, serial }, idx) => (
          <Card
            key={`${v.id}-${idx}`}
            onClick={() => onOpen(v.id)}
            className="cursor-pointer p-4"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-neutral-500">
                {v.id} · {v.fecha} · {v.cliente}
              </p>
              <ConNombre nombre="Imprimir garantía">
                <IconButton
                  aria-label="Imprimir garantía"
                  icon={ShieldCheck}
                  variant="ghost"
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    onGarantia(v, i);
                  }}
                />
              </ConNombre>
            </div>
            <div className="mt-1 flex items-start justify-between gap-2">
              <p className="min-w-0 truncate text-sm font-medium text-neutral-900">
                {detalleItemVenta(i)}
              </p>
              <span className="flex shrink-0 items-center gap-1.5">
                {i.regalo && <ChipRegalo />}
                <span className="text-xs text-neutral-500">{rubros[categoriaDe(i)]}</span>
              </span>
            </div>
            {serial && (
              <p className="mt-0.5 font-mono text-xs text-neutral-500">{serial}</p>
            )}
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs text-neutral-500">
                {puedeVerCosto && `Margen ${itemMargenLabel(i)}`}
              </span>
              <PrecioConLista item={i} className="text-sm font-semibold tabular-nums" />
            </div>
          </Card>
        ))}
        {vacio && (
          <EmptyState hayFiltros={hayFiltros} onLimpiar={onLimpiar} onNueva={onNueva} />
        )}
      </div>
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs text-neutral-500">
              <th className="px-5 py-3">Venta</th>
              <th className="px-5 py-3">Cliente</th>
              <th className="px-5 py-3" style={AL_PRINCIPIO}>Ítem</th>
              <th className="px-5 py-3">IMEI/Serial</th>
              <th className="px-5 py-3 text-center">Precio</th>
              {puedeVerCosto && (
                <th className="px-5 py-3 text-center">Ganancia</th>
              )}
              {puedeVerCosto && (
                <th className="px-5 py-3 text-center">Margen</th>
              )}
              <th className="w-px whitespace-nowrap px-5 py-3 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {items.map(({ venta: v, item: i, serial }, idx) => (
              <tr
                key={`${v.id}-${idx}`}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onOpen(v.id);
                }}
                onClick={() => onOpen(v.id)}
                className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40"
              >
                <td className="whitespace-nowrap px-5 py-2 font-medium text-neutral-700">
                  {v.id}
                  <span className="block text-xs font-normal text-neutral-500">
                    {v.fecha}
                  </span>
                </td>
                <td className="max-w-[160px] px-5 py-2 text-center">
                  <ClienteConTienda cliente={v.cliente} tienda={tiendaDe(v)} />
                </td>
                <td className="max-w-[260px] px-5 py-2 text-[13px] text-neutral-700" style={AL_PRINCIPIO}>
                  <span className="flex min-w-0 items-center gap-1.5">
                    <IconoItem item={i} />
                    <span className="truncate">{detalleItemVenta(i)}</span>
                    {i.regalo && <ChipRegalo />}
                  </span>
                </td>
                <td className="px-5 py-2 font-mono text-xs tabular-nums text-neutral-500">
                  {serial ?? "—"}
                </td>
                <td className="px-5 py-2 text-center tabular-nums">
                  <PrecioConLista item={i} />
                </td>
                {puedeVerCosto && (
                  <td className="px-5 py-2 text-center tabular-nums text-neutral-700">
                    {itemGananciaLabel(i)}
                  </td>
                )}
                {puedeVerCosto && (
                  <td className="px-5 py-2 text-center tabular-nums text-neutral-500">
                    {itemMargenLabel(i)}
                  </td>
                )}
                <td className="w-px whitespace-nowrap px-5 py-2 text-center">
                  <ConNombre nombre="Imprimir garantía">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onGarantia(v, i);
                      }}
                      aria-label={`Imprimir garantía de ${v.id}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-accent-soft hover:text-accent"
                    >
                      <ShieldCheck className="h-4 w-4" />
                    </button>
                  </ConNombre>
                </td>
              </tr>
            ))}
            {vacio && (
              <tr>
                <td colSpan={colSpan} className="px-5 py-10">
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-sm text-neutral-500">
                      {hayFiltros
                        ? "Sin ítems para estos filtros."
                        : "Todavía no hay ítems vendidos."}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={hayFiltros ? onLimpiar : onNueva}
                    >
                      {hayFiltros ? "Limpiar filtros" : "Nueva venta"}
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ────────────────────── Tarjeta de venta (mobile) ──────────────────────

/** Etiqueta de la tienda / página de una venta (chip gris con ícono, mismo
 * lenguaje que los chips de estado de las tablas). `chica`: versión de la
 * columna Cliente de las tablas, debajo del nombre. */
/** Columna Cliente de las tablas de Ventas: el nombre (con «…») y, debajo, la
 * tienda de la venta en chico. */
function ClienteConTienda({ cliente, tienda }: { cliente: string; tienda: string | null }) {
  return (
    <span className="flex min-w-0 flex-col items-center gap-0.5">
      <span title={cliente} className="block max-w-full truncate">
        {cliente}
      </span>
      {tienda && <TiendaTag nombre={tienda} chica />}
    </span>
  );
}

/** La columna Detalle / Ítem va **al principio** (excepción a la regla de
 * centrar todo, como la columna de árbol de Inventario): con un ícono por
 * renglón, centrada queda en zigzag. Inline porque el global le gana a
 * `text-start`. */
const AL_PRINCIPIO = { textAlign: "left" } as const;

/** Ganancia, Margen y Total de la tabla de Ventas: el mismo ancho las tres. */
const COL_MONTO = "w-[104px] min-w-[104px]";

function IconoItem({ item }: { item: VentaItem }) {
  return <IconoCategoria categoria={item.categoria} regalo={item.regalo} />;
}

/** Ítems de una venta en la tabla: **un renglón por ítem** (ícono + nombre +
 * IMEI / número de serie entre paréntesis), con «…» si no entra. Con
 * `flotante` (tabla de escritorio), al pasar el mouse se abre
 * `DetalleFlotante` con los textos enteros. */
function ItemsConSerie({ items, flotante }: { items: VentaItem[]; flotante?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  // Un scroll mueve la fila: se cierra en vez de quedar flotando en otro lado.
  useEffect(() => {
    if (!rect) return;
    const cerrar = () => setRect(null);
    window.addEventListener("scroll", cerrar, true);
    return () => window.removeEventListener("scroll", cerrar, true);
  }, [rect]);
  const abrir = () => {
    if (!flotante) return;
    if (timer.current) clearTimeout(timer.current);
    // Pequeña demora: recorrer la tabla con el mouse no abre uno por fila.
    timer.current = setTimeout(() => {
      if (ref.current) setRect(ref.current.getBoundingClientRect());
    }, 150);
  };
  const cerrar = () => {
    if (timer.current) clearTimeout(timer.current);
    setRect(null);
  };
  return (
    <span
      ref={ref}
      onMouseEnter={abrir}
      onMouseLeave={cerrar}
      className="flex flex-col gap-0.5 text-xs leading-5"
    >
      {items.map((i, k) => {
        const serie = i.serial ?? i.otroSerial;
        const detalle = detalleItemVenta(i);
        return (
          <span
            key={k}
            title={flotante ? undefined : serie ? `${detalle} (${serie})` : detalle}
            className="flex min-w-0 items-center gap-1.5"
          >
            <IconoItem item={i} />
            <span className="min-w-0 truncate">
              {detalle}
              {serie && (
                <span className="ml-1.5 font-mono text-[11px] text-neutral-500">({serie})</span>
              )}
            </span>
          </span>
        );
      })}
      {rect && <DetalleFlotante items={items} ancla={rect} />}
    </span>
  );
}

const ANCHO_FLOTANTE = 360;

/** Mini-modal flotante con los ítems enteros de una venta (mismo lenguaje
 * que los tooltips de la app: oscuro, `rounded-lg`, `shadow-lg`). Portal +
 * `fixed` porque la tabla recorta con `overflow-x-auto`; se ancla debajo de
 * la celda y salta arriba si no entra. */
function DetalleFlotante({ items, ancla }: { items: VentaItem[]; ancla: DOMRect }) {
  if (typeof document === "undefined") return null;
  const alto = 28 + items.length * 22;
  const abajo = ancla.bottom + 6 + alto <= window.innerHeight - 8;
  const left = Math.max(8, Math.min(ancla.left - 12, window.innerWidth - ANCHO_FLOTANTE - 8));
  return createPortal(
    <div
      role="tooltip"
      style={{
        position: "fixed",
        left,
        width: ANCHO_FLOTANTE,
        ...(abajo ? { top: ancla.bottom + 6 } : { bottom: window.innerHeight - ancla.top + 6 }),
      }}
      className="pointer-events-none z-50 animate-fade-in rounded-lg bg-neutral-900 px-3 py-2 text-left text-xs text-white shadow-lg"
    >
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-white/60">
        {items.length === 1 ? "1 ítem" : `${items.length} ítems`}
      </p>
      <ul className="space-y-1">
        {items.map((i, k) => {
          const serie = i.serial ?? i.otroSerial;
          return (
            <li key={k} className="flex items-start gap-1.5 leading-5">
              <span className="mt-[3px] [&>svg]:text-white/60">
                <IconoItem item={i} />
              </span>
              <span className="min-w-0 break-words">
                {i.cantidad > 1 && <span className="tabular-nums text-white/60">{i.cantidad}× </span>}
                {detalleItemVenta(i)}
                {serie && (
                  <span className="ml-1.5 font-mono text-[11px] text-white/60">({serie})</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>,
    document.body,
  );
}

function VentaCardMobile({
  venta: v,
  tienda,
  onOpen,
  onImprimir,
  puedeVerCosto,
}: {
  venta: Venta;
  tienda: string | null;
  onOpen: () => void;
  onImprimir: (tipo: TipoImpresion) => void;
  puedeVerCosto: boolean;
}) {
  return (
    <Card onClick={onOpen} className="cursor-pointer overflow-hidden p-0">
      <div className="flex items-center justify-between gap-2 bg-table-header px-4 py-2 text-white">
        <span className="text-sm font-semibold">{v.id}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/70">{v.fecha}</span>
          <MenuAcciones
            label={`Imprimir documentos de ${v.id}`}
            acciones={accionesImpresion(onImprimir)}
          />
        </div>
      </div>

      <div className="flex items-stretch gap-3 p-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-neutral-900">{v.cliente}</p>
          <div className="mt-0.5 text-xs text-neutral-500">
            <ItemsConSerie items={v.items} />
          </div>
          {tienda && <TiendaTag nombre={tienda} className="mt-1.5" />}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
            <PagoChip pagos={v.pagos} className="flex-row flex-wrap" />
            {puedeVerCosto && (
              <span className="text-[11px] text-neutral-500">
                Ganancia {ventaGananciaLabel(v)} · Margen {ventaMargenLabel(v)}
              </span>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end justify-center border-l border-neutral-100 pl-3">
          <p className="text-base font-semibold tabular-nums">{fmtUsd(v.totalUsd)}</p>
          <DiferenciaLinea venta={v} />
        </div>
      </div>
    </Card>
  );
}

// ─────────────────────────── Imprimir (menú) ───────────────────────────

/** Tipos de impresión de una venta: el recibo solo, la garantía de toda la
 * venta (una tabla con todos los productos) sola, o los dos juntos en un
 * mismo documento (recibo + hoja de garantía). */
type TipoImpresion = "venta" | "garantia" | "ambos";

function accionesImpresion(
  onImprimir: (tipo: TipoImpresion) => void,
): AccionMenu[] {
  return [
    { label: "Recibo y garantía (juntos)", icon: Printer, onClick: () => onImprimir("ambos") },
    { label: "Solo recibo", icon: FileText, onClick: () => onImprimir("venta") },
    { label: "Solo garantía", icon: ShieldCheck, onClick: () => onImprimir("garantia") },
  ];
}

function ImprimirMenu({
  onImprimir,
}: {
  onImprimir: (tipo: TipoImpresion) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useOutsideClick<HTMLDivElement>(() => setOpen(false));
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const btns = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>("button") ?? [],
        );
        if (btns.length === 0) return;
        const i = btns.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          e.key === "ArrowDown"
            ? (i + 1) % btns.length
            : (i - 1 + btns.length) % btns.length;
        btns[next]?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <Button
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        variant="tonal" fullOnMobile
      >
        <FileText className="h-4 w-4" /> Imprimir
        <ChevronDown className="h-3.5 w-3.5" />
      </Button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          className="animate-fade-in absolute bottom-full right-0 z-10 mb-1 w-60 rounded-lg border border-neutral-200 bg-white p-1 shadow-lg"
        >
          {accionesImpresion(onImprimir).map((a) => (
            <button
              key={a.label}
              role="menuitem"
              onClick={() => {
                a.onClick();
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-neutral-700 hover:bg-neutral-50 focus:bg-neutral-100 focus:outline-none"
            >
              <a.icon className="h-4 w-4 text-neutral-500" /> {a.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ────────────────────── Detalle de venta ──────────────────────

function cajaLabel(p: Pago, cajas: Caja[]): string {
  if (p.medio === "cuenta_corriente") return "Cuenta corriente";
  const caja = p.cajaId ? cajas.find((c) => c.id === p.cajaId) : undefined;
  if (caja) return caja.nombre;
  return p.caja === "ars" ? "Caja en pesos" : "Caja en dólares";
}

/** Cómo se pagó un ítem: un renglón por pago, medio y monto (recargo
 * incluido) lado a lado, para que con varios se lea cuál es cuál. */
function PagosDeItem({ pagos }: { pagos: Pago[] }) {
  if (pagos.length === 0) return <span className="text-neutral-500">—</span>;
  return (
    <span className="inline-grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-1.5">
      {pagos.map((p, k) => (
        <span key={k} className="contents">
          <span className="flex flex-col items-start gap-0.5">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
              <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[medioPagoCfg[p.medio].tone])} />
              {p.sena ? "Seña · " : ""}
              {medioPagoCfg[p.medio].label}
            </span>
            {!!p.recargoPct && (
              <span className="text-[11px] font-normal text-neutral-500">+{p.recargoPct}% recargo</span>
            )}
          </span>
          <MontoDoble monto={montoDoblePago(p)} align="end" />
        </span>
      ))}
    </span>
  );
}

/** Un pago que no es de un producto puntual. */
function nombrePagoGeneral(p: Pago): string {
  return p.sena ? "Seña" : p.medio === "canje" ? "Equipo entregado (canje)" : "Pago general";
}

function VentaDetalle({
  venta,
  tienda,
  puedeVerCosto,
  cajas,
  celulares,
  onVerCanje,
}: {
  venta: Venta;
  /** Abre el equipo recibido en canje en un modal, sin salir de Ventas. */
  onVerCanje: (compraId: string) => void;
  /** Nombre a mostrar (la principal incluida si hay tiendas extra). */
  tienda: string | null;
  puedeVerCosto: boolean;
  cajas: Caja[];
  celulares: Map<string, Celular>;
}) {
  const metaFields: { label: string; value: string }[] = [
    { label: "Cliente", value: venta.cliente },
    { label: "Vendedor", value: venta.vendedor },
    ...(tienda ? [{ label: "Tienda", value: tienda }] : []),
    ...(venta.procedencia
      ? [{ label: "Procedencia", value: venta.procedencia }]
      : []),
    { label: "Modalidad", value: MODALIDAD_LABEL[venta.modalidad] },
    {
      label: "Tipo",
      value:
        venta.tipo === "venta" ? "Venta de celulares" : "Reparación / servicio",
    },
  ];
  const m = margenVenta(venta.items);
  const recargo = recargoDePagos(venta.pagos);
  // Lo que pagó el cliente de verdad: con el recargo de cada medio.
  const totalCobrado = cobradoNeto(venta.pagos, venta.vuelto?.montoUsd ?? 0) + recargo;
  // Con pagos por ítem, cada fila muestra el precio puesto y lo cobrado; sin
  // ellos (ventas viejas) queda el subtotal.
  const porItem = pagosPorItem(venta);
  const columnas = (puedeVerCosto ? 4 : 3) + (porItem ? 1 : 0);
  // Lo que no es de un producto (seña, canje, vuelto) va en su propia fila,
  // para que la columna «Cobrado» sume el total.
  const generales = porItem
    ? venta.pagos.filter((p) => p.item === undefined || !venta.items[p.item])
    : [];
  const vueltoFila = porItem ? venta.vuelto : undefined;

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Información general
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metaFields.map((f, idx) => (
            <Card
              key={f.label}
              className={cn(
                "p-2 text-center",
                idx === metaFields.length - 1 &&
                  metaFields.length % 2 === 1 &&
                  "col-span-2 sm:col-span-1",
              )}
            >
              <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                {f.label}
              </p>
              <p className="mt-1.5 truncate text-sm font-normal text-neutral-600">
                {f.value}
              </p>
            </Card>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Ítems
        </p>
        <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
          {venta.items.map((i, idx) => (
            <div key={idx} className="px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="min-w-0 truncate text-sm text-neutral-900">
                    {detalleItemVenta(i)}
                  </span>
                  {i.regalo && !venta.regalo && <ChipRegalo />}
                </span>
                {i.serial && (
                  <span className="truncate font-mono text-xs text-neutral-500">{i.serial}</span>
                )}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-neutral-500">
                ×{i.cantidad}
              </span>
              {porItem ? (
                <span className="flex shrink-0 flex-col items-end text-sm font-semibold tabular-nums">
                  {i.regalo ? "—" : fmtUsd(i.cantidad * i.precioUsd)}
                  {i.precioListaUsd !== undefined && (
                    <span className="text-[11px] font-normal text-neutral-500">
                      lista {fmtUsd(i.cantidad * i.precioListaUsd)}
                    </span>
                  )}
                </span>
              ) : (
              <span className="flex shrink-0 flex-col items-end text-sm font-semibold tabular-nums">
                {fmtUsd(i.cantidad * i.precioUsd)}
                {i.precioArs !== undefined && (
                  <span className="text-[11px] font-normal text-neutral-500">
                    en pesos {fmtArs(i.cantidad * i.precioArs)}
                  </span>
                )}
                {i.precioListaUsd !== undefined && (
                  <span className="text-[11px] font-normal text-neutral-500">
                    lista {fmtUsd(i.cantidad * i.precioListaUsd)}
                  </span>
                )}
              </span>
              )}
            </div>
            {porItem && porItem[idx].length > 0 && (
              <div className="mt-1.5 text-[13px]">
                <PagosDeItem pagos={porItem[idx]} />
              </div>
            )}
            </div>
          ))}
          {generales.map((p, k) => (
            <div key={`g-${k}`} className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-sm text-neutral-800">{nombrePagoGeneral(p)}</span>
              <span className="shrink-0 text-[13px]">
                <PagosDeItem pagos={[p]} />
              </span>
            </div>
          ))}
          {vueltoFila && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5">
              <span className="text-sm text-neutral-800">Vuelto</span>
              <span className="flex shrink-0 flex-col items-end text-sm font-semibold">
                <MontoDoble monto={montoDobleVuelto(vueltoFila)} align="end" negativo />
              </span>
            </div>
          )}
          {(!!venta.ajusteUsd || !!venta.diferenciaUsd || recargo > 0) && (
            <>
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[13px] text-neutral-600">
                <span>Precio de lista</span>
                <span className="tabular-nums">
                  {fmtUsd(venta.totalUsd + (venta.ajusteUsd ?? 0))}
                </span>
              </div>
              {descuentoSinDiferencia(venta) !== 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[13px] text-neutral-600">
                  <span>{descuentoSinDiferencia(venta) > 0 ? "Descuento" : "Recargo"}</span>
                  <span className="tabular-nums">
                    {descuentoSinDiferencia(venta) > 0 ? "−" : "+"}
                    {fmtUsd(Math.abs(descuentoSinDiferencia(venta)))}
                  </span>
                </div>
              )}
              {!!venta.diferenciaUsd && (
                <div
                  className={cn(
                    "flex items-center justify-between gap-2 px-3 py-1.5 text-[13px]",
                    venta.diferenciaUsd > 0 ? "text-red-600" : "text-emerald-700",
                  )}
                >
                  <span>{venta.diferenciaUsd > 0 ? "Diferencia sin cobrar" : "Cobrado de más"}</span>
                  <span className="tabular-nums">
                    {venta.diferenciaUsd > 0 ? "−" : "+"}
                    {fmtUsd(Math.abs(venta.diferenciaUsd))}
                  </span>
                </div>
              )}
              {recargo > 0 && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 text-[13px] text-neutral-600">
                  <span>Recargo del medio de pago</span>
                  <span className="tabular-nums">+{fmtUsd(recargo)}</span>
                </div>
              )}
            </>
          )}
          <div
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ backgroundColor: "var(--accent-soft)" }}
          >
            <span className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-neutral-900">
              {recargo > 0 ? "Total cobrado" : "Total"}
              {venta.regalo && <ChipRegalo />}
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {fmtUsd(venta.totalUsd + recargo)}
            </span>
          </div>
        </Card>
        <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                <th className="px-4 py-2">Detalle</th>
                <th className="px-4 py-2 text-center">Cant</th>
                {puedeVerCosto && (
                  <th className="px-4 py-2 text-center">Costo</th>
                )}
                <th className="px-4 py-2 text-center">{porItem ? "Lista" : "Precio"}</th>
                {porItem ? (
                  <>
                    <th className="px-4 py-2 text-center">Cómo se pagó</th>
                    <th className="px-4 py-2 text-center">Valor de venta</th>
                  </>
                ) : (
                  <th className="px-4 py-2 text-center">Valor de venta</th>
                )}
              </tr>
            </thead>
            <tbody>
              {venta.items.map((i, idx) => (
                <tr key={idx} className="border-t border-neutral-100 first:border-t-0">
                  {/* Mismo criterio que Detalle de la tabla de Ventas: al
                      principio, un renglón, `text-xs`, ícono gris y la serie
                      entre paréntesis; «…» si no entra (entero en el title). */}
                  <td
                    className="w-full max-w-0 px-4 py-2.5 text-xs text-neutral-700"
                    style={AL_PRINCIPIO}
                    title={i.serial ? `${detalleItemVenta(i)} (${i.serial})` : detalleItemVenta(i)}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <IconoItem item={i} />
                      <span className="min-w-0 truncate">
                        {detalleItemVenta(i)}
                        {i.serial && (
                          <span className="ml-1.5 font-mono text-[11px] text-neutral-500">
                            ({i.serial})
                          </span>
                        )}
                      </span>
                      {i.regalo && !venta.regalo && <ChipRegalo />}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-center tabular-nums">{i.cantidad}</td>
                  {puedeVerCosto && (
                    <td className="whitespace-nowrap px-4 py-2.5 text-center tabular-nums text-neutral-500">
                      {i.costoUsd !== undefined ? fmtUsd(i.costoUsd) : "—"}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-2.5 text-center tabular-nums">
                    {porItem ? (
                      <PrecioConLista
                        item={{ ...i, precioUsd: i.precioListaUsd ?? i.precioUsd, precioListaUsd: undefined }}
                      />
                    ) : (
                      <PrecioConLista item={i} />
                    )}
                  </td>
                  {porItem ? (
                    <>
                      <td className="whitespace-nowrap px-4 py-2.5">
                        <PagosDeItem pagos={porItem[idx]} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold tabular-nums">
                        {i.regalo ? "—" : fmtUsd(i.cantidad * i.precioUsd)}
                      </td>
                    </>
                  ) : (
                    <td className="whitespace-nowrap px-4 py-2.5 text-center font-semibold tabular-nums">
                      {fmtUsd(i.cantidad * i.precioUsd)}
                      {i.precioListaUsd !== undefined && (
                        <span className="block text-[11px] font-normal text-neutral-500">
                          lista {fmtUsd(i.cantidad * i.precioListaUsd)}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {generales.map((p, k) => (
                <tr key={`g-${k}`} className="border-t border-neutral-100">
                  <td className="px-4 py-2.5 text-[13px]" colSpan={columnas - 1}>
                    {nombrePagoGeneral(p)}
                  </td>
                  <td className="px-4 py-2.5">
                    <PagosDeItem pagos={[p]} />
                  </td>
                  <td className="px-4 py-2.5 text-xs text-neutral-500">Repartido</td>
                </tr>
              ))}
              {vueltoFila && (
                <tr className="border-t border-neutral-100">
                  <td className="px-4 py-2.5 text-[13px]" colSpan={columnas - 1}>
                    Vuelto
                  </td>
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                        <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[medioPagoCfg[vueltoFila.medio].tone])} />
                        {medioPagoCfg[vueltoFila.medio].label}
                      </span>
                      <MontoDoble monto={montoDobleVuelto(vueltoFila)} align="end" negativo />
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-neutral-500">
                    {vueltoFila.item !== undefined && venta.items[vueltoFila.item]
                      ? detalleItemVenta(venta.items[vueltoFila.item])
                      : "Repartido"}
                  </td>
                </tr>
              )}
              {(!!venta.ajusteUsd || !!venta.diferenciaUsd || recargo > 0) && (
                <>
                  <tr className="border-t border-neutral-100 text-neutral-600">
                    <td
                      className="px-4 py-2 text-[13px]"
                      colSpan={columnas}
                    >
                      Precio de lista
                    </td>
                    <td className="px-4 py-2 text-center text-[13px] tabular-nums">
                      {fmtUsd(venta.totalUsd + (venta.ajusteUsd ?? 0))}
                    </td>
                  </tr>
                  {descuentoSinDiferencia(venta) !== 0 && (
                    <tr className="border-t border-neutral-100 text-neutral-600">
                      <td
                        className="px-4 py-2 text-[13px]"
                        colSpan={columnas}
                      >
                        {descuentoSinDiferencia(venta) > 0 ? "Descuento" : "Recargo"}
                      </td>
                      <td className="px-4 py-2 text-center text-[13px] tabular-nums">
                        {descuentoSinDiferencia(venta) > 0 ? "−" : "+"}
                        {fmtUsd(Math.abs(descuentoSinDiferencia(venta)))}
                      </td>
                    </tr>
                  )}
                  {!!venta.diferenciaUsd && (
                    <tr
                      className={cn(
                        "border-t border-neutral-100",
                        venta.diferenciaUsd > 0 ? "text-red-600" : "text-emerald-700",
                      )}
                    >
                      <td
                        className="px-4 py-2 text-[13px]"
                        colSpan={columnas}
                      >
                        {venta.diferenciaUsd > 0 ? "Diferencia sin cobrar" : "Cobrado de más"}
                      </td>
                      <td className="px-4 py-2 text-center text-[13px] tabular-nums">
                        {venta.diferenciaUsd > 0 ? "−" : "+"}
                        {fmtUsd(Math.abs(venta.diferenciaUsd))}
                      </td>
                    </tr>
                  )}
                  {recargo > 0 && (
                    <tr className="border-t border-neutral-100 text-neutral-600">
                      <td className="px-4 py-2 text-[13px]" colSpan={columnas}>
                        Recargo del medio de pago
                      </td>
                      <td className="px-4 py-2 text-center text-[13px] tabular-nums">+{fmtUsd(recargo)}</td>
                    </tr>
                  )}
                </>
              )}
              <tr
                className="border-t border-neutral-100 font-semibold text-neutral-900"
                style={{ backgroundColor: "var(--accent-soft)", backgroundImage: "none" }}
              >
                <td
                  className="px-4 py-2.5 uppercase tracking-wide"
                  colSpan={columnas}
                >
                  {recargo > 0 ? "Total cobrado" : "Total"}
                </td>
                <td className="px-4 py-2.5 text-center tabular-nums">
                  {fmtUsd(venta.totalUsd + recargo)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {venta.cambios && venta.cambios.length > 0 && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Cambios
          </p>
          <Card className="divide-y divide-neutral-100 px-4 py-1">
            {venta.cambios.map((c) => (
              <div key={c.id} className="space-y-1 py-2.5 text-[13px]">
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
                  <span className="text-neutral-500">{c.fecha}</span>
                  <span className="text-neutral-800">
                    {c.cantidad > 1 ? `${c.cantidad}× ` : ""}
                    {c.devuelto.detalle}
                    {c.devuelto.serial && (
                      <span className="ml-1 font-mono text-[11px] text-neutral-500">({c.devuelto.serial})</span>
                    )}
                  </span>
                  <Repeat aria-hidden className="h-3.5 w-3.5 text-neutral-400" />
                  <span className="text-neutral-800">
                    {c.nuevo.detalle}
                    {c.nuevo.serial && (
                      <span className="ml-1 font-mono text-[11px] text-neutral-500">({c.nuevo.serial})</span>
                    )}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[12px] text-neutral-500">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                    {c.destino === "fallado" ? "Volvió como fallado" : "Descartado"}
                  </span>
                  {c.diferenciaTipo !== "ninguna" && (
                    <span className="tabular-nums">
                      {c.diferenciaTipo === "cobra" ? "Se cobró" : "Se devolvió"} {fmtUsd(c.diferenciaUsd)}
                    </span>
                  )}
                  <span>· {c.usuario}</span>
                </div>
                {c.motivo && <p className="text-center text-[12px] text-neutral-600">«{c.motivo}»</p>}
              </div>
            ))}
          </Card>
        </div>
      )}

      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Pagos
        </p>
        <Card className="divide-y divide-neutral-100 px-4 py-1">
          {venta.pagos.map((p, i) => (
            <div key={i} className="py-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        dotClass[medioPagoCfg[p.medio].tone],
                      )}
                    />
                    {medioPagoCfg[p.medio].label}
                  </span>
                  {p.sena && (
                    <span className="rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-accent">
                      {p.senaTurnoId ? "Seña del turno" : "Seña"}
                    </span>
                  )}
                  {p.medio !== "canje" && (
                    <span className="text-xs text-neutral-500">
                      {cajaLabel(p, cajas)}
                    </span>
                  )}
                  {p.item !== undefined && venta.items[p.item] && (
                    <span
                      className="max-w-[14rem] truncate text-[11px] text-neutral-500"
                      title={`Pago cargado en el ítem ${detalleItemVenta(venta.items[p.item])}`}
                    >
                      · {detalleItemVenta(venta.items[p.item])}
                    </span>
                  )}
                </div>
                <MontoDoble
                  monto={montoDoblePago(p)}
                  className="shrink-0 text-sm font-semibold"
                />
              </div>
              {(() => {
                // La cotización es una sola, la de la venta (abajo); un pago
                // solo muestra la suya si es distinta (seña de un turno).
                const cot = cotizacionDePago(p, venta.cotizacion);
                const propia =
                  p.montoArs !== undefined && cot && venta.cotizacion && cot !== venta.cotizacion;
                if (!p.recargoPct && !propia) return null;
                return (
                  <p className="mt-1 text-xs text-neutral-500">
                    {p.recargoPct ? `+${p.recargoPct}% recargo (${fmtUsd(recargoDePagos([p]))})` : ""}
                    {p.recargoPct && propia ? " · " : ""}
                    {propia ? `dólar ${fmtArs(cot)}` : ""}
                  </p>
                );
              })()}
              {p.medio === "canje" && (
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  {p.celularId && celulares.get(p.celularId)?.modelo && (
                    <span className="truncate text-xs text-neutral-500">
                      📦 {celulares.get(p.celularId)?.modelo}
                    </span>
                  )}
                  {p.compraId && (
                    <Button variant="link" size="sm" onClick={() => onVerCanje(p.compraId!)}>
                      Ver equipo recibido
                    </Button>
                  )}
                  {p.celularId &&
                    (() => {
                      const imei = celulares.get(p.celularId)?.imei;
                      const href =
                        imei && imei !== "—"
                          ? `/inventario?tab=celulares&q=${encodeURIComponent(imei)}`
                          : `/inventario?tab=celulares&celular=${p.celularId}`;
                      return (
                        <a
                          href={href}
                          className="inline-block text-xs font-semibold text-accent hover:underline"
                        >
                          Ver celular
                        </a>
                      );
                    })()}
                </div>
              )}
            </div>
          ))}
          {venta.vuelto && (
            <div className="py-2">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="rounded-md bg-neutral-200 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-700">
                    Vuelto
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        dotClass[medioPagoCfg[venta.vuelto.medio].tone],
                      )}
                    />
                    {medioPagoCfg[venta.vuelto.medio].label}
                  </span>
                  <span className="text-xs text-neutral-500">
                    {cajas.find((c) => c.id === venta.vuelto?.cajaId)?.nombre ?? "—"}
                  </span>
                </div>
                <MontoDoble
                  monto={montoDobleVuelto(venta.vuelto)}
                  negativo
                  className="shrink-0 text-sm font-semibold text-red-600"
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between py-2">
            <span className="text-sm font-semibold uppercase tracking-wide text-neutral-900">
              Total cobrado
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {fmtUsd(totalCobrado)}
            </span>
          </div>
        </Card>
        {ventaTienePesos(venta) && (venta.cotizacion ?? venta.pagos.find((p) => p.cotizacion)?.cotizacion) && (
          <p className="mt-2 text-xs text-neutral-500">
            Cotización de la venta:{" "}
            <span className="font-semibold tabular-nums text-neutral-700">
              {fmtArs((venta.cotizacion ?? venta.pagos.find((p) => p.cotizacion)?.cotizacion) as number)}
            </span>
          </p>
        )}
        {venta.pagos.some((p) => p.caja === "ars" && p.montoArs === undefined) && (
          <p className="mt-2 text-xs text-neutral-500">
            Monto en pesos no registrado (venta anterior a oct. 2026): se muestra en USD.
          </p>
        )}
      </div>

      {venta.observaciones && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Observaciones
          </p>
          <p className="whitespace-pre-line text-sm text-neutral-700 [overflow-wrap:anywhere]">
            {venta.observaciones}
          </p>
        </div>
      )}

      {puedeVerCosto && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Rentabilidad
          </p>
          <div className="grid grid-cols-3 gap-3">
            <StatCard
              align="left"
              label="Costo"
              value={m.margenPct === null ? "—" : fmtUsd(m.costoUsd)}
            />
            <StatCard
              align="left"
              label="Ganancia bruta"
              value={m.margenPct === null ? "—" : fmtUsd(m.gananciaUsd)}
            />
            <StatCard
              align="left"
              label="Margen"
              value={m.margenPct === null ? "—" : fmtPorc(m.margenPct)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────── Nueva venta ───────────────────────────

const rid = () => Math.random().toString(36).slice(2);

type Origen = "celular" | "notebook" | "otro" | "servicio" | "libre";
type DraftItem = VentaItem & {
  _k: string;
  origen: Origen;
  /** Solo en el modal (no viajan al server): precio de lista y mayorista del
   * stock, para re-preciar al cambiar la modalidad, y si un admin escribió
   * el precio a mano (entonces la modalidad ya no lo pisa). */
  precioListaCat?: number;
  precioMayoristaCat?: number | null;
  precioManual?: boolean;
  /** La unidad estaba reservada (turno): se vende igual, solo se avisa. */
  reservado?: boolean;
  /** Celular usado: condición y batería («A · 🔋87%»), solo para mostrar. */
  estadoEquipo?: string;
  /** Precio final **en pesos** (21/12: cualquier ítem puede tener su precio
   * final en U$ o en $): el U$ (`precioUsd`) sigue a la cotización de la
   * venta. Ausente = precio final en U$. */
  precioArs?: number;
  /** Precio del stock en pesos (categoría de «Otros» en ARS), solo para
   * mostrarlo como referencia. */
  precioStockArs?: number;
};

const MODOS_COBRO: { value: ModoCobro; label: string }[] = [
  { value: "separado", label: "Por producto" },
  { value: "junto", label: "Todo junto" },
];

/** Costo / ganancia / margen de la venta que se está cargando (solo
 * admin/técnico). Los ítems sin costo no entran en el cálculo y se avisan. */
function RentabilidadEnVivo({
  costoUsd,
  gananciaUsd,
  margenPct,
  sinCosto,
  estimada = false,
}: {
  costoUsd: number;
  gananciaUsd: number;
  margenPct: number | null;
  sinCosto: number;
  /** Todavía falta cobrar: la ganancia es la que quedaría si se cobra el
   * total. */
  estimada?: boolean;
}) {
  const sinDato = margenPct === null;
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white/70 px-4 py-2.5">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Costo</p>
          <p className="text-sm font-semibold tabular-nums text-neutral-900">
            {sinDato ? "—" : fmtUsd(costoUsd)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            {estimada ? "Ganancia estimada" : "Ganancia"}
          </p>
          <p
            className={cn(
              "text-sm font-semibold tabular-nums",
              sinDato ? "text-neutral-900" : gananciaUsd < 0 ? "text-red-600" : "text-emerald-700",
            )}
          >
            {sinDato ? "—" : fmtUsd(gananciaUsd)}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Margen</p>
          <p className="text-sm font-semibold tabular-nums text-neutral-900">
            {sinDato ? "—" : fmtPorc(margenPct)}
          </p>
        </div>
      </div>
      {sinCosto > 0 && (
        <p className="mt-1.5 text-center text-[11px] text-neutral-500">
          {sinCosto === 1 ? "1 ítem sin costo cargado no entra" : `${sinCosto} ítems sin costo cargado no entran`} en la ganancia.
        </p>
      )}
    </div>
  );
}
/** `itemK`: el pago se cargó en ese ítem (`DraftItem._k`). `junto`: es de la
 * venta cobrada toda junta. Sin ninguno es una seña o un canje; `paraK` dice a
 * qué producto va (ausente = se reparte entre todos). */
type DraftPago = Pago & {
  _k: string;
  canje?: CanjeEquipo;
  itemK?: string;
  junto?: boolean;
  paraK?: string;
};
type DraftVuelto = {
  medio: MedioPago;
  cajaId: string;
  caja: "usd" | "ars";
  montoUsd: number;
  paraK?: string;
};

/** Selects de la tabla de cobro: centrados, letra 13px y poco relleno para que
 * «💳 Tarjeta de crédito» o el nombre de la caja entren. */
const SELECT_COBRO =
  "w-full min-w-0 !text-center ![text-align-last:center] !pl-3 !pr-7 !text-[13px]";
/** Fila de la tabla de cobro: desde `lg` es una fila de tabla; en pantallas más
 * chicas, una grilla (medio y tachito arriba, caja y monto abajo) sin scroll
 * horizontal. Las celdas se ordenan con `order-*` solo ahí. */
const FILA_COBRO =
  "grid grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_2.25rem] items-start gap-x-2 gap-y-2 px-3.5 pb-1 pt-2.5 lg:table-row lg:p-0";
const TD_COBRO = "block min-w-0 align-top lg:table-cell lg:px-1.5 lg:pb-0.5 lg:pt-2.5";
const TD_ITEM = TD_COBRO + " order-1 lg:!pl-3.5 lg:pt-3.5";
/** Fondo alternado por **producto** (no por fila: cada uno ocupa varias). */
const fondoCobro = (impar: boolean): React.CSSProperties => ({
  backgroundImage: "none",
  backgroundColor: impar ? "color-mix(in srgb, var(--accent-soft) 55%, transparent)" : "transparent",
});
/** Renglón chico bajo una casilla; alto fijo para que la fila no salte. */
const SUB_COBRO = "mt-0.5 block min-h-[1rem] text-[11px] leading-4 tabular-nums text-neutral-500";

/** «U$ 50 menos que la lista» / «Igual a la lista». */
function textoVsLista(valorUsd: number, listaUsd: number): string {
  const d = valorUsd - listaUsd;
  if (Math.abs(d) < TOLERANCIA_LISTA_USD) return "Igual a la lista";
  return `${fmtUsd(Math.abs(d))} ${d < 0 ? "menos" : "más"} que la lista`;
}

type CatItem = {
  key: string;
  origen: Exclude<Origen, "libre">;
  refId: string;
  nombre: string;
  /** `undefined` = sin costo conocido (servicios del catálogo). */
  costoUsd?: number;
  precioUsd: number;
  serial?: string;
  /** «Otros» serializado: la unidad puntual que se vende. */
  otroSerial?: string;
  /** «Otros» por cantidad: unidades en stock (tope de líneas en la venta). */
  disponibles?: number;
  /** Repuesto del stock (solo en el buscador de regalos). */
  repuestoId?: string;
  /** Unidad reservada (p. ej. por un turno): se puede vender igual. */
  reservado?: boolean;
  /** «Otros»: su categoría (para el chip del buscador). */
  categoriaId?: string;
  /** Celular usado: condición y batería («A · 🔋87%»). */
  estadoEquipo?: string;
  /** «Otros» con precio fijo en pesos (el `precioUsd` ya viene convertido). */
  precioArs?: number;
};

const origenTone: Record<Origen, "violet" | "blue" | "green" | "gray"> = {
  celular: "violet",
  notebook: "violet",
  otro: "blue",
  servicio: "green",
  libre: "gray",
};
const origenLabel: Record<Origen, string> = {
  celular: "Celular",
  notebook: "Notebook",
  otro: "Producto",
  servicio: "Servicio",
  libre: "Libre",
};

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
      {children}
    </p>
  );
}

// ── Buscador de ítems ──────────────────────────────────────────

/** Ítem de la venta a partir de una opción del catálogo, con el precio que
 * corresponde a la modalidad (mayorista si hay y la venta es mayorista). */
function draftDeCatalogo(c: CatItem, mayorista: number | null, modalidad: ModalidadVenta): DraftItem {
  return {
    _k: rid(),
    origen: c.origen,
    celularId: c.origen === "celular" ? c.refId : undefined,
    notebookId: c.origen === "notebook" ? c.refId : undefined,
    otroId: c.origen === "otro" ? c.refId : undefined,
    otroSerial: c.otroSerial,
    detalle: c.nombre,
    cantidad: 1,
    costoUsd: c.costoUsd,
    precioUsd: precioSegunModalidad(c.precioUsd, mayorista, modalidad),
    precioListaCat: c.precioUsd,
    precioMayoristaCat: mayorista,
    reservado: c.reservado || undefined,
    estadoEquipo: c.estadoEquipo,
    precioArs: c.precioArs,
    precioStockArs: c.precioArs,
  };
}

/** Opción del catálogo para un celular / una notebook del stock. La usan el
 * buscador y la precarga desde el carrito de Inventario (mismo nombre y
 * precio en los dos caminos). */
/** «A · 🔋87%» de un celular usado (nada si es nuevo): el vendedor ve la
 * batería al elegirlo, sin tener que ir al stock. */
function estadoEquipoUsado(e: Celular): string | undefined {
  const bateria = bateriaUsado(e);
  const partes = [condicionUsado(e), bateria != null ? `🔋${bateria}%` : undefined];
  return partes.filter(Boolean).join(" · ") || undefined;
}

function catDeCelular(e: Celular): CatItem {
  return {
    key: `e-${e.id}`,
    origen: "celular",
    refId: e.id,
    nombre: `${e.modelo} ${e.almacenamiento} ${e.color}`,
    costoUsd: e.costoUsd,
    precioUsd: e.precioUsd,
    serial: e.imei,
    reservado: e.estado === "reservado" || undefined,
    estadoEquipo: estadoEquipoUsado(e),
  };
}

/** Opción del catálogo para un producto de «Otros»: una unidad puntual si es
 * serializado (`serial`), o el producto por cantidad. La usan el buscador y
 * la precarga de un turno. `undefined` si la unidad no existe. */
function catDeOtro(o: OtroItem, serial: string | undefined, dolar: number): CatItem {
  const precioUsd = precioOtroUsd(o, dolar);
  const precioArs = o.precioArs != null && dolar > 0 ? o.precioArs : undefined;
  if (o.serializado) {
    const u = o.unidades.find((x) => x.serial === serial);
    return {
      key: "o-" + o.id + "-" + serial,
      origen: "otro",
      refId: o.id,
      nombre: [o.nombre, u?.color].filter(Boolean).join(" "),
      costoUsd: u?.costoUsd,
      precioUsd,
      precioArs,
      serial,
      otroSerial: serial,
      reservado: u?.estado === "reservado" || undefined,
      categoriaId: o.categoriaId,
    };
  }
  return {
    key: "o-" + o.id,
    origen: "otro",
    refId: o.id,
    nombre: o.nombre,
    costoUsd: otroCostoPromedio(o),
    precioUsd,
    precioArs,
    disponibles: o.cantidad,
    categoriaId: o.categoriaId,
  };
}

function catDeNotebook(n: Notebook): CatItem {
  return {
    key: `n-${n.id}`,
    origen: "notebook",
    refId: n.id,
    nombre: [
      [n.modelo, n.cpu, n.memoria].filter(Boolean).join(" "),
      n.condicion === "usado"
        ? `Usada${n.bateria !== null ? ` · batería ${n.bateria}%` : ""}`
        : "",
    ]
      .filter(Boolean)
      .join(" · "),
    costoUsd: n.costoUsd,
    precioUsd: n.precioUsd,
    serial: n.numeroSerie || undefined,
    reservado: n.estado === "reservado" || undefined,
  };
}

function ItemBuscador({
  celulares,
  notebooks,
  otros,
  servicios,
  yaAgregados,
  onAdd,
  onLibre,
  repuestos = [],
  placeholder = "Buscar por nombre o IMEI/serie…",
  listId = "item-buscador-lista",
  dolar,
}: {
  celulares: Celular[];
  notebooks: Notebook[];
  otros: OtroItem[];
  servicios: Servicio[];
  yaAgregados: string[];
  onAdd: (c: CatItem) => void;
  /** Sin esto no se ofrece «Ítem libre» (ej. el buscador de regalos: solo stock). */
  onLibre?: (nombre: string) => void;
  /** Repuestos con stock (el buscador de regalos los ofrece). */
  repuestos?: Repuesto[];
  placeholder?: string;
  /** Id de la lista (accesibilidad): distinto si hay dos buscadores. */
  listId?: string;
  /** Cotización para los productos con precio fijo en pesos. */
  dolar: number;
}) {
  const categorias = useCategorias();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const wrapRef = useOutsideClick<HTMLDivElement>(() => setOpen(false));
  const inputRef = useRef<HTMLInputElement>(null);

  const catalogo: CatItem[] = useMemo(
    () => [
      // Lo reservado (p. ej. por un turno) también se vende: se marca «Reservado».
      ...celulares.filter((e) => vendible(e.estado)).map(catDeCelular),
      ...notebooks.filter((n) => vendible(n.estado)).map(catDeNotebook),
      // «Otros»: solo lo que hay en stock. Serializados, una opción por
      // unidad disponible; por cantidad, una opción con su tope.
      ...otros.flatMap((o): CatItem[] =>
        o.serializado
          ? o.unidades
              .filter((u) => vendible(u.estado ?? "disponible"))
              .map((u) => catDeOtro(o, u.serial, dolar))
          : o.cantidad > 0
            ? [catDeOtro(o, undefined, dolar)]
            : [],
      ),
      ...servicios
        .filter((s) => s.activo)
        .map((s) => ({
          key: `s-${s.id}`,
          origen: "servicio" as const,
          refId: s.id,
          nombre: s.nombre,
          // El catálogo no tiene costo: queda sin dato (no 100 % de margen)
          // hasta que se cargue a mano o se sumen repuestos usados.
          costoUsd: undefined,
          precioUsd: s.precioUsd,
        })),
    ],
    [celulares, notebooks, otros, servicios, dolar],
  );
  const catalogoRepuestos: CatItem[] = useMemo(
    () =>
      repuestos
        .filter((r) => r.stock > 0)
        .map((r) => ({
          key: "r-" + r.id,
          origen: "otro" as const,
          refId: r.id,
          repuestoId: r.id,
          nombre: [r.nombre, r.modelo].filter(Boolean).join(" · "),
          costoUsd: r.costoUsd,
          precioUsd: 0,
          disponibles: r.stock,
        })),
    [repuestos],
  );

  const matches = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...catalogo, ...catalogoRepuestos]
      .filter((c) => {
        const coincide =
          c.nombre.toLowerCase().includes(needle) ||
          coincideSerie(c.serial, q);
        if (!coincide) return false;
        // `yaAgregados` son claves de stock: id de celular/notebook,
        // «id:serial» de una unidad de Otros, o el id de Otros por cantidad
        // (una vez por línea, hasta su stock).
        if (c.origen === "celular" || c.origen === "notebook") return !yaAgregados.includes(c.refId);
        if (c.otroSerial) return !yaAgregados.includes(c.refId + ":" + c.otroSerial);
        if (c.repuestoId) {
          return yaAgregados.filter((x) => x === "r:" + c.repuestoId).length < (c.disponibles ?? 0);
        }
        if (c.disponibles !== undefined) {
          return yaAgregados.filter((x) => x === c.refId).length < c.disponibles;
        }
        return true;
      })
      .slice(0, 8);
  }, [catalogo, catalogoRepuestos, q, yaAgregados]);

  const libre = onLibre ? q.trim() : "";
  const total = matches.length + (libre ? 1 : 0);

  function elegir(idx: number) {
    if (idx < matches.length) onAdd(matches[idx]);
    else if (libre && onLibre) onLibre(libre);
    else return;
    setQ("");
    setOpen(false);
    setActive(0);
    inputRef.current?.focus();
  }

  return (
    <div ref={wrapRef} className="relative">
      <Input
        ref={inputRef}
        placeholder={placeholder}
        value={q}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActive((a) => (total ? (a + 1) % total : 0));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (total ? (a - 1 + total) % total : 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (open && total > 0) elegir(active);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      {open && (
        <div
          id={listId}
          role="listbox"
          className="animate-menu-in absolute z-20 mt-1 max-h-64 w-full origin-top overflow-y-auto rounded-lg border border-neutral-200 bg-white shadow-lg"
        >
          {matches.map((c, idx) => (
            <button
              key={c.key}
              type="button"
              role="option"
              aria-selected={idx === active}
              onMouseEnter={() => setActive(idx)}
              onClick={() => elegir(idx)}
              className={cn(
                "flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-[13px]",
                idx === active ? "bg-accent-soft" : "hover:bg-neutral-50",
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Badge tone={c.repuestoId ? "amber" : origenTone[c.origen]}>
                  {c.repuestoId
                    ? "Repuesto"
                    : c.origen === "celular" || c.origen === "notebook"
                      ? nombreTipo(categorias, c.origen, { singular: true })
                      : c.origen === "otro"
                        ? nombreCategoria(categorias, c.categoriaId)
                        : origenLabel[c.origen]}
                </Badge>
                <span className="truncate">{c.nombre}</span>
                {c.estadoEquipo && (
                  <span className="shrink-0 text-[11px] font-medium text-neutral-700">
                    {c.estadoEquipo}
                  </span>
                )}
                {c.serial && c.serial !== "—" && (
                  <span className="shrink-0 text-[11px] text-neutral-500">
                    {c.serial}
                  </span>
                )}
                {c.reservado && <ChipReservado />}
              </span>
              <span className="shrink-0 font-semibold text-neutral-500">
                {c.precioArs !== undefined ? fmtArs(c.precioArs) : fmtUsd(c.precioUsd)}
              </span>
            </button>
          ))}
          {matches.length === 0 && !libre && (
            <p className="px-3 py-2 text-[13px] text-neutral-500">
              Sin coincidencias en el catálogo.
            </p>
          )}
          {libre && (
            <button
              type="button"
              role="option"
              aria-selected={active === matches.length}
              onMouseEnter={() => setActive(matches.length)}
              onClick={() => elegir(matches.length)}
              className={cn(
                "flex w-full items-center gap-2 border-t border-neutral-100 px-3 py-2 text-left text-[13px] font-medium text-accent",
                active === matches.length ? "bg-accent-soft" : "hover:bg-accent-soft",
              )}
            >
              <Plus className="h-3.5 w-3.5" /> Ítem libre: «{libre}»
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Dialog ─────────────────────────────────────────────────────

function NuevaVentaDialog({
  open,
  onClose,
  onCreate,
  clientesOpciones,
  celulares,
  notebooks,
  otros,
  servicios,
  repuestos,
  vendedores,
  tiendas = [],
  cajas,
  negocio,
  variantes = [],
  dolarVenta: dolarVentaApi,
  user,
  crearVenta,
  modoDemo = false,
  precarga = PRECARGA_VACIA,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (v: Venta) => void;
  clientesOpciones: ClienteOpcion[];
  celulares: Celular[];
  notebooks: Notebook[];
  otros: OtroItem[];
  servicios: Servicio[];
  repuestos: Repuesto[];
  vendedores: Vendedor[];
  tiendas?: Tienda[];
  cajas: Caja[];
  negocio: Negocio;
  variantes?: Variante[];
  dolarVenta: number;
  user: SessionUser;
  crearVenta: (input: CrearVentaInput) => Promise<Venta>;
  modoDemo?: boolean;
  /** Lo que entra ya cargado: unidades del carrito de Inventario, o los
   * productos, el cliente, la tienda y la seña de un turno. */
  precarga?: PrecargaVenta;
}) {
  const [cliente, setCliente] = useState<ClienteSeleccion | null>(precarga.cliente ?? null);

  // Vendedor: uno de la lista de Configuración. Arranca en el del usuario.
  const [vendedorSel, setVendedorSel] = useState(
    vendedores.find((v) => v.profileId === user.id)?.id ?? "",
  );
  // Tienda: "" = la principal (nombre del negocio), o un id.
  const [tiendaSel, setTiendaSel] = useState(
    precarga.tiendaId && tiendas.some((t) => t.id === precarga.tiendaId) ? precarga.tiendaId : "",
  );
  const tienda: TiendaSeleccion = tiendaSel
    ? { tipo: "existente", id: tiendaSel }
    : { tipo: "principal" };
  const [procedencia, setProcedencia] = useState(PROCEDENCIAS[0]);
  const [modalidad, setModalidad] = useState<ModalidadVenta>(
    modalidadDeCliente(precarga.cliente ?? null, clientesOpciones) ?? "minorista",
  );
  /** Elegida a mano: ya no la cambia el tipo del cliente. */
  const [modalidadManual, setModalidadManual] = useState(false);

  const cajasActivas = cajas.filter(
    (c) => c.activa && (!modoDemo || c.medioPago !== "canje"),
  );
  const destinoPago = (destino: string): Partial<DraftPago> => {
    if (destino === "cuenta_corriente") {
      return {
        medio: "cuenta_corriente",
        cajaId: undefined,
        caja: "usd",
        recargoPct: negocio.recargosMediosPago.cuenta_corriente,
      };
    }
    if (destino === "canje") {
      return { medio: "canje", cajaId: undefined, caja: "usd" };
    }
    const caja = cajasActivas.find((c) => c.id === destino);
    return {
      medio: caja?.medioPago ?? "transferencia",
      cajaId: caja?.id,
      caja: caja?.moneda ?? "usd",
      recargoPct: caja?.recargoPct || undefined,
    };
  };

  const cajasDeMedio = (medio: MedioPago) =>
    cajasActivas.filter((c) => c.medioPago === medio);
  // Medios de caja con alguna caja activa + «Mercadería», que ya no es una
  // caja (plan 020) y se ofrece siempre (salvo en la demo).
  const mediosDisponibles: MedioPagoVenta[] = [
    ...MEDIOS_CAJA.filter((m) => cajasDeMedio(m).length > 0),
    ...(modoDemo ? [] : (["canje"] as const)),
  ];
  // Medios que el negocio todavía no tiene: se muestran deshabilitados con un
  // aviso para crear la caja (sin caja no se sabe adónde fue la plata).
  const mediosSinCaja = MEDIOS_CAJA.filter((m) => cajasDeMedio(m).length === 0);
  const medioAPago = (medio: MedioPagoVenta): Partial<DraftPago> => {
    if (medio === "cuenta_corriente") {
      return {
        medio,
        cajaId: undefined,
        caja: "usd",
        recargoPct: negocio.recargosMediosPago.cuenta_corriente,
      };
    }
    if (medio === "canje") {
      // El canje no es una caja: no pide `cajaId` ni movimiento de caja.
      return {
        medio,
        cajaId: undefined,
        caja: "usd",
        recargoPct: undefined,
        canje: undefined,
      };
    }
    const caja = cajasDeMedio(medio)[0];
    return {
      medio,
      cajaId: caja?.id,
      caja: caja?.moneda ?? "usd",
      recargoPct: caja?.recargoPct || undefined,
    };
  };

  const [items, setItems] = useState<DraftItem[]>(() =>
    precarga.items.flatMap((p) => {
      const c =
        p.tipo === "celular"
          ? celulares.filter((x) => x.id === p.id && vendible(x.estado)).map(catDeCelular)[0]
          : p.tipo === "notebook"
            ? notebooks.filter((x) => x.id === p.id && vendible(x.estado)).map(catDeNotebook)[0]
            : (() => {
                const o = otros.find((x) => x.id === p.id);
                return o ? catDeOtro(o, p.serial, dolarVentaApi) : undefined;
              })();
      if (!c) return [];
      const draft = draftDeCatalogo(c, mayoristaDe(c), modalidad);
      return [p.tipo === "otro" ? { ...draft, cantidad: p.cantidad } : draft];
    }),
  );
  // Cada ítem arranca con una fila de pago vacía (la primera caja) y puede
  // sumar más; se completan a mano, no hay «Saldar». Las vacías no se mandan.
  const pagoVacio = (itemK?: string): DraftPago =>
    ({
      _k: rid(),
      ...destinoPago(cajasActivas.find((c) => c.medioPago !== "canje")?.id ?? "cuenta_corriente"),
      montoUsd: 0,
      itemK,
    }) as DraftPago;
  // Cómo se cobra (30/12): los pagos de cada producto, o todos juntos.
  const [modo, setModo] = useState<ModoCobro>("separado");
  /** Firma de los pagos que armó el último cambio de modo: si nadie los tocó,
   * volver al otro modo deja lo que se había cargado ahí. */
  const [firmaModo, setFirmaModo] = useState<string | null>(null);
  const [pagos, setPagos] = useState<DraftPago[]>(() =>
    items.filter((i) => !i.regalo).map((i) => pagoVacio(i._k)),
  );
  // Vuelto que se le dio al cliente (fila «Vuelto», siempre visible): sale de una caja.
  const [vuelto, setVuelto] = useState<DraftVuelto | null>(null);
  // Cotización del dólar para los pagos en pesos: arranca en la de la API
  // (y la sigue mientras nadie la toque) pero se puede cambiar a mano. Es la
  // que se guarda en la venta (`dolarVenta` → `Pago.cotizacion`).
  const [cotizacion, setCotizacion] = useState(dolarVentaApi);
  const [cotizacionManual, setCotizacionManual] = useState(false);
  useEffect(() => {
    // Llega la cotización de la API (o cambia): los pesos ya cargados se
    // mantienen (`cambiarCotizacion`).
    if (!cotizacionManual && dolarVentaApi > 0 && dolarVentaApi !== cotizacion) {
      cambiarCotizacion(dolarVentaApi);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dolarVentaApi, cotizacionManual]);
  const dolarVenta = cotizacion > 0 ? cotizacion : dolarVentaApi;
  /** Cambia la cotización sin cambiar los pesos ya cargados: los pagos y el
   * vuelto en cajas ARS conservan sus pesos y se recalcula su U$. */
  function cambiarCotizacion(nueva: number) {
    if (!(nueva > 0)) return;
    const factor = dolarVenta / nueva;
    setPagos((ps) => ps.map((p) => (p.caja === "ars" ? { ...p, montoUsd: p.montoUsd * factor } : p)));
    setVuelto((v) => (v && v.caja === "ars" ? { ...v, montoUsd: v.montoUsd * factor } : v));
    // Precios en pesos (el final elegido en $ o el del stock de una categoría
    // en ARS): los pesos quedan fijos y su U$ sigue a la cotización.
    setItems((its) =>
      its.map((i) => {
        if (i.regalo) return i;
        const aUsd = (ars: number) => Math.round((ars / nueva) * 100) / 100;
        return {
          ...i,
          precioListaCat: i.precioStockArs !== undefined ? aUsd(i.precioStockArs) : i.precioListaCat,
          precioUsd: i.precioArs !== undefined ? aUsd(i.precioArs) : i.precioUsd,
        };
      }),
    );
    setCotizacion(nueva);
  }
  const [observaciones, setObservaciones] = useState("");
  const [canjeModalKey, setCanjeModalKey] = useState<string | null>(null);
  const [confirmMonto, setConfirmMonto] = useState(false);
  const [errorCrear, setErrorCrear] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const puedeVerCosto = tieneRol(user, "admin", "tecnico");
  const costoRepuesto = (id: string) => repuestos.find((r) => r.id === id)?.costoUsd;
  // Los regalos no se cobran y conservan su costo, que baja la ganancia.
  const itemsConCosto = items.map((i) => ({ ...i, costoUsd: costoUnitarioItem(i, costoRepuesto) }));
  const cobrables = items.filter((i) => !i.regalo);
  // Venta de regalo: todos los ítems son regalo → total 0, no se cobra.
  const ventaRegalo = esVentaRegalo(items);
  // Seña del turno de origen («Pasar a venta»): ya está en caja, cuenta como
  // cobrada y no se vuelve a cargar.
  const senaTurnoUsd = ventaRegalo ? 0 : (precarga.turno?.senaUsd ?? 0);
  // Las filas de pago vacías de los ítems no cuentan (ni se mandan).
  const pagosEfectivos = ventaRegalo
    ? []
    : pagos.filter(
        (p) =>
          (modo === "junto" ? !p.itemK : !p.junto) &&
          (p.montoUsd > 0 || p.medio === "canje" || p.sena),
      );
  /** Índice del ítem en el que se cargó un pago (`Pago.item`). */
  const indiceDePago = (itemK?: string) => {
    const idx = itemK ? items.findIndex((i) => i._k === itemK) : -1;
    return idx >= 0 ? idx : undefined;
  };
  const pagosDeItems = pagosEfectivos.map((p) => ({
    ...p,
    item: modo === "junto" ? undefined : indiceDePago(p.itemK ?? p.paraK),
  }));
  const pagosConSenaTurno =
    senaTurnoUsd > 0
      ? [...pagosEfectivos, { montoUsd: senaTurnoUsd, medio: "pesos" as const }]
      : pagosEfectivos;
  // Lo que ya está en la venta, para no ofrecerlo dos veces en los buscadores.
  const clavesStock = items
    .map((i) =>
      i.celularId ??
      i.notebookId ??
      (i.otroId ? (i.otroSerial ? i.otroId + ":" + i.otroSerial : i.otroId) : ""),
    )
    .concat(
      items.flatMap((i) => (i.regalo ? (i.repuestos ?? []).map((r) => "r:" + r.repuestoId) : [])),
    )
    .filter(Boolean);
  const vueltoEfectivo = ventaRegalo ? null : vuelto;
  const itemVuelto = modo === "junto" ? undefined : indiceDePago(vueltoEfectivo?.paraK);
  // Valor de venta de cada producto: la suma de lo que se cobró por él (misma
  // cuenta que `createVenta`).
  const cobro = preciosPorCobro(
    itemsConCosto,
    [
      ...pagosDeItems,
      ...(senaTurnoUsd > 0 ? [{ montoUsd: senaTurnoUsd }] : []),
      ...(vueltoEfectivo ? [{ montoUsd: -vueltoEfectivo.montoUsd, item: itemVuelto }] : []),
    ],
    modo,
  );
  const listaDe = (i: DraftItem) => (i.regalo ? 0 : i.cantidad * i.precioUsd);
  const partesLista = partesSegunLista(items);
  const totalLista = items.reduce((a, i) => a + listaDe(i), 0);
  const totalPrecio = cobro.totalUsd;
  // Barra del cobro: cuánto va contra el precio de lista. Es solo una guía, no
  // frena la venta (el total es lo que se cobró).
  const faltaLista = totalLista - totalPrecio;
  const enLista = Math.abs(faltaLista) < TOLERANCIA_LISTA_USD;
  const avanceCobro =
    totalLista > 0 ? Math.min(100, Math.max(0, (totalPrecio / totalLista) * 100)) : enLista ? 100 : 0;
  // Lo cobrado (menos el vuelto) por moneda, como entró a cada caja.
  const movimientosCobro = [
    ...pagosEfectivos.map((p) => ({ ars: p.caja === "ars", usd: p.montoUsd })),
    { ars: false, usd: senaTurnoUsd },
    ...(vueltoEfectivo
      ? [{ ars: vueltoEfectivo.caja === "ars", usd: -vueltoEfectivo.montoUsd }]
      : []),
  ];
  const cobradoEn = (ars: boolean) =>
    movimientosCobro.filter((m) => m.ars === ars).reduce((a, m) => a + m.usd, 0);
  const cobradoUsd = cobradoEn(false);
  const cobradoArs = Math.round(cobradoEn(true) * dolarVenta);
  const cobradoTexto =
    [cobradoUsd ? fmtUsd(cobradoUsd) : "", cobradoArs ? fmtArs(cobradoArs) : ""]
      .filter(Boolean)
      .join(" + ") || fmtUsd(0);
  const hayCobro = senaTurnoUsd > 0 || pagosEfectivos.some((p) => p.montoUsd > 0);
  const recargoCobro = recargoDePagos(pagosEfectivos);
  // El recargo de los medios suma a la ganancia. Sin nada cobrado todavía, es
  // la que quedaría vendiendo a precio de lista.
  const rentabilidad = margenVenta(
    hayCobro || ventaRegalo ? conRecargoEnItems(cobro.items, pagosDeItems) : itemsConCosto,
  );
  const margenPct = rentabilidad.margenPct ?? 0;
  const clienteNombre = cliente?.nombre ?? "";

  const motivo = errorClienteNuevo(cliente) ?? motivoNoConfirmable({
    clienteNombre,
    vendedorNombre: vendedores.find((v) => v.id === vendedorSel)?.nombre ?? "",
    // El precio sale de lo cobrado: acá no hay un precio que validar.
    items: items.map((i) => ({ detalle: i.detalle, precioUsd: 1, regalo: i.regalo })),
    pagos: [
      ...pagosEfectivos.map((p) => ({
        montoUsd: p.montoUsd,
        medio: p.medio,
        canjeEquipo: p.canje?.modelo,
        sena: p.sena,
      })),
      ...(senaTurnoUsd > 0 ? [{ montoUsd: senaTurnoUsd, medio: "pesos" as const }] : []),
    ],
    vuelto: vueltoEfectivo ?? undefined,
    // El total es lo que se cobró: nunca falta ni sobra.
    totalPrecio: cobradoNeto(pagosConSenaTurno, vueltoEfectivo?.montoUsd ?? 0),
    permitirSobrante: !ventaRegalo,
  }) ?? (ventaRegalo ? null : errorCobro(items, cobro.valores, modo));
  const valid = motivo === null;
  // Dos pasos (21/12): «Datos de la venta» (cliente, datos, ítems) y «Cobro»
  // (los pagos, que dan el valor de venta de cada producto). Lo que falta en
  // el paso 1 se valida con la misma regla, como si fuera un regalo (corta
  // antes de precios y pagos).
  const [paso, setPaso] = useState<"datos" | "cobro">("datos");
  const motivoDatos =
    errorClienteNuevo(cliente) ??
    motivoNoConfirmable({
      clienteNombre,
      vendedorNombre: vendedores.find((v) => v.id === vendedorSel)?.nombre ?? "",
      items: items.map((i) => ({ detalle: i.detalle, precioUsd: 1, regalo: i.regalo })),
      pagos: [],
      totalPrecio: 0,
      regalo: true,
    });
  /** Pasa al cobro con al menos una fila de pago por ítem cobrable (y saca las
   * de ítems que ya no están o pasaron a regalo). */
  function irACobro() {
    // Con un solo producto las dos formas son la misma.
    const separado = modo === "junto" && cobrables.length < 2;
    const base = separado ? pagosParaModo("separado") : pagos;
    const quedan = base.filter((x) => !x.itemK || cobrables.some((i) => i._k === x.itemK));
    setPagos([
      ...quedan,
      ...cobrables.filter((i) => !quedan.some((x) => x.itemK === i._k)).map((i) => pagoVacio(i._k)),
    ]);
    if (separado) setModo("separado");
    setPaso("cobro");
  }

  const firmaPagos = (ps: DraftPago[], m: ModoCobro) =>
    JSON.stringify(
      ps
        .filter((p) => (m === "junto" ? p.junto : p.itemK))
        .map((p) => [p.itemK, p.medio, p.cajaId, p.montoUsd]),
    );
  /** Pagos al pasar a `destino`: lo ya cargado se conserva. A «junto», los de
   * la misma caja se suman; a «separado», cada uno se parte según la lista. */
  function pagosParaModo(destino: ModoCobro): DraftPago[] {
    if (firmaModo === firmaPagos(pagos, modo)) return pagos;
    const resto = pagos.filter((p) => !p.itemK && !p.junto);
    if (destino === "junto") {
      const juntos: DraftPago[] = [];
      for (const p of pagos) {
        if (!p.itemK || p.montoUsd <= 0) continue;
        const igual = juntos.find((x) => x.medio === p.medio && x.cajaId === p.cajaId);
        if (igual) igual.montoUsd += p.montoUsd;
        else juntos.push({ ...p, _k: rid(), itemK: undefined, junto: true });
      }
      if (juntos.length === 0) juntos.push({ ...pagoVacio(), junto: true });
      return [...resto, ...pagos.filter((p) => p.itemK), ...juntos];
    }
    const partes = partesSegunLista(cobrables);
    const separados = pagos
      .filter((p) => p.junto && p.montoUsd > 0)
      .flatMap((p) => {
        // En la moneda de la caja, para no perder un peso ni un centavo.
        const escala = p.caja === "ars" ? dolarVenta : 100;
        const montos = redondearSuma(partes.map((x) => x * p.montoUsd * escala));
        return cobrables.map((i, k) => ({
          ...p,
          _k: rid(),
          junto: undefined,
          itemK: i._k,
          montoUsd: montos[k] / escala,
        }));
      });
    return [
      ...resto,
      ...cobrables.flatMap((i) => {
        const suyos = separados.filter((p) => p.itemK === i._k);
        return suyos.length > 0 ? suyos : [pagoVacio(i._k)];
      }),
      ...pagos.filter((p) => p.junto),
    ];
  }
  function cambiarModo(destino: ModoCobro) {
    if (destino === modo) return;
    const nuevos = pagosParaModo(destino);
    setPagos(nuevos);
    setFirmaModo(firmaPagos(nuevos, destino));
    setModo(destino);
  }
  /** Otra fila de pago, en una caja que todavía no se usó ahí. */
  function agregarPago(itemK?: string) {
    setPagos((ps) => {
      const usadas = ps.filter((p) => (itemK ? p.itemK === itemK : p.junto)).map((p) => p.cajaId);
      const libre = cajasActivas.find((c) => c.medioPago !== "canje" && !usadas.includes(c.id));
      return [
        ...ps,
        { ...pagoVacio(itemK), ...(libre ? destinoPago(libre.id) : {}), junto: itemK ? undefined : true },
      ];
    });
  }
  /** Productos que quedan con un valor distinto a la lista: se avisa antes de
   * confirmar. */
  const distintosALista = items.flatMap((i, k) =>
    !i.regalo && Math.abs(cobro.valores[k] - listaDe(i)) >= TOLERANCIA_LISTA_USD
      ? [{ _k: i._k, detalle: i.detalle, valor: cobro.valores[k], lista: listaDe(i) }]
      : [],
  );

  /** Mayorista efectivo de un equipo del stock (el propio o el de su
   * variante); `null` en el resto o si no hay uno cargado. */
  function mayoristaDe(c: CatItem): number | null {
    const unidad =
      c.origen === "celular"
        ? celulares.find((x) => x.id === c.refId)
        : c.origen === "notebook"
          ? notebooks.find((x) => x.id === c.refId)
          : undefined;
    if (!unidad) return null;
    return precioMayoristaDe(unidad, variantes.find((v) => v.id === unidad.varianteId));
  }

  function addCatalogo(c: CatItem) {
    const draft = draftDeCatalogo(c, mayoristaDe(c), modalidad);
    setItems((p) => [...p, draft]);
    setPagos((p) => [...p, pagoVacio(draft._k)]);
  }

  function elegirCliente(c: ClienteSeleccion | null) {
    setCliente(c);
    // Un cliente mayorista arranca con precio mayorista (y al revés).
    const m = modalidadDeCliente(c, clientesOpciones);
    if (m && m !== modalidad && !modalidadManual) cambiarModalidad(m);
  }

  /** Cambiar la modalidad re-precia los equipos que nadie tocó a mano
   * (mayorista ↔ lista). */
  function cambiarModalidad(m: ModalidadVenta) {
    setModalidad(m);
    setItems((p) =>
      p.map((i) =>
        i.regalo || i.precioManual || i.precioListaCat === undefined
          ? i
          : {
              ...i,
              precioUsd: precioSegunModalidad(i.precioListaCat, i.precioMayoristaCat ?? null, m),
            },
      ),
    );
  }
  /** Ítem de regalo, elegido del stock: no se cobra (precio 0) pero
   * conserva su costo, que baja la ganancia de la venta. */
  function addRegalo(c: CatItem) {
    if (c.repuestoId) {
      // Regalo de un repuesto: va como ítem de regalo con el repuesto
      // vinculado (mismo circuito que los «repuestos usados»: descuenta su
      // stock, se devuelve al borrar la venta y su costo entra en la ganancia).
      setItems((p) => [
        ...p,
        {
          _k: rid(),
          origen: "otro",
          detalle: c.nombre,
          cantidad: 1,
          costoUsd: undefined,
          precioUsd: 0,
          regalo: true,
          repuestos: [{ repuestoId: c.repuestoId!, nombre: c.nombre, cantidad: 1 }],
        },
      ]);
      return;
    }
    setItems((p) => [
      ...p,
      {
        _k: rid(),
        origen: c.origen,
        celularId: c.origen === "celular" ? c.refId : undefined,
        notebookId: c.origen === "notebook" ? c.refId : undefined,
        otroId: c.origen === "otro" ? c.refId : undefined,
        otroSerial: c.otroSerial,
        detalle: c.nombre,
        cantidad: 1,
        costoUsd: c.costoUsd,
        precioUsd: 0,
        regalo: true,
      },
    ]);
  }
  const rmItem = (k: string) => {
    setItems((p) => p.filter((i) => i._k !== k));
    setPagos((p) =>
      p.filter((x) => x.itemK !== k).map((x) => (x.paraK === k ? { ...x, paraK: undefined } : x)),
    );
    setVuelto((v) => (v?.paraK === k ? { ...v, paraK: undefined } : v));
  };
  const updPago = (k: string, patch: Partial<DraftPago>) =>
    setPagos((p) => p.map((x) => (x._k === k ? { ...x, ...patch } : x)));
  const rmPago = (k: string) => setPagos((p) => p.filter((x) => x._k !== k));
  /** Canje (equipo recibido como parte de pago): fila general de la venta. */
  const addCanje = () => {
    const k = rid();
    setPagos((p) => [...p, { _k: k, ...medioAPago("canje"), montoUsd: 0 } as DraftPago]);
    setCanjeModalKey(k);
  };

  // ── Seña y vuelto (reportes de Mundo Phone, igual que sistema-update) ──
  // El medio dice cómo pagó / cómo se le devolvió; la caja puede ser
  // **cualquiera** de las activas (ej. una caja «SEÑA» para todas las señas).
  const cajasSenaVuelto = cajasActivas.filter((c) => c.medioPago !== "canje");
  const mediosCaja: MedioPago[] = cajasSenaVuelto.length > 0 ? MEDIOS_CAJA : [];
  /** Caja por defecto al elegir un medio: la que ya estaba, si no una de
   * ese medio, si no la primera. */
  const cajaPara = (medio: MedioPago, actual?: string) =>
    cajasSenaVuelto.find((c) => c.id === actual) ??
    cajasSenaVuelto.find((c) => c.medioPago === medio) ??
    cajasSenaVuelto[0];
  const pagoSena = pagos.find((p) => p.sena);
  const pagosCanje = pagos.filter((p) => p.medio === "canje");
  // Fila «Seña» (siempre visible): «Sin seña» la saca; elegir un medio la
  // agrega o le cambia el medio.
  const elegirMedioSena = (medio: MedioPago | "") =>
    setPagos((p) => {
      if (!medio) return p.filter((x) => !x.sena);
      const actual = p.find((x) => x.sena);
      const caja = cajaPara(medio, actual?.cajaId);
      if (!caja) return p;
      const datos = {
        medio,
        cajaId: caja.id,
        caja: caja.moneda,
        recargoPct: caja.recargoPct || undefined,
        canje: undefined,
      };
      if (actual) return p.map((x) => (x.sena ? { ...x, ...datos } : x));
      return [...p, { _k: rid(), ...datos, montoUsd: 0, sena: true } as DraftPago];
    });
  const vueltoDeMedio = (
    medio: MedioPago,
    montoUsd: number,
    cajaActual?: string,
  ): DraftVuelto | null => {
    const caja = cajaPara(medio, cajaActual);
    return caja ? { medio, cajaId: caja.id, caja: caja.moneda, montoUsd } : null;
  };
  // Fila «Vuelto» (siempre visible): arranca con lo que sobra, si sobra algo.
  const elegirMedioVuelto = (medio: MedioPago | "") =>
    setVuelto((v) =>
      medio
        ? {
            ...vueltoDeMedio(
              medio,
              v?.montoUsd ?? (totalPrecio - totalLista >= TOLERANCIA_LISTA_USD ? totalPrecio - totalLista : 0),
              v?.cajaId,
            )!,
            paraK: v?.paraK,
          }
        : null,
    );

  function submit() {
    if (!cliente || cliente.tipo === "libre") return;
    setErrorCrear(null);
    startTransition(async () => {
      const vendedorNombre = vendedores.find((v) => v.id === vendedorSel)?.nombre ?? "";
      try {
        const venta = await crearVenta({
          cliente,
          vendedorId: vendedorSel,
          vendedorNombre,
          tienda,
          procedencia,
          modalidad,
          items: items.map(({ _k, origen, precioListaCat, precioMayoristaCat, precioManual, reservado, estadoEquipo, precioStockArs, precioArs, ...i }) => ({
            ...i,
            // `precioUsd` va con el precio de lista: el valor de venta lo
            // calcula el server con lo cobrado.
            costoUsd: costoUnitarioItem(i, costoRepuesto),
            categoria: origen,
          })),
          cobro: modo,
          ajusteUsd: cobro.ajusteUsd,
          totalUsd: totalPrecio,
          // Cada pago de un ítem lleva su índice (`Pago.item`).
          pagos: pagosDeItems.map(({ _k, itemK, junto, paraK, ...p }) => p),
          vuelto: vueltoEfectivo
            ? {
                cajaId: vueltoEfectivo.cajaId,
                montoUsd: vueltoEfectivo.montoUsd,
                medio: vueltoEfectivo.medio,
                item: itemVuelto,
              }
            : undefined,
          observaciones: observaciones.trim() || undefined,
          turnoId: precarga.turno?.id,
          margenPct: Math.round(margenPct * 10) / 10,
          tipo: items.some((i) => i.origen === "celular" || i.origen === "notebook")
            ? "venta"
            : "reparacion",
          dolarVenta,
        });
        onCreate({ ...venta, vendedor: vendedorNombre || venta.vendedor });
      } catch {
        setErrorCrear("No se pudo crear la venta. Probá de nuevo.");
      }
    });
  }

  /** Piezas de un pago (medio · caja · quitar · monto en la moneda de la
   * caja), para la tabla de cobro: ítems, seña y canje. */
  function partesPago(p: DraftPago, etiqueta: string) {
    const recargoPct = p.recargoPct ?? 0;
    const esCanje = p.medio === "canje";
    const esArs = p.caja === "ars";
    // La seña puede ir a cualquier caja; un pago, a las de su medio.
    const cajasMedio = p.sena
      ? cajasSenaVuelto
      : p.medio !== "cuenta_corriente" && !esCanje
        ? cajasDeMedio(p.medio)
        : [];
    return {
      medio: esCanje ? (
        <span className="flex h-[42px] items-center justify-center text-[13px] text-neutral-700">
          {medioPagoCfg.canje.emoji} {medioPagoCfg.canje.label}
        </span>
      ) : (
        <Select
          value={p.medio}
          onChange={(e) => {
            const medio = e.target.value as MedioPagoVenta;
            if (p.sena) return elegirMedioSena(medio as MedioPago);
            updPago(p._k, { ...medioAPago(medio), canje: undefined });
          }}
          className={SELECT_COBRO}
          aria-label={`Medio · ${etiqueta}`}
        >
          {!modoDemo && !p.sena && (
            <option value="cuenta_corriente">
              {medioPagoCfg.cuenta_corriente.emoji} Cuenta corriente
            </option>
          )}
          {(p.sena ? mediosCaja : mediosDisponibles.filter((m) => m !== "canje")).map((m) => (
            <option key={m} value={m}>
              {medioPagoCfg[m].emoji} {medioPagoCfg[m].label}
            </option>
          ))}
          {!modoDemo &&
            !p.sena &&
            mediosSinCaja.map((m) => (
              <option key={m} value={m} disabled>
                {medioPagoCfg[m].emoji} {medioPagoCfg[m].label} (sin caja)
              </option>
            ))}
        </Select>
      ),
      caja: cajasMedio.length > 0 ? (
        <Select
          value={p.cajaId}
          onChange={(e) => {
            const caja = cajasMedio.find((c) => c.id === e.target.value);
            if (caja)
              updPago(p._k, {
                cajaId: caja.id,
                caja: caja.moneda,
                recargoPct: caja.recargoPct || undefined,
              });
          }}
          className={SELECT_COBRO}
          aria-label={`Caja · ${etiqueta}`}
        >
          {cajasMedio.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre} · {c.moneda === "ars" ? "$" : "U$"}
            </option>
          ))}
        </Select>
      ) : (
        <span className="flex h-[42px] items-center justify-center text-[13px] text-neutral-500">
          {esCanje ? (
            <Button type="button" variant="link" size="sm" onClick={() => setCanjeModalKey(p._k)}>
              {p.canje ? "Editar equipo" : "Completar equipo"}
            </Button>
          ) : (
            "Sin caja"
          )}
        </span>
      ),
      quitar: () => (p.sena ? elegirMedioSena("") : rmPago(p._k)),
      monto: (
        <>
          <Input
            type="text"
            inputMode="numeric"
            className="!text-center tabular-nums"
            placeholder={esArs ? "$ 0" : "U$ 0"}
            aria-label={
              esCanje
                ? "Precio del equipo en canje"
                : `${esArs ? "Monto en pesos" : "Monto en dólares"} · ${etiqueta}`
            }
            value={montoCasilla(p.montoUsd, esArs)}
            // Canje: el monto es el precio de compra del equipo, se carga en su modal.
            readOnly={esCanje}
            onClick={esCanje ? () => setCanjeModalKey(p._k) : undefined}
            title={esCanje ? "Se edita en el equipo del canje" : undefined}
            onChange={(e) => {
              if (esCanje) return;
              updPago(p._k, { montoUsd: usdDeCasilla(e.target.value, esArs) });
            }}
          />
          <span className={SUB_COBRO}>
            {otraMoneda(p.montoUsd, esArs)}
            {recargoPct > 0 && p.montoUsd > 0 && (
              <span className="block whitespace-nowrap">
                +{recargoPct}% → {fmtUsd(montoConRecargo(p.montoUsd, recargoPct))}
              </span>
            )}
          </span>
        </>
      ),
    };
  }

  /** Monto (U$ internos) escrito en la moneda de la caja, y al revés. */
  const montoCasilla = (usd: number, ars: boolean) =>
    !usd ? "" : ars ? `$ ${fmtNum(Math.round(usd * dolarVenta))}` : `U$ ${fmtNum(Math.round(usd))}`;
  const usdDeCasilla = (texto: string, ars: boolean) => {
    const n = Number(texto.replace(/\D/g, "")) || 0;
    return ars ? n / dolarVenta : n;
  };
  /** «≈ …» en la moneda contraria a la de la casilla. */
  const otraMoneda = (usd: number, ars: boolean) =>
    usd > 0 ? `≈ ${ars ? fmtUsd(usd) : fmtArs(Math.round(usd * dolarVenta))}` : "";

  /** Celdas medio · caja · cobrado · quitar de una fila de cobro. */
  function celdasPago(x: {
    medio: React.ReactNode;
    caja: React.ReactNode;
    monto: React.ReactNode;
    /** Nombre accesible del tachito; sin él, la fila no se puede quitar. */
    quitarLabel?: string;
    quitar?: () => void;
  }) {
    const conQuitar = !!x.quitar && !!x.quitarLabel;
    return (
      <>
        <td className={cn(TD_COBRO, "order-3", conQuitar ? "col-span-2" : "col-span-3")}>{x.medio}</td>
        <td className={TD_COBRO + " order-5"}>{x.caja}</td>
        <td className={TD_COBRO + " order-5 col-span-2"}>{x.monto}</td>
        <td className={cn(TD_COBRO, "order-4 lg:!px-0", !conQuitar && "hidden")}>
          {conQuitar && (
            <IconButton
              aria-label={x.quitarLabel!}
              icon={Trash2}
              variant="danger-ghost"
              size="md"
              onClick={x.quitar}
            />
          )}
        </td>
      </>
    );
  }

  /** Bloque de filas de pago (de un producto o de toda la venta) con su
   * «Agregar pago». `cabecera` y `valor` ocupan todas las filas. */
  function filasPago(x: {
    key: string;
    pagos: DraftPago[];
    etiqueta: string;
    impar: boolean;
    cabecera: React.ReactNode;
    valor?: React.ReactNode;
    agregar: () => void;
  }) {
    const filas = x.pagos.length + 1;
    const fondo = fondoCobro(x.impar);
    return [
      ...x.pagos.map((p, n) => {
        const etiqueta = x.pagos.length > 1 ? `${x.etiqueta} · pago ${n + 1}` : x.etiqueta;
        const { quitar, ...partes } = partesPago(p, etiqueta);
        return (
          <tr key={p._k} className={cn(FILA_COBRO, n === 0 && "border-t border-neutral-200 first:border-t-0")} style={fondo}>
            {n === 0 && (
              <td
                rowSpan={filas}
                className={cn(TD_ITEM, x.valor === undefined && "col-span-3")}
                style={AL_PRINCIPIO}
              >
                {x.cabecera}
              </td>
            )}
            {celdasPago({
              ...partes,
              quitar,
              quitarLabel: x.pagos.length > 1 ? `Quitar · ${etiqueta}` : undefined,
            })}
            {n === 0 && x.valor !== undefined && (
              <td rowSpan={filas} className={TD_COBRO + " order-2 col-span-2 !text-end lg:!text-center lg:pt-3"}>
                {x.valor}
              </td>
            )}
          </tr>
        );
      }),
      <tr key={`${x.key}-agregar`} className="block px-3.5 pb-2 lg:table-row lg:p-0" style={fondo}>
        <td colSpan={4} className="block lg:table-cell lg:px-1.5 lg:pb-2" style={AL_PRINCIPIO}>
          <Button
            type="button"
            variant="link"
            size="sm"
            icon={Plus}
            onClick={x.agregar}
            aria-label={`Agregar pago · ${x.etiqueta}`}
          >
            Agregar pago
          </Button>
        </td>
      </tr>,
    ];
  }

  /** A qué producto va una seña, un vuelto o un canje (solo cobrando por
   * separado y con más de un producto). */
  function selectPara(titulo: string, valor: string | undefined, onCambiar: (k?: string) => void) {
    if (modo === "junto" || cobrables.length < 2) return null;
    return (
      <Select
        value={valor ?? ""}
        onChange={(e) => onCambiar(e.target.value || undefined)}
        className={SELECT_COBRO + " mt-1.5"}
        aria-label={`A qué producto va · ${titulo}`}
      >
        <option value="">Repartir entre todos</option>
        {cobrables.map((i) => (
          <option key={i._k} value={i._k}>
            {i.detalle}
          </option>
        ))}
      </Select>
    );
  }

  /** Fila de una seña, un vuelto o un canje en la tabla de cobro. */
  function filaExtra(x: {
    key: string;
    icono: typeof DollarSign;
    titulo: string;
    detalle: string;
    medio: React.ReactNode;
    caja: React.ReactNode;
    monto: React.ReactNode;
    para?: React.ReactNode;
    quitar?: () => void;
  }) {
    const Icono = x.icono;
    return (
      <tr key={x.key} className={FILA_COBRO + " border-t border-neutral-200"} style={fondoCobro(false)}>
        <td className={TD_ITEM + " col-span-3 lg:!pb-2.5"} style={AL_PRINCIPIO}>
          <span className="flex items-center gap-1.5 text-[13px] font-semibold text-neutral-900">
            <Icono aria-hidden className="h-4 w-4 shrink-0 text-accent" />
            {x.titulo}
          </span>
          <span className={SUB_COBRO}>{x.detalle}</span>
          {x.para}
        </td>
        {celdasPago({ ...x, quitarLabel: `Quitar · ${x.titulo}` })}
        {modo === "separado" && <td className="hidden lg:table-cell" />}
      </tr>
    );
  }

  /** «seña y canje»: los cobros que no son de un pago del producto. */
  const nombresGenerales = [
    (pagoSena || senaTurnoUsd > 0) && "seña",
    pagosCanje.length > 0 && "canje",
    vueltoEfectivo && "vuelto",
  ]
    .filter(Boolean)
    .join(" y ");
  /** Valor de venta de un producto: lo que se cobró por él, contra la lista. */
  function valorDeItem(it: DraftItem, k: number) {
    const valor = cobro.valores[k];
    const propios = pagosEfectivos.filter((p) => p.itemK === it._k);
    const usd = propios.filter((p) => p.caja !== "ars").reduce((a, p) => a + p.montoUsd, 0);
    const ars = Math.round(
      propios.filter((p) => p.caja === "ars").reduce((a, p) => a + p.montoUsd, 0) * dolarVenta,
    );
    const otros = valor - propios.reduce((a, p) => a + p.montoUsd, 0);
    return (
      <span className="block tabular-nums">
        <span className="block font-grotesk text-xl font-semibold leading-tight text-neutral-900">
          {fmtUsd(valor)}
        </span>
        {valor > 0 ? (
          <>
            {(usd > 0 || ars > 0) && (
              <span className="block text-[11px] leading-4 text-neutral-500">
                {[usd ? fmtUsd(usd) : "", ars ? fmtArs(ars) : ""].filter(Boolean).join(" + ")}
              </span>
            )}
            {Math.abs(otros) >= TOLERANCIA_LISTA_USD && (
              <span className="block text-[11px] leading-4 text-neutral-500">
                {otros > 0 ? "+" : "−"} {fmtUsd(Math.abs(otros))} de {nombresGenerales}
              </span>
            )}
            <span className="block text-xs font-semibold text-accent">
              {textoVsLista(valor, listaDe(it))}
            </span>
          </>
        ) : (
          <span className="block text-[11px] leading-4 text-neutral-500">Sin cobrar</span>
        )}
      </span>
    );
  }

  /** Precio del stock de un ítem (referencia, no se edita). */
  function precioStockTexto(it: DraftItem): string {
    if (it.precioStockArs !== undefined) {
      return `${fmtArs(it.precioStockArs)}${it.precioListaCat !== undefined ? ` (≈ ${fmtUsd(it.precioListaCat)})` : ""}`;
    }
    if (it.precioListaCat === undefined) return "—";
    return (
      fmtUsd(it.precioListaCat) +
      (it.precioMayoristaCat != null ? ` · mayorista ${fmtUsd(it.precioMayoristaCat)}` : "")
    );
  }

  function confirmarClick() {
    // Algún producto quedó con un valor distinto a la lista: primero se avisa.
    if (!ventaRegalo && distintosALista.length > 0) setConfirmMonto(true);
    else submit();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="4xl"
      title="Nueva venta"
      formulario
      compacto
      description="El número se asigna al confirmar"
      footer={
        paso === "datos" ? (
          <>
            {motivoDatos && (
              <p aria-live="polite" className="mr-auto text-sm text-neutral-500">
                {motivoDatos}
              </p>
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button disabled={!!motivoDatos} onClick={irACobro} variant="primary" fullOnMobile>
              Siguiente: cobro
            </Button>
          </>
        ) : (
        <>
          {errorCrear ? (
            <p aria-live="polite" className="mr-auto text-sm text-red-600">
              {errorCrear}
            </p>
          ) : !valid ? (
            <p aria-live="polite" className="mr-auto text-sm text-neutral-500">
              {motivo}
            </p>
          ) : null}
          <Button onClick={() => setPaso("datos")} variant="outline" fullOnMobile disabled={pending}>
            Volver
          </Button>
          <Button loading={pending}
            disabled={!valid || pending}
            onClick={confirmarClick}
            variant="primary" fullOnMobile
          >
            {pending ? "Confirmando…" : `Confirmar venta · ${fmtUsd(totalPrecio)}`}
          </Button>
        </>
        )
      }
    >
      {/* Pasos (al centro) y cotización de la venta (a la derecha). */}
      <div className="mb-4 grid items-center gap-x-4 gap-y-2.5 lg:grid-cols-[1fr_auto_1fr]">
        <div className="flex items-center justify-center gap-1.5 lg:col-start-2">
          <Button
            type="button"
            size="sm"
            variant={paso === "datos" ? "primary" : "ghost"}
            icon={paso === "cobro" ? Check : undefined}
            aria-current={paso === "datos" ? "step" : undefined}
            onClick={() => setPaso("datos")}
          >
            {paso === "datos" ? "1 · Datos de la venta" : "Datos de la venta"}
          </Button>
          <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-accent" />
          <Button
            type="button"
            size="sm"
            variant={paso === "cobro" ? "primary" : "ghost"}
            aria-current={paso === "cobro" ? "step" : undefined}
            disabled={!!motivoDatos}
            onClick={irACobro}
          >
            2 · Cobro
          </Button>
        </div>
        {paso === "cobro" && !ventaRegalo && (
          <div className="flex items-center justify-center gap-2 text-[13px] text-neutral-700 lg:justify-end">
            <label htmlFor="cotizacion-venta" className="font-medium">
              Dólar
            </label>
            <Input
              id="cotizacion-venta"
              type="text"
              inputMode="numeric"
              className="!h-9 !w-28 !text-center tabular-nums"
              value={`$ ${fmtNum(Math.round(dolarVenta))}`}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, "")) || 0;
                if (n > 0) {
                  setCotizacionManual(true);
                  cambiarCotizacion(n);
                }
              }}
            />
            {cotizacionManual && Math.round(dolarVenta) !== Math.round(dolarVentaApi) ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => {
                  setCotizacionManual(false);
                  cambiarCotizacion(dolarVentaApi);
                }}
              >
                Usar {fmtArs(dolarVentaApi)}
              </Button>
            ) : (
              <span className="text-xs text-neutral-500">blue de hoy</span>
            )}
          </div>
        )}
      </div>

      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5 lg:space-y-0">
        {paso === "datos" && (
        <>
        <Card className="p-4">
          <Eyebrow>Cliente</Eyebrow>
          <ClientePicker clientes={clientesOpciones} value={cliente} onChange={elegirCliente} />
        </Card>

        <Card className="p-4">
          <Eyebrow>Datos de la venta</Eyebrow>
          {/* Casillas centradas (el modo formulario las deja al principio). */}
          <GrillaCampos className="sm:grid-cols-2 [&_input]:!text-center [&_select]:!text-center [&_select]:![text-align-last:center]">
            <Field label="Vendedor">
              <Select value={vendedorSel} onChange={(e) => setVendedorSel(e.target.value)}>
                {!vendedorSel && (
                  <option value="" disabled>
                    Elegí un vendedor
                  </option>
                )}
                {vendedores.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tienda / página">
              <Select value={tiendaSel} onChange={(e) => setTiendaSel(e.target.value)}>
                <option value="">{negocio.nombre || "Tienda principal"}</option>
                {tiendas.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Procedencia">
              <Select
                value={procedencia}
                onChange={(e) => setProcedencia(e.target.value)}
              >
                {PROCEDENCIAS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </Select>
            </Field>
            <Field label="Modalidad">
              <Select
                value={modalidad}
                onChange={(e) => {
                  setModalidadManual(true);
                  cambiarModalidad(e.target.value as ModalidadVenta);
                }}
              >
                {MODALIDADES.map((m) => (
                  <option key={m} value={m}>
                    {MODALIDAD_LABEL[m]}
                  </option>
                    ))}
                  </Select>
                </Field>
              </GrillaCampos>
            </Card>

        {/* Ítems a todo el ancho: cada uno con su precio y sus pagos. */}
        <Card className="p-4 lg:col-span-2">
          <Eyebrow>Ítems</Eyebrow>

          <ItemBuscador
            celulares={celulares}
            notebooks={notebooks}
            otros={otros}
            servicios={servicios}
            yaAgregados={clavesStock}
            onAdd={addCatalogo}
            dolar={dolarVenta}
          />

          {items.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-neutral-200 px-3 py-4 text-[13px] text-neutral-500">
              Buscá arriba cualquier equipo, producto o servicio por su nombre.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              <ul className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
                {items.map((it) => (
                  <li key={it._k} className="flex items-center gap-2 px-3 py-2 text-sm">
                    <span className="shrink-0 tabular-nums text-neutral-500">{it.cantidad}x</span>
                    <span className="min-w-0 flex-1 break-words text-start uppercase text-neutral-900 sm:truncate">
                      {it.detalle}
                    </span>
                    {it.estadoEquipo && (
                      <span className="shrink-0 text-[11px] font-medium text-neutral-700">
                        {it.estadoEquipo}
                      </span>
                    )}
                    {it.reservado && <ChipReservado />}
                    {it.regalo ? (
                      <ChipRegalo />
                    ) : (
                      <span
                        className="shrink-0 text-[13px] tabular-nums text-neutral-500"
                        title="Precio del stock (el precio final se elige en el cobro)"
                      >
                        {precioStockTexto(it)}
                      </span>
                    )}
                    <IconButton
                      aria-label={`Quitar ${it.detalle}`}
                      icon={Trash2}
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => rmItem(it._k)}
                    />
                  </li>
                ))}
              </ul>

              <ItemBuscador
                celulares={[]}
                notebooks={[]}
                otros={otros}
                servicios={[]}
                yaAgregados={clavesStock}
                repuestos={repuestos}
                onAdd={addRegalo}
                dolar={dolarVenta}
                placeholder="🎁 Agregar regalo: repuesto u otro producto del stock"
                listId="regalo-buscador-lista"
              />

            </div>
          )}
        </Card>

        </>
        )}

        {/* Paso 2 · Cobro: los pagos (varios por producto, o de toda la venta
            junta) y el valor de venta que le queda a cada uno. */}
        {paso === "cobro" && (
        <div className="space-y-3 lg:col-span-2">
          {!ventaRegalo && cobrables.length > 1 && (
            <div className="flex items-center justify-center gap-2 sm:justify-end">
              <span className="text-xs text-neutral-500">Cobrar</span>
              <div
                role="group"
                aria-label="Cómo se cobra"
                className="inline-flex rounded-full bg-neutral-900/[0.06] p-0.5"
              >
                {MODOS_COBRO.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={modo === m.value}
                    onClick={() => cambiarModo(m.value)}
                    className={cn(
                      "h-7 rounded-full px-3 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40",
                      modo === m.value
                        ? "bg-white font-semibold text-neutral-900 shadow-sm"
                        : "font-medium text-neutral-600 hover:text-neutral-900",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white/70">
            <table className="block w-full text-sm lg:table lg:table-fixed">
              <colgroup className="hidden lg:table-column-group">
                <col />
                <col className="w-[11.5rem] xl:w-[13rem]" />
                <col className="w-[9.5rem] xl:w-[11rem]" />
                <col className="w-[8.5rem] xl:w-[10rem]" />
                <col className="w-11" />
                {modo === "separado" && <col className="w-[10.5rem] xl:w-[12rem]" />}
              </colgroup>
              <thead className="hidden lg:table-header-group">
                <tr className="text-xs">
                  <th className="px-3 py-2.5">{modo === "junto" ? "Pagos de la venta" : "Ítem"}</th>
                  <th className="px-2 py-2.5">Medio</th>
                  <th className="px-2 py-2.5">Caja</th>
                  <th className="px-2 py-2.5">Cobrado</th>
                  <th />
                  {modo === "separado" && <th className="px-2 py-2.5">Valor de venta</th>}
                </tr>
              </thead>
              <tbody className="block lg:table-row-group">
                {modo === "junto" && !ventaRegalo
                  ? filasPago({
                      key: "junto",
                      pagos: pagos.filter((p) => p.junto),
                      etiqueta: "Toda la venta",
                      impar: false,
                      cabecera: (
                        <>
                          <span className="block text-[13px] font-medium text-neutral-900">
                            Lo que pagó el cliente
                          </span>
                          <span className={SUB_COBRO}>Por los {cobrables.length} productos juntos</span>
                        </>
                      ),
                      agregar: () => agregarPago(),
                    })
                  : items.map((it, k) => {
                      const nombre = (
                        <span
                          className="block text-[13px] font-medium uppercase leading-snug text-neutral-900 [overflow-wrap:anywhere]"
                          title={it.detalle}
                        >
                          {it.cantidad > 1 ? `${it.cantidad}x ` : ""}
                          {it.detalle}
                        </span>
                      );
                      if (it.regalo) {
                        return (
                          <tr
                            key={it._k}
                            className={FILA_COBRO + " border-t border-neutral-200 first:border-t-0"}
                            style={fondoCobro(k % 2 === 1)}
                          >
                            <td className={TD_ITEM + " col-span-3"} style={AL_PRINCIPIO}>{nombre}</td>
                            <td colSpan={5} className={TD_COBRO + " order-2 col-span-3 pb-2 lg:!pb-3 lg:!pt-3"}>
                              <ChipRegalo /> <span className="text-xs text-neutral-500">no se cobra</span>
                            </td>
                          </tr>
                        );
                      }
                      return filasPago({
                        key: it._k,
                        pagos: pagos.filter((p) => p.itemK === it._k),
                        etiqueta: it.detalle,
                        impar: k % 2 === 1,
                        cabecera: (
                          <>
                            {nombre}
                            <span className={SUB_COBRO}>Lista {precioStockTexto(it)}</span>
                          </>
                        ),
                        valor: valorDeItem(it, k),
                        agregar: () => agregarPago(it._k),
                      });
                    })}
                {senaTurnoUsd > 0 &&
                  filaExtra({
                    key: "sena-turno",
                    icono: DollarSign,
                    titulo: "Seña del turno",
                    detalle: "Ya está en caja",
                    medio: <span className="flex h-[42px] items-center justify-center text-neutral-500">—</span>,
                    caja: <span className="flex h-[42px] items-center justify-center text-neutral-500">—</span>,
                    monto: (
                      <span className="flex h-[42px] items-center justify-center font-semibold tabular-nums">
                        {fmtUsd(senaTurnoUsd)}
                      </span>
                    ),
                  })}
                {pagoSena &&
                  !ventaRegalo &&
                  filaExtra({
                    key: pagoSena._k,
                    icono: DollarSign,
                    titulo: "Seña",
                    detalle: "Lo que dejó el cliente",
                    para: selectPara("Seña", pagoSena.paraK, (paraK) => updPago(pagoSena._k, { paraK })),
                    ...partesPago(pagoSena, "Seña"),
                  })}
                {vueltoEfectivo &&
                  filaExtra({
                    key: "vuelto",
                    icono: Undo2,
                    titulo: "Vuelto",
                    detalle: "Lo que le devolvés",
                    para: selectPara("Vuelto", vueltoEfectivo.paraK, (paraK) =>
                      setVuelto({ ...vueltoEfectivo, paraK }),
                    ),
                    quitar: () => elegirMedioVuelto(""),
                    medio: (
                      <Select
                        value={vueltoEfectivo.medio}
                        onChange={(e) => elegirMedioVuelto(e.target.value as MedioPago)}
                        className={SELECT_COBRO}
                        aria-label="Medio del vuelto"
                      >
                        {mediosCaja.map((m) => (
                          <option key={m} value={m}>
                            {medioPagoCfg[m].emoji} {medioPagoCfg[m].label}
                          </option>
                        ))}
                      </Select>
                    ),
                    caja: (
                      <Select
                        value={vueltoEfectivo.cajaId}
                        onChange={(e) => {
                          const caja = cajasSenaVuelto.find((c) => c.id === e.target.value);
                          if (caja) setVuelto({ ...vueltoEfectivo, cajaId: caja.id, caja: caja.moneda });
                        }}
                        className={SELECT_COBRO}
                        aria-label="Caja de la que sale el vuelto"
                      >
                        {cajasSenaVuelto.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nombre} · {c.moneda === "ars" ? "$" : "U$"}
                          </option>
                        ))}
                      </Select>
                    ),
                    monto: (
                      <>
                        <Input
                          type="text"
                          inputMode="numeric"
                          className="!text-center tabular-nums"
                          placeholder={vueltoEfectivo.caja === "ars" ? "$ 0" : "U$ 0"}
                          aria-label={vueltoEfectivo.caja === "ars" ? "Vuelto en pesos" : "Vuelto en dólares"}
                          value={montoCasilla(vueltoEfectivo.montoUsd, vueltoEfectivo.caja === "ars")}
                          onChange={(e) =>
                            setVuelto({
                              ...vueltoEfectivo,
                              montoUsd: usdDeCasilla(e.target.value, vueltoEfectivo.caja === "ars"),
                            })
                          }
                        />
                        <span className={SUB_COBRO}>
                          {otraMoneda(vueltoEfectivo.montoUsd, vueltoEfectivo.caja === "ars")}
                        </span>
                      </>
                    ),
                  })}
                {!ventaRegalo &&
                  pagosCanje.map((p, i) => {
                    const titulo = pagosCanje.length > 1 ? `Canje ${i + 1}` : "Canje";
                    return filaExtra({
                      key: p._k,
                      icono: Smartphone,
                      titulo,
                      detalle: p.canje ? resumenCanje(p.canje) : "Falta completar el equipo",
                      para: selectPara(titulo, p.paraK, (paraK) => updPago(p._k, { paraK })),
                      ...partesPago(p, titulo),
                    });
                  })}
              </tbody>
            </table>
            {!modoDemo && !ventaRegalo && (
              <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-200 px-3.5 py-2.5">
                <span className="text-[13px] text-neutral-500">Agregar</span>
                {!pagoSena && (
                  <Button
                    type="button"
                    variant="tonal"
                    size="sm"
                    icon={DollarSign}
                    onClick={() => mediosCaja[0] && elegirMedioSena(mediosCaja[0])}
                    disabled={mediosCaja.length === 0}
                  >
                    Seña
                  </Button>
                )}
                {!vuelto && (
                  <Button
                    type="button"
                    variant="tonal"
                    size="sm"
                    icon={Undo2}
                    onClick={() => mediosCaja[0] && elegirMedioVuelto(mediosCaja[0])}
                    disabled={mediosCaja.length === 0}
                  >
                    Vuelto
                  </Button>
                )}
                <Button type="button" variant="tonal" size="sm" icon={Smartphone} onClick={addCanje}>
                  Canje
                </Button>
              </div>
            )}
          </div>

          {modo === "junto" && !ventaRegalo && (
            <div className="overflow-hidden rounded-2xl border border-neutral-200 bg-white/70">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="text-xs">
                    <th className="px-3 py-2.5">Cómo se reparte</th>
                    <th className="px-2 py-2.5">Lista</th>
                    <th className="hidden px-2 py-2.5 sm:table-cell">Parte del total</th>
                    <th className="px-2 py-2.5">Valor de venta</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, k) => (
                    <tr key={it._k} className="border-t border-neutral-100">
                      <td className="px-3.5 py-2.5 font-medium uppercase [overflow-wrap:anywhere]" style={AL_PRINCIPIO}>
                        {it.cantidad > 1 ? `${it.cantidad}x ` : ""}
                        {it.detalle}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 tabular-nums">
                        {it.regalo ? "—" : fmtUsd(listaDe(it))}
                      </td>
                      <td className="hidden px-2 py-2.5 tabular-nums sm:table-cell">
                        {it.regalo ? "—" : fmtPorc(partesLista[k] * 100)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 font-semibold tabular-nums">
                        {it.regalo ? <ChipRegalo /> : fmtUsd(cobro.valores[k])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
            {ventaRegalo ? (
              <p className="flex items-center justify-center rounded-2xl bg-accent-soft px-4 py-3 text-[13px] text-neutral-700">
                Venta de regalo: todos los ítems son regalo, no se cobra y no lleva pagos.
              </p>
            ) : (
              <div
                role="status"
                aria-live="polite"
                className="rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-start tabular-nums"
              >
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
                  <div>
                    <span className="block text-[13px] font-semibold text-accent">Total de la venta</span>
                    <span className="block font-grotesk text-2xl font-semibold leading-tight text-neutral-900">
                      {fmtUsd(totalPrecio)}
                    </span>
                  </div>
                  {enLista ? (
                    <span className="flex items-center gap-1.5 pb-0.5 text-[13px] font-semibold text-accent">
                      <span className="grid h-5 w-5 place-items-center rounded-full bg-accent text-white">
                        <Check aria-hidden className="h-3 w-3" strokeWidth={3} />
                      </span>
                      Pago completo
                    </span>
                  ) : (
                    <div className="text-end text-accent">
                      <span className="block text-[13px] font-semibold">
                        {faltaLista > 0 ? "Falta cobrar" : "Por encima de la lista"}
                      </span>
                      <span className="block font-grotesk text-lg font-semibold leading-tight">
                        {fmtUsd(Math.abs(faltaLista))}
                      </span>
                      <span className="block text-xs text-neutral-600">
                        {otraMoneda(Math.abs(totalLista - cobradoUsd - cobradoEn(true)), false)}
                      </span>
                    </div>
                  )}
                </div>
                <div aria-hidden className="mb-1.5 mt-2.5 h-2 overflow-hidden rounded-full bg-white">
                  <div
                    className="h-full rounded-full bg-accent transition-all duration-150"
                    style={{ width: `${avanceCobro}%` }}
                  />
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 text-xs text-neutral-700">
                  <span>
                    Cobrado {cobradoTexto}
                    {recargoCobro > 0 && (
                      <span className="whitespace-nowrap"> · recargo {fmtUsd(recargoCobro)}</span>
                    )}
                  </span>
                  <span>Lista {fmtUsd(totalLista)}</span>
                </div>
                {hayCobro && !enLista && faltaLista > 0 && (
                  <p className="mt-1 text-xs text-neutral-700">
                    Si lo vendiste a menos, podés confirmar igual.
                  </p>
                )}
              </div>
            )}
            {puedeVerCosto && (
              <RentabilidadEnVivo
                {...rentabilidad}
                estimada={!ventaRegalo && !hayCobro}
                sinCosto={itemsConCosto.filter((i) => i.costoUsd === undefined).length}
              />
            )}
          </div>

          <Field label="Observaciones">
            <Textarea
              rows={2}
              value={observaciones}
              maxLength={OBSERVACIONES_VENTA_MAX}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Opcional: cualquier aclaración sobre la venta"
              aria-label="Observaciones de la venta"
            />
            <p className="mt-1 text-[11px] text-neutral-500">
              Se ven en el detalle de la venta. No salen en el recibo.
            </p>
          </Field>

          {!modoDemo && !ventaRegalo && mediosSinCaja.length > 0 && (
            <p className="text-center text-xs text-neutral-500">
              ¿Falta una forma de cobro? Creala en{" "}
              <a href="/cajas" target="_blank" rel="noopener noreferrer" className="font-semibold text-accent hover:underline">
                Cajas
              </a>{" "}
              con su medio y su moneda, y recargá esta pantalla.
            </p>
          )}
        </div>
        )}
      </div>

      <CanjeModal
        key={canjeModalKey ?? "canje-none"}
        open={!!canjeModalKey}
        onClose={() => setCanjeModalKey(null)}
        initial={pagos.find((p) => p._k === canjeModalKey)?.canje}
        precioInicial={pagos.find((p) => p._k === canjeModalKey)?.montoUsd ?? 0}
        onSave={(canje, precioUsd) => {
          if (canjeModalKey) updPago(canjeModalKey, { canje, montoUsd: precioUsd });
          setCanjeModalKey(null);
        }}
      />

      <Dialog
        open={confirmMonto}
        onClose={() => setConfirmMonto(false)}
        title="Revisá los precios"
        footer={
          <>
            <Button
              onClick={() => setConfirmMonto(false)}
              variant="outline" fullOnMobile
            >
              Volver
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setConfirmMonto(false);
                submit();
              }}
              variant="primary" fullOnMobile
            >
              Confirmar venta
            </Button>
          </>
        }
      >
        <p className="text-sm text-neutral-700">
          {distintosALista.length === 1
            ? "Este producto queda con un valor distinto a la lista:"
            : "Estos productos quedan con un valor distinto a la lista:"}
        </p>
        <ul className="mt-2 divide-y divide-neutral-200 text-sm">
          {distintosALista.map((d) => (
            <li key={d._k} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0 uppercase [overflow-wrap:anywhere]">{d.detalle}</span>
              <span className="shrink-0 text-end tabular-nums">
                <span className="block font-semibold">{fmtUsd(d.valor)}</span>
                <span className="block text-xs text-accent">{textoVsLista(d.valor, d.lista)}</span>
              </span>
            </li>
          ))}
        </ul>
      </Dialog>
    </Dialog>
  );
}

// El modo formulario del Dialog deja el contenido de las casillas a la
// izquierda; en el canje se centran todas salvo Modelo y Detalles.
const CENTRADO = "!text-center";
const CENTRADO_SELECT = "!text-center ![text-align-last:center]";

function CanjeModal({
  open,
  onClose,
  initial,
  precioInicial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial?: CanjeEquipo;
  /** Monto actual del pago «Mercadería» (= precio de compra del equipo). */
  precioInicial: number;
  onSave: (canje: CanjeEquipo, precioUsd: number) => void;
}) {
  const [modelo, setModelo] = useState(initial?.modelo ?? "");
  const [almacenamiento, setAlmacenamiento] = useState(initial?.almacenamiento ?? "");
  const [imei, setImei] = useState(initial?.imei ?? "");
  const [color, setColor] = useState(initial?.color ?? "");
  const [condicion, setCondicion] = useState(initial?.condicion ?? "");
  const [bateria, setBateria] = useState(
    initial?.bateria !== undefined ? String(initial.bateria) : "",
  );
  const [precio, setPrecio] = useState(precioInicial > 0 ? String(Math.round(precioInicial)) : "");
  const [detalles, setDetalles] = useState(initial?.detalles ?? "");
  const [testeo, setTesteo] = useState(initial?.testeo ?? false);
  const [checklist, setChecklist] = useState<Checklist>(initial?.checklist ?? CHECKLIST_VACIO);
  const nuevo = esCelularNuevo(condicion);

  const canje: CanjeEquipo = {
    modelo: modelo.trim(),
    almacenamiento: almacenamiento || undefined,
    imei: imei.trim(),
    color: color.trim(),
    condicion,
    bateria: nuevo || bateria === "" ? undefined : Number(bateria),
    detalles: detalles.trim() || undefined,
    testeo,
    checklist: testeo ? { ...checklist, color: color.trim() } : undefined,
  };
  const precioUsd = Number(precio.replace(/\D/g, "")) || 0;
  const errores = erroresCanje(canje, precioUsd);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size={testeo ? "3xl" : "lg"}
      title="Celular recibido en canje"
      formulario
      description="Queda registrado en Compras / Ingresos. No entra al stock hasta que lo pases desde ahí."
      footer={
        <>
          {errores.length > 0 && (
            <p aria-live="polite" className="mr-auto text-sm text-neutral-500">
              {errores[0]}
            </p>
          )}
          <Button onClick={onClose} variant="outline" fullOnMobile>
            Cancelar
          </Button>
          <Button
            disabled={errores.length > 0}
            onClick={() => onSave(canje, precioUsd)}
            variant="primary"
            fullOnMobile
          >
            Guardar
          </Button>
        </>
      }
    >
      <div
        className={cn(
          "space-y-5",
          testeo && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-start lg:gap-6 lg:space-y-0",
        )}
      >
        <div className="space-y-4">
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Datos del equipo
            </p>
            <GrillaCampos>
              <Field label="Modelo" className="sm:col-span-2">
                <Input
                  value={modelo}
                  onChange={(e) => setModelo(e.target.value)}
                  placeholder="iPhone 13 Pro"
                  autoFocus
                />
              </Field>
              <Field label="Almacenamiento">
                <Select
                  value={almacenamiento}
                  onChange={(e) => setAlmacenamiento(e.target.value)}
                  className={CENTRADO_SELECT}
                >
                  <option value="">Elegí…</option>
                  {ALMACENAMIENTOS_CELULAR.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="IMEI / serial" className="sm:col-span-2">
                <Input value={imei} onChange={(e) => setImei(e.target.value)} inputMode="numeric" className={CENTRADO} />
              </Field>
              <Field label="Color">
                <Input value={color} onChange={(e) => setColor(e.target.value)} placeholder="Negro" className={CENTRADO} />
              </Field>
              <Field label="Estado">
                <Select value={condicion} onChange={(e) => setCondicion(e.target.value)} className={CENTRADO_SELECT}>
                  <option value="">Elegí…</option>
                  {CONDICIONES_CELULAR.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Batería %">
                {nuevo ? (
                  <Input value="" placeholder="No aplica (nuevo)" disabled aria-label="Batería: no aplica en un celular nuevo" className={CENTRADO} />
                ) : (
                  <Input
                    type="text"
                    inputMode="numeric"
                    value={bateria}
                    onChange={(e) => setBateria(e.target.value.replace(/\D/g, "").slice(0, 3))}
                    placeholder="87"
                    className={cn(CENTRADO, "tabular-nums")}
                  />
                )}
              </Field>
              <Field label="Precio de compra (U$)">
                <Input
                  type="text"
                  inputMode="numeric"
                  className={cn(CENTRADO, "tabular-nums")}
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value.replace(/\D/g, ""))}
                  placeholder="U$"
                />
              </Field>
              <Field label="Detalles (opcional)" className="sm:col-span-3">
                <Textarea
                  rows={3}
                  value={detalles}
                  onChange={(e) => setDetalles(e.target.value)}
                  placeholder="Ej: rayón en la esquina, sin caja ni cargador."
                />
              </Field>
            </GrillaCampos>
            <p className="mt-2 text-[11px] text-neutral-500">
              El precio de compra es lo que se le reconoce al cliente: cubre ese monto de la venta.
            </p>
          </div>
          <label className="flex items-center justify-center gap-2 text-[13px] font-medium text-neutral-700">
            <input
              type="checkbox"
              checked={testeo}
              onChange={(e) => setTesteo(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
            />
            Hacer el testeo del equipo (checklist)
          </label>
        </div>

        {testeo && (
          <div>
            <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Testeo
            </p>
            <ChecklistEditor
              value={checklist}
              onChange={setChecklist}
              gridClassName="grid-cols-1 sm:grid-cols-2"
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}

// ─────────────────────── Cambio por producto fallado ───────────────────────

/** «Registrar cambio»: el cliente devuelve un producto fallado de la venta y
 * se lleva otro del stock. Lógica en `lib/cambios.ts`; el server
 * (`registrarCambio`) revalida todo y lee del stock costos y estados. */
function CambioDialog({
  venta,
  celulares,
  notebooks,
  otros,
  cajas,
  dolarVenta,
  onClose,
  onHecho,
}: {
  venta: Venta | null;
  celulares: Celular[];
  notebooks: Notebook[];
  otros: OtroItem[];
  cajas: Caja[];
  dolarVenta: number;
  onClose: () => void;
  onHecho: () => void;
}) {
  const cambiables = (venta?.items ?? []).filter(itemCambiable);
  const [itemId, setItemId] = useState(cambiables[0]?.itemId ?? "");
  const item = cambiables.find((i) => i.itemId === itemId) ?? null;
  const [cantidad, setCantidad] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [nuevo, setNuevo] = useState<CatItem | null>(null);
  const cajasActivas = cajas.filter((c) => c.activa && c.medioPago !== "canje");
  const [difTipo, setDifTipo] = useState<DiferenciaTipo>("ninguna");
  const [difMonto, setDifMonto] = useState("");
  const [difCaja, setDifCaja] = useState(cajasActivas[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const destino = item ? destinoDevuelto(item) : null;
  const nuevoRef = nuevo
    ? {
        celularId: nuevo.origen === "celular" ? nuevo.refId : undefined,
        notebookId: nuevo.origen === "notebook" ? nuevo.refId : undefined,
        otroId: nuevo.origen === "otro" ? nuevo.refId : undefined,
        otroSerial: nuevo.origen === "otro" ? nuevo.otroSerial : undefined,
      }
    : null;
  const sugerida =
    item && nuevo ? diferenciaSugerida(item.precioUsd, nuevo.precioUsd, cantidad) : null;
  const cajaDif = cajasActivas.find((c) => c.id === difCaja);
  const difUsd = Number(difMonto) || 0;
  const diferencia = {
    tipo: difTipo,
    usd: difTipo === "ninguna" ? 0 : difUsd,
    cajaId: difTipo === "ninguna" ? undefined : difCaja,
  };
  const invalido = item
    ? errorCambio({ item, nuevo: nuevoRef, cantidad, motivo, diferencia })
    : "Elegí el producto que vuelve.";

  function elegirNuevo(c: CatItem) {
    setNuevo(c);
    if (item) {
      // Precarga la diferencia sugerida; se puede cambiar (p. ej. bonificarla).
      const d = diferenciaSugerida(item.precioUsd, c.precioUsd, cantidad);
      setDifTipo(d.tipo);
      setDifMonto(d.usd ? String(d.usd) : "");
    }
  }

  function confirmar() {
    if (!venta || !item?.itemId || !nuevo || invalido) return;
    setError(null);
    startTransition(async () => {
      try {
        await registrarCambioAction({
          ventaId: venta.id,
          itemId: item.itemId!,
          cantidad,
          motivo,
          nuevo: { ...nuevoRef!, detalle: nuevo.nombre },
          diferencia,
          dolarVenta,
        });
        onHecho();
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo registrar el cambio.");
      }
    });
  }

  return (
    <Dialog
      open={!!venta}
      onClose={onClose}
      size="3xl"
      title="Registrar cambio"
      description={venta ? `Venta ${venta.id} · ${venta.cliente}` : ""}
      formulario
      footer={
        <>
          <Button variant="outline" onClick={onClose} fullOnMobile>
            Cancelar
          </Button>
          <Button
            loading={pending}
            disabled={!!invalido || pending}
            onClick={confirmar}
            fullOnMobile
            title={invalido ?? undefined}
          >
            {pending ? "Registrando…" : "Registrar cambio"}
          </Button>
        </>
      }
    >
      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-3">
          <Eyebrow>Producto que vuelve</Eyebrow>
          <GrillaCampos>
            <Field label="Producto" className={item && item.cantidad > 1 && destino === "descartado" ? "sm:col-span-2" : "sm:col-span-3"}>
              <Select
                value={itemId}
                onChange={(e) => {
                  setItemId(e.target.value);
                  setCantidad(1);
                  setNuevo(null);
                  setDifTipo("ninguna");
                  setDifMonto("");
                }}
              >
                {cambiables.map((i) => (
                  <option key={i.itemId} value={i.itemId}>
                    {i.cantidad > 1 ? `${i.cantidad}× ` : ""}
                    {i.detalle}
                    {i.serial ? ` (${i.serial})` : ""}
                  </option>
                ))}
              </Select>
            </Field>
            {item && item.cantidad > 1 && destino === "descartado" && (
              <Field label="Cantidad">
                <Input
                  type="number"
                  min={1}
                  max={item.cantidad}
                  value={cantidad}
                  onChange={(e) => setCantidad(Math.max(1, Math.round(Number(e.target.value) || 1)))}
                />
              </Field>
            )}
            <Field label="¿Qué falla tiene?" className="sm:col-span-3">
              <Textarea
                rows={2}
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="No carga, pantalla con manchas…"
                maxLength={500}
              />
            </Field>
          </GrillaCampos>
          {destino && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
              <p className="font-semibold">
                {destino === "fallado" ? "Destino: vuelve como «Fallado»" : "Destino: se descarta"}
              </p>
              <p className="mt-0.5 text-[12px]">{DESTINO_TEXTO[destino]}</p>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <Eyebrow>Producto que se lleva</Eyebrow>
          {nuevo ? (
            <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-start text-[13px]">
              <IconoCategoria categoria={nuevo.origen === "otro" ? "otro" : nuevo.origen} />
              <span className="min-w-0 flex-1 truncate">
                {nuevo.nombre}
                {nuevo.serial && (
                  <span className="ml-1 font-mono text-[11px] text-neutral-500">({nuevo.serial})</span>
                )}
              </span>
              <span className="shrink-0 tabular-nums">{fmtUsd(nuevo.precioUsd)}</span>
              <IconButton
                aria-label="Quitar el reemplazo"
                icon={X}
                variant="ghost"
                size="sm"
                onClick={() => setNuevo(null)}
              />
            </div>
          ) : (
            <ItemBuscador
              celulares={celulares}
              notebooks={notebooks}
              otros={otros}
              servicios={[]}
              yaAgregados={[]}
              onAdd={elegirNuevo}
              dolar={dolarVenta}
              placeholder="Buscar el reemplazo por nombre o IMEI/serial…"
              listId="cambio-buscador-lista"
            />
          )}
          {nuevo && destino === "descartado" && (
            <p className="text-center text-[12px] text-neutral-500">
              Sale del stock: {cantidad} {cantidad === 1 ? "unidad" : "unidades"} (queda registrado el movimiento).
            </p>
          )}

          <Eyebrow>Diferencia de precio</Eyebrow>
          {item && sugerida && (
            <p className="text-center text-[12px] text-neutral-500">
              Se cobró {fmtUsd(item.precioUsd * cantidad)} · el reemplazo vale{" "}
              {fmtUsd(nuevo!.precioUsd * cantidad)}
            </p>
          )}
          <GrillaCampos>
            <Field label="Diferencia" className="sm:col-span-3">
              <Select value={difTipo} onChange={(e) => setDifTipo(e.target.value as DiferenciaTipo)}>
                <option value="ninguna">Sin diferencia (cambio igual)</option>
                <option value="cobra">Se le cobra al cliente</option>
                <option value="devuelve">Se le devuelve al cliente</option>
              </Select>
            </Field>
            {difTipo !== "ninguna" && (
              <>
                <Field label="Monto (U$)">
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={difMonto}
                    onChange={(e) => setDifMonto(e.target.value)}
                  />
                  {cajaDif?.moneda === "ars" && difUsd > 0 && dolarVenta > 0 && (
                    <p className="mt-1 text-xs tabular-nums text-neutral-500">
                      ≈ {fmtArs(Math.round(difUsd * dolarVenta))}
                    </p>
                  )}
                </Field>
                <Field label="Caja" className="sm:col-span-2">
                  <Select value={difCaja} onChange={(e) => setDifCaja(e.target.value)}>
                    {cajasActivas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} ({c.moneda.toUpperCase()})
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
          </GrillaCampos>
        </div>
      </div>
      {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
    </Dialog>
  );
}

