"use server";

import { ticketParaRol, fechaRetiroISO } from "@/lib/reparaciones";
import { revalidatePath } from "next/cache";
import { requireEscritura, requireRoleEscritura } from "@/lib/auth";
import { resolveCliente } from "@/lib/db/clientes";
import {
  setTicketContabilizado,
  addTicketItem,
  createTicket,
  entregarTicket,
  removeTicketItem,
  saveServicio,
  setChecklistEgreso,
  setTicketEstado,
  updateTicketItemPrecio,
  deleteTicket,
  crearSenaTicket,
  vincularTurnoATicket,
  getTicket,
} from "@/lib/db/reparaciones";
import { resolverSenaCaja } from "@/lib/db/senas";
import type { SenaCaja } from "@/lib/pedidos";
import type {
  Checklist,
  ClienteSeleccion,
  Pago,
  Servicio,
  TicketServicio,
  TicketStatus,
  TiendaSeleccion,
} from "@/lib/types";
import { resolveTiendaId } from "@/lib/db/tiendas";
import { getNegocio } from "@/lib/db/configuracion";

export async function createTicketAction(data: {
  cliente: Exclude<ClienteSeleccion, { tipo: "libre" }>;
  marca?: string;
  equipo: string;
  imei?: string;
  falla: string;
  reparacionSolicitada?: string;
  claveCodigo?: string;
  descripcionEquipo?: string;
  checklistIngreso?: Checklist;
  tecnicoId: string | null;
  tienda?: TiendaSeleccion;
  /** Seña cobrada al recibir el equipo (caja + monto en su moneda). */
  sena?: SenaCaja | null;
  /** «Pasar a reparación» desde un turno de la Agenda. */
  turnoId?: string;
}) {
  const user = await requireEscritura();
  // Si viene de un turno, la seña es la del turno (se traspasa): no se carga otra.
  const sena = data.turnoId ? null : await resolverSenaCaja(data.sena ?? null);
  const cliente = await resolveCliente(data.cliente);
  const tiendaId = await resolveTiendaId(data.tienda, (await getNegocio()).nombre);
  const ticket = await createTicket({
    clienteId: cliente.id,
    marca: data.marca,
    equipo: data.equipo,
    imei: data.imei,
    falla: data.falla,
    reparacionSolicitada: data.reparacionSolicitada,
    claveCodigo: data.claveCodigo,
    descripcionEquipo: data.descripcionEquipo,
    checklistIngreso: data.checklistIngreso,
    tecnicoId: data.tecnicoId,
    tiendaId,
  });
  if (sena) await crearSenaTicket(ticket.id, cliente.nombre, sena);
  if (data.turnoId) await vincularTurnoATicket(data.turnoId, ticket.id);
  revalidatePath("/reparaciones");
  revalidatePath("/dashboard");
  if (sena || data.turnoId) {
    revalidatePath("/cajas");
    revalidatePath("/agenda");
  }
  const final = sena || data.turnoId ? await getTicket(ticket.id) : ticket;
  return ticketParaRol(final, user.roles);
}

/** Seña de un ticket que ya existe (todavía sin entregar y sin seña). */
export async function registrarSenaTicketAction(id: number, senaCaja: SenaCaja) {
  const user = await requireEscritura();
  const ticket = await getTicket(id);
  if (ticket.estado === "entregado") throw new Error("El equipo ya se entregó.");
  if (ticket.sena) throw new Error("La reparación ya tiene una seña.");
  const sena = await resolverSenaCaja(senaCaja);
  if (!sena) throw new Error("Completá la caja y el monto de la seña.");
  await crearSenaTicket(id, ticket.cliente, sena);
  revalidatePath("/reparaciones");
  revalidatePath("/cajas");
  return ticketParaRol(await getTicket(id), user.roles);
}

export async function setChecklistEgresoAction(id: number, checklist: Checklist) {
  const user = await requireEscritura();
  const ticket = await setChecklistEgreso(id, checklist);
  revalidatePath("/reparaciones");
  return ticketParaRol(ticket, user.roles);
}

export async function entregarTicketAction(
  id: number,
  data: {
    checklist: Checklist;
    pagos: Pago[];
    dolarVenta: number;
    retiroFecha?: string;
    retiroHora?: string;
  },
) {
  const user = await requireEscritura();
  const { retiroFecha, retiroHora, ...resto } = data;
  const ticket = await entregarTicket(id, {
    ...resto,
    // Se revalida acá: nunca se confía en una fecha armada en el cliente.
    entregadoAt: fechaRetiroISO(retiroFecha ?? "", retiroHora ?? ""),
  });
  revalidatePath("/reparaciones");
  revalidatePath("/cajas");
  revalidatePath("/cuentas-corrientes");
  revalidatePath("/dashboard");
  return ticketParaRol(ticket, user.roles);
}

export async function addTicketItemAction(ticketId: number, item: TicketServicio) {
  const user = await requireEscritura();
  const ticket = await addTicketItem(ticketId, item);
  revalidatePath("/reparaciones");
  return ticketParaRol(ticket, user.roles);
}

export async function removeTicketItemAction(ticketId: number, index: number) {
  const user = await requireEscritura();
  const ticket = await removeTicketItem(ticketId, index);
  revalidatePath("/reparaciones");
  return ticketParaRol(ticket, user.roles);
}

export async function updateTicketItemPrecioAction(
  ticketId: number,
  index: number,
  precioUsd: number,
) {
  const user = await requireEscritura();
  const ticket = await updateTicketItemPrecio(ticketId, index, precioUsd);
  revalidatePath("/reparaciones");
  return ticketParaRol(ticket, user.roles);
}

export async function setTicketEstadoAction(id: number, estado: TicketStatus) {
  const user = await requireEscritura();
  const ticket = await setTicketEstado(id, estado);
  revalidatePath("/reparaciones");
  revalidatePath("/dashboard");
  return ticketParaRol(ticket, user.roles);
}

export async function deleteTicketAction(id: number) {
  await requireRoleEscritura("admin");
  await deleteTicket(id);
  revalidatePath("/reparaciones");
  revalidatePath("/agenda");
  revalidatePath("/dashboard");
}

export async function saveServicioAction(servicio: Servicio) {
  await requireEscritura();
  const saved = await saveServicio(servicio);
  revalidatePath("/reparaciones");
  return saved;
}

/** Check «CONTAB» de la tabla (solo admin). */
export async function setTicketContabilizadoAction(id: number, contabilizado: boolean) {
  await requireRoleEscritura("admin");
  await setTicketContabilizado(id, contabilizado);
  revalidatePath("/reparaciones");
}
