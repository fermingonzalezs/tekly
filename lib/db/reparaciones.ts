import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import { requireUser } from "@/lib/auth";
import { addMovimiento } from "@/lib/db/inventario";
import { createMovimientoCC } from "@/lib/db/cuentas-corrientes";
import { conRecargoDeCaja } from "@/lib/db/cajas";
import { montoConRecargo } from "@/lib/ventas";
import { fechaISOAR, fmtDayMonth, fmtTime } from "@/lib/format";
import type { Checklist, Pago, Servicio, Ticket, TicketServicio, TicketStatus } from "@/lib/types";
import { pagoDeSena, senaDeTicket, type MovTicketRow } from "@/lib/reparaciones";
import type { SenaResuelta } from "@/lib/db/senas";

// ─────────────────────────── Tickets ───────────────────────────

type TicketRow = {
  id: number;
  cliente_id: string | null;
  clientes: { nombre: string } | null;
  marca: string | null;
  equipo: string;
  imei: string | null;
  falla: string | null;
  reparacion_solicitada: string | null;
  clave_codigo: string | null;
  descripcion_equipo: string | null;
  checklist_ingreso: Checklist | null;
  checklist_egreso: Checklist | null;
  tecnico_id: string | null;
  profiles: { nombre: string } | null;
  estado: TicketStatus;
  ingreso: string;
  entregado_at: string | null;
  contabilizado_at?: string | null;
  tienda_id: string | null;
  tiendas: { nombre: string } | null;
  movs: MovTicketRow[] | null;
  presupuesto_usd: number;
  servicios: TicketServicio[];
  pagos: Pago[] | null;
  nota: string | null;
};

const TICKET_COLS =
  "id, cliente_id, clientes(nombre), marca, equipo, imei, falla, reparacion_solicitada, clave_codigo, descripcion_equipo, checklist_ingreso, checklist_egreso, tecnico_id, profiles(nombre), estado, ingreso, entregado_at, contabilizado_at, presupuesto_usd, servicios, pagos, nota, tienda_id, tiendas(nombre), movs:movimientos_caja(id, caja_id, monto, cotizacion, conciliacion_id, etiqueta, medio_pago, cajas(moneda))";

function toTicket(row: TicketRow): Ticket {
  return {
    id: row.id,
    clienteId: row.cliente_id ?? "",
    cliente: row.clientes?.nombre ?? "—",
    marca: row.marca ?? undefined,
    equipo: row.equipo,
    imei: row.imei ?? "—",
    falla: row.falla ?? "",
    reparacionSolicitada: row.reparacion_solicitada ?? undefined,
    claveCodigo: row.clave_codigo ?? undefined,
    descripcionEquipo: row.descripcion_equipo ?? undefined,
    checklistIngreso: row.checklist_ingreso ?? undefined,
    checklistEgreso: row.checklist_egreso ?? undefined,
    tecnicoId: row.tecnico_id,
    tecnico: row.profiles?.nombre ?? null,
    estado: row.estado,
    ingreso: `${fmtDayMonth(row.ingreso)} ${fmtTime(row.ingreso)}`,
    fechaISO: fechaISOAR(row.ingreso),
    entregado: row.entregado_at
      ? `${fmtDayMonth(row.entregado_at)} ${fmtTime(row.entregado_at)}`
      : undefined,
    entregadoISO: row.entregado_at ? fechaISOAR(row.entregado_at) : undefined,
    presupuestoUsd: row.presupuesto_usd,
    servicios: row.servicios ?? [],
    pagos: row.pagos ?? undefined,
    nota: row.nota ?? undefined,
    tiendaId: row.tienda_id ?? undefined,
    tienda: row.tiendas?.nombre ?? undefined,
    sena: senaDeTicket(row.movs),
    contabilizado: !!row.contabilizado_at,
  };
}

export async function listTickets(): Promise<Ticket[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("tickets")
    .select(TICKET_COLS)
    .order("ingreso", { ascending: false });
  if (error) throw error;
  return (data as unknown as TicketRow[]).map(toTicket);
}

export async function createTicket(data: {
  clienteId: string;
  marca?: string;
  equipo: string;
  imei?: string;
  falla: string;
  reparacionSolicitada?: string;
  claveCodigo?: string;
  descripcionEquipo?: string;
  checklistIngreso?: Checklist;
  tecnicoId: string | null;
  /** `null` = la tienda principal. */
  tiendaId: string | null;
}): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("tickets")
    .insert({
      cliente_id: data.clienteId,
      marca: data.marca || null,
      equipo: data.equipo,
      imei: data.imei || null,
      falla: data.falla,
      reparacion_solicitada: data.reparacionSolicitada || null,
      clave_codigo: data.claveCodigo || null,
      descripcion_equipo: data.descripcionEquipo || null,
      checklist_ingreso: data.checklistIngreso ?? null,
      tecnico_id: data.tecnicoId,
      tienda_id: data.tiendaId,
      estado: "recibido" satisfies TicketStatus,
      servicios: [],
    })
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

/** Checklist de egreso -- se completa aparte (botón propio en el detalle
 * del ticket), nunca junto con el alta. */
export async function setChecklistEgreso(id: number, checklist: Checklist): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("tickets")
    .update({ checklist_egreso: checklist })
    .eq("id", id)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

export type EntregarTicketInput = {
  checklist: Checklist;
  pagos: Pago[];
  /** Cotización blue vigente -- para convertir a pesos el monto de los
   * pagos que van a una caja ARS, mismo criterio que `createVenta`. */
  dolarVenta: number;
  /** Cuándo retiró el cliente (ISO ya validado con `fechaRetiroISO`);
   * sin dato = ahora. */
  entregadoAt?: string | null;
};

/** Entrega el equipo: guarda el checklist de egreso (si se completó/editó en
 * el modal) + los pagos registrados, genera el movimiento correspondiente
 * por cada pago (caja o cuenta corriente -- mismo patrón que `createVenta`
 * en `lib/db/ventas.ts`, sin stock de por medio: un ticket no descuenta
 * celulares/repuestos al entregar) y pasa `estado` a `"entregado"`. */
export async function entregarTicket(id: number, data: EntregarTicketInput): Promise<Ticket> {
  const user = await requireUser();
  const supabase = createServerClient();

  const { data: readData, error: readError } = await supabase
    .from("tickets")
    .select("cliente_id, clientes(nombre)")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  // `clientes(nombre)` lo tipa como array el parser de select de
  // supabase-js -- mismo cast a fila-plana que hace `TicketRow` arriba.
  const ticketRow = readData as unknown as {
    cliente_id: string | null;
    clientes: { nombre: string } | null;
  };

  const concepto = `Entrega ticket #${id} · ${ticketRow.clientes?.nombre ?? "—"}`;
  // Recargo: de la caja elegida (o de la org para cuenta corriente), nunca
  // del cliente; queda como snapshot en los pagos del ticket.
  const pagosConRecargo = await conRecargoDeCaja(data.pagos.filter((p) => !p.sena));
  // Snapshot de lo cobrado en pesos (`montoArs` = el monto del movimiento de
  // caja, recargo incluido): el Ticket de egreso lo muestra tal cual, nunca
  // recalculado con el dólar de hoy -- mismo criterio que Ventas.
  const pagos = pagosConRecargo.map((p) =>
    p.medio !== "cuenta_corriente" && p.cajaId && p.caja === "ars"
      ? {
          ...p,
          cotizacion: data.dolarVenta,
          montoArs: Math.round(montoConRecargo(p.montoUsd, p.recargoPct) * data.dolarVenta),
        }
      : p,
  );

  for (const pago of pagos) {
    const montoReal = montoConRecargo(pago.montoUsd, pago.recargoPct);
    if (pago.medio === "cuenta_corriente") {
      if (!ticketRow.cliente_id) continue;
      await createMovimientoCC({
        clienteId: ticketRow.cliente_id,
        tipo: "cargo",
        concepto,
        montoUsd: montoReal,
        ticketId: id,
      });
    } else if (pago.cajaId) {
      const monto = pago.caja === "ars" ? Math.round(montoReal * data.dolarVenta) : montoReal;
      const { error: movError } = await supabase.from("movimientos_caja").insert({
        caja_id: pago.cajaId,
        concepto,
        medio_pago: pago.medio,
        tipo: "ingreso",
        monto,
        cotizacion: data.dolarVenta,
        usuario_id: user.id,
        usuario_nombre: user.nombre,
        ticket_id: id,
      });
      if (movError) throw movError;
    }
  }

  // La seña (si hay) va primero entre los pagos guardados, armada desde lo
  // que entró a caja: no se confía en el cliente y no genera otro movimiento.
  const { data: senaRow, error: senaError } = await supabase
    .from("movimientos_caja")
    .select("id, caja_id, monto, cotizacion, conciliacion_id, etiqueta, medio_pago, cajas(moneda)")
    .eq("ticket_id", id)
    .eq("etiqueta", "sena");
  if (senaError) throw senaError;
  const sena = senaDeTicket(senaRow as unknown as MovTicketRow[]);
  const pagosGuardados = sena ? [pagoDeSena(sena), ...pagos] : pagos;

  const { data: row, error } = await supabase
    .from("tickets")
    .update({
      checklist_egreso: data.checklist,
      pagos: pagosGuardados,
      estado: "entregado" satisfies TicketStatus,
      entregado_at: data.entregadoAt ?? new Date().toISOString(),
    })
    .eq("id", id)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

/** Suma un ítem a "Servicios asociados" (catálogo, repuesto o libre) y
 * recalcula `presupuesto_usd` como la suma de todos. Un `repuesto` además
 * descuenta stock -- mismo patrón leer-y-escribir que `lib/db/ventas.ts`
 * para `VentaItem.repuestos`, salvo que acá el repuesto es un ítem
 * facturable propio (con su precio a mano), no un insumo de otro ítem. */
export async function addTicketItem(ticketId: number, item: TicketServicio): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: current, error: readError } = await supabase
    .from("tickets")
    .select("servicios")
    .eq("id", ticketId)
    .single();
  if (readError) throw readError;

  // El costo de un repuesto lo congela el server (nunca el que manda el
  // cliente); servicio/libre no traen costo de mercadería.
  const { costoUsd: _costoCliente, ...itemSinCosto } = item;
  let nuevo: TicketServicio = itemSinCosto;
  let rep: { stock: number; costo_usd: number | null } | null = null;
  if (item.origen === "repuesto" && item.repuestoId) {
    const { data, error: repError } = await supabase
      .from("repuestos")
      .select("stock, costo_usd")
      .eq("id", item.repuestoId)
      .single();
    if (repError) throw repError;
    rep = data;
    if (data.costo_usd !== null) nuevo = { ...itemSinCosto, costoUsd: Number(data.costo_usd) };
  }

  const servicios: TicketServicio[] = [...((current.servicios as TicketServicio[]) ?? []), nuevo];
  const presupuesto = servicios.reduce((a, s) => a + s.precioUsd * (s.cantidad ?? 1), 0);

  if (rep && item.repuestoId) {
    const cantidad = item.cantidad ?? 1;
    const { error: stockError } = await supabase
      .from("repuestos")
      .update({ stock: rep.stock - cantidad })
      .eq("id", item.repuestoId);
    if (stockError) throw stockError;
    await addMovimiento(
      "repuesto",
      item.repuestoId,
      `Usado en ticket #${ticketId}: -${cantidad} unidades`,
      "egreso",
    );
  }

  const { data: row, error } = await supabase
    .from("tickets")
    .update({ servicios, presupuesto_usd: presupuesto })
    .eq("id", ticketId)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

/** Saca un ítem de "Servicios asociados" por índice -- si era un
 * `repuesto`, repone el stock consumido. */
export async function removeTicketItem(ticketId: number, index: number): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: current, error: readError } = await supabase
    .from("tickets")
    .select("servicios")
    .eq("id", ticketId)
    .single();
  if (readError) throw readError;

  const servicios: TicketServicio[] = (current.servicios as TicketServicio[]) ?? [];
  const item = servicios[index];
  if (!item) throw new Error("Ítem no encontrado");
  const nuevos = servicios.filter((_, i) => i !== index);
  const presupuesto = nuevos.reduce((a, s) => a + s.precioUsd * (s.cantidad ?? 1), 0);

  if (item.origen === "repuesto" && item.repuestoId) {
    const cantidad = item.cantidad ?? 1;
    const { data: rep, error: repError } = await supabase
      .from("repuestos")
      .select("stock")
      .eq("id", item.repuestoId)
      .single();
    if (repError) throw repError;
    const { error: stockError } = await supabase
      .from("repuestos")
      .update({ stock: rep.stock + cantidad })
      .eq("id", item.repuestoId);
    if (stockError) throw stockError;
    await addMovimiento(
      "repuesto",
      item.repuestoId,
      `Devuelto de ticket #${ticketId}: +${cantidad} unidades`,
      "ingreso",
    );
  }

  const { data: row, error } = await supabase
    .from("tickets")
    .update({ servicios: nuevos, presupuesto_usd: presupuesto })
    .eq("id", ticketId)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

/** Edita el precio de un ítem ya cargado (por índice) -- no toca stock, solo
 * `precioUsd` y el `presupuesto_usd` recalculado. */
export async function updateTicketItemPrecio(
  ticketId: number,
  index: number,
  precioUsd: number,
): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: current, error: readError } = await supabase
    .from("tickets")
    .select("servicios")
    .eq("id", ticketId)
    .single();
  if (readError) throw readError;

  const servicios: TicketServicio[] = (current.servicios as TicketServicio[]) ?? [];
  if (!servicios[index]) throw new Error("Ítem no encontrado");
  const nuevos = servicios.map((s, i) => (i === index ? { ...s, precioUsd } : s));
  const presupuesto = nuevos.reduce((a, s) => a + s.precioUsd * (s.cantidad ?? 1), 0);

  const { data: row, error } = await supabase
    .from("tickets")
    .update({ servicios: nuevos, presupuesto_usd: presupuesto })
    .eq("id", ticketId)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  return toTicket(row as unknown as TicketRow);
}

export async function setTicketEstado(id: number, estado: TicketStatus): Promise<Ticket> {
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("tickets")
    // Pasarlo a «entregado» a mano también registra cuándo (si no lo tenía).
    .update(estado === "entregado" ? { estado } : { estado, entregado_at: null })
    .eq("id", id)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
  if (estado === "entregado" && !(row as unknown as TicketRow).entregado_at) {
    const { data: conFecha, error: e2 } = await supabase
      .from("tickets")
      .update({ entregado_at: new Date().toISOString() })
      .eq("id", id)
      .select(TICKET_COLS)
      .single();
    if (e2) throw e2;
    return toTicket(conFecha as unknown as TicketRow);
  }
  return toTicket(row as unknown as TicketRow);
}

/** Un turno puede referenciar el ticket (`turnos.ticket_id`, ej. "retira
 * reparación" vinculado) -- el FK es `NO ACTION`, así que hay que
 * desvincularlo antes de poder borrar el ticket. */
export async function deleteTicket(id: number): Promise<void> {
  const supabase = createServerClient();

  const { error: unlinkError } = await supabase
    .from("turnos")
    .update({ ticket_id: null })
    .eq("ticket_id", id);
  if (unlinkError) throw unlinkError;

  // La seña sin conciliar se va con el ticket; la conciliada queda en la caja
  // (`ticket_id` pasa a null por el FK): su conciliación ya la contó.
  const { error: senaError } = await supabase
    .from("movimientos_caja")
    .delete()
    .eq("ticket_id", id)
    .eq("etiqueta", "sena")
    .is("conciliacion_id", null);
  if (senaError) throw senaError;

  const { error } = await supabase.from("tickets").delete().eq("id", id);
  if (error) throw error;
}

// ─────────────────────────── Técnicos ───────────────────────────

/** No hay tabla de "técnicos" separada -- el selector ofrece cualquier
 * usuario activo de la organización (RLS ya los acota), no solo los de
 * rol `tecnico`: en equipos chicos el admin o un vendedor también arman
 * tickets. */
export async function listTecnicos(): Promise<{ id: string; nombre: string }[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, nombre")
    .eq("activo", true)
    .order("nombre");
  if (error) throw error;
  return data;
}

// ─────────────────────────── Servicios (catálogo) ───────────────────────────

type ServicioRow = {
  id: string;
  nombre: string;
  descripcion: string | null;
  precio_usd: number;
  garantia_dias: number;
  activo: boolean;
};

function toServicio(row: ServicioRow): Servicio {
  return {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion ?? "",
    precioUsd: row.precio_usd,
    garantiaDias: row.garantia_dias,
    activo: row.activo,
  };
}

export async function listServicios(): Promise<Servicio[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("servicios")
    .select("id, nombre, descripcion, precio_usd, garantia_dias, activo")
    .order("nombre");
  if (error) throw error;
  return data.map(toServicio);
}

export async function saveServicio(servicio: Servicio): Promise<Servicio> {
  const supabase = createServerClient();
  const patch = {
    nombre: servicio.nombre,
    descripcion: servicio.descripcion?.trim() ?? "",
    precio_usd: servicio.precioUsd,
    garantia_dias: servicio.garantiaDias,
    activo: servicio.activo,
  };
  const query = servicio.id
    ? supabase.from("servicios").update(patch).eq("id", servicio.id)
    : supabase.from("servicios").insert(patch);
  const { data: row, error } = await query
    .select("id, nombre, descripcion, precio_usd, garantia_dias, activo")
    .single();
  if (error) throw error;
  return toServicio(row);
}

// ─────────────────────────── Seña ───────────────────────────

/** Ingreso de la seña de una reparación en su caja (etiqueta «Seña»). */
export async function crearSenaTicket(ticketId: number, cliente: string, s: SenaResuelta) {
  const user = await requireUser();
  const supabase = createServerClient();
  const { error } = await supabase.from("movimientos_caja").insert({
    caja_id: s.cajaId,
    concepto: `Seña reparación #${ticketId} · ${cliente}`,
    medio_pago: s.medio,
    tipo: "ingreso",
    monto: s.monto,
    cotizacion: s.cotizacion > 0 ? s.cotizacion : null,
    usuario_id: user.id,
    usuario_nombre: user.nombre,
    ticket_id: ticketId,
    etiqueta: "sena",
  });
  if (error) throw error;
}

/** «Pasar a reparación»: el turno queda atendido y vinculado al ticket, y su
 * seña (si tenía) pasa a ser la de la reparación — el mismo movimiento, que
 * deja de colgar del turno (borrar el turno no se la lleva). */
export async function vincularTurnoATicket(turnoId: string, ticketId: number): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase
    .from("turnos")
    .update({ ticket_id: ticketId, estado: "atendido" })
    .eq("id", turnoId);
  if (error) throw error;
  const { error: senaError } = await supabase
    .from("movimientos_caja")
    .update({ ticket_id: ticketId, turno_id: null })
    .eq("turno_id", turnoId)
    .eq("etiqueta", "sena");
  if (senaError) throw senaError;
}

export async function getTicket(id: number): Promise<Ticket> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("tickets").select(TICKET_COLS).eq("id", id).single();
  if (error) throw error;
  return toTicket(data as unknown as TicketRow);
}

/** Check «CONTAB» de la tabla de Reparaciones (`tickets.contabilizado_at`). */
export async function setTicketContabilizado(id: number, contabilizado: boolean): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase
    .from("tickets")
    .update({ contabilizado_at: contabilizado ? new Date().toISOString() : null })
    .eq("id", id);
  if (error) throw error;
}
