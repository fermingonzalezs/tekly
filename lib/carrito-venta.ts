// Carrito «Vender desde el stock»: el usuario va sumando unidades desde
// Inventario y, al confirmar, se abre «Nueva venta» con esas unidades ya
// cargadas. Lógica pura (sin `window`); el estado vive en `sessionStorage`
// vía `components/ventas/carrito-venta.tsx`.

import type { OtroItem } from "@/lib/types";

export type TipoCarrito = "celular" | "notebook" | "otro";

export type ItemCarrito = {
  tipo: TipoCarrito;
  id: string;
  /** Solo «otro» serializado: qué unidad del producto (`id`) es. */
  serial?: string;
  /** Para mostrar en la barra sin tener que buscar la unidad. */
  nombre: string;
  precioUsd: number;
};

export const CARRITO_KEY = "tekly:carrito-venta:v1";

/** Se puede vender: disponible, en depósito o reservado (p. ej. por un
 * turno). Lo reservado se avisa con un chip, pero no bloquea la venta. */
export const vendible = (estado: string): boolean =>
  estado === "disponible" || estado === "deposito" || estado === "reservado";

type ClaveCarrito = Pick<ItemCarrito, "tipo" | "id" | "serial">;

/** Identidad de una línea del carrito. */
export const claveCarrito = (i: ClaveCarrito): string => `${i.tipo}:${i.id}:${i.serial ?? ""}`;

export const enCarrito = (carrito: ItemCarrito[], item: ClaveCarrito): boolean =>
  carrito.some((i) => claveCarrito(i) === claveCarrito(item));

/** Agrega o saca la unidad (cada unidad entra una sola vez). */
export function alternarEnCarrito(carrito: ItemCarrito[], item: ItemCarrito): ItemCarrito[] {
  return enCarrito(carrito, item)
    ? carrito.filter((i) => claveCarrito(i) !== claveCarrito(item))
    : [...carrito, item];
}

export const totalCarrito = (carrito: ItemCarrito[]): number =>
  carrito.reduce((a, i) => a + i.precioUsd, 0);

/** Lee el carrito guardado; cualquier cosa rara → vacío. */
export function parseCarrito(raw: string | null): ItemCarrito[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return data.filter(
      (i): i is ItemCarrito =>
        !!i &&
        typeof i === "object" &&
        (i.tipo === "celular" || i.tipo === "notebook" || i.tipo === "otro") &&
        (i.serial === undefined || typeof i.serial === "string") &&
        typeof i.id === "string" &&
        typeof i.nombre === "string" &&
        typeof i.precioUsd === "number",
    );
  } catch {
    return [];
  }
}

/** ¿Se puede vender este producto de Otros (o esa unidad, si es serializado)? */
function otroVendible(o: OtroItem | undefined, serial?: string): boolean {
  if (!o) return false;
  if (!o.serializado) return !serial && o.cantidad > 0;
  return o.unidades.some((u) => u.serial === serial && vendible(u.estado ?? "disponible"));
}

/** Al pasar a la venta, solo lo que sigue a la venta en el stock
 * (disponible o reservado; alguien pudo venderlo mientras tanto). Devuelve lo que entra y lo que quedó afuera. */
export function filtrarDisponibles(
  carrito: ItemCarrito[],
  disponibles: { celulares: Set<string>; notebooks: Set<string>; otros: OtroItem[] },
): { entran: ItemCarrito[]; afuera: ItemCarrito[] } {
  const entran: ItemCarrito[] = [];
  const afuera: ItemCarrito[] = [];
  for (const i of carrito) {
    const queda =
      i.tipo === "celular"
        ? disponibles.celulares.has(i.id)
        : i.tipo === "notebook"
          ? disponibles.notebooks.has(i.id)
          : otroVendible(disponibles.otros.find((o) => o.id === i.id), i.serial);
    (queda ? entran : afuera).push(i);
  }
  return { entran, afuera };
}
