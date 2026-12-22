"use client";

import { buscarVariante } from "@/lib/variantes";
import { useTipoItemLabel } from "@/components/categorias-provider";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Ban,
  Check,
  FileText,
  Laptop,
  Package,
  Plus,
  Receipt,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
  Wrench,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Label, Select, Textarea } from "@/components/ui/field";
import { CarritoCompra } from "@/components/compras/carrito-compra";
import { seriesOcupadasOtros } from "@/lib/otros";
import { OpcionTarjeta } from "@/components/ui/opcion-tarjeta";
import type { CelularInput } from "@/lib/db/inventario";
import type { NotebookInput } from "@/lib/notebooks";
import { Tabs } from "@/components/ui/tabs";
import { StatCard } from "@/components/ui/stat-card";
import { SeccionTabla } from "@/components/ui/seccion-tabla";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { GraficoBarrasVerticales, GraficoRanking } from "@/components/seccion/graficos";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  ReciboImprimir,
  ReciboCampos,
  ReciboChecklist,
  ReciboNota,
} from "@/components/recibos/recibo";
import { medioPago as medioPagoCfg, MEDIOS_CAJA, compraEstado, dotClass } from "@/lib/status";
import { fmtUsd, fmtUsd1, fmtArs, fmtDateSlash, plural } from "@/lib/format";
import { useDolar } from "@/lib/dolar";
import { useRealtime } from "@/components/notifications/realtime-provider";
import { cn } from "@/lib/utils";
import { filterPill, thDivider } from "@/lib/ui-styles";
import {
  gastoPorMes,
  gastoPorProveedor,
  resumenCompras,
  erroresCompraStock,
  prorratearCostos,
  costoFinalUnitario,
  resumenCompraStock,
  seriesDeItem,
  agruparCarrito,
  agruparLineas,
  quitarSerie,
  type ItemCompraStock,
  type TipoItemCompra,
} from "@/lib/compras";
import type {
  Caja,
  Celular,
  Compra,
  CompraEstado,
  CompraItem,
  IngresoStock,
  MedioPago,
  Notebook,
  OtroItem,
  Repuesto,
  Variante,
} from "@/lib/types";
import {
  CelularFormDialog,
  NotebookFormDialog,
  IngresoDialog,
} from "../inventario/inventario-client";
import type { CupoIaCompra } from "@/lib/ia-lecturas";
import { LeerConIaDialog } from "./leer-con-ia-dialog";
import type { Negocio } from "@/lib/db/configuracion";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";
import {
  createCompraAction,
  marcarRecibidaAction,
  deleteCompraAction,
  pasarCanjeAlStockAction,
} from "./actions";

const MEDIOS = MEDIOS_CAJA;

/** Lo que Nueva compra necesita para armar ítems que suben al stock. */
export type StockParaCompra = {
  variantes: Variante[];
  celulares: Celular[];
  notebooks: Notebook[];
  repuestos: Repuesto[];
  otros: OtroItem[];
};

const TIPO_ICONO: Record<TipoItemCompra, typeof Smartphone> = {
  celular: Smartphone,
  notebook: Laptop,
  repuesto: Wrench,
  otro: Package,
};

/** Link a la unidad/ítem en Inventario. */
function hrefDeIngreso(i: IngresoStock): string | null {
  if (i.celularId) return `/inventario?tab=celulares&celular=${i.celularId}`;
  if (i.notebookId) return `/inventario?tab=notebooks&notebook=${i.notebookId}`;
  if (i.repuestoId) return `/inventario?tab=repuestos&q=${encodeURIComponent(i.detalle)}`;
  if (i.otroId) return `/inventario?tab=otros&q=${encodeURIComponent(i.detalle)}`;
  return null;
}

function matchesIngreso(i: IngresoStock, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [i.detalle, i.serie, i.proveedor, i.compraId]
    .filter(Boolean)
    .some((x) => x!.toLowerCase().includes(needle));
}

/** Nombre de la contraparte -- proveedor de siempre, o el cliente cuando
 * es un canje recibido en una venta (`origen === "canje"`, ver "Ventas" en
 * CLAUDE.md). */
function contraparteDe(c: Compra) {
  return c.proveedor || (c.origen === "canje" ? c.cliente ?? "" : "") || "Sin proveedor";
}

/** Canje cuyo equipo todavía no pasó al inventario. */
function canjeSinIngresar(c: Compra) {
  return c.origen === "canje" && !c.celularId;
}

/** Datos del equipo de un canje. Los canjes anteriores a las columnas
 * `canje_*` (plan 020) toman el modelo del ítem y el color del checklist. */
function equipoDeCanje(c: Compra) {
  return {
    modelo: c.canjeModelo || c.items[0]?.detalle || "—",
    /** Canjes anteriores al 10/12 no lo tienen (puede estar en el modelo). */
    almacenamiento: c.canjeAlmacenamiento || "",
    color: c.canjeColor || c.checklist?.color || "",
    condicion: c.canjeCondicion || "",
    bateria: c.canjeBateria,
  };
}

/** «iPhone 18 Pro 256GB × 10 · Funda»: las líneas iguales, juntas. */
const detalleDe = (c: Compra) =>
  agruparLineas(c.items)
    .map((i) => (i.cantidad > 1 ? `${i.detalle} × ${i.cantidad}` : i.detalle))
    .join(" · ");

function matchesQuery(c: Compra, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  if (contraparteDe(c).toLowerCase().includes(needle)) return true;
  return c.items.some((i) => i.detalle.toLowerCase().includes(needle));
}

export function ComprasClient({
  initialCompras,
  ingresos,
  user,
  negocio,
  cajas,
  stock,
  puedeImportar,
  cupoIaInicial,
}: {
  initialCompras: Compra[];
  ingresos: IngresoStock[];
  user: SessionUser;
  negocio: Negocio;
  cajas: Caja[];
  stock: StockParaCompra;
  /** Admin de una organización que todavía no cargó datos. */
  puedeImportar: boolean;
  /** Lecturas con IA del mes para Nueva compra. */
  cupoIaInicial: CupoIaCompra;
}) {
  const [cupoIa, setCupoIa] = useState(cupoIaInicial);
  const tipoItemLabel = useTipoItemLabel();
  const { publish } = useRealtime();
  const esAdmin = tieneRol(user, "admin");
  const [list, setList] = useState<Compra[]>(initialCompras);
  const openParam = useSearchParams().get("open");
  const [estadoFiltro, setEstadoFiltro] = useState<"todos" | CompraEstado | "canje_sin_ingresar">(
    "todos",
  );
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState<string | null>(openParam);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [eliminarMovimientoCaja, setEliminarMovimientoCaja] = useState(true);
  const [quitarDelStock, setQuitarDelStock] = useState(true);
  const [avisoBorrado, setAvisoBorrado] = useState<string | null>(null);
  const [vista, setVista] = useState<"compras" | "ingresos">(
    useSearchParams().get("tab") === "ingresos" ? "ingresos" : "compras",
  );
  const [tipoIngreso, setTipoIngreso] = useState<"todos" | TipoItemCompra>("todos");
  const [recibo, setRecibo] = useState(false);
  /** Canje que se está pasando al stock (formulario de celular abierto). */
  const [pasando, setPasando] = useState<Compra | null>(null);
  const [errorPasar, setErrorPasar] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const searchParams = useSearchParams();
  const router = useRouter();

  // ?accion=nueva-compra: el buscador global (CommandPalette) navega acá con
  // ese param. Efecto aparte del openParam de arriba (no tocarlo) y no un
  // useState inicial, para que también funcione estando ya parado en
  // /compras -- el componente no se remonta en la misma ruta.
  const [varianteInicial, setVarianteInicial] = useState<string | null>(null);
  const [categoriaInicial, setCategoriaInicial] = useState<string | null>(null);
  const [tipoInicial, setTipoInicial] = useState<"celular" | "notebook" | null>(null);
  useEffect(() => {
    if (searchParams.get("accion") !== "nueva-compra") return;
    // ?variante=<id>: «Agregar unidad» desde la vista agrupada de Inventario.
    setVarianteInicial(searchParams.get("variante"));
    // ?categoria=<id>: «Ingresar» desde la pestaña de una categoría de Otros.
    setCategoriaInicial(searchParams.get("categoria"));
    // ?tipo=celular|notebook: «Ingresar equipo» desde Celulares/Notebooks.
    const tipo = searchParams.get("tipo");
    setTipoInicial(tipo === "celular" || tipo === "notebook" ? tipo : null);
    setCreating(true);
    router.replace("/compras"); // limpia el param -- evita reabrir con back/refresh
  }, [searchParams, router]);

  const ingresosFiltrados = useMemo(
    () =>
      ingresos.filter(
        (i) => (tipoIngreso === "todos" || i.tipo === tipoIngreso) && matchesIngreso(i, q),
      ),
    [ingresos, tipoIngreso, q],
  );

  const filtered = useMemo(
    () =>
      list.filter(
        (c) =>
          (estadoFiltro === "todos" ||
            (estadoFiltro === "canje_sin_ingresar" ? canjeSinIngresar(c) : c.estado === estadoFiltro)) &&
          matchesQuery(c, q),
      ),
    [list, estadoFiltro, q],
  );

  const open = list.find((c) => c.id === openId) ?? null;
  const resumen = useMemo(() => resumenCompras(filtered), [filtered]);
  const porMes = useMemo(() => gastoPorMes(filtered), [filtered]);
  const porProveedor = useMemo(() => gastoPorProveedor(filtered), [filtered]);

  function marcarRecibida(id: string) {
    startTransition(async () => {
      const actualizada = await marcarRecibidaAction(id);
      setList((prev) => prev.map((c) => (c.id === id ? actualizada : c)));
    });
  }

  function eliminarCompra(id: string) {
    const c = list.find((x) => x.id === id);
    setList((prev) => prev.filter((c) => c.id !== id));
    setOpenId(null);
    setConfirmDelete(false);
    const borrarMovimiento = !!c?.cajaId && eliminarMovimientoCaja;
    const sacarStock = (!!c?.subeStock || (c?.origen === "canje" && !!c.celularId)) && quitarDelStock;
    startTransition(async () => {
      const res = await deleteCompraAction(id, {
        eliminarMovimientoCaja: borrarMovimiento,
        quitarDelStock: sacarStock,
      });
      setAvisoBorrado(
        res.conservados.length > 0
          ? `${id}: quedaron en el stock porque ya se vendieron o se movieron: ${res.conservados.join(", ")}.`
          : null,
      );
      router.refresh();
    });
    if (c) {
      publish({
        type: "item_deleted",
        actor: user.nombre,
        entity: "Compra",
        label: `${c.id} · ${contraparteDe(c)}`,
      });
    }
  }

  return (
    <SeccionTabla
      id="compras"
      graficos={
        <>
          <GraficoBarrasVerticales
            title="Gasto por mes"
            sub={plural(resumen.cantidad, "compra")}
            rows={porMes}
            fmt={fmtUsd}
            vacio="Sin compras en el período."
          />
          <GraficoRanking
            title="Gasto por proveedor"
            sub="Top proveedores y clientes de canje"
            rows={porProveedor}
            fmt={fmtUsd}
            vacio="Sin compras en el período."
          />
        </>
      }
      tarjetas={
        <>
          <StatCard align="left" label="Compras" value={resumen.cantidad} hint="del período" />
          <StatCard align="left" label="Gastado" value={fmtUsd(resumen.gastadoUsd)} />
          <StatCard
            align="left"
            label="Pendientes de recepción"
            value={resumen.pendientes}
            hint="sin recibir"
          />
          <StatCard
            align="left"
            label="Ticket promedio"
            value={fmtUsd(resumen.ticketPromedioUsd)}
          />
        </>
      }
      filtros={
        <BarraFiltros
          tabs={
            <Tabs
              value={vista}
              onChange={setVista}
              options={[
                { value: "compras" as const, label: "Compras", count: list.length },
                { value: "ingresos" as const, label: "Ingresos", count: ingresos.length },
              ]}
            />
          }
          contadorFiltros={
            (vista === "compras" ? (estadoFiltro !== "todos" ? 1 : 0) : tipoIngreso !== "todos" ? 1 : 0) +
            (q ? 1 : 0)
          }
          busqueda={
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={
                  vista === "compras" ? "Proveedor o ítem…" : "Producto, serie o proveedor…"
                }
                className={cn("w-full pl-9", filterPill)}
                aria-label={vista === "compras" ? "Buscar compras" : "Buscar ingresos"}
              />
            </div>
          }
          filtros={
            vista === "ingresos" ? (
              <Select
                value={tipoIngreso}
                onChange={(e) => setTipoIngreso(e.target.value as "todos" | TipoItemCompra)}
                className={cn("w-full sm:w-44", filterPill)}
                aria-label="Filtrar por tipo"
              >
                <option value="todos">Todos los tipos</option>
                {(Object.keys(tipoItemLabel) as TipoItemCompra[]).map((t) => (
                  <option key={t} value={t}>
                    {tipoItemLabel[t]}
                  </option>
                ))}
              </Select>
            ) : (
            <Select
              value={estadoFiltro}
              onChange={(e) =>
                setEstadoFiltro(e.target.value as "todos" | CompraEstado | "canje_sin_ingresar")
              }
              className={cn("w-full sm:w-44", filterPill)}
              aria-label="Filtrar por estado"
            >
              <option value="todos">Todos los estados</option>
              <option value="pendiente">Pendiente</option>
              <option value="recibida">Recibida</option>
              <option value="canje_sin_ingresar">Canjes sin ingresar al stock</option>
            </Select>
            )
          }
          accion={
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {puedeImportar && (
                <ButtonLink href="/compras/importar" icon={Upload} variant="outline" fullOnMobile>
                  Importar datos
                </ButtonLink>
              )}
              <Button icon={Plus}
                onClick={() => setCreating(true)}
                variant="tonal" fullOnMobile
              >
                Nueva compra
              </Button>
            </div>
          }
        />
      }
    >
      {avisoBorrado && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
          {avisoBorrado}
        </p>
      )}

      {vista === "ingresos" ? (
        <IngresosTabla
          ingresos={ingresosFiltrados}
          onOpenCompra={(id) => list.some((c) => c.id === id) && setOpenId(id)}
        />
      ) : (
      <>
      <div className="space-y-2 md:hidden">
        {filtered.map((c) => (
          <Card
            key={c.id}
            onClick={() => setOpenId(c.id)}
            className="cursor-pointer overflow-hidden p-0"
          >
            <div className="flex items-center justify-between gap-2 bg-table-header px-4 py-2 text-white">
              <span className="text-sm font-semibold">{c.id}</span>
              <span className="text-xs text-white/70">{c.fecha}</span>
            </div>

            <div className="flex items-stretch gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-neutral-900">{contraparteDe(c)}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">
                  {detalleDe(c)}
                </p>
                {canjeSinIngresar(c) && (
                  <p className="mt-0.5 text-[11px] font-medium text-amber-700">Canje · sin ingresar al stock</p>
                )}

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", dotClass[medioPagoCfg[c.medioPago].tone])}
                    />
                    {medioPagoCfg[c.medioPago].label}
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", dotClass[compraEstado[c.estado].tone])}
                    />
                    {compraEstado[c.estado].label}
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 flex-col items-center justify-center border-l border-neutral-100 pl-3 text-center">
                <p className="text-base font-semibold tabular-nums">{fmtUsd(c.totalUsd)}</p>
                {c.montoArs != null && (
                  <p className="text-[11px] tabular-nums text-neutral-500">{fmtArs(c.montoArs)}</p>
                )}
              </div>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
            Sin compras para esta búsqueda.
          </p>
        )}
      </div>

      <Card className="hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs text-neutral-500">
              <th className={cn("px-3 py-3 lg:px-5 text-center", thDivider)}>Compra</th>
              <th className={cn("px-3 py-3 lg:px-5 text-center", thDivider)}>Proveedor</th>
              <th className={cn("px-3 py-3 lg:px-5 text-center", thDivider)}>Detalle</th>
              <th className={cn("px-3 py-3 lg:px-5 text-center", thDivider)}>Medio</th>
              <th className={cn("px-3 py-3 lg:px-5 text-center", thDivider)}>Estado</th>
              <th className="px-3 py-3 lg:px-5 text-center">Total</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c.id}
                onClick={() => setOpenId(c.id)}
                className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
              >
                <td className="whitespace-nowrap px-3 py-2 lg:px-5 text-center font-medium text-neutral-500">
                  {c.id}
                  <span className="block text-xs font-normal text-neutral-500">{c.fecha}</span>
                </td>
                <td className="px-3 py-2 lg:px-5 text-center font-medium">{contraparteDe(c)}</td>
                <td className="max-w-[240px] truncate px-3 py-2 lg:px-5 text-center text-neutral-500" title={detalleDe(c) ?? undefined}>
                  {detalleDe(c)}
                </td>
                <td className="px-3 py-2 lg:px-5 text-center">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", dotClass[medioPagoCfg[c.medioPago].tone])}
                    />
                    {medioPagoCfg[c.medioPago].label}
                  </span>
                </td>
                <td className="px-3 py-2 lg:px-5 text-center">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn("h-1.5 w-1.5 rounded-full", dotClass[compraEstado[c.estado].tone])}
                    />
                    {compraEstado[c.estado].label}
                  </span>
                  {c.subeStock && (
                    <span className="mt-1 block text-[11px] font-medium text-neutral-500">
                      Ingresó al stock
                    </span>
                  )}
                  {c.origen === "canje" && (
                    <span
                      className={cn(
                        "mt-1 block text-[11px] font-medium",
                        c.celularId ? "text-neutral-500" : "text-amber-700",
                      )}
                    >
                      {c.celularId ? "Canje · en el stock" : "Canje · sin ingresar"}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 lg:px-5 text-center font-semibold tabular-nums">
                  {fmtUsd(c.totalUsd)}
                  {c.montoArs != null && (
                    <span className="block text-[11px] font-normal text-neutral-500">
                      {fmtArs(c.montoArs)}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-sm text-neutral-500">
                  Sin compras para esta búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
      </>
      )}

      <Dialog
        open={!!open}
        onClose={() => setOpenId(null)}
        size="2xl"
        title={open?.id ?? ""}
        description={open ? `${open.fecha} · ${contraparteDe(open)}` : ""}
        footer={
          open && (
            <>
              {esAdmin && (
                <Button icon={Trash2}
                  onClick={() => {
                    setEliminarMovimientoCaja(true);
                    setQuitarDelStock(true);
                    setConfirmDelete(true);
                  }}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Eliminar compra
                </Button>
              )}
              <Button
                onClick={() => setOpenId(null)}
                variant="outline" fullOnMobile
              >
                Cerrar
              </Button>
              {open.origen === "canje" && (
                <Button icon={FileText}
                  onClick={() => setRecibo(true)}
                  variant="tonal" fullOnMobile
                >
                  Imprimir recibo de canje
                </Button>
              )}
              {canjeSinIngresar(open) && (
                <Button
                  onClick={() => {
                    setErrorPasar(null);
                    setPasando(open);
                  }}
                  variant="primary" fullOnMobile
                >
                  Pasar al stock
                </Button>
              )}
              {open.estado === "pendiente" && (
                <Button
                  disabled={pending}
                  onClick={() => {
                    marcarRecibida(open.id);
                    setOpenId(null);
                  }}
                  variant="primary" fullOnMobile
                >
                  Marcar como recibida
                </Button>
              )}
            </>
          )
        }
      >
        {open && errorPasar && (
          <p className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {errorPasar}
          </p>
        )}
        {open && (
          <CompraDetalle
            compra={open}
            ingresos={ingresos.filter((i) => i.compraId === open.id)}
          />
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => open && eliminarCompra(open.id)}
        title="¿Eliminar compra?"
        confirmLabel="Eliminar compra"
      >
        {open && (
          <>
            <p>
              Se eliminará «{open.id}» de {contraparteDe(open)}. Esta acción no se puede deshacer.
            </p>
            {open.origen === "proveedor" && open.cajaId && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={eliminarMovimientoCaja}
                  onChange={(e) => setEliminarMovimientoCaja(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Eliminar también el movimiento de caja generado por esta compra
              </label>
            )}
            {(open.subeStock || (open.origen === "canje" && !!open.celularId)) && (
              <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-[13px] font-medium text-neutral-700">
                <input
                  type="checkbox"
                  checked={quitarDelStock}
                  onChange={(e) => setQuitarDelStock(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-accent focus:ring-accent"
                />
                Sacar del stock lo que ingresó con esta compra (lo que ya se vendió o se movió se
                conserva)
              </label>
            )}
          </>
        )}
      </ConfirmDialog>

      {open && open.origen === "canje" && (
        <ReciboImprimir
          open={recibo}
          onClose={() => setRecibo(false)}
          titulo="Recibo de canje"
          nro={open.id}
          fecha={fmtDateSlash(open.fechaISO)}
          cliente={open.cliente ?? ""}
          negocio={negocio}
          compacto
          sello="canje"
        >
          {(() => {
            const eq = equipoDeCanje(open);
            return (
              <ReciboCampos
                filas={[
                  ["Modelo", eq.modelo],
                  ...(eq.almacenamiento ? [["Almacenamiento", eq.almacenamiento] as [string, string]] : []),
                  ["Serial / IMEI", open.imei || "—"],
                  ["Color", eq.color || "—"],
                  ["Estado", eq.condicion || "—"],
                  [
                    "Batería",
                    eq.condicion === "NUEVO" ? "No aplica" : eq.bateria !== undefined ? `${eq.bateria}%` : "—",
                  ],
                ]}
              />
            );
          })()}
          {open.checklist && (
            <ReciboChecklist titulo="Checklist de ingreso" checklist={open.checklist} ocultarColor />
          )}
          <ReciboCampos
            className="mt-5"
            filas={[
              ["Aplicado a", open.ventaId ? `Venta ${open.ventaId}` : "—"],
              ["Valor reconocido", fmtUsd(open.totalUsd)],
            ]}
          />
          <ReciboNota titulo="Detalles del equipo" texto={open.aclaraciones ?? ""} />
        </ReciboImprimir>
      )}

      {pasando && (
        <CelularFormDialog
          key={`pasar-${pasando.id}`}
          celular={null}
          variantes={stock.variantes}
          unidades={stock.celulares}
          // Sugiere la variante que coincide con lo cargado en el canje
          // (modelo, GB, condición y color); se puede cambiar.
          varianteInicialId={(() => {
            const eq = equipoDeCanje(pasando);
            if (!eq.almacenamiento || !eq.condicion) return null;
            return (
              buscarVariante(stock.variantes, {
                modelo: eq.modelo,
                almacenamiento: eq.almacenamiento,
                condicion: eq.condicion,
                color: eq.color,
              })?.id ?? null
            );
          })()}
          open
          onClose={() => setPasando(null)}
          puedeVerCosto
          modoCompra
          inicial={(() => {
            const eq = equipoDeCanje(pasando);
            return {
              modelo: eq.modelo,
              ...(eq.almacenamiento ? { almacenamiento: eq.almacenamiento } : {}),
              color: eq.color,
              imei: pasando.imei ?? "",
              condicion: eq.condicion || "A",
              bateria: eq.bateria ?? 100,
              costoUsd: pasando.totalUsd,
            };
          })()}
          textos={{
            titulo: `Pasar al stock · ${pasando.id}`,
            descripcion:
              "Elegí la variante del equipo. Entra al inventario con el costo del canje (lo que se le reconoció al cliente).",
            boton: "Pasar al stock",
          }}
          onVarianteCreada={() => router.refresh()}
          onSubmit={async (input) => {
            const compraId = pasando.id;
            const res = await pasarCanjeAlStockAction(compraId, input);
            if (!res.ok) {
              setErrorPasar(res.error);
              return;
            }
            setErrorPasar(null);
            setList((prev) =>
              prev.map((c) => (c.id === compraId ? { ...c, celularId: res.celularId } : c)),
            );
            router.refresh();
          }}
        />
      )}

      <NuevaCompraDialog
        key={creating ? `n-${varianteInicial ?? ""}-${categoriaInicial ?? ""}-${tipoInicial ?? ""}` : "n0"}
        open={creating}
        onClose={() => {
          setCreating(false);
          setVarianteInicial(null);
        }}
        onCreate={(c) => {
          setList((prev) => [c, ...prev]);
          setCreating(false);
          setVarianteInicial(null);
          if (c.subeStock) {
            setVista("ingresos");
            router.refresh();
          }
        }}
        cajas={cajas}
        stock={stock}
        varianteInicialId={varianteInicial}
        categoriaInicialId={categoriaInicial}
        tipoInicial={tipoInicial}
        cupoIa={cupoIa}
        onCupoIa={setCupoIa}
      />
    </SeccionTabla>
  );
}

function CompraDetalle({ compra, ingresos }: { compra: Compra; ingresos: IngresoStock[] }) {
  const metaFields = [
    {
      label: compra.origen === "canje" ? "Proveedor (cliente del canje)" : "Proveedor",
      value: contraparteDe(compra),
    },
    { label: "Fecha", value: compra.fecha },
    { label: "Medio de pago", value: medioPagoCfg[compra.medioPago].label },
    { label: "Estado", value: compraEstado[compra.estado].label },
    ...(compra.origen === "proveedor"
      ? [{ label: "Stock", value: compra.subeStock ? "Ingresó al stock" : "No sube al stock" }]
      : [{ label: "Stock", value: compra.celularId ? "En el stock" : "Sin ingresar" }]),
    ...(compra.costosAdicionalesUsd
      ? [{ label: "Costos adicionales", value: fmtUsd(compra.costosAdicionalesUsd) }]
      : []),
    ...(compra.montoArs != null
      ? [
          { label: "Monto pagado", value: fmtArs(compra.montoArs) },
          { label: "Cotización", value: fmtArs(compra.cotizacion ?? 0) },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Información general
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {metaFields.map((f) => (
            <Card key={f.label} className="p-2 text-center">
              <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                {f.label}
              </p>
              <p className="mt-1.5 break-words text-sm font-normal text-neutral-600">{f.value}</p>
            </Card>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Ítems
        </p>
        <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
          {agruparLineas(compra.items).map((i, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-sm text-neutral-900">
                {i.detalle}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-neutral-500">×{i.cantidad}</span>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {fmtUsd(i.cantidad * i.costoUsd)}
              </span>
            </div>
          ))}
          <div
            className="flex items-center justify-between gap-2 px-3 py-2"
            style={{ backgroundColor: "var(--accent-soft)" }}
          >
            <span className="text-sm font-semibold uppercase tracking-wide text-neutral-900">
              Total
            </span>
            <span className="text-sm font-semibold tabular-nums">{fmtUsd(compra.totalUsd)}</span>
          </div>
        </Card>
        <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
          <table className="w-full text-sm [&_td]:text-center [&_th]:text-center">
            <thead>
              <tr className="border-b border-neutral-100 text-xs text-neutral-500">
                <th className={cn("px-4 py-2 text-center", thDivider)}>Detalle</th>
                <th className={cn("px-4 py-2", thDivider)}>Cant</th>
                <th className={cn("px-4 py-2", thDivider)}>Costo unit.</th>
                <th className="px-4 py-2">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {agruparLineas(compra.items).map((i, idx) => (
                <tr key={idx} className="border-t border-neutral-100 first:border-t-0">
                  <td className="px-4 py-2.5">{i.detalle}</td>
                  <td className="px-4 py-2.5 tabular-nums">{i.cantidad}</td>
                  <td className="px-4 py-2.5 tabular-nums text-neutral-500">{fmtUsd(i.costoUsd)}</td>
                  <td className="px-4 py-2.5 font-semibold tabular-nums">
                    {fmtUsd(i.cantidad * i.costoUsd)}
                  </td>
                </tr>
              ))}
              <tr
                className="border-t border-neutral-100 font-semibold text-neutral-900"
                style={{ backgroundColor: "var(--accent-soft)", backgroundImage: "none" }}
              >
                <td className="px-4 py-2.5 uppercase tracking-wide" colSpan={3}>
                  Total
                </td>
                <td className="px-4 py-2.5 tabular-nums">{fmtUsd(compra.totalUsd)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {compra.notas && (
        <p className="text-sm text-neutral-600">
          <span className="font-semibold text-neutral-900">Notas: </span>
          {compra.notas}
        </p>
      )}

      {ingresos.length > 0 && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Ingresó al stock
          </p>
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
            {ingresos.map((i) => {
              const href = hrefDeIngreso(i);
              return (
                <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {i.detalle}
                    {i.serie && (
                      <span className="ml-2 font-mono text-xs text-neutral-500">{i.serie}</span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-neutral-500">×{i.cantidad}</span>
                  {href && (
                    <a href={href} className="shrink-0 text-xs font-semibold text-accent hover:underline">
                      Ver en inventario
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {compra.origen === "canje" && (
        <div>
          <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Información del equipo
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(() => {
              const eq = equipoDeCanje(compra);
              return [
                { label: "Modelo", value: eq.modelo },
                { label: "Almacenamiento", value: eq.almacenamiento || "—" },
                { label: "IMEI / serial", value: compra.imei || "—" },
                { label: "Color", value: eq.color || "—" },
                { label: "Estado", value: eq.condicion || "—" },
                {
                  label: "Batería",
                  value:
                    eq.condicion === "NUEVO" ? "No aplica" : eq.bateria !== undefined ? `${eq.bateria}%` : "—",
                },
                { label: "Precio de compra", value: fmtUsd(compra.totalUsd) },
                { label: "Testeo", value: compra.checklist ? "Hecho" : "No se hizo" },
                { label: "Venta", value: compra.ventaId ?? "—" },
              ];
            })().map((f) => (
              <Card key={f.label} className="p-2 text-center">
                <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                  {f.label}
                </p>
                <p className="mt-1.5 break-words text-sm font-normal text-neutral-600">{f.value}</p>
              </Card>
            ))}
          </div>
          {compra.celularId && (
            <a
              href={`/inventario?tab=celulares&celular=${compra.celularId}`}
              className="mt-3 inline-block text-xs font-semibold text-accent hover:underline"
            >
              Ver celular en inventario
            </a>
          )}
          {compra.checklist && (
            <div className="mt-3">
              <ReciboChecklist
                titulo="Checklist de ingreso"
                checklist={compra.checklist}
                ocultarColor
              />
            </div>
          )}
          {compra.aclaraciones && (
            <p className="mt-3 text-sm text-neutral-600">
              <span className="font-semibold text-neutral-900">Detalles: </span>
              {compra.aclaraciones}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function IngresosTabla({
  ingresos,
  onOpenCompra,
}: {
  ingresos: IngresoStock[];
  onOpenCompra: (compraId: string) => void;
}) {
  const tipoItemLabel = useTipoItemLabel();
  return (
    <>
    <ul className="space-y-2 md:hidden">
      {ingresos.map((i) => (
        <li key={i.id}>
          <button
            type="button"
            onClick={() => onOpenCompra(i.compraId)}
            className="flex w-full items-start gap-3 rounded-2xl border border-neutral-200 bg-white p-3 text-start shadow-sm transition-colors hover:bg-neutral-50"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-neutral-900">{i.detalle}</span>
              {i.serie && (
                <span className="block break-all font-mono text-xs text-neutral-500">{i.serie}</span>
              )}
              <span className="mt-1 block text-xs text-neutral-500">
                {[i.fecha, i.compraId, i.proveedor].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-end">
              <span className="block text-sm font-semibold tabular-nums">{fmtUsd(i.costoUsd)}</span>
              <span className="block text-xs tabular-nums text-neutral-500">×{i.cantidad}</span>
            </span>
          </button>
        </li>
      ))}
      {ingresos.length === 0 && (
        <li className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
          Sin ingresos para los filtros elegidos.
        </li>
      )}
    </ul>
    <Card className="hidden overflow-x-auto md:block">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs">
            <th className="px-4 py-3">Fecha</th>
            <th className="px-4 py-3">Compra</th>
            <th className="px-4 py-3">Tipo</th>
            <th className="px-4 py-3">Producto</th>
            <th className="px-4 py-3">IMEI / serie</th>
            <th className="px-4 py-3">Cant.</th>
            <th className="px-4 py-3">Costo unit.</th>
            <th className="px-4 py-3">Proveedor</th>
            <th className="px-4 py-3">Usuario</th>
          </tr>
        </thead>
        <tbody>
          {ingresos.map((i) => {
            const href = hrefDeIngreso(i);
            const Icono = TIPO_ICONO[i.tipo];
            return (
              <tr
                key={i.id}
                onClick={() => onOpenCompra(i.compraId)}
                className="cursor-pointer border-t border-neutral-100 hover:bg-neutral-50"
              >
                <td className="whitespace-nowrap px-4 py-2 tabular-nums">{i.fecha}</td>
                <td className="px-4 py-2 font-medium text-neutral-500">{i.compraId}</td>
                <td className="px-4 py-2">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <Icono className="h-3.5 w-3.5" aria-hidden />
                    {tipoItemLabel[i.tipo]}
                  </span>
                </td>
                <td className="px-4 py-2 text-center">
                  {href ? (
                    <a
                      href={href}
                      onClick={(e) => e.stopPropagation()}
                      className="hover:text-accent hover:underline"
                    >
                      {i.detalle}
                    </a>
                  ) : (
                    i.detalle
                  )}
                </td>
                <td className="max-w-[180px] truncate px-4 py-2 font-mono text-xs text-neutral-600">
                  {i.serie || "—"}
                </td>
                <td className="px-4 py-2 tabular-nums">{i.cantidad}</td>
                <td className="px-4 py-2 tabular-nums">{fmtUsd(i.costoUsd)}</td>
                <td className="px-4 py-2 text-center">{i.proveedor || "—"}</td>
                <td className="px-4 py-2">{i.usuario || "—"}</td>
              </tr>
            );
          })}
          {ingresos.length === 0 && (
            <tr>
              <td colSpan={9} className="px-5 py-10 text-center text-sm text-neutral-500">
                Sin ingresos. Cargá una compra de mercadería para que aparezcan acá.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
    </>
  );
}

const nombreCelular = (c: { modelo: string; almacenamiento: string; color: string }) =>
  [c.modelo, c.almacenamiento, c.color && c.color !== "—" ? c.color : ""].filter(Boolean).join(" ");

function NuevaCompraDialog({
  open,
  onClose,
  onCreate,
  cajas,
  stock,
  varianteInicialId,
  categoriaInicialId,
  tipoInicial,
  cupoIa,
  onCupoIa,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (c: Compra) => void;
  cajas: Caja[];
  stock: StockParaCompra;
  varianteInicialId?: string | null;
  /** Otros: abre el alta de un producto de esta categoría (plan 030). */
  categoriaInicialId?: string | null;
  /** Celulares/Notebooks: abre directo el alta de ese tipo. */
  tipoInicial?: "celular" | "notebook" | null;
  cupoIa: CupoIaCompra;
  onCupoIa: (c: CupoIaCompra) => void;
}) {
  const [paso, setPaso] = useState<"productos" | "pago">("productos");
  const [leyendoIa, setLeyendoIa] = useState(false);
  const tipoItemLabel = useTipoItemLabel();
  const [proveedor, setProveedor] = useState("");
  // Medio y caja salen de las cajas reales (mismo criterio que el pago de
  // Ventas): solo se ofrecen los medios con alguna caja activa, y la caja
  // dice la moneda. «¿De dónde salió la plata?» decide si la compra genera el
  // egreso en esa caja («No descontar»: equipo propio, pago fuera del sistema).
  const cajasActivas = cajas.filter((c) => c.activa);
  const mediosConCaja = MEDIOS.filter((m) => cajasActivas.some((c) => c.medioPago === m));
  const mediosSinCaja = MEDIOS.filter((m) => !mediosConCaja.includes(m));
  const [medioPago, setMedioPago] = useState<MedioPago>(
    cajasActivas[0]?.medioPago ?? "transferencia",
  );
  const cajasDelMedio = cajasActivas.filter((c) => c.medioPago === medioPago);
  const [cajaId, setCajaId] = useState<string | null>(cajasDelMedio[0]?.id ?? null);
  const cajaElegida = cajasDelMedio.find((c) => c.id === cajaId) ?? null;
  const [registrarMovimiento, setRegistrarMovimiento] = useState(cajasActivas.length > 0);
  const mueveCaja = registrarMovimiento && !!cajaElegida;
  const pagaEnArs = mueveCaja && cajaElegida?.moneda === "ars";
  const [subeStock, setSubeStock] = useState(true);
  const [items, setItems] = useState<CompraItem[]>([{ detalle: "", cantidad: 1, costoUsd: 0 }]);
  const [carrito, setCarrito] = useState<ItemCompraStock[]>([]);
  const [adicional, setAdicional] = useState(0);
  const [notas, setNotas] = useState("");
  const [variantes, setVariantes] = useState(stock.variantes);
  const varianteInicial = variantes.find((v) => v.id === varianteInicialId) ?? null;
  const [agregando, setAgregando] = useState<TipoItemCompra | null>(
    varianteInicial
      ? varianteInicial.categoria === "notebook"
        ? "notebook"
        : "celular"
      : categoriaInicialId
        ? "otro"
        : (tipoInicial ?? null),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dolarVenta = useDolar().venta;

  const itemsValidos = items.filter((i) => i.detalle.trim() && i.cantidad > 0);
  const totalLibre = itemsValidos.reduce((a, i) => a + i.cantidad * i.costoUsd, 0);
  const resumen = resumenCompraStock(carrito, adicional);
  const adicionales = prorratearCostos(carrito, adicional);
  const total = subeStock ? resumen.totalUsd : totalLibre;
  const seriesEnStock = useMemo(
    () => [
      ...stock.celulares.map((c) => c.imei).filter((x) => x && x !== "—"),
      ...stock.notebooks.map((n) => n.numeroSerie).filter(Boolean),
      ...seriesOcupadasOtros(stock.otros),
    ],
    [stock.celulares, stock.notebooks, stock.otros],
  );
  const ocupadas = { enStock: seriesEnStock, enCompra: carrito.flatMap(seriesDeItem) };
  const erroresStock = subeStock && carrito.length > 0 ? erroresCompraStock(carrito, seriesEnStock) : [];
  // Toda compra lleva proveedor (también las que suben al stock).
  const motivo = !proveedor.trim()
    ? "Falta el proveedor"
    : subeStock
      ? carrito.length === 0
        ? "Agregá al menos un producto"
        : erroresStock.length > 0
          ? "Hay productos para corregir"
          : null
      : itemsValidos.length === 0 || totalLibre <= 0
        ? "Completá el detalle y el costo"
        : null;
  const unidades = (subeStock ? carrito : itemsValidos).reduce((a, i) => a + i.cantidad, 0);

  const agregar = (...its: ItemCompraStock[]) => setCarrito((p) => [...p, ...its]);
  const itemCelular = (celular: CelularInput): ItemCompraStock => ({
    tipo: "celular",
    detalle: nombreCelular(celular),
    cantidad: 1,
    costoUsd: celular.costoUsd,
    celular,
  });
  const itemNotebook = (notebook: NotebookInput): ItemCompraStock => ({
    tipo: "notebook",
    detalle: [notebook.modelo, notebook.memoria, notebook.almacenamiento].filter(Boolean).join(" "),
    cantidad: 1,
    costoUsd: notebook.costoUsd,
    notebook,
  });
  const updateItem = (idx: number, patch: Partial<CompraItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  function submit() {
    setError(null);
    startTransition(async () => {
      const res = await createCompraAction({
        proveedor: proveedor.trim(),
        items: subeStock ? [] : itemsValidos,
        totalUsd: total,
        // Sin caja no hubo un medio de pago elegido: no se inventa uno.
        medioPago: mueveCaja ? medioPago : "otro",
        ...(mueveCaja && cajaId ? { cajaId } : {}),
        ...(pagaEnArs ? { montoArs: Math.round(total * dolarVenta), cotizacion: dolarVenta } : {}),
        ...(subeStock ? { stock: carrito, costosAdicionalesUsd: adicional } : {}),
        ...(notas.trim() ? { notas: notas.trim() } : {}),
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      onCreate(res.compra);
    });
  }

  const botonesTipo: { tipo: TipoItemCompra; label: string }[] = [
    { tipo: "celular", label: tipoItemLabel.celular },
    { tipo: "notebook", label: tipoItemLabel.notebook },
    { tipo: "repuesto", label: "Repuesto" },
    { tipo: "otro", label: "Otro producto" },
  ];

  const botonesProducto = botonesTipo.map(({ tipo, label }) => (
    <Button key={tipo} size="sm" icon={TIPO_ICONO[tipo]} variant="tonal" onClick={() => setAgregando(tipo)}>
      {label}
    </Button>
  ));
  const botonIa = (
    <Button size="sm" icon={Sparkles} variant="primary" onClick={() => setLeyendoIa(true)}>
      Leer con IA
    </Button>
  );
  const GRILLA_GASTO =
    "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] items-center gap-2.5 px-3 sm:grid-cols-[minmax(0,1fr)_5.5rem_9rem_7.5rem_2.25rem]";

  return (
    <>
    <Dialog
      open={open}
      onClose={onClose}
      size="4xl"
      title="Nueva compra"
      formulario
      compacto
      description="El número se asigna al guardar"
      footer={
        paso === "productos" ? (
          <>
            {motivo && (
              <p className="w-full text-center text-[13px] text-neutral-600 sm:mr-auto sm:w-auto sm:self-center sm:text-start">{motivo}</p>
            )}
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button disabled={!!motivo} onClick={() => setPaso("pago")} variant="primary" fullOnMobile>
              Siguiente: pago
            </Button>
          </>
        ) : (
          <>
            <Button onClick={() => setPaso("productos")} disabled={pending} variant="outline" fullOnMobile>
              Volver
            </Button>
            <Button disabled={!!motivo} loading={pending} onClick={submit} variant="primary" fullOnMobile>
              {pending ? "Guardando…" : `Guardar compra · ${fmtUsd(total)}`}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-center gap-1.5">
          <Button
            size="sm"
            variant={paso === "productos" ? "primary" : "ghost"}
            icon={paso === "pago" ? Check : undefined}
            aria-current={paso === "productos" ? "step" : undefined}
            disabled={pending}
            onClick={() => setPaso("productos")}
          >
            {paso === "productos" ? "1 · Qué compraste" : "Qué compraste"}
          </Button>
          <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-accent" />
          <Button
            size="sm"
            variant={paso === "pago" ? "primary" : "ghost"}
            aria-current={paso === "pago" ? "step" : undefined}
            disabled={!!motivo}
            onClick={() => setPaso("pago")}
          >
            2 · Pago
          </Button>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {paso === "productos" ? (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <Label>¿Qué compraste?</Label>
                <div role="group" aria-label="¿Qué compraste?" className="grid gap-2.5 sm:grid-cols-2">
                  <OpcionTarjeta
                    icon={Package}
                    titulo="Mercadería"
                    detalle="Entra al stock al guardar"
                    activa={subeStock}
                    onClick={() => setSubeStock(true)}
                  />
                  <OpcionTarjeta
                    icon={Receipt}
                    titulo="Un gasto"
                    detalle="No toca el stock"
                    activa={!subeStock}
                    onClick={() => setSubeStock(false)}
                  />
                </div>
              </div>
              <Field label="¿A quién?">
                <Input
                  aria-label="Proveedor"
                  className="!h-[58px]"
                  value={proveedor}
                  onChange={(e) => setProveedor(e.target.value)}
                  placeholder="Nombre del proveedor"
                />
              </Field>
            </div>

            {subeStock ? (
              <section>
                <Label>Productos</Label>
                {carrito.length === 0 ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-accent/25 bg-accent-soft p-5">
                      <p className="text-[15px] font-semibold text-neutral-900">Tengo la lista del proveedor</p>
                      <p className="max-w-[40ch] text-[13px] text-neutral-700">
                        Pegás el mensaje de WhatsApp o el Excel y la IA carga todos los equipos juntos.
                      </p>
                      {botonIa}
                    </div>
                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-neutral-200 bg-white/70 p-5">
                      <p className="text-[15px] font-semibold text-neutral-900">Cargo de a uno</p>
                      <p className="text-[13px] text-neutral-700">Elegí qué es y completá sus datos.</p>
                      <div className="flex flex-wrap justify-center gap-2">{botonesProducto}</div>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-hidden rounded-[14px] border border-neutral-200 bg-white/70">
                    <CarritoCompra
                      items={carrito}
                      iconos={TIPO_ICONO}
                      onQuitarGrupo={(indices) => setCarrito((p) => p.filter((_, i) => !indices.includes(i)))}
                      onQuitarSerie={(idx, serie) => setCarrito((p) => quitarSerie(p, idx, serie))}
                    />
                    <div className="flex flex-wrap items-center justify-center gap-2 border-t border-neutral-200 px-3 py-2.5 text-[13px] text-neutral-600">
                      Agregar
                      {botonesProducto}
                      {botonIa}
                    </div>
                  </div>
                )}
                {erroresStock.length > 0 && (
                  <ul className="mt-3 space-y-1 text-sm text-red-600">
                    {erroresStock.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                )}
              </section>
            ) : (
              <section>
                <Label>Detalle del gasto</Label>
                <div className="overflow-hidden rounded-[14px] border border-neutral-200 bg-white/70">
                  <div
                    aria-hidden
                    className={cn(
                      GRILLA_GASTO,
                      "hidden bg-table-header py-2 text-xs font-bold uppercase text-white sm:grid",
                    )}
                  >
                    <span>Detalle</span>
                    <span>Cant.</span>
                    <span>Costo unit. (U$)</span>
                    <span>Subtotal</span>
                  </div>
                  <div className="divide-y divide-neutral-200">
                    {items.map((item, idx) => (
                      <div key={idx} className={cn(GRILLA_GASTO, "py-2.5")}>
                        <Input
                          aria-label={`Detalle del ítem ${idx + 1}`}
                          className="max-sm:col-span-2"
                          value={item.detalle}
                          onChange={(e) => updateItem(idx, { detalle: e.target.value })}
                          placeholder="Ej. Herramientas, insumos"
                        />
                        <Input
                          aria-label={`Cantidad del ítem ${idx + 1}`}
                          className="!text-center tabular-nums max-sm:row-start-2"
                          type="number"
                          min={1}
                          placeholder="Cant."
                          value={item.cantidad || ""}
                          onChange={(e) => updateItem(idx, { cantidad: Number(e.target.value) })}
                        />
                        <Input
                          aria-label={`Costo unitario en dólares del ítem ${idx + 1}`}
                          className="!text-center tabular-nums max-sm:row-start-2"
                          type="number"
                          min={0}
                          placeholder="U$ 0"
                          value={item.costoUsd || ""}
                          onChange={(e) => updateItem(idx, { costoUsd: Number(e.target.value) })}
                        />
                        <span className="text-[13px] font-semibold tabular-nums max-sm:col-span-2 max-sm:row-start-3 max-sm:text-end">
                          {fmtUsd(item.cantidad * item.costoUsd)}
                        </span>
                        <IconButton
                          aria-label={`Quitar ítem ${idx + 1}`}
                          icon={Trash2}
                          variant="danger-ghost"
                          size="sm"
                          onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                          disabled={items.length === 1}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-center border-t border-neutral-200 py-2.5">
                    <Button
                      size="sm"
                      icon={Plus}
                      onClick={() => setItems((prev) => [...prev, { detalle: "", cantidad: 1, costoUsd: 0 }])}
                      variant="tonal"
                    >
                      Agregar ítem
                    </Button>
                  </div>
                </div>
              </section>
            )}

            {unidades > 0 && (
              <p className="flex items-baseline justify-end gap-2.5 text-[13px] text-neutral-700">
                Subtotal
                <span className="font-grotesk text-xl font-semibold tabular-nums text-neutral-900">
                  {fmtUsd(subeStock ? resumen.subtotalUsd : totalLibre)}
                </span>
              </p>
            )}
          </>
        ) : (
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <div>
                <Label>Total de la compra</Label>
                <div className="rounded-[14px] border border-neutral-200 bg-white/70 px-4 py-3 text-start text-[13px] text-neutral-700">
                  <div className="flex min-h-[34px] items-center justify-between gap-3">
                    <span>
                      Subtotal · {unidades}{" "}
                      {subeStock ? (unidades === 1 ? "producto" : "productos") : unidades === 1 ? "ítem" : "ítems"}
                    </span>
                    <span className="font-medium tabular-nums text-neutral-900">
                      {fmtUsd(subeStock ? resumen.subtotalUsd : totalLibre)}
                    </span>
                  </div>
                  {subeStock && (
                    <div className="flex items-center justify-between gap-3">
                      <label htmlFor="compra-adicional">
                        Envío y otros costos
                        <span className="block text-xs text-neutral-500">Se reparte entre los productos</span>
                      </label>
                      <span className="flex h-[42px] w-36 shrink-0 items-center rounded-[14px] border border-neutral-300 bg-white/70 pl-3.5 text-neutral-500 transition-colors focus-within:border-accent">
                        U$
                        <input
                          id="compra-adicional"
                          type="number"
                          min={0}
                          value={adicional || ""}
                          placeholder="0"
                          onChange={(e) => setAdicional(Math.max(0, Number(e.target.value) || 0))}
                          className="!h-full w-full min-w-0 !border-0 !bg-transparent pl-2 pr-3.5 !text-end font-medium tabular-nums text-neutral-900 outline-none"
                        />
                      </span>
                    </div>
                  )}
                  <div className="mt-2.5 flex items-baseline justify-between gap-3 border-t border-neutral-200 pt-2.5">
                    <span className="text-sm font-semibold text-neutral-900">Total</span>
                    <span className="text-end">
                      <span className="block font-grotesk text-[27px] font-semibold leading-tight tabular-nums text-neutral-900">
                        {fmtUsd(total)}
                      </span>
                      <span className="block text-xs tabular-nums text-neutral-500">
                        ≈ {fmtArs(Math.round(total * dolarVenta))} · dólar {fmtArs(dolarVenta)}
                      </span>
                    </span>
                  </div>
                  {subeStock && resumen.adicionalUsd > 0 && (
                    <div className="mt-2.5 border-t border-neutral-200 pt-2.5">
                      <p className="mb-1.5 text-xs font-medium">Costo final de cada uno</p>
                      <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-neutral-600">
                        {agruparCarrito(carrito).map((g) => (
                          <li key={g.clave} className="flex justify-between gap-3">
                            <span className="min-w-0 truncate" title={g.detalle}>
                              {g.detalle}
                              {g.cantidad > 1 && ` × ${g.cantidad}`}
                            </span>
                            <span className="shrink-0 tabular-nums">
                              {fmtUsd(g.costoUsd)} →{" "}
                              <span className="font-semibold text-neutral-900">
                                {/* El último del grupo: los centavos del redondeo van al primero. */}
                                {fmtUsd1(
                                  costoFinalUnitario(
                                    carrito[g.indices[g.indices.length - 1]],
                                    adicionales[g.indices[g.indices.length - 1]] ?? 0,
                                  ),
                                )}
                              </span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
              <Field label="Notas (opcional)">
                <Textarea
                  aria-label="Notas"
                  value={notas}
                  onChange={(e) => setNotas(e.target.value)}
                  rows={2}
                  placeholder="N.º de factura, quién la retiró…"
                />
              </Field>
            </div>

            <div className="space-y-4">
              <div>
                <Label>¿De dónde salió la plata?</Label>
                <div role="group" aria-label="¿De dónde salió la plata?" className="grid gap-2.5 sm:grid-cols-2">
                  <OpcionTarjeta
                    icon={Wallet}
                    titulo="De una caja"
                    detalle={cajasActivas.length ? "Se descuenta al guardar" : "No tenés cajas activas"}
                    activa={mueveCaja}
                    disabled={cajasActivas.length === 0}
                    onClick={() => setRegistrarMovimiento(true)}
                  />
                  <OpcionTarjeta
                    icon={Ban}
                    titulo="No descontar"
                    detalle="No toca ninguna caja"
                    activa={!mueveCaja}
                    onClick={() => setRegistrarMovimiento(false)}
                  />
                </div>
              </div>
              {mueveCaja && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Medio de pago">
                    <Select
                      aria-label="Medio de pago"
                      value={medioPago}
                      onChange={(e) => {
                        const medio = e.target.value as MedioPago;
                        setMedioPago(medio);
                        setCajaId(cajasActivas.find((c) => c.medioPago === medio)?.id ?? null);
                      }}
                    >
                      {mediosConCaja.map((m) => (
                        <option key={m} value={m}>
                          {medioPagoCfg[m].label}
                        </option>
                      ))}
                      {mediosSinCaja.map((m) => (
                        <option key={m} value={m} disabled>
                          {medioPagoCfg[m].label} (sin caja)
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Caja">
                    <Select aria-label="Caja" value={cajaId ?? ""} onChange={(e) => setCajaId(e.target.value || null)}>
                      {cajasDelMedio.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre} · {c.moneda === "ars" ? "$" : "U$"}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              )}
              {(mueveCaja || cajasActivas.length === 0) && mediosSinCaja.length > 0 && (
                <p className="text-xs text-neutral-500">
                  ¿No está cómo pagaste? Creá esa caja en{" "}
                  <a
                    href="/cajas"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-accent hover:underline"
                  >
                    Cajas
                  </a>
                  .
                </p>
              )}
              <div className="rounded-[14px] border border-accent/25 bg-accent-soft px-4 py-3.5 text-start text-[13px] text-neutral-800">
                <p className="mb-2 font-semibold text-accent">Al guardar</p>
                <ul className="space-y-2 [&_svg]:mt-0.5 [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-accent">
                  <li className="flex gap-2.5">
                    {subeStock ? <Package aria-hidden /> : <Receipt aria-hidden />}
                    <span>
                      {subeStock ? (
                        <>
                          {unidades === 1 ? "Entra" : "Entran"}{" "}
                          <b className="font-semibold">
                            {unidades} {unidades === 1 ? "producto" : "productos"}
                          </b>{" "}
                          al stock
                        </>
                      ) : (
                        "Se registra un gasto. El stock no cambia"
                      )}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    {mueveCaja ? <Wallet aria-hidden /> : <Ban aria-hidden />}
                    <span>
                      {mueveCaja ? (
                        <>
                          Salen{" "}
                          <b className="font-semibold tabular-nums">
                            {pagaEnArs ? fmtArs(Math.round(total * dolarVenta)) : fmtUsd(total)}
                          </b>{" "}
                          de {cajaElegida?.nombre}
                        </>
                      ) : (
                        "No se mueve plata de ninguna caja"
                      )}
                    </span>
                  </li>
                  <li className="flex gap-2.5">
                    <Check aria-hidden />
                    <span>
                      Queda la compra a <b className="font-semibold">{proveedor.trim()}</b>, como{" "}
                      {subeStock ? "recibida" : "pendiente hasta que la marques recibida"}
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </Dialog>

    <LeerConIaDialog
      key={leyendoIa ? "ia-abierto" : "ia-cerrado"}
      open={leyendoIa}
      onClose={() => setLeyendoIa(false)}
      cupo={cupoIa}
      onCupo={onCupoIa}
      variantes={variantes}
      onVarianteCreada={(v) => setVariantes((p) => [...p, v])}
      seriesEnStock={seriesEnStock}
      seriesEnCompra={ocupadas.enCompra}
      onAgregar={(nuevos) => setCarrito((p) => [...p, ...nuevos])}
    />
    <CelularFormDialog
      key={agregando === "celular" ? `cc-${carrito.length}` : "cc0"}
      modoCompra
      celular={null}
      variantes={variantes}
      unidades={stock.celulares}
      varianteInicialId={varianteInicial?.categoria === "celular" ? varianteInicial.id : null}
      open={agregando === "celular"}
      onClose={() => setAgregando(null)}
      onVarianteCreada={(v) => setVariantes((p) => [...p, v])}
      puedeVerCosto
      ocupadas={ocupadas}
      onSubmit={(data) => agregar(itemCelular(data))}
      onSubmitVarios={(xs) => agregar(...xs.map(itemCelular))}
    />
    <NotebookFormDialog
      key={agregando === "notebook" ? `cn-${carrito.length}` : "cn0"}
      modoCompra
      notebook={null}
      variantes={variantes}
      unidades={stock.notebooks}
      varianteInicialId={varianteInicial?.categoria === "notebook" ? varianteInicial.id : null}
      open={agregando === "notebook"}
      onClose={() => setAgregando(null)}
      onVarianteCreada={(v) => setVariantes((p) => [...p, v])}
      puedeVerCosto
      ocupadas={ocupadas}
      onSubmit={(data) => agregar(itemNotebook(data))}
      onSubmitVarios={(xs) => agregar(...xs.map(itemNotebook))}
    />
    <IngresoDialog
      key={agregando === "repuesto" ? `cr-${carrito.length}` : "cr0"}
      modoCompra
      open={agregando === "repuesto"}
      onClose={() => setAgregando(null)}
      titulo="repuesto"
      existentes={stock.repuestos.map((r) => ({ id: r.id, label: `${r.nombre} · ${r.modelo}` }))}
      onIngreso={(id, cantidad, precio) => {
        const r = stock.repuestos.find((x) => x.id === id);
        agregar({ tipo: "repuesto", detalle: r?.nombre ?? "Repuesto", cantidad, costoUsd: precio, repuestoId: id });
      }}
      onNuevo={(nombre, precio, cantidad) =>
        agregar({ tipo: "repuesto", detalle: nombre, cantidad, costoUsd: precio, nombre })
      }
    />
    <IngresoDialog
      key={agregando === "otro" ? `co-${carrito.length}` : "co0"}
      modoCompra
      open={agregando === "otro"}
      onClose={() => setAgregando(null)}
      titulo="producto"
      categoria
      categoriaInicial={categoriaInicialId ?? undefined}
      onTipoFijo={(t) => setAgregando(t)}
      ocupadas={ocupadas}
      existentes={stock.otros.map((o) => ({ id: o.id, label: o.nombre, serializado: o.serializado, categoriaId: o.categoriaId }))}
      onIngreso={(id, cantidad, precio, unidades) => {
        const o = stock.otros.find((x) => x.id === id);
        agregar({ tipo: "otro", detalle: o?.nombre ?? "Producto", cantidad, costoUsd: precio, otroId: id, unidades });
      }}
      onNuevo={(nombre, precio, cantidad, cat, unidades, precioVenta, condicion, garantia) =>
        agregar({
          tipo: "otro",
          detalle: nombre,
          cantidad,
          costoUsd: precio,
          nuevo: { nombre, categoriaId: cat ?? "", condicion, precioVenta: precioVenta ?? 0, garantia },
          unidades,
        })
      }
    />
    </>
  );
}
