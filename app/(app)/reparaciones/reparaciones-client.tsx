"use client";

import { IconoCategoria } from "@/components/ui/icono-categoria";
import { TiendaTag } from "@/components/ui/tienda-tag";
import { SenaTurnoFields } from "@/components/agenda/agendar-dialog";
import { senaEnCaja, type SenaCaja } from "@/lib/pedidos";
import { aCobrarAlEntregar, pagoDeSena } from "@/lib/reparaciones";
import { TIENDA_NOMBRE_MAX } from "@/lib/tiendas";

import { InputFecha } from "@/components/ui/input-fecha";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { rentabilidadTicket, precioUsdDesde, usdAArs, type MonedaPrecio } from "@/lib/reparaciones";
import { CampoPrecioMoneda, EquivalenteArs } from "@/components/reparaciones/precio-moneda";
import { MenuAcciones } from "@/components/ui/menu-acciones";
import {
  Plus,
  Wrench,
  ArrowRight,
  Check,
  FileText,
  Receipt,
  FileCheck2,
  ClipboardCheck,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, IconButton } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, GrillaCampos, Input, Select, Textarea } from "@/components/ui/field";
import { StatCard } from "@/components/ui/stat-card";
import { ChecklistEditor, CHECKLIST_VACIO } from "@/components/ui/checklist-editor";
import { Tabs } from "@/components/ui/tabs";
import { SeccionTabla } from "@/components/ui/seccion-tabla";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { ClientePicker } from "@/components/ui/cliente-picker";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ServiciosCatalogo } from "@/components/servicios-catalogo";
import { CrearServiciosDialog } from "@/components/onboarding/crear-servicios-dialog";
import { RepairsChart } from "@/components/dashboard/repairs-chart";
import { ReparacionesSplit } from "@/components/dashboard/reparaciones-split";
import {
  ReciboImprimir,
  ReciboCampos,
  ReciboLineas,
  ReciboChecklist,
  ReciboNota,
  ReciboFirmas,
} from "@/components/recibos/recibo";
import { TICKET_FLOW, nextTicketStatus, ticketStatus, dotClass, chipTonoClass, medioPago as medioPagoCfg, MEDIOS_CAJA } from "@/lib/status";
import { fmtUsd, fmtArs, fmtNum, fmtDateSlash, nombrePropio } from "@/lib/format";
import { GHOST_STRIPES } from "@/lib/chart";
import { calcularRestante, saldarUltimoPago, montoConRecargo, montoDoblePago } from "@/lib/ventas";
import { MontoDoble } from "@/components/ui/monto-doble";
import { useDolar } from "@/lib/dolar";
import { useRealtime } from "@/components/notifications/realtime-provider";
import type {
  Caja,
  Checklist,
  ClienteOpcion,
  ClienteSeleccion,
  MedioPago,
  MedioPagoVenta,
  Pago,
  Repuesto,
  Servicio,
  Ticket,
  Tienda,
  TiendaSeleccion,
  Turno,
  TicketServicio,
  TicketStatus,
} from "@/lib/types";
import type { Negocio } from "@/lib/db/configuracion";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { errorClienteNuevo } from "@/lib/clientes";
import { filterPill, thDivider } from "@/lib/ui-styles";
import { DATE_PRESETS, hoyISO, presetRange, type DatePreset } from "@/lib/date-presets";
import {
  addTicketItemAction,
  createTicketAction,
  entregarTicketAction,
  removeTicketItemAction,
  saveServicioAction,
  setChecklistEgresoAction,
  setTicketEstadoAction,
  updateTicketItemPrecioAction,
  deleteTicketAction,
  registrarSenaTicketAction,
  setTicketContabilizadoAction,
} from "./actions";
import { CheckContable, FILA_CONTABILIZADA } from "@/components/ui/check-contable";

/** Fila de `ReciboLineas` para un ítem de ticket -- misma garantía/cantidad
 * en Ingreso, Presupuesto y Egreso, para no repetir el mapeo 3 veces. */
function lineaDeItem(s: TicketServicio) {
  return {
    detalle: s.nombre,
    cantidad: s.cantidad,
    montoUsd: s.precioUsd * (s.cantidad ?? 1),
    garantia: s.garantiaDias !== undefined ? `${s.garantiaDias} días` : "—",
  };
}

/** Igual que `lineaDeItem` pero sin columna Garantía -- Repuestos/Ítems
 * extra del Presupuesto no tienen garantía de catálogo, a diferencia de
 * Servicios (que sí, ver `lineaDeItem`). */
function lineaSinGarantia(s: TicketServicio) {
  return {
    detalle: s.nombre,
    cantidad: s.cantidad,
    montoUsd: s.precioUsd * (s.cantidad ?? 1),
  };
}

/** Ticket de egreso, hoja 1: equipo + servicios + forma de pago + firmas --
 * la firma queda arriba, en la primera hoja impresa. La hoja 2 (checklist)
 * la pasa el `ReciboImprimir` vía `paginas` -- por eso lleva `sinFirmas`. */
function egresoHoja1(ticket: Ticket, negocio: Negocio) {
  return (
    <>
      <div className="mt-10 print:break-inside-avoid-page">
        <p className="mb-3 border-b border-accent/20 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-accent">
          Información del equipo
        </p>
        <div className="grid grid-cols-2 gap-x-8">
          <ReciboCampos
            className=""
            variant="inline"
            separadores
            filas={[
              ["Marca", ticket.marca || "—"],
              ["Modelo", ticket.equipo],
              ["Serial / IMEI", ticket.imei],
            ]}
          />
          <ReciboCampos
            className=""
            variant="inline"
            separadores
            filas={[
              ["Reparación solicitada", ticket.reparacionSolicitada || "—"],
              ["Falla declarada", ticket.falla],
              ["Clave / código", ticket.claveCodigo || "—"],
            ]}
          />
        </div>
        <ReciboCampos
          className="mt-3"
          variant="inline"
          filas={[["Observaciones", ticket.descripcionEquipo || "—"]]}
        />
      </div>
      {ticket.servicios.length > 0 && (
        <ReciboLineas
          titulo="Servicios realizados"
          lineas={ticket.servicios.map(lineaDeItem)}
          total={ticket.presupuestoUsd}
        />
      )}
      {ticket.pagos && ticket.pagos.length > 0 && (
        <ReciboLineas
          titulo="Forma de pago"
          lineas={ticket.pagos.map((p) => ({
            detalle: medioPagoCfg[p.medio].label,
            montoUsd: p.montoUsd,
            // Lo que se cobró (snapshot en pesos), nunca el dólar de hoy.
            montoLabel: <MontoDoble monto={montoDoblePago(p)} />,
          }))}
          total={ticket.pagos.reduce((a, p) => a + p.montoUsd, 0)}
        />
      )}
      <div className="mt-10 print:break-inside-avoid-page">
        <ReciboFirmas negocio={negocio} />
      </div>
    </>
  );
}

/** Ticket de egreso, hoja 2: checklist + letra chica. */
function egresoHoja2(ticket: Ticket, negocio: Negocio) {
  return (
    <>
      {ticket.checklistEgreso && (
        <ReciboChecklist titulo="Checklist de egreso" checklist={ticket.checklistEgreso} />
      )}
      <ReciboNota titulo="Términos y condiciones" texto={negocio.reparacionTerminosEgreso} />
      <ReciboNota titulo="Aclaraciones" texto={negocio.reparacionAclaracionesEgreso} />
    </>
  );
}

function matchesQuery(t: Ticket, q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  // "#128" / "128" (deep link de "Mis tickets" del dashboard de técnico)
  const idNeedle = needle.replace(/^#/, "");
  return (
    String(t.id) === idNeedle ||
    t.cliente.toLowerCase().includes(needle) ||
    t.equipo.toLowerCase().includes(needle) ||
    t.falla.toLowerCase().includes(needle) ||
    t.imei.toLowerCase().includes(needle)
  );
}

export function ReparacionesClient({
  initialTickets,
  initialServicios,
  repuestos,
  tecnicos,
  clientesOpciones,
  cajas,
  negocio,
  user,
  tiendas = [],
  turnoOrigen = null,
}: {
  tiendas?: Tienda[];
  /** «Pasar a reparación»: turno de la Agenda que precarga Nuevo ticket. */
  turnoOrigen?: Turno | null;
  initialTickets: Ticket[];
  initialServicios: Servicio[];
  repuestos: Repuesto[];
  tecnicos: { id: string; nombre: string }[];
  clientesOpciones: ClienteOpcion[];
  cajas: Caja[];
  negocio: Negocio;
  user: SessionUser;
}) {
  const { publish } = useRealtime();
  const actor = user.nombre;
  const esAdmin = tieneRol(user, "admin");
  // Costo y ganancia: admin y técnico (al vendedor ni le viaja el costo).
  const puedeVerCosto = tieneRol(user, "admin", "tecnico");
  const [list, setList] = useState<Ticket[]>(initialTickets);
  /** Check «CONTAB» (optimista; si la action falla, vuelve atrás). */
  const toggleContab = (id: number, valor: boolean) => {
    const poner = (v: boolean) =>
      setList((l) => l.map((t) => (t.id === id ? { ...t, contabilizado: v } : t)));
    poner(valor);
    setTicketContabilizadoAction(id, valor).catch(() => {
      poner(!valor);
      window.alert(`No se pudo guardar el check del ticket #${id}. Probá de nuevo.`);
    });
  };
  const [tecFilter, setTecFilter] = useState("todos");
  const [estFilter, setEstFilter] = useState<"todos" | TicketStatus>("todos");
  const [datePreset, setDatePreset] = useState<DatePreset>("todos");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [q, setQ] = useState(useSearchParams().get("q") ?? "");
  const [openId, setOpenId] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [creating, setCreating] = useState(!!turnoOrigen);
  const [senando, setSenando] = useState<Ticket | null>(null);
  const [vista, setVista] = useState<"tickets" | "servicios">(
    useSearchParams().get("vista") === "servicios" ? "servicios" : "tickets",
  );
  const [creandoServicios, setCreandoServicios] = useState(false);
  const [recibo, setRecibo] = useState<{
    ticket: Ticket;
    tipo: "ingreso" | "presupuesto" | "egreso";
    /** Presupuesto «en pesos»: cotización con la que se imprime. */
    cotizacionArs?: number;
  } | null>(null);
  const [checklistEgresoTicket, setChecklistEgresoTicket] = useState<Ticket | null>(null);
  const [entregando, setEntregando] = useState<Ticket | null>(null);
  const dolarVenta = useDolar().venta;
  const [agregandoItemA, setAgregandoItemA] = useState<Ticket | null>(null);
  const [editandoPrecio, setEditandoPrecio] = useState<{
    ticketId: number;
    index: number;
    valor: string;
    moneda: MonedaPrecio;
  } | null>(null);

  useEffect(() => {
    setEditandoPrecio(null);
  }, [openId]);

  const searchParams = useSearchParams();
  const router = useRouter();

  // ?accion=nuevo-ticket: el buscador global (CommandPalette) navega acá con
  // ese param. Efecto (no useState inicial) para que también funcione estando
  // ya parado en /reparaciones -- el componente no se remonta en la misma ruta.
  useEffect(() => {
    if (searchParams.get("accion") !== "nuevo-ticket") return;
    setCreating(true);
    router.replace("/reparaciones"); // limpia el param -- evita reabrir con back/refresh
  }, [searchParams, router]);

  // ?accion=nuevos-servicios (checklist de Bienvenida): pestaña Servicios con
  // el alta de varios servicios abierta. Limpia solo `accion` -- `?onboarding=`
  // tiene que quedar para que al guardar vuelva a los primeros pasos.
  useEffect(() => {
    if (searchParams.get("accion") !== "nuevos-servicios") return;
    setVista("servicios");
    setCreandoServicios(true);
    const resto = new URLSearchParams(searchParams.toString());
    resto.delete("accion");
    router.replace(resto.size ? `/reparaciones?${resto}` : "/reparaciones");
  }, [searchParams, router]);

  // ?q= (búsqueda global): prefildea el filtro de la tabla. Efecto además del
  // useState inicial para que también funcione ya parado en /reparaciones
  // (sin remount). No se limpia el param: el filtro queda en la URL.
  useEffect(() => {
    const qParam = searchParams.get("q");
    if (qParam) setQ(qParam);
  }, [searchParams]);

  // ?estado= (deep link del widget "Taller" del dashboard): filtra la tabla
  // por ese estado. Mismo patrón que el ?q= de arriba -- el valor se valida
  // contra TICKET_FLOW para no fabricar un estado inexistente.
  useEffect(() => {
    const estadoParam = searchParams.get("estado");
    if (estadoParam && (TICKET_FLOW as readonly string[]).includes(estadoParam)) {
      setEstFilter(estadoParam as "todos" | TicketStatus);
    }
  }, [searchParams]);

  const clientesPorId = useMemo(
    () => new Map(clientesOpciones.map((c) => [c.id, c])),
    [clientesOpciones],
  );
  const [, startTransition] = useTransition();

  const range =
    datePreset === "personalizado"
      ? { desde, hasta }
      : (presetRange(datePreset) ?? { desde: "", hasta: "" });

  const enRango = useMemo(
    () =>
      list.filter(
        (t) =>
          (!range.desde || t.fechaISO >= range.desde) &&
          (!range.hasta || t.fechaISO <= range.hasta),
      ),
    [list, range.desde, range.hasta],
  );

  const filtered = useMemo(
    () =>
      enRango.filter(
        (t) =>
          (tecFilter === "todos" ||
            (tecFilter === "sin" ? !t.tecnico : t.tecnico === tecFilter)) &&
          (estFilter === "todos" || t.estado === estFilter) &&
          matchesQuery(t, q),
      ),
    [enRango, tecFilter, estFilter, q],
  );

  const open = list.find((t) => t.id === openId) ?? null;

  function aplicarEstado(id: number, estado: TicketStatus) {
    startTransition(async () => {
      const actualizado = await setTicketEstadoAction(id, estado);
      setList((prev) => prev.map((t) => (t.id === id ? actualizado : t)));
      if (estado === "listo")
        publish({ type: "ticket_ready", actor, ticket: id, model: actualizado.equipo });
      if (estado === "aprobado")
        publish({
          type: "repair_approved",
          actor,
          ticket: id,
          amountUsd: actualizado.presupuestoUsd,
        });
    });
  }

  function eliminarTicket(id: number) {
    const t = list.find((x) => x.id === id);
    setList((prev) => prev.filter((t) => t.id !== id));
    setOpenId(null);
    setConfirmDelete(false);
    startTransition(async () => {
      await deleteTicketAction(id);
    });
    if (t) {
      publish({
        type: "item_deleted",
        actor,
        entity: "Ticket",
        label: `#${t.id} · ${t.equipo}`,
      });
    }
  }

  function advance(id: number) {
    const t = list.find((x) => x.id === id);
    if (!t) return;
    const next = nextTicketStatus(t.estado);
    if (next) aplicarEstado(id, next);
  }

  function guardarChecklistEgreso(id: number, checklist: Checklist) {
    setChecklistEgresoTicket(null);
    startTransition(async () => {
      const actualizado = await setChecklistEgresoAction(id, checklist);
      setList((prev) => prev.map((t) => (t.id === id ? actualizado : t)));
    });
  }

  function agregarItem(id: number, item: TicketServicio) {
    setAgregandoItemA(null);
    startTransition(async () => {
      const actualizado = await addTicketItemAction(id, item);
      setList((prev) => prev.map((t) => (t.id === id ? actualizado : t)));
    });
  }

  function quitarItem(id: number, index: number) {
    startTransition(async () => {
      const actualizado = await removeTicketItemAction(id, index);
      setList((prev) => prev.map((t) => (t.id === id ? actualizado : t)));
    });
  }

  function guardarPrecio() {
    if (!editandoPrecio) return;
    // Se tipea en U$ o en $; se guarda siempre en U$ (cotización de ahora).
    const valor = precioUsdDesde(
      Number(editandoPrecio.valor),
      editandoPrecio.moneda,
      dolarVenta,
    );
    if (!Number.isFinite(valor) || valor < 0) return;
    const { ticketId, index } = editandoPrecio;
    setEditandoPrecio(null);
    startTransition(async () => {
      const actualizado = await updateTicketItemPrecioAction(ticketId, index, valor);
      setList((prev) => prev.map((t) => (t.id === ticketId ? actualizado : t)));
    });
  }

  const counts = TICKET_FLOW.map((s) => ({
    s,
    n: list.filter((t) => t.estado === s).length,
  }));

  return (
    <>
      <SeccionTabla
        id="reparaciones"
        columnasTarjetas={8}
        graficos={
          <>
            <ReparacionesSplit tickets={enRango} />
            <RepairsChart tickets={enRango} />
          </>
        }
        tarjetas={
          <>
            {/* En mobile, 8 tarjetas son demasiadas: desplegable equivalente */}
            <Select
              value={estFilter}
              onChange={(e) =>
                setEstFilter(e.target.value as "todos" | TicketStatus)
              }
              className={cn("col-span-2 w-full sm:hidden", filterPill)}
              aria-label="Filtrar por estado"
            >
              <option value="todos">Todos los estados ({list.length})</option>
              {counts.map(({ s, n }) => (
                <option key={s} value={s}>
                  {ticketStatus[s].label} ({n})
                </option>
              ))}
            </Select>
            {counts.map(({ s, n }) => (
              <StatCard
                key={s}
                align="left"
                label={ticketStatus[s].label}
                value={n}
                active={estFilter === s}
                onClick={() => setEstFilter(estFilter === s ? "todos" : s)}
                className="hidden sm:block"
              />
            ))}
          </>
        }
        filtros={
          <BarraFiltros
            contadorFiltros={
              (tecFilter !== "todos" ? 1 : 0) +
              (estFilter !== "todos" ? 1 : 0) +
              (datePreset !== "todos" ? 1 : 0) +
              (q ? 1 : 0)
            }
            tabs={
              <Tabs
                value={vista}
                onChange={setVista}
                className="w-full justify-between md:w-auto md:justify-start"
                options={[
                  { value: "tickets", label: "Tickets", count: list.length },
                  { value: "servicios", label: "Servicios" },
                ]}
              />
            }
            busqueda={
              vista === "tickets" ? (
                <div className="relative w-full md:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <Input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Buscar por cliente, equipo o IMEI…"
                    className={cn("w-full pl-9", filterPill)}
                    aria-label="Buscar tickets"
                  />
                </div>
              ) : undefined
            }
            filtros={
              vista === "tickets" ? (
                <>
                  <Select
                    value={tecFilter}
                    onChange={(e) => setTecFilter(e.target.value)}
                    className={cn("w-full md:w-52", filterPill)}
                    aria-label="Filtrar por técnico"
                  >
                    <option value="todos">Todos los técnicos</option>
                    <option value="sin">Sin asignar</option>
                    {tecnicos.map((t) => (
                      <option key={t.id} value={t.nombre}>
                        {t.nombre}
                      </option>
                    ))}
                  </Select>
                  {/* En mobile el estado ya se filtra con el desplegable del
                      pipeline de arriba -- este queda solo de sm en adelante. */}
                  <Select
                    value={estFilter}
                    onChange={(e) =>
                      setEstFilter(e.target.value as "todos" | TicketStatus)
                    }
                    className={cn("hidden sm:block sm:w-52", filterPill)}
                    aria-label="Filtrar por estado"
                  >
                    <option value="todos">Todos los estados</option>
                    {TICKET_FLOW.map((s) => (
                      <option key={s} value={s}>
                        {ticketStatus[s].label}
                      </option>
                    ))}
                  </Select>
                  <Select
                    value={datePreset}
                    onChange={(e) => setDatePreset(e.target.value as DatePreset)}
                    className={cn("w-full md:w-44", filterPill)}
                    aria-label="Filtrar por fecha"
                  >
                    {DATE_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </Select>
                  {datePreset === "personalizado" && (
                    <div className="flex items-center gap-2">
                      <InputFecha
                        value={desde}
                        onChange={(v) => setDesde(v)}
                        className="w-full md:w-36"
                        inputClassName={filterPill}
                        aria-label="Desde"
                      />
                      <span className="text-xs text-neutral-400">a</span>
                      <InputFecha
                        value={hasta}
                        onChange={(v) => setHasta(v)}
                        className="w-full md:w-36"
                        inputClassName={filterPill}
                        aria-label="Hasta"
                      />
                    </div>
                  )}
                  {datePreset !== "todos" && (
                    <button
                      onClick={() => {
                        setDatePreset("todos");
                        setDesde("");
                        setHasta("");
                      }}
                      className="text-xs text-neutral-400 hover:text-neutral-600"
                    >
                      limpiar fecha
                    </button>
                  )}
                </>
              ) : undefined
            }
            accion={
              vista === "tickets" ? (
                <Button icon={Plus}
                  onClick={() => setCreating(true)}
                  variant="tonal" fullOnMobile
                >
                  Nuevo ticket
                </Button>
              ) : undefined
            }
          />
        }
      >

        {vista === "servicios" ? (
          <ServiciosCatalogo
            initialServicios={initialServicios}
            onSave={saveServicioAction}
          />
        ) : (
          <>
        <div className="space-y-2 md:hidden">
          {filtered.map((t) => (
            <Card
              key={t.id}
              onClick={() => setOpenId(t.id)}
              className="cursor-pointer overflow-hidden p-0"
            >
              <div className="flex items-center justify-between gap-2 bg-table-header px-4 py-2 text-white">
                <span className="text-sm font-semibold">#{t.id}</span>
                <span className="text-xs text-white/70">{t.ingreso}</span>
              </div>

              <div className="flex items-stretch gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-neutral-900">{nombrePropio(t.cliente)}</p>
                  {tiendas.length > 0 && (
                    <TiendaTag nombre={t.tienda ?? negocio.nombre ?? "Principal"} chica className="mt-0.5" />
                  )}
                  <p className="mt-0.5 truncate text-xs text-neutral-500">
                    {t.equipo} · {t.falla}
                  </p>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-400">
                    <span>{t.tecnico ?? "Sin asignar"}</span>
                    <ChipEstadoTicket estado={t.estado} />
                  </div>
                </div>

                <div className="flex shrink-0 items-center border-l border-neutral-100 pl-3">
                  <p className="text-base font-semibold tabular-nums">
                    {t.presupuestoUsd ? fmtUsd(t.presupuestoUsd) : "—"}
                  </p>
                </div>
              </div>
            </Card>
          ))}
          {filtered.length === 0 && (
            <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-400">
              No hay tickets con estos filtros.
            </p>
          )}
        </div>
        <Card className="hidden overflow-hidden md:block">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-neutral-100 text-xs text-neutral-400">
                <th className={cn("w-px whitespace-nowrap px-3 py-3 text-center", thDivider)}>
                  Contab
                </th>
                <th className={cn("w-[84px] px-3 py-3 text-center", thDivider)}>
                  Ticket
                </th>
                <th className={cn("w-[170px] px-3 py-3 text-center", thDivider)}>
                  Cliente
                </th>
                <th className={cn("px-5 py-3 text-center", thDivider)}>
                  Equipo
                </th>
                <th className={cn("w-[110px] px-3 py-3 text-center", thDivider)}>
                  Técnico
                </th>
                <th className={cn("w-[110px] px-3 py-3 text-center", thDivider)}>
                  Presupuesto
                </th>
                <th className="px-5 py-3 text-center">Estado</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => setOpenId(t.id)}
                  className={cn(
                    "cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50",
                    t.contabilizado && FILA_CONTABILIZADA,
                  )}
                >
                  <td className="w-px whitespace-nowrap px-3 py-2 text-center">
                    <CheckContable
                      marcado={!!t.contabilizado}
                      onChange={(valor) => toggleContab(t.id, valor)}
                      puedeEditar={esAdmin}
                      label={`Ticket #${t.id}`}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center font-medium text-neutral-500">
                    #{t.id}
                    <span className="block text-xs font-normal text-neutral-400">
                      {t.ingreso}
                    </span>
                  </td>
                  <td className="w-[170px] max-w-[170px] px-3 py-2">
                    <span className="flex min-w-0 flex-col items-center gap-0.5">
                      <span className="block max-w-full truncate" title={t.cliente}>
                        {nombrePropio(t.cliente)}
                      </span>
                      {tiendas.length > 0 && (
                        <TiendaTag nombre={t.tienda ?? negocio.nombre ?? "Principal"} chica />
                      )}
                    </span>
                  </td>
                  <td
                    className="w-full max-w-0 px-5 py-2 text-[13px] leading-snug"
                    style={AL_PRINCIPIO}
                  >
                    <span
                      className="block truncate text-neutral-800"
                      title={[t.equipo, t.imei].filter(Boolean).join(" · ")}
                    >
                      <IconoCategoria categoria="celular" className="mr-1.5 inline-block align-[-2px]" />
                      {t.equipo}
                      {t.imei && t.imei !== "—" && (
                        <span className="ml-1 font-mono text-[11px] text-neutral-500">({t.imei})</span>
                      )}
                    </span>
                    {(t.falla || t.reparacionSolicitada) && (
                      <span
                        className="block truncate text-[11px] text-neutral-500"
                        title={t.falla || t.reparacionSolicitada}
                      >
                        {t.falla || t.reparacionSolicitada}
                      </span>
                    )}
                  </td>
                  <td className="max-w-[110px] truncate px-3 py-2 text-center text-[13px]" title={t.tecnico ?? undefined}>
                    {t.tecnico ?? (
                      <span className="text-neutral-400">Sin asignar</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-center font-semibold tabular-nums">
                    {t.presupuestoUsd ? fmtUsd(t.presupuestoUsd) : "—"}
                  </td>
                  <td className="px-5 py-2 text-center">
                    <ChipEstadoTicket estado={t.estado} />
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-sm text-neutral-400"
                  >
                    No hay tickets con estos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
        </>
        )}
      </SeccionTabla>

      {/* Detalle */}
      <Dialog
        open={!!open}
        onClose={() => setOpenId(null)}
        size="3xl"
        title={open ? `Ticket #${open.id} · ${open.equipo}` : ""}
        description={open ? `${nombrePropio(open.cliente)} · ingresó ${open.ingreso}` : ""}
        footer={
          open && (
            <>
              {esAdmin && (
                <Button icon={Trash2}
                  onClick={() => setConfirmDelete(true)}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Eliminar ticket
                </Button>
              )}
              {/* Documentos del ticket, contraídos en un menú al lado de Cerrar. */}
              <MenuAcciones
                texto="Documentos"
                label={`Documentos del ticket #${open.id}`}
                fullOnMobile
                acciones={[
                  {
                    label: "Ticket de ingreso",
                    icon: FileText,
                    onClick: () => setRecibo({ ticket: open, tipo: "ingreso" }),
                  },
                  ...(open.servicios.length > 0
                    ? [
                        {
                          label: "Presupuesto en dólares",
                          icon: Receipt,
                          onClick: () => setRecibo({ ticket: open, tipo: "presupuesto" }),
                        },
                        {
                          label: "Presupuesto en pesos",
                          icon: Receipt,
                          onClick: () =>
                            setRecibo({ ticket: open, tipo: "presupuesto", cotizacionArs: dolarVenta }),
                        },
                      ]
                    : []),
                  ...(["listo", "entregado"].includes(open.estado)
                    ? [
                        open.checklistEgreso
                          ? {
                              label: "Ticket de egreso",
                              icon: FileCheck2,
                              onClick: () => setRecibo({ ticket: open, tipo: "egreso" }),
                            }
                          : {
                              // Sin checklist de egreso no hay ticket de egreso: lo abre para completarlo.
                              label: "Ticket de egreso (completar checklist)",
                              icon: FileCheck2,
                              onClick: () => setChecklistEgresoTicket(open),
                            },
                      ]
                    : []),
                  {
                    label: open.checklistEgreso ? "Editar checklist de egreso" : "Checklist de egreso",
                    icon: ClipboardCheck,
                    onClick: () => setChecklistEgresoTicket(open),
                  },
                ]}
              />
              <Button
                onClick={() => setOpenId(null)}
                variant="outline" fullOnMobile
              >
                Cerrar
              </Button>
              {open.estado !== "listo" && open.estado !== "entregado" && (
                <Button
                  onClick={() =>
                    ["en_reparacion", "esperando_repuesto"].includes(open.estado)
                      ? aplicarEstado(open.id, "listo")
                      : advance(open.id)
                  }
                  variant="primary" fullOnMobile
                >
                  {["en_reparacion", "esperando_repuesto"].includes(open.estado) ? (
                    <>Marcar listo</>
                  ) : (
                    <>
                      Avanzar a{" "}
                      {ticketStatus[nextTicketStatus(open.estado)!]?.label}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              )}
              {open.estado === "listo" && (
                <Button
                  onClick={() => setEntregando(open)}
                  variant="primary" fullOnMobile
                >
                  Entregar equipo <ArrowRight className="h-4 w-4" />
                </Button>
              )}
            </>
          )
        }
      >
        {open && (
          <div className="space-y-4">
            <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
              <div className="space-y-4">
            <div>
              <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Información general
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Card className="flex flex-col p-2 text-center">
                  <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    IMEI
                  </p>
                  <p className="flex flex-1 items-center justify-center pt-1.5 text-sm font-normal text-neutral-600"><span className="truncate">
                    {open.imei}
                  </span></p>
                </Card>
                <Card className="flex flex-col p-2 text-center">
                  <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    Estado
                  </p>
                  <div className="flex flex-1 items-center justify-center pt-1.5">
                    <ChipEstadoTicket estado={open.estado} />
                  </div>
                </Card>
                {open.claveCodigo && (
                  <Card className="col-span-2 flex flex-col p-2 text-center">
                    <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Clave / código
                    </p>
                    <p className="flex flex-1 items-center justify-center pt-1.5 text-sm font-normal text-neutral-600"><span className="truncate">
                      {open.claveCodigo}
                    </span></p>
                  </Card>
                )}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <Card className="flex flex-col p-3">
                  <p className="font-grotesk border-b border-neutral-300 pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    Falla reportada
                  </p>
                  <p className="flex flex-1 items-center justify-center pt-1 text-center text-[12px] leading-snug text-neutral-600">{open.falla}</p>
                </Card>
                {open.reparacionSolicitada && (
                  <Card className="flex flex-col p-3">
                    <p className="font-grotesk border-b border-neutral-300 pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Reparación solicitada
                    </p>
                    <p className="flex flex-1 items-center justify-center pt-1 text-center text-[12px] leading-snug text-neutral-600">
                      {open.reparacionSolicitada}
                    </p>
                  </Card>
                )}
                {open.descripcionEquipo && (
                  <Card className="col-span-2 flex flex-col p-3">
                    <p className="font-grotesk border-b border-neutral-300 pb-1 text-center text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      Observaciones
                    </p>
                    <p className="flex flex-1 items-center justify-center pt-1 text-center text-[12px] leading-snug text-neutral-600">
                      {open.descripcionEquipo}
                    </p>
                  </Card>
                )}
              </div>
            </div>

            {/* stepper */}
            <div>
              <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Progreso
              </p>
              {(() => {
                const cur = TICKET_FLOW.indexOf(open.estado);
                const pct = Math.round((cur / (TICKET_FLOW.length - 1)) * 100);
                return (
                  <div className="mb-2.5">
                    <div
                      className="h-2 overflow-hidden rounded-full"
                      style={{ background: GHOST_STRIPES }}
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      aria-label="Progreso de la reparación"
                    >
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-300"
                        style={{ width: `${Math.max(pct, 4)}%` }}
                      />
                    </div>
                    <p className="mt-1 text-center text-[11px] tabular-nums text-neutral-500">
                      Paso {cur + 1} de {TICKET_FLOW.length} · {pct} %
                    </p>
                  </div>
                );
              })()}
              <ol className="flex flex-wrap justify-center gap-1.5">
                {TICKET_FLOW.map((s) => {
                  const idx = TICKET_FLOW.indexOf(s);
                  const cur = TICKET_FLOW.indexOf(open.estado);
                  return (
                    <li
                      key={s}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-medium",
                        idx < cur && "bg-emerald-50 text-emerald-600",
                        idx === cur && "bg-accent text-white",
                        idx > cur && "bg-neutral-100 text-neutral-400",
                      )}
                    >
                      {ticketStatus[s].label}
                    </li>
                  );
                })}
              </ol>
            </div>
            </div>


            {/* servicios */}
            <div>
              <div className="mb-1.5 flex items-center justify-between border-b border-neutral-200 pb-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Servicios asociados
                </p>
                <button
                  onClick={() => setAgregandoItemA(open)}
                  className="flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent/80"
                >
                  <Plus className="h-3.5 w-3.5" /> Agregar
                </button>
              </div>
              {open.servicios.length === 0 ? (
                <p className="rounded-xl border border-dashed border-neutral-200 px-4 py-6 text-center text-sm text-neutral-400">
                  Sin servicios cargados todavía.
                </p>
              ) : (
                <>
                  <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
                    {open.servicios.map((s, i) => (
                      <div key={i} className="flex items-center justify-between gap-2 px-3 py-1.5">
                        <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-[13px] text-neutral-900">
                          <Wrench className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                          <span className="truncate">
                            {(s.cantidad ?? 1) > 1 ? `${s.cantidad}× ` : ""}
                            {s.nombre}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-semibold tabular-nums">
                          {fmtUsd(s.precioUsd * (s.cantidad ?? 1))}
                        </span>
                      </div>
                    ))}
                    <div
                      className="flex items-center justify-between gap-2 px-3 py-2"
                      style={{ backgroundColor: "var(--accent-soft)" }}
                    >
                      <span className="text-sm font-semibold uppercase tracking-wide text-neutral-900">
                        Presupuesto total
                      </span>
                      <span className="whitespace-nowrap text-right text-sm font-semibold tabular-nums">
                        {fmtUsd(open.presupuestoUsd)}
                        <EquivalenteArs
                          usd={open.presupuestoUsd}
                          parentesis
                          className="block text-[10px] font-normal text-neutral-500"
                        />
                      </span>
                    </div>
                  </Card>
                  <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
                    <table className="w-full table-fixed text-[13px]">
                      <thead>
                        <tr>
                          <th
                            className={cn("px-3 py-1.5 text-[10px] font-medium", thDivider)}
                            style={AL_PRINCIPIO}
                          >
                            Servicio
                          </th>
                          <th className="w-[140px] px-3 py-1.5 text-[10px] font-medium" style={AL_FINAL}>
                            Precio
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {open.servicios.map((s, i) => (
                          <tr key={i}>
                            <td className="px-3 py-1" style={AL_PRINCIPIO}>
                              <span
                                className="flex min-w-0 items-center gap-1.5"
                                title={s.nombre}
                              >
                                <IconoCategoria
                                  categoria={s.origen === "repuesto" ? "otro" : s.origen === "libre" ? "libre" : "servicio"}
                                />
                                <span className="truncate">
                                  {(s.cantidad ?? 1) > 1 ? `${s.cantidad}× ` : ""}
                                  {s.nombre}
                                </span>
                              </span>
                            </td>
                            <td className="whitespace-nowrap px-3 py-1 font-medium tabular-nums" style={AL_FINAL}>
                              {fmtUsd(s.precioUsd * (s.cantidad ?? 1))}
                            </td>
                          </tr>
                        ))}
                        <tr
                          className="font-semibold text-neutral-900"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            backgroundImage: "none",
                          }}
                        >
                          <td
                            className="px-3 py-1.5 text-[11px] uppercase tracking-wide"
                            style={AL_PRINCIPIO}
                          >
                            Presupuesto total
                          </td>
                          <td className="whitespace-nowrap px-3 py-1.5 tabular-nums" style={AL_FINAL}>
                            {fmtUsd(open.presupuestoUsd)}
                            <EquivalenteArs
                              usd={open.presupuestoUsd}
                              parentesis
                              className="block text-[10px] font-normal text-neutral-500"
                            />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {puedeVerCosto && open.servicios.length > 0 && (
                <RentabilidadTicket
                  servicios={open.servicios}
                  repuestos={repuestos}
                  presupuestoUsd={open.presupuestoUsd}
                />
              )}
              <CobroEntrega
                ticket={open}
                cajas={cajas}
                onSenar={() => setSenando(open)}
              />
            </div>
            </div>

            {open.nota && (
              <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
                {open.nota}
              </div>
            )}

          </div>
        )}
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => open && eliminarTicket(open.id)}
        title="¿Eliminar ticket?"
        confirmLabel="Eliminar ticket"
      >
        {open && `Se eliminará el ticket #${open.id} (${open.equipo}). Esta acción no se puede deshacer.`}
      </ConfirmDialog>

      <CrearServiciosDialog
        key={creandoServicios ? "servicios-abierto" : "servicios-none"}
        open={creandoServicios}
        onClose={() => setCreandoServicios(false)}
        onSave={saveServicioAction}
      />

      <NuevoTicketDialog
        open={creating}
        onClose={() => {
          setCreating(false);
          if (turnoOrigen) router.replace("/reparaciones");
        }}
        turno={turnoOrigen}
        cajas={cajas}
        clientesOpciones={clientesOpciones}
        tecnicos={tecnicos}
        tiendas={tiendas}
        nombrePrincipal={negocio.nombre}
        onCreate={(t) => {
          setList((prev) => [t, ...prev]);
          setCreating(false);
          if (turnoOrigen) router.replace("/reparaciones");
        }}
      />

      <ReciboImprimir
        key={recibo ? `${recibo.tipo}-${recibo.ticket.id}` : "recibo-none"}
        open={!!recibo}
        onClose={() => setRecibo(null)}
        titulo={
          recibo?.tipo === "presupuesto"
            ? "Presupuesto"
            : recibo?.tipo === "egreso"
              ? "Ticket de egreso"
              : "Ticket de ingreso"
        }
        nro={recibo ? `#${recibo.ticket.id}` : ""}
        fecha={recibo?.ticket.ingreso ?? ""}
        cliente={recibo?.ticket.cliente ?? ""}
        clienteTelefono={
          recibo ? clientesPorId.get(recibo.ticket.clienteId)?.telefono : undefined
        }
        clienteEmail={recibo ? clientesPorId.get(recibo.ticket.clienteId)?.email : undefined}
        negocio={negocio}
        compacto
        sello={
          recibo?.tipo === "presupuesto"
            ? "presupuesto"
            : recibo?.tipo === "egreso"
              ? "egreso"
              : "ingreso"
        }
        sinFirmas={recibo?.tipo === "egreso"}
        paginas={
          recibo?.tipo === "egreso" && recibo.ticket.checklistEgreso
            ? [
                {
                  titulo: "Ticket de egreso",
                  compacto: true,
                  sello: "egreso" as const,
                  children: egresoHoja1(recibo.ticket, negocio),
                },
                {
                  titulo: "Checklist de egreso",
                  continuacion: true,
                  children: egresoHoja2(recibo.ticket, negocio),
                },
              ]
            : undefined
        }
      >
        {recibo?.tipo === "ingreso" && (
          <>
            <div className="mt-10 print:break-inside-avoid-page">
              <p className="mb-3 border-b border-accent/20 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-accent">
                Información del equipo
              </p>
              <div className="grid grid-cols-2 gap-x-8">
                <ReciboCampos
                  className=""
                  variant="inline"
                  separadores
                  filas={[
                    ["Marca", recibo.ticket.marca || "—"],
                    ["Modelo", recibo.ticket.equipo],
                    ["Serial / IMEI", recibo.ticket.imei],
                    ["Color", recibo.ticket.checklistIngreso?.color || "—"],
                  ]}
                />
                <ReciboCampos
                  className=""
                  variant="inline"
                  separadores
                  filas={[
                    ["Reparación solicitada", recibo.ticket.reparacionSolicitada || "—"],
                    ["Falla declarada", recibo.ticket.falla],
                    ["Clave / código", recibo.ticket.claveCodigo || "—"],
                  ]}
                />
              </div>
              <ReciboCampos
                className="mt-3"
                variant="inline"
                filas={[["Observaciones", recibo.ticket.descripcionEquipo || "—"]]}
              />
            </div>
            {recibo.ticket.checklistIngreso && (
              <ReciboChecklist
                titulo="Checklist de ingreso"
                checklist={recibo.ticket.checklistIngreso}
                ocultarColor
              />
            )}
            <ReciboNota
              titulo="Términos y condiciones"
              texto={negocio.reparacionTerminosIngreso}
            />
            {recibo.ticket.servicios.length > 0 && (
              <ReciboLineas
                titulo="Servicios presupuestados"
                lineas={recibo.ticket.servicios.map(lineaDeItem)}
                total={recibo.ticket.presupuestoUsd || undefined}
              />
            )}
            <ReciboNota
              titulo="Aclaraciones"
              texto={negocio.reparacionAclaracionesIngreso}
            />
          </>
        )}
        {recibo?.tipo === "presupuesto" && (
          <>
            <div className="mt-10 print:break-inside-avoid-page">
              <p className="mb-3 border-b border-accent/20 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-accent">
                Información del equipo
              </p>
              <div className="grid grid-cols-2 gap-x-8">
                <ReciboCampos
                  className=""
                  variant="inline"
                  separadores
                  filas={[
                    ["Marca", recibo.ticket.marca || "—"],
                    ["Modelo", recibo.ticket.equipo],
                    ["Serial / IMEI", recibo.ticket.imei],
                  ]}
                />
                <ReciboCampos
                  className=""
                  variant="inline"
                  separadores
                  filas={[
                    ["Reparación solicitada", recibo.ticket.reparacionSolicitada || "—"],
                    ["Falla declarada", recibo.ticket.falla],
                    ["Clave / código", recibo.ticket.claveCodigo || "—"],
                  ]}
                />
              </div>
              <ReciboCampos
                className="mt-3"
                variant="inline"
                filas={[["Observaciones", recibo.ticket.descripcionEquipo || "—"]]}
              />
            </div>
            {(() => {
              const servicios = recibo.ticket.servicios.filter(
                (s) => (s.origen ?? "servicio") === "servicio",
              );
              const repuestos = recibo.ticket.servicios.filter((s) => s.origen === "repuesto");
              const libres = recibo.ticket.servicios.filter((s) => s.origen === "libre");
              // «En pesos»: los montos se guardan en U$ y se imprimen a la
              // cotización del momento, que queda escrita en el documento.
              const cot = recibo.cotizacionArs;
              const fmtMonto = cot ? (usd: number) => fmtArs(usdAArs(usd, cot)) : fmtUsd;
              return (
                <>
                  {servicios.length > 0 && (
                    <ReciboLineas titulo="Servicios" lineas={servicios.map(lineaDeItem)} fmtMonto={fmtMonto} />
                  )}
                  {repuestos.length > 0 && (
                    <ReciboLineas titulo="Repuestos" lineas={repuestos.map(lineaSinGarantia)} fmtMonto={fmtMonto} />
                  )}
                  {libres.length > 0 && (
                    <ReciboLineas titulo="Ítems extra" lineas={libres.map(lineaSinGarantia)} fmtMonto={fmtMonto} />
                  )}
                  <div className="mt-2 flex items-center justify-between rounded-lg bg-accent/20 px-3 py-2">
                    <span className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Total
                    </span>
                    <span className="font-grotesk text-lg font-semibold tabular-nums">
                      {fmtMonto(recibo.ticket.presupuestoUsd)}
                    </span>
                  </div>
                  {cot && (
                    <p className="mt-1.5 text-right text-[11px] text-neutral-500">
                      Precios en pesos a la cotización del dólar de {fmtArs(cot)} del{" "}
                      {fmtDateSlash(hoyISO())}.
                    </p>
                  )}
                </>
              );
            })()}
            <ReciboNota
              titulo="Términos y condiciones"
              texto={negocio.reparacionTerminosPresupuesto}
            />
          </>
        )}
        {recibo?.tipo === "egreso" && (
          /* Sin checklist de egreso: una sola hoja con todo. Con checklist,
           * `paginas` arriba se queda con todo y estos children se ignoran. */
          <>
            {egresoHoja1(recibo.ticket, negocio)}
            {!recibo.ticket.checklistEgreso && (
              <>
                <ReciboNota
                  titulo="Términos y condiciones"
                  texto={negocio.reparacionTerminosEgreso}
                />
                <ReciboNota titulo="Aclaraciones" texto={negocio.reparacionAclaracionesEgreso} />
              </>
            )}
          </>
        )}
      </ReciboImprimir>

      <Dialog
        open={!!checklistEgresoTicket}
        onClose={() => setChecklistEgresoTicket(null)}
        size="3xl"
        title={checklistEgresoTicket ? `Checklist de egreso · Ticket #${checklistEgresoTicket.id}` : ""}
        description="Estado del equipo al momento de la entrega."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setChecklistEgresoTicket(null)}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              className="w-full sm:w-auto"
              onClick={() =>
                checklistEgresoTicket &&
                guardarChecklistEgreso(
                  checklistEgresoTicket.id,
                  checklistEgresoTicket.checklistEgreso ?? CHECKLIST_VACIO,
                )
              }
            >
              Guardar checklist
            </Button>
          </>
        }
      >
        {checklistEgresoTicket && (
          <ChecklistEditor
            gridClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            value={checklistEgresoTicket.checklistEgreso ?? CHECKLIST_VACIO}
            onChange={(next) =>
              setChecklistEgresoTicket((t) => (t ? { ...t, checklistEgreso: next } : t))
            }
          />
        )}
      </Dialog>

      <AgregarItemDialog
        ticket={agregandoItemA}
        onClose={() => setAgregandoItemA(null)}
        onAdd={(item) => agregandoItemA && agregarItem(agregandoItemA.id, item)}
        servicios={initialServicios}
        repuestos={repuestos}
      />

      <SenaTicketDialog
        key={senando ? `sena-${senando.id}` : "sena-none"}
        ticket={senando}
        cajas={cajas}
        onClose={() => setSenando(null)}
        onGuardado={(actualizado) => {
          setList((prev) => prev.map((t) => (t.id === actualizado.id ? actualizado : t)));
          setSenando(null);
        }}
      />

      <EntregarEquipoDialog
        key={entregando ? String(entregando.id) : "entregar-none"}
        ticket={entregando}
        cajas={cajas}
        negocio={negocio}
        dolarVenta={dolarVenta}
        onClose={() => setEntregando(null)}
        onEntregar={(actualizado) => {
          setList((prev) => prev.map((t) => (t.id === actualizado.id ? actualizado : t)));
          setEntregando(null);
        }}
      />
    </>
  );
}

/** Precio total del ticket menos el costo de los repuestos usados. */
function RentabilidadTicket({
  servicios,
  repuestos,
  presupuestoUsd,
}: {
  servicios: TicketServicio[];
  repuestos: Repuesto[];
  presupuestoUsd: number;
}) {
  const r = rentabilidadTicket(servicios, (id) => repuestos.find((x) => x.id === id)?.costoUsd);
  const celdas: { label: string; valor: string; clase?: string }[] = [
    { label: "Presupuesto", valor: fmtUsd(presupuestoUsd) },
    { label: "Costo repuestos", valor: fmtUsd(r.costoUsd) },
    {
      label: "Ganancia",
      valor: fmtUsd(r.gananciaUsd),
      clase: r.gananciaUsd < 0 ? "text-red-600" : "text-emerald-700",
    },
    { label: "Margen", valor: r.margenPct === null ? "—" : `${r.margenPct.toFixed(1)}%` },
  ];
  return (
    <div className="mt-4">
      <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
        Rentabilidad
      </p>
      <div className="grid grid-cols-4 divide-x divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
        {celdas.map((c) => (
          <div key={c.label} className="px-2 py-2.5 text-center">
            <p className="truncate text-[9px] font-semibold uppercase tracking-wider text-neutral-500">
              {c.label}
            </p>
            <p className={cn("mt-1 font-grotesk text-sm font-semibold tabular-nums text-neutral-900", c.clase)}>
              {c.valor}
            </p>
          </div>
        ))}
      </div>
      {r.sinCosto > 0 && (
        <p className="mt-1 text-center text-[11px] text-neutral-500">
          {r.sinCosto === 1 ? "Un repuesto no tiene" : `${r.sinCosto} repuestos no tienen`} costo cargado.
        </p>
      )}
    </div>
  );
}

/** «Cobro y entrega» del detalle: cómo pagó (medio, caja, moneda, monto con
 * el snapshot en pesos si fue en pesos), cuándo se entregó y lo que falta
 * cobrar. Los montos guardados no se recalculan con la cotización de hoy. */
function CobroEntrega({
  ticket,
  cajas,
  onSenar,
}: {
  ticket: Ticket;
  cajas: Caja[];
  onSenar: () => void;
}) {
  const entregado = ticket.estado === "entregado";
  // Antes de entregar, la seña es el único pago; al entregar queda guardada
  // como primer pago (`sena: true`).
  const pagos = ticket.pagos?.length
    ? ticket.pagos
    : ticket.sena
      ? [pagoDeSena(ticket.sena)]
      : [];
  const cobrado = pagos.reduce((a, p) => a + p.montoUsd, 0);
  const saldo = Math.max(0, ticket.presupuestoUsd - cobrado);
  return (
    <div className="mt-4">
      <div className="mb-1.5 flex items-center justify-between border-b border-neutral-200 pb-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Cobro y entrega
        </p>
        {!entregado && !ticket.sena && (
          <button
            onClick={onSenar}
            className="flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent/80"
          >
            <Plus className="h-3.5 w-3.5" /> Registrar seña
          </button>
        )}
      </div>
      <div className="rounded-xl border border-neutral-200 bg-white text-[13px]">
        <div className="grid grid-cols-3 divide-x divide-neutral-100 border-b border-neutral-100">
          <Dato label="Ingresó" valor={ticket.ingreso} />
          <Dato
            label="Retiró"
            valor={entregado ? (ticket.entregado ?? "Sin fecha") : "Todavía no"}
            clase={entregado ? "text-emerald-700" : "text-neutral-500"}
          />
          <Dato
            label={saldo > 0 ? "Falta cobrar" : "Cobrado"}
            valor={fmtUsd(saldo > 0 ? saldo : cobrado)}
            clase={saldo > 0 ? "text-amber-700" : "text-emerald-700"}
          />
        </div>
        {pagos.length === 0 ? (
          <p className="px-3 py-2 text-center text-[12px] text-neutral-500">
            {entregado ? "Se entregó sin pagos registrados." : "Sin pagos registrados todavía."}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {pagos.map((p, i) => {
              const medio = medioPagoCfg[p.medio];
              const caja = cajas.find((c) => c.id === p.cajaId);
              const moneda = p.caja === "ars" ? "Pesos" : "Dólares";
              const monto = montoDoblePago(p);
              return (
                <li key={i} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                    <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[medio.tone])} />
                    {medio.label}
                  </span>
                  {p.sena && (
                    <span className="shrink-0 rounded-md bg-accent-soft px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent">
                      Seña
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col text-start text-[12px] leading-tight text-neutral-500">
                    <span className="truncate">
                      {[caja?.nombre, p.medio === "cuenta_corriente" ? null : moneda]
                        .filter(Boolean)
                        .join(" · ")}
                      {p.recargoPct ? ` · +${p.recargoPct} % recargo` : ""}
                    </span>
                    {/* Reporte 14/12: el admin quiere ver a qué dólar se tomó
                        cada cobro en pesos (es por pago: la seña puede ser de
                        otro día). */}
                    {p.caja === "ars" && (
                      <span className="truncate text-[11px]">
                        {p.cotizacion ? (
                          <>
                            Dólar a{" "}
                            <span className="font-medium tabular-nums text-neutral-700">
                              {fmtArs(p.cotizacion)}
                            </span>
                          </>
                        ) : (
                          "Cotización no registrada"
                        )}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-center leading-tight tabular-nums">
                    <span className="font-medium text-neutral-900">{fmtUsd(monto.usd)}</span>
                    {monto.ars !== undefined && (
                      <span className="text-[10px] text-neutral-500">({fmtArs(monto.ars)})</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** «Registrar seña» de un ticket ya cargado: caja + monto en su moneda. */
function SenaTicketDialog({
  ticket,
  cajas,
  onClose,
  onGuardado,
}: {
  ticket: Ticket | null;
  cajas: Caja[];
  onClose: () => void;
  onGuardado: (t: Ticket) => void;
}) {
  const dolar = useDolar().venta;
  const activas = cajas.filter((c) => c.activa && c.medioPago !== "canje");
  const [cajaId, setCajaId] = useState(activas[0]?.id ?? "");
  const [monto, setMonto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const caja = activas.find((c) => c.id === cajaId);
  const n = monto.trim() === "" ? Number.NaN : Number(monto);
  const senaUsd = caja ? (senaEnCaja(caja.moneda, n, dolar)?.senaUsd ?? null) : null;

  function guardar() {
    if (!ticket || !caja || senaUsd === null) return;
    setError(null);
    startTransition(async () => {
      try {
        onGuardado(await registrarSenaTicketAction(ticket.id, { cajaId, monto: n, cotizacion: dolar }));
      } catch (e) {
        setError(e instanceof Error ? e.message : "No se pudo registrar la seña.");
      }
    });
  }

  return (
    <Dialog
      open={!!ticket}
      onClose={onClose}
      title="Registrar seña"
      description={ticket ? `Ticket #${ticket.id} · ${nombrePropio(ticket.cliente)}` : ""}
      formulario
      footer={
        <>
          <Button variant="outline" onClick={onClose} fullOnMobile>
            Cancelar
          </Button>
          <Button
            loading={pending}
            disabled={!caja || senaUsd === null || pending}
            onClick={guardar}
            fullOnMobile
          >
            {pending ? "Guardando…" : "Registrar seña"}
          </Button>
        </>
      }
    >
      <SenaTurnoFields
        abona
        onAbona={() => {}}
        cajas={activas}
        cajaId={cajaId}
        onCaja={setCajaId}
        monto={monto}
        onMonto={setMonto}
        senaUsd={senaUsd}
        fija={false}
      />
      {error && <p className="mt-3 text-center text-sm text-red-600">{error}</p>}
    </Dialog>
  );
}

function Dato({ label, valor, clase }: { label: string; valor: string; clase?: string }) {
  return (
    <div className="px-2 py-1.5 text-center">
      <p className="text-[9px] font-semibold uppercase tracking-wider text-neutral-500">{label}</p>
      <p className={cn("truncate text-[13px] font-medium tabular-nums text-neutral-900", clase)}>
        {valor}
      </p>
    </div>
  );
}

/** Agrega un ítem a "Servicios asociados" -- tres orígenes (`Tabs`):
 * catálogo de servicios (precio/garantía fijos), repuesto de inventario
 * (descuenta stock, precio a mano porque `Repuesto` no tiene precio de
 * venta) o libre (nombre + precio a mano, sin ligar a nada). */
function AgregarItemDialog({
  ticket,
  onClose,
  onAdd,
  servicios,
  repuestos,
}: {
  ticket: Ticket | null;
  onClose: () => void;
  onAdd: (item: TicketServicio) => void;
  servicios: Servicio[];
  repuestos: Repuesto[];
}) {
  const [origen, setOrigen] = useState<"servicio" | "repuesto" | "libre">("servicio");
  const [servicioId, setServicioId] = useState("");
  const [repuestoId, setRepuestoId] = useState("");
  const [cantidad, setCantidad] = useState(1);
  const [nombre, setNombre] = useState("");
  const [monto, setMonto] = useState("");
  const [moneda, setMoneda] = useState<MonedaPrecio>("usd");
  const [pending, startTransition] = useTransition();
  const dolarVenta = useDolar().venta;
  // Siempre se guarda en U$; si se tipeó en pesos, a la cotización de ahora.
  const precioUsd = precioUsdDesde(Number(monto), moneda, dolarVenta);

  const activos = useMemo(() => servicios.filter((s) => s.activo), [servicios]);
  const servicioSel = activos.find((s) => s.id === servicioId);
  const repuestoSel = repuestos.find((r) => r.id === repuestoId);

  function reset() {
    setOrigen("servicio");
    setServicioId("");
    setRepuestoId("");
    setCantidad(1);
    setNombre("");
    setMonto("");
  }

  const puedeGuardar =
    origen === "servicio"
      ? !!servicioSel
      : origen === "repuesto"
        ? !!repuestoSel && cantidad > 0 && cantidad <= repuestoSel.stock && precioUsd > 0
        : nombre.trim().length > 0 && precioUsd > 0;

  function submit() {
    if (!puedeGuardar) return;
    const item: TicketServicio =
      origen === "servicio"
        ? {
            origen: "servicio",
            servicioId: servicioSel!.id,
            nombre: servicioSel!.nombre,
            precioUsd: servicioSel!.precioUsd,
            garantiaDias: servicioSel!.garantiaDias,
          }
        : origen === "repuesto"
          ? {
              origen: "repuesto",
              repuestoId: repuestoSel!.id,
              nombre: repuestoSel!.nombre,
              precioUsd,
              cantidad,
            }
          : { origen: "libre", nombre: nombre.trim(), precioUsd };
    startTransition(() => {
      onAdd(item);
      reset();
    });
  }

  return (
    <Dialog
      open={!!ticket}
      onClose={() => {
        reset();
        onClose();
      }}
      title="Agregar a Servicios asociados"
      size="lg"
      formulario
      description={ticket ? `Ticket #${ticket.id}` : ""}
      footer={
        <>
          <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={pending}
            size="sm"
            className="w-full sm:w-auto"
            disabled={!puedeGuardar || pending}
            onClick={submit}
          >
            {pending ? "Agregando…" : "Agregar"}
          </Button>
        </>
      }
    >
      <GrillaCampos>
        <Field label="Origen" className="sm:col-span-3">
          <Select value={origen} onChange={(e) => setOrigen(e.target.value as typeof origen)}>
            <option value="servicio">Catálogo de servicios</option>
            <option value="repuesto">Repuesto</option>
            <option value="libre">Ítem libre</option>
          </Select>
        </Field>
        {origen === "servicio" && (
          <Field label="Servicio" className="sm:col-span-3">
            <Select value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
              <option value="">Elegir…</option>
              {activos.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nombre} · {fmtUsd(s.precioUsd)}
                </option>
              ))}
            </Select>
          </Field>
        )}
        {origen === "repuesto" && (
          <>
            <Field label="Repuesto" className="sm:col-span-3">
              <Select value={repuestoId} onChange={(e) => setRepuestoId(e.target.value)}>
                <option value="">Elegir…</option>
                {repuestos.map((r) => (
                  <option key={r.id} value={r.id} disabled={r.stock <= 0}>
                    {r.nombre} · stock {r.stock}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Cantidad">
              <Input
                type="number"
                min={1}
                max={repuestoSel?.stock ?? undefined}
                value={cantidad}
                onChange={(e) => setCantidad(Number(e.target.value) || 1)}
              />
            </Field>
            <CampoPrecioMoneda
              label="Precio a cobrar"
              className="sm:col-span-2"
              monto={monto}
              moneda={moneda}
              onMonto={setMonto}
              onMoneda={setMoneda}
              cotizacion={dolarVenta}
            />
            {repuestoSel && cantidad > repuestoSel.stock && (
              <p className="text-xs text-red-500 sm:col-span-3">
                No hay stock suficiente (quedan {repuestoSel.stock}).
              </p>
            )}
          </>
        )}
        {origen === "libre" && (
          <>
            <Field label="Nombre" className="sm:col-span-3">
              <Input value={nombre} onChange={(e) => setNombre(e.target.value)} />
            </Field>
            <CampoPrecioMoneda
              label="Precio"
              className="sm:col-span-2"
              monto={monto}
              moneda={moneda}
              onMonto={setMonto}
              onMoneda={setMoneda}
              cotizacion={dolarVenta}
            />
          </>
        )}
      </GrillaCampos>
    </Dialog>
  );
}

function NuevoTicketDialog({
  open,
  onClose,
  onCreate,
  clientesOpciones,
  tecnicos,
  tiendas,
  nombrePrincipal,
  turno,
  cajas,
}: {
  turno: Turno | null;
  cajas: Caja[];
  open: boolean;
  onClose: () => void;
  onCreate: (t: Ticket) => void;
  clientesOpciones: ClienteOpcion[];
  tecnicos: { id: string; nombre: string }[];
  tiendas: Tienda[];
  nombrePrincipal: string;
}) {
  // Tienda que se encarga: hay que elegirla («» = sin elegir). Sin tiendas
  // extra no hay nada que elegir: va la principal.
  // Desde un turno: la tienda del turno (o la principal).
  const [tiendaSel, setTiendaSel] = useState(
    turno ? (turno.tiendaId ?? TIENDA_PRINCIPAL_SEL) : tiendas.length === 0 ? TIENDA_PRINCIPAL_SEL : "",
  );
  const [tiendaNueva, setTiendaNueva] = useState("");
  const [tiendaModal, setTiendaModal] = useState(false);
  const [tiendaModalNombre, setTiendaModalNombre] = useState("");
  const tienda: TiendaSeleccion | null =
    tiendaSel === TIENDA_NUEVA_SEL
      ? { tipo: "nueva", nombre: tiendaNueva }
      : tiendaSel === TIENDA_PRINCIPAL_SEL
        ? { tipo: "principal" }
        : tiendaSel
          ? { tipo: "existente", id: tiendaSel }
          : null;
  const [cliente, setCliente] = useState<ClienteSeleccion | null>(() =>
    !turno
      ? null
      : turno.clienteId
        ? { tipo: "existente", id: turno.clienteId, nombre: turno.cliente }
        : { tipo: "nuevo", nombre: turno.cliente },
  );
  const [marca, setMarca] = useState("Apple");
  const [equipo, setEquipo] = useState("");
  const [imei, setImei] = useState("");
  const [falla, setFalla] = useState(turno?.nota ?? "");
  const [reparacionSolicitada, setReparacionSolicitada] = useState("");
  const [claveCodigo, setClaveCodigo] = useState("");
  const [descripcionEquipo, setDescripcionEquipo] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");
  const [checklist, setChecklist] = useState<Checklist>(CHECKLIST_VACIO);
  const [pending, startTransition] = useTransition();
  // Seña al recibir el equipo (si viene de un turno con seña, se traspasa esa).
  const dolar = useDolar().venta;
  const cajasSena = cajas.filter((c) => c.activa && c.medioPago !== "canje");
  const [abonaSena, setAbonaSena] = useState(false);
  const [senaCajaId, setSenaCajaId] = useState(cajasSena[0]?.id ?? "");
  const [senaMonto, setSenaMonto] = useState("");
  const cajaSena = cajasSena.find((c) => c.id === senaCajaId);
  const montoSena = senaMonto.trim() === "" ? Number.NaN : Number(senaMonto);
  const senaUsd =
    abonaSena && cajaSena ? (senaEnCaja(cajaSena.moneda, montoSena, dolar)?.senaUsd ?? null) : null;
  const sena: SenaCaja | null =
    !turno && abonaSena && senaUsd !== null ? { cajaId: senaCajaId, monto: montoSena, cotizacion: dolar } : null;
  const senaValida = !!turno || !abonaSena || senaUsd !== null;

  function submit() {
    if (!cliente || cliente.tipo === "libre" || !tienda) return;
    startTransition(async () => {
      const ticket = await createTicketAction({
        cliente,
        tienda,
        sena,
        turnoId: turno?.id,
        marca,
        equipo,
        imei,
        falla,
        reparacionSolicitada,
        claveCodigo,
        descripcionEquipo,
        checklistIngreso: checklist,
        tecnicoId: tecnicoId || null,
      });
      onCreate(ticket);
      setCliente(null);
      setMarca("Apple");
      setEquipo("");
      setImei("");
      setFalla("");
      setReparacionSolicitada("");
      setClaveCodigo("");
      setDescripcionEquipo("");
      setTecnicoId("");
      setChecklist(CHECKLIST_VACIO);
      setTiendaSel(tiendas.length === 0 ? TIENDA_PRINCIPAL_SEL : "");
      setTiendaNueva("");
      setAbonaSena(false);
      setSenaMonto("");
    });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="3xl"
      title={turno ? "Pasar turno a reparación" : "Nuevo ticket de reparación"}
      formulario
      description={
        turno
          ? `Turno de ${nombrePropio(turno.cliente)} · se crea en «Recibido» y el turno queda atendido.`
          : "Se crea en estado «Recibido»."
      }
      footer={
        <>
          <Button
            onClick={onClose}
            variant="outline" fullOnMobile
          >
            Cancelar
          </Button>
          <Button loading={pending}
            onClick={submit}
            disabled={
              !equipo || !falla || !cliente || !!errorClienteNuevo(cliente) || !tienda || !senaValida || pending
            }
            variant="primary" fullOnMobile
          >
            {pending ? "Creando…" : "Crear ticket"}
          </Button>
        </>
      }
    >
      <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <GrillaCampos>
          <Field label="Cliente" className="sm:col-span-2">
            <ClientePicker clientes={clientesOpciones} value={cliente} onChange={setCliente} />
          </Field>
          <Field label="Tienda">
            <Select
              value={tiendaSel}
              onChange={(e) => {
                if (e.target.value === TIENDA_NUEVA_SEL) {
                  setTiendaModalNombre("");
                  setTiendaModal(true);
                  return;
                }
                setTiendaSel(e.target.value);
              }}
            >
              {tiendas.length > 0 && (
                <option value="" disabled>
                  Elegí la tienda
                </option>
              )}
              <option value={TIENDA_PRINCIPAL_SEL}>{nombrePrincipal || "Tienda principal"}</option>
              {tiendas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
              <option value={TIENDA_NUEVA_SEL}>
                {tiendaNueva ? `${tiendaNueva} (nueva)` : "+ Nueva tienda…"}
              </option>
            </Select>
          </Field>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500 sm:col-span-3">
            Datos del equipo
          </p>
          <Field label="Marca">
            <Input value={marca} onChange={(e) => setMarca(e.target.value)} />
          </Field>
          <Field label="Modelo" className="sm:col-span-2">
            <Input
              value={equipo}
              onChange={(e) => setEquipo(e.target.value)}
              placeholder="iPhone 13 Pro 128GB"
            />
          </Field>
          <Field label="Serial / IMEI (opcional)">
            <Input value={imei} onChange={(e) => setImei(e.target.value)} />
          </Field>
          <Field label="Color (opcional)">
            <Input
              value={checklist.color}
              onChange={(e) => setChecklist((c) => ({ ...c, color: e.target.value }))}
              placeholder="Ej: Negro"
            />
          </Field>
          <Field label="Reparación solicitada (opcional)">
            <Input
              value={reparacionSolicitada}
              onChange={(e) => setReparacionSolicitada(e.target.value)}
              placeholder="Ej: Cambio de pantalla"
            />
          </Field>
          <Field label="Clave / código de desbloqueo (opcional)" className="sm:col-span-3">
            <Input value={claveCodigo} onChange={(e) => setClaveCodigo(e.target.value)} />
          </Field>
          <Field label="Falla reportada" className="sm:col-span-2">
            <Textarea
              rows={2}
              value={falla}
              onChange={(e) => setFalla(e.target.value)}
              placeholder="Descripción de la falla…"
            />
          </Field>
          <Field label="Técnico (opcional)">
            <Select value={tecnicoId} onChange={(e) => setTecnicoId(e.target.value)}>
              <option value="">Sin asignar</option>
              {tecnicos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Descripción del equipo (opcional)" className="sm:col-span-3">
            <Textarea
              rows={2}
              value={descripcionEquipo}
              onChange={(e) => setDescripcionEquipo(e.target.value)}
              placeholder="Golpes, funda, mica, accesorios que trae…"
            />
          </Field>
          <div className="sm:col-span-3">
            {turno ? (
              turno.sena && (
                <p className="rounded-lg bg-accent-soft px-3 py-2 text-center text-[13px] text-neutral-700">
                  Seña del turno: <strong className="tabular-nums">
                    {cajas.find((c) => c.id === turno.sena!.cajaId)?.moneda === "ars"
                      ? fmtArs(turno.sena.monto)
                      : fmtUsd(turno.sena.monto)}
                  </strong>{" "}
                  · pasa a esta reparación y se descuenta al entregar.
                </p>
              )
            ) : (
              <SenaTurnoFields
                abona={abonaSena}
                onAbona={setAbonaSena}
                cajas={cajasSena}
                cajaId={senaCajaId}
                onCaja={setSenaCajaId}
                monto={senaMonto}
                onMonto={setSenaMonto}
                senaUsd={senaUsd}
                fija={false}
              />
            )}
          </div>
        </GrillaCampos>

        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
            Checklist de ingreso
          </p>
          <ChecklistEditor
            value={checklist}
            onChange={setChecklist}
            gridClassName="grid-cols-1 sm:grid-cols-2"
          />
        </div>
      </div>
      <Dialog
        open={tiendaModal}
        onClose={() => setTiendaModal(false)}
        title="Nueva tienda"
        formulario
        footer={
          <>
            <Button onClick={() => setTiendaModal(false)} variant="outline" fullOnMobile>
              Cancelar
            </Button>
            <Button
              disabled={!tiendaModalNombre.trim()}
              onClick={() => {
                setTiendaNueva(tiendaModalNombre.trim());
                setTiendaSel(TIENDA_NUEVA_SEL);
                setTiendaModal(false);
              }}
              variant="primary"
              fullOnMobile
            >
              Usar esta tienda
            </Button>
          </>
        }
      >
        <Field label="Nombre de la tienda">
          <Input
            value={tiendaModalNombre}
            onChange={(e) => setTiendaModalNombre(e.target.value)}
            maxLength={TIENDA_NOMBRE_MAX}
            autoFocus
          />
        </Field>
      </Dialog>
    </Dialog>
  );
}

// ─────────────────────────── Entregar equipo ───────────────────────────

const rid = () => Math.random().toString(36).slice(2);

/** Igual que el `DraftPago` de "Nueva venta" (ventas-client.tsx), sin
 * `canje` -- un ticket no genera `Compra`s, no hay `CanjeModal` acá. */
type DraftPago = Pago & { _k: string };

function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-2 border-b border-neutral-200 pb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
      {children}
    </p>
  );
}

/** "Entregar equipo" -- el paso final del pipeline (`estado` a
 * "entregado"): completa/edita el checklist de egreso (parte del
 * `checklistEgreso` ya cargado, si había) y registra el/los medio(s) de
 * pago con el mismo patrón que el bloque "Pago" de "Nueva venta" (medio →
 * caja si hay más de una → monto, pago simple o dividido). Al confirmar
 * genera el movimiento de caja/cuenta corriente por cada pago
 * (`entregarTicket` en `lib/db/reparaciones.ts`). */
function EntregarEquipoDialog({
  ticket,
  cajas,
  negocio,
  dolarVenta,
  onClose,
  onEntregar,
}: {
  ticket: Ticket | null;
  cajas: Caja[];
  negocio: Negocio;
  dolarVenta: number;
  onClose: () => void;
  onEntregar: (t: Ticket) => void;
}) {
  const [checklist, setChecklist] = useState<Checklist>(
    ticket?.checklistEgreso ?? CHECKLIST_VACIO,
  );
  // Cuándo retira: por defecto ahora; se corrige si se carga la entrega después.
  const [retiroFecha, setRetiroFecha] = useState(() => hoyISO());
  const [retiroHora, setRetiroHora] = useState(() =>
    new Date().toLocaleTimeString("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }),
  );

  // Sin la caja de canje: un ticket no genera compras de canje, ese medio
  // no se ofrece ni se auto-completa al agregar un pago.
  const cajasActivas = cajas.filter((c) => c.activa && c.medioPago !== "canje");
  const destinoPago = (destino: string): Partial<DraftPago> => {
    if (destino === "cuenta_corriente") {
      return {
        medio: "cuenta_corriente",
        cajaId: undefined,
        caja: "usd",
        recargoPct: negocio.recargosMediosPago.cuenta_corriente,
      };
    }
    const caja = cajasActivas.find((c) => c.id === destino);
    return {
      medio: caja?.medioPago ?? "transferencia",
      cajaId: caja?.id,
      caja: caja?.moneda ?? "usd",
      recargoPct: caja?.recargoPct || undefined,
    };
  };
  const destinoDe = (p: DraftPago) => p.cajaId ?? p.medio;

  // Selector de pago en dos pasos: primero el medio, después -- solo si
  // hay más de una caja activa para ese medio -- cuál caja específica.
  const cajasDeMedio = (medio: MedioPago) =>
    cajasActivas.filter((c) => c.medioPago === medio);
  const mediosDisponibles = MEDIOS_CAJA.filter((m) => cajasDeMedio(m).length > 0);
  const medioAPago = (medio: MedioPagoVenta): Partial<DraftPago> => {
    if (medio === "cuenta_corriente") {
      return {
        medio,
        cajaId: undefined,
        caja: "usd",
        recargoPct: negocio.recargosMediosPago.cuenta_corriente,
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

  // Con costo arranca con un pago por completar (igual que "Nueva venta");
  // sin costo (ej. reparación bajo garantía) no se exige ninguno.
  const [pagos, setPagos] = useState<DraftPago[]>(() =>
    ticket && aCobrarAlEntregar(ticket.presupuestoUsd, ticket.sena) > 0
      ? [
          {
            _k: rid(),
            ...destinoPago(cajasActivas[0]?.id ?? "cuenta_corriente"),
            montoUsd: 0,
          } as DraftPago,
        ]
      : [],
  );
  const [confirmMonto, setConfirmMonto] = useState(false);
  const [pending, startTransition] = useTransition();

  // El total a cobrar es fijo -- es el presupuesto del ticket, no hay
  // ítems que armar como en "Nueva venta".
  // Lo que falta: el presupuesto menos la seña (que ya entró a caja).
  const total = ticket ? aCobrarAlEntregar(ticket.presupuestoUsd, ticket.sena) : 0;
  const restante = calcularRestante(total, pagos);

  // No hace falta validar cliente ni ítems -- el ticket ya los tiene.
  const valid = total === 0 || pagos.every((p) => p.montoUsd > 0);

  const destinos = ["cuenta_corriente", ...cajasActivas.map((c) => c.id)];
  const updPago = (k: string, patch: Partial<DraftPago>) =>
    setPagos((p) => p.map((x) => (x._k === k ? { ...x, ...patch } : x)));
  const rmPago = (k: string) =>
    setPagos((p) => (p.length > 1 ? p.filter((x) => x._k !== k) : p));
  const addPago = () =>
    setPagos((p) => {
      const usados = p.map(destinoDe);
      const destino = destinos.find((d) => !usados.includes(d)) ?? destinos[0];
      return [
        ...p,
        {
          _k: rid(),
          ...destinoPago(destino),
          montoUsd: restante > 0 ? restante : 0,
        } as DraftPago,
      ];
    });
  const saldar = () => setPagos((p) => saldarUltimoPago(p, restante));

  function submit() {
    if (!ticket) return;
    startTransition(async () => {
      const actualizado = await entregarTicketAction(ticket.id, {
        checklist,
        pagos: pagos.map(({ _k, ...p }) => p),
        dolarVenta,
        retiroFecha,
        retiroHora,
      });
      onEntregar(actualizado);
    });
  }

  // Igual que "Nueva venta": si el total no cierra exacto, se pide una
  // confirmación aparte en vez de bloquear -- puede ser una diferencia
  // real (redondeo, descuento de último minuto) y no un error de tipeo.
  function confirmarClick() {
    if (Math.abs(restante) < 0.005) {
      submit();
    } else {
      setConfirmMonto(true);
    }
  }

  return (
    <Dialog
      open={!!ticket}
      onClose={onClose}
      size="3xl"
      title="Entregar equipo"
      formulario
      description={ticket ? `Ticket #${ticket.id} · ${ticket.cliente}` : ""}
      footer={
        <>
          <Button
            onClick={onClose}
            variant="outline" fullOnMobile
          >
            Cancelar
          </Button>
          <Button loading={pending}
            onClick={confirmarClick}
            disabled={!valid || pending}
            variant="primary" fullOnMobile
          >
            {pending ? "Entregando…" : "Confirmar entrega"}
          </Button>
        </>
      }
    >
      <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-5 lg:space-y-0">
        {/* Checklist de egreso */}
        <Card className="p-4">
          <Eyebrow>Checklist de egreso</Eyebrow>
          <ChecklistEditor
            value={checklist}
            onChange={setChecklist}
            gridClassName="grid-cols-1 sm:grid-cols-2"
          />
        </Card>

        {/* Pago */}
        <Card className="p-4">
          <Eyebrow>Retiro</Eyebrow>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <Field label="Fecha de retiro">
              <InputFecha value={retiroFecha} onChange={setRetiroFecha} max={hoyISO()} />
            </Field>
            <Field label="Hora">
              <Input
                type="time"
                value={retiroHora}
                onChange={(e) => setRetiroHora(e.target.value)}
              />
            </Field>
          </div>
          <Eyebrow>
            Pago · {ticket?.sena ? `A cobrar ${fmtUsd(total)}` : `Total ${fmtUsd(total)}`}
          </Eyebrow>
          {ticket?.sena && (
            <p className="-mt-1 mb-3 text-center text-xs text-neutral-500">
              Presupuesto {fmtUsd(ticket.presupuestoUsd)} − seña {fmtUsd(ticket.sena.montoUsd)} (ya
              está en caja)
            </p>
          )}

          <div className="space-y-2">
            {pagos.length === 0 ? (
              <p className="rounded-lg border border-dashed border-neutral-200 px-3 py-4 text-center text-[13px] text-neutral-400">
                Reparación sin costo -- no se registra ningún pago.
              </p>
            ) : (
              pagos.map((p) => {
                const recargoPct = p.recargoPct ?? 0;
                const cajasMedio =
                  p.medio !== "cuenta_corriente" ? cajasDeMedio(p.medio) : [];
                return (
                  <div
                    key={p._k}
                    className="space-y-1.5 rounded-lg border border-neutral-200 p-3"
                  >
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2">
                      <Select
                        value={p.medio}
                        onChange={(e) => {
                          const medio = e.target.value as MedioPagoVenta;
                          updPago(p._k, medioAPago(medio));
                        }}
                        className="w-full text-center sm:w-40"
                      >
                        <option value="cuenta_corriente">
                          {medioPagoCfg.cuenta_corriente.emoji} Cuenta corriente
                        </option>
                        {mediosDisponibles.map((m) => (
                          <option key={m} value={m}>
                            {medioPagoCfg[m].emoji} {medioPagoCfg[m].label}
                          </option>
                        ))}
                      </Select>
                      {cajasMedio.length > 0 && (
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
                          className="w-full text-center sm:w-36"
                        >
                          {cajasMedio.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.nombre}
                            </option>
                          ))}
                        </Select>
                      )}
                      <div className="flex items-center gap-2 sm:flex-1">
                        {p.caja === "ars" ? (
                          <div className="flex h-9 flex-1 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 text-sm transition-colors focus-within:border-accent">
                            <input
                              type="text"
                              inputMode="numeric"
                              placeholder="Cobrado $"
                              className="min-w-0 flex-1 text-center outline-none"
                              value={
                                p.montoUsd ? fmtNum(Math.round(p.montoUsd * dolarVenta)) : ""
                              }
                              onChange={(e) => {
                                const raw = Number(e.target.value.replace(/\D/g, "")) || 0;
                                updPago(p._k, { montoUsd: raw / dolarVenta });
                              }}
                            />
                            {p.montoUsd > 0 && (
                              <span className="shrink-0 text-[11px] text-neutral-400">
                                ≈ {fmtUsd(p.montoUsd)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <Input
                            className="flex-1 text-center"
                            type="text"
                            inputMode="numeric"
                            placeholder="Cobrado U$"
                            value={p.montoUsd ? fmtNum(Math.round(p.montoUsd)) : ""}
                            onChange={(e) => {
                              const raw = Number(e.target.value.replace(/\D/g, "")) || 0;
                              updPago(p._k, { montoUsd: raw });
                            }}
                          />
                        )}
                        <IconButton aria-label="Quitar" icon={Trash2} variant="danger-ghost" size="lg" onClick={() => rmPago(p._k)} disabled={pagos.length === 1} />
                      </div>
                    </div>
                    {recargoPct > 0 && p.montoUsd > 0 && (
                      <p className="pl-1 text-[11px] text-amber-600">
                        + {recargoPct}% recargo → cobra{" "}
                        {fmtUsd(montoConRecargo(p.montoUsd, recargoPct))}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={addPago}
              disabled={pagos.length >= destinos.length}
              className="text-xs font-medium text-accent hover:underline disabled:opacity-40"
            >
              + Agregar medio
            </button>
            {Math.abs(restante) < 0.005 ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                <Check className="h-3.5 w-3.5" /> Pago completo
              </span>
            ) : (
              <span className="flex items-center gap-2 text-xs font-semibold">
                <span className={restante > 0 ? "text-amber-600" : "text-red-500"}>
                  {restante > 0 ? "Faltan " : "Sobran "}
                  {fmtUsd(Math.abs(restante))}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={saldar}>
                  Saldar
                </Button>
              </span>
            )}
          </div>
        </Card>
      </div>

      <Dialog
        open={confirmMonto}
        onClose={() => setConfirmMonto(false)}
        title="El monto no coincide"
        footer={
          <>
            <Button
              onClick={() => setConfirmMonto(false)}
              variant="outline" fullOnMobile
            >
              Revisar pagos
            </Button>
            <Button
              disabled={pending}
              onClick={() => {
                setConfirmMonto(false);
                submit();
              }}
              variant="primary" fullOnMobile
            >
              Confirmar de todas formas
            </Button>
          </>
        }
      >
        <p className="text-sm text-neutral-600">
          Cargaste {fmtUsd(total - restante)} en pagos, pero el total del ticket es{" "}
          {fmtUsd(total)} ({restante > 0 ? "faltan" : "sobran"}{" "}
          {fmtUsd(Math.abs(restante))}). ¿Confirmar la entrega igual?
        </p>
      </Dialog>
    </Dialog>
  );
}

/** Alinea una celda al principio: el global centra todo `th`/`td` y le gana a
 * `text-start` (ver «Reglas globales de tablas» en CLAUDE.md). */
const AL_PRINCIPIO = { textAlign: "left" } as const;
/** Montos de la tabla de servicios: a la derecha (mismo motivo que arriba). */
const AL_FINAL = { textAlign: "right" } as const;

/** Estado del ticket con fondo de su color (cada estado se distingue). */
function ChipEstadoTicket({ estado }: { estado: TicketStatus }) {
  const st = ticketStatus[estado];
  // «Entregado» mantiene el chip gris pero con el punto verde: cerró el circuito.
  const punto = estado === "entregado" ? "bg-emerald-500" : dotClass[st.tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium",
        chipTonoClass[st.tone],
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", punto)} />
      {st.label}
    </span>
  );
}

/** Valores del Select de Tienda de «Nuevo ticket» (además de los ids). */
const TIENDA_PRINCIPAL_SEL = "__principal__";
const TIENDA_NUEVA_SEL = "__nueva__";
