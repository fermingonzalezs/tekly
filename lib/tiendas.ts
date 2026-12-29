// Tiendas / páginas de una organización (lógica pura, con test). Un negocio
// puede vender desde más de una página con la misma cuenta (ej. Hellstore y
// Heavenstore); la venta guarda cuál. La tienda principal es el nombre de la
// organización y no es una fila de `tiendas`.

import type { Tienda, TiendaSeleccion } from "@/lib/types";

export const TIENDA_NOMBRE_MAX = 60;

/** Espacios colapsados y recortados («  Heaven   Store » → «Heaven Store»). */
export function normalizarNombreTienda(nombre: string): string {
  return nombre.trim().replace(/\s+/g, " ");
}

/** Vendedores y tiendas comparten la regla de nombre: obligatorio, con tope y
 * sin repetir (sin importar mayúsculas ni espacios). `null` = válido. */
export function errorNombreLista(
  nombre: string,
  otros: { id: string; nombre: string }[],
  idPropio: string | null,
  reservado?: string,
): string | null {
  const limpio = normalizarNombreTienda(nombre);
  if (!limpio) return "Escribí un nombre.";
  if (limpio.length > TIENDA_NOMBRE_MAX) {
    return `El nombre no puede pasar de ${TIENDA_NOMBRE_MAX} caracteres.`;
  }
  const clave = (n: string) => normalizarNombreTienda(n).toLocaleLowerCase("es");
  if (
    (reservado && clave(reservado) === clave(limpio)) ||
    otros.some((o) => o.id !== idPropio && clave(o.nombre) === clave(limpio))
  ) {
    return `Ya existe «${limpio}».`;
  }
  return null;
}

export type TiendaResuelta =
  | { ok: true; id: string | null }
  | { ok: false; error: string };

/** `tienda_id` de la tienda elegida: `null` = la principal. */
export function resolverTienda(sel: TiendaSeleccion | undefined, tiendas: Tienda[]): TiendaResuelta {
  if (!sel || sel.tipo === "principal") return { ok: true, id: null };
  return tiendas.some((t) => t.id === sel.id)
    ? { ok: true, id: sel.id }
    : { ok: false, error: "La tienda elegida no existe." };
}
