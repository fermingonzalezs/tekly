// «Pasar a venta» desde un turno de la Agenda: qué entra precargado en Nueva
// venta. Lógica pura (sin Supabase), compartida por el cliente (precarga) y
// el server (monto de la seña).

import { vendible } from "@/lib/carrito-venta";
import type {
  Celular,
  ClienteSeleccion,
  OtroItem,
  PedidoSena,
  Turno,
} from "@/lib/types";

/** Ítem del stock que entra ya cargado en Nueva venta. */
export type ItemPrecarga =
  | { tipo: "celular"; id: string }
  | { tipo: "notebook"; id: string }
  | { tipo: "otro"; id: string; serial?: string; cantidad: number };

/** Turno de origen de la venta: su seña ya está en caja y cuenta como
 * pagada (no se vuelve a cobrar ni genera otro movimiento). */
export type TurnoDeVenta = {
  id: string;
  /** Seña en U$ (0 = sin seña). */
  senaUsd: number;
};

/** Lo que llega precargado a Nueva venta (carrito de Inventario o turno). */
export type PrecargaVenta = {
  items: ItemPrecarga[];
  cliente?: Exclude<ClienteSeleccion, { tipo: "libre" }>;
  /** `undefined` = la tienda principal. */
  tiendaId?: string;
  turno?: TurnoDeVenta;
};

export const PRECARGA_VACIA: PrecargaVenta = { items: [] };

/** Seña de un turno en U$: si la caja es en pesos, a la cotización con la
 * que se cobró (o la de respaldo si no quedó guardada). */
export function senaEnUsd(
  sena: Pick<PedidoSena, "monto" | "cotizacion"> | undefined,
  monedaCaja: "usd" | "ars" | undefined,
  cotizacionRespaldo: number,
): number {
  if (!sena || !(sena.monto > 0)) return 0;
  if (monedaCaja !== "ars") return Math.round(sena.monto * 100) / 100;
  const cot = sena.cotizacion && sena.cotizacion > 0 ? sena.cotizacion : cotizacionRespaldo;
  if (!(cot > 0)) return 0;
  return Math.round((sena.monto / cot) * 100) / 100;
}

/** Un turno se puede pasar a venta si no salió ya una venta de él y no se
 * canceló ni quedó como «no vino». */
export function puedePasarAVenta(t: Pick<Turno, "estado" | "ventaId">): boolean {
  return !t.ventaId && t.estado !== "cancelado" && t.estado !== "no_vino";
}

/**
 * Arma la precarga de Nueva venta desde un turno: los celulares y los
 * productos de «Otros» vinculados (disponibles o reservados: lo reservado se
 * vende igual), el cliente (registrado, o «nuevo» con el nombre si se agendó
 * sin registrar: una venta necesita un cliente real), la tienda y la seña.
 * Lo que ya no está en el stock (se vendió o se borró) queda en `afuera`.
 */
export function precargaDeTurno(
  turno: Turno,
  stock: { celulares: Celular[]; otros: OtroItem[] },
  senaUsd: number,
): { precarga: PrecargaVenta; afuera: string[] } {
  const items: ItemPrecarga[] = [];
  const afuera: string[] = [];

  for (const id of turno.celularIds ?? []) {
    const c = stock.celulares.find((x) => x.id === id);
    if (c && vendible(c.estado)) items.push({ tipo: "celular", id });
    else afuera.push(c ? [c.modelo, c.almacenamiento, c.color].filter(Boolean).join(" ") : "Un celular");
  }

  for (const i of turno.itemsOtros ?? []) {
    const o = stock.otros.find((x) => x.id === i.otroId);
    if (!o) {
      afuera.push(i.nombre);
      continue;
    }
    if (i.serial) {
      const u = o.serializado ? o.unidades.find((x) => x.serial === i.serial) : undefined;
      if (u && vendible(u.estado ?? "disponible")) {
        items.push({ tipo: "otro", id: o.id, serial: i.serial, cantidad: 1 });
      } else {
        afuera.push(`${i.nombre} (${i.serial})`);
      }
    } else {
      items.push({ tipo: "otro", id: o.id, cantidad: Math.max(1, Math.round(i.cantidad ?? 1)) });
    }
  }

  const nombre = turno.cliente.trim();
  const cliente: PrecargaVenta["cliente"] = turno.clienteId
    ? { tipo: "existente", id: turno.clienteId, nombre }
    : nombre
      ? { tipo: "nuevo", nombre }
      : undefined;

  return {
    precarga: {
      items,
      cliente,
      tiendaId: turno.tiendaId,
      turno: { id: turno.id, senaUsd },
    },
    afuera,
  };
}
