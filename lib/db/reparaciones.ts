import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import { requireUser } from "@/lib/auth";
import { addMovimiento } from "@/lib/db/inventario";
import { createMovimientoCC } from "@/lib/db/cuentas-corrientes";
import { conRecargoDeCaja } from "@/lib/db/cajas";
import { montoConRecargo } from "@/lib/ventas";
import { fechaISOAR, fmtDayMonth, fmtTime } from "@/lib/format";
import type { Checklist, Pago, Servicio, Ticket, TicketServicio, TicketStatus } from "@/lib/types";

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
  presupuesto_usd: number;
  servicios: TicketServicio[];
  pagos: Pago[] | null;
  nota: string | null;
};

const TICKET_COLS =
  "id, cliente_id, clientes(nombre), marca, equipo, imei, falla, reparacion_solicitada, clave_codigo, descripcion_equipo, checklist_ingreso, checklist_egreso, tecnico_id, profiles(nombre), estado, ingreso, presupuesto_usd, servicios, pagos, nota";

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
    presupuestoUsd: row.presupuesto_usd,
    servicios: row.servicios ?? [],
    pagos: row.pagos ?? undefined,
    nota: row.nota ?? undefined,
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
  const pagosConRecargo = await conRecargoDeCaja(data.pagos);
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

  const { data: row, error } = await supabase
    .from("tickets")
    .update({
      checklist_egreso: data.checklist,
      pagos,
      estado: "entregado" satisfies TicketStatus,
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
    .update({ estado })
    .eq("id", id)
    .select(TICKET_COLS)
    .single();
  if (error) throw error;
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
  precio_usd: number;
  garantia_dias: number;
  activo: boolean;
};

function toServicio(row: ServicioRow): Servicio {
  return {
    id: row.id,
    nombre: row.nombre,
    precioUsd: row.precio_usd,
    garantiaDias: row.garantia_dias,
    activo: row.activo,
  };
}

export async function listServicios(): Promise<Servicio[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("servicios")
    .select("id, nombre, precio_usd, garantia_dias, activo")
    .order("nombre");
  if (error) throw error;
  return data.map(toServicio);
}

export async function saveServicio(servicio: Servicio): Promise<Servicio> {
  const supabase = createServerClient();
  const patch = {
    nombre: servicio.nombre,
    precio_usd: servicio.precioUsd,
    garantia_dias: servicio.garantiaDias,
    activo: servicio.activo,
  };
  const query = servicio.id
    ? supabase.from("servicios").update(patch).eq("id", servicio.id)
    : supabase.from("servicios").insert(patch);
  const { data: row, error } = await query
    .select("id, nombre, precio_usd, garantia_dias, activo")
    .single();
  if (error) throw error;
  return toServicio(row);
}
