import type { Ticket, TicketServicio } from "@/lib/types";
import type { Rol } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";

/** Rentabilidad de un ticket: precio total de sus ítems menos el costo de
 * los repuestos usados. La mano de obra (servicios del catálogo / ítems
 * libres) no tiene costo de mercadería: es ganancia. El costo de cada
 * repuesto es el congelado al agregarlo (`TicketServicio.costoUsd`); en
 * tickets viejos sin snapshot, el costo actual del repuesto. Lógica pura
 * (la usan el detalle del ticket y Analíticas). */
export function rentabilidadTicket(
  servicios: TicketServicio[],
  costoRepuestoActual: (repuestoId: string) => number | undefined = () => undefined,
): {
  precioUsd: number;
  costoUsd: number;
  gananciaUsd: number;
  margenPct: number | null;
  /** Repuestos sin costo conocido (no entran en el costo). */
  sinCosto: number;
} {
  let precio = 0;
  let costo = 0;
  let sinCosto = 0;
  for (const s of servicios) {
    const cantidad = s.cantidad ?? 1;
    precio += s.precioUsd * cantidad;
    const c = costoDeItem(s, costoRepuestoActual);
    if (c === undefined) {
      if (s.origen === "repuesto") sinCosto += 1;
      continue;
    }
    costo += c * cantidad;
  }
  return {
    precioUsd: precio,
    costoUsd: costo,
    gananciaUsd: precio - costo,
    margenPct: precio > 0 ? ((precio - costo) / precio) * 100 : null,
    sinCosto,
  };
}

/** Costo unitario de un ítem de ticket: snapshot, o (repuesto sin
 * snapshot) el costo actual del repuesto. Servicio/libre sin costo cargado
 * → `undefined`. */
export function costoDeItem(
  s: TicketServicio,
  costoRepuestoActual: (repuestoId: string) => number | undefined,
): number | undefined {
  if (s.costoUsd !== undefined) return s.costoUsd;
  if (s.origen === "repuesto" && s.repuestoId) return costoRepuestoActual(s.repuestoId);
  return undefined;
}

/** Un usuario solo-vendedor no recibe costos: se borra el snapshot de cada
 * ítem antes de mandar el ticket al cliente (todo lo que viaja en el payload
 * se lee). Admin y técnico -- y Vendedor + Técnico -- sí los ven. */
export function ticketParaRol<T extends Pick<Ticket, "servicios">>(
  ticket: T,
  roles: Rol[],
): T {
  if (tieneRol({ roles }, "admin", "tecnico")) return ticket;
  return {
    ...ticket,
    servicios: ticket.servicios.map(({ costoUsd: _c, ...s }) => s),
  };
}

/** Moneda en la que se tipea un precio de reparación. Se guarda siempre en
 * U$ (`precioUsd`); los pesos son solo para cargar y para mostrar. */
export type MonedaPrecio = "usd" | "ars";

/** U$ a guardar para un precio tipeado en `moneda`. En pesos se convierte a
 * la cotización del momento, con 4 decimales para que al volver a pesos dé
 * lo mismo que se tipeó (con 2 se pierde hasta un peso). `NaN` si el monto o la cotización no sirven. */
export function precioUsdDesde(monto: number, moneda: MonedaPrecio, cotizacion: number): number {
  if (!Number.isFinite(monto) || monto < 0) return NaN;
  if (moneda === "usd") return monto;
  if (!Number.isFinite(cotizacion) || cotizacion <= 0) return NaN;
  return Math.round((monto / cotizacion) * 10000) / 10000;
}

/** Pesos de un monto en U$ a una cotización (redondeado al peso). */
export const usdAArs = (usd: number, cotizacion: number) => Math.round(usd * cotizacion);
