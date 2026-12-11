import type { MedioPago, Pago, Ticket, TicketSena, TicketServicio } from "@/lib/types";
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

/** Fecha y hora de retiro elegidas al entregar («2026-12-10» + «18:05», hora
 * argentina) → `timestamptz`. `null` si no son válidas o quedan en el futuro
 * (el server usa ahora). Argentina no tiene horario de verano: UTC−3 fijo. */
export function fechaRetiroISO(fecha: string, hora: string, ahora = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !/^\d{2}:\d{2}$/.test(hora)) return null;
  const d = new Date(`${fecha}T${hora}:00-03:00`);
  if (Number.isNaN(d.getTime()) || d.getTime() > ahora.getTime() + 60_000) return null;
  return d.toISOString();
}

/** Movimiento de caja de un ticket tal como llega embebido (`movimientos_caja`
 * con `ticket_id`): el de etiqueta «sena» es la seña. */
export type MovTicketRow = {
  id: string;
  caja_id: string;
  monto: number | string;
  cotizacion: number | string | null;
  conciliacion_id: string | null;
  etiqueta: string | null;
  medio_pago: MedioPago;
  cajas: { moneda: "usd" | "ars" } | null;
};

/** La seña de un ticket a partir de sus movimientos de caja. El U$ sale de
 * lo que entró a caja (pesos ÷ la cotización guardada), nunca del dólar de hoy;
 * una seña en pesos sin cotización vale 0 U$ (no se inventa). */
export function senaDeTicket(movs: MovTicketRow[] | null | undefined): TicketSena | undefined {
  const m = (movs ?? []).find((x) => x.etiqueta === "sena");
  if (!m) return undefined;
  const monto = Number(m.monto);
  const cotizacion = m.cotizacion != null ? Number(m.cotizacion) : null;
  const moneda = m.cajas?.moneda ?? "usd";
  const montoUsd =
    moneda === "usd"
      ? Math.round(monto * 100) / 100
      : cotizacion && cotizacion > 0
        ? Math.round((monto / cotizacion) * 100) / 100
        : 0;
  return {
    movimientoId: m.id,
    cajaId: m.caja_id,
    monto,
    cotizacion,
    conciliado: m.conciliacion_id != null,
    montoUsd,
    moneda,
    medio: m.medio_pago,
  };
}

/** La seña como `Pago` del ticket (`sena: true`): se guarda junto a los pagos
 * de la entrega pero **no** genera otro movimiento (ya entró a caja). */
export function pagoDeSena(s: TicketSena): Pago {
  return {
    medio: s.medio,
    montoUsd: s.montoUsd,
    caja: s.moneda,
    cajaId: s.cajaId,
    sena: true,
    ...(s.moneda === "ars"
      ? { montoArs: s.monto, ...(s.cotizacion ? { cotizacion: s.cotizacion } : {}) }
      : {}),
  };
}

/** Lo que queda por cobrar al entregar: presupuesto menos la seña. */
export function aCobrarAlEntregar(presupuestoUsd: number, sena: Pick<TicketSena, "montoUsd"> | undefined): number {
  return Math.max(0, Math.round((presupuestoUsd - (sena?.montoUsd ?? 0)) * 100) / 100);
}
