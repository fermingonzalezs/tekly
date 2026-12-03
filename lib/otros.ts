import type { OtroItem, OtroUnidad } from "@/lib/types";

/** Cantidad total en stock de un producto de "Otros" (serializado o no). */
export function otroCantidad(o: OtroItem): number {
  return o.serializado ? o.unidades.length : o.cantidad;
}

/** Costo promedio por unidad — igual al costo único cuando no es serializado. */
export function otroCostoPromedio(o: OtroItem): number {
  if (!o.serializado) return o.costoUsd;
  if (o.unidades.length === 0) return 0;
  return Math.round(
    o.unidades.reduce((a, u) => a + u.costoUsd, 0) / o.unidades.length,
  );
}

/** Valor total del stock de este producto, a costo. */
export function otroValorStock(o: OtroItem): number {
  return o.serializado
    ? o.unidades.reduce((a, u) => a + u.costoUsd, 0)
    : o.cantidad * o.costoUsd;
}

/** Unidades que se pueden vender: la cantidad, o las unidades serializadas
 * que no están vendidas ni reservadas (sin `estado` = disponible). */
export function otroDisponibles(o: OtroItem): number {
  if (!o.serializado) return Math.max(0, o.cantidad);
  return o.unidades.filter((u) => (u.estado ?? "disponible") === "disponible").length;
}

/**
 * Cambio de stock de un producto de "Otros" al vender/regalar (`egreso`) o al
 * devolverlo borrando la venta (`ingreso`). Serializado: la unidad `serial`
 * pasa a vendida / disponible. Por cantidad: resta o suma. Nunca deja stock
 * negativo ni vende una unidad que no está disponible.
 */
export function movimientoStockOtro(
  o: OtroItem,
  mov: { cantidad: number; serial?: string },
  sentido: "egreso" | "ingreso",
):
  | { ok: true; patch: { cantidad: number } | { unidades: OtroUnidad[] } }
  | { ok: false; error: string } {
  const cantidad = Math.max(1, Math.round(mov.cantidad));
  if (o.serializado) {
    const idx = o.unidades.findIndex((u) => u.serial === mov.serial);
    if (!mov.serial || idx === -1) {
      return { ok: false, error: `Falta la unidad (serial) de «${o.nombre}».` };
    }
    const estado = o.unidades[idx].estado ?? "disponible";
    // Una unidad reservada (p. ej. por un turno) se puede vender igual.
    if (sentido === "egreso" && estado !== "disponible" && estado !== "reservado") {
      return { ok: false, error: `La unidad ${mov.serial} de «${o.nombre}» no está disponible.` };
    }
    const unidades = o.unidades.map((u, i) =>
      i === idx ? { ...u, estado: sentido === "egreso" ? ("vendido" as const) : ("disponible" as const) } : u,
    );
    return { ok: true, patch: { unidades } };
  }
  if (sentido === "egreso" && o.cantidad < cantidad) {
    return { ok: false, error: `No hay stock suficiente de «${o.nombre}» (quedan ${o.cantidad}).` };
  }
  return {
    ok: true,
    patch: { cantidad: o.cantidad + (sentido === "egreso" ? -cantidad : cantidad) },
  };
}

/** Para comparar números de serie / IMEI: sin espacios ni guiones, en
 * minúscula («DC6V PYJ-H74» = «dc6vpyjh74»). */
export function normalizarSerie(s: string): string {
  return s.toLowerCase().replace(/[\s-]/g, "");
}

/** ¿El número de serie / IMEI `valor` contiene lo buscado? Ignora espacios,
 * guiones y mayúsculas. Una búsqueda vacía no coincide con nada. */
export function coincideSerie(valor: string | null | undefined, busqueda: string): boolean {
  const n = normalizarSerie(busqueda);
  return !!n && !!valor && normalizarSerie(valor).includes(n);
}

/** Series de las unidades de un producto serializado que coinciden con la
 * búsqueda (vacío si no es serializado o no hay búsqueda). */
export function serialesQueCoinciden(o: OtroItem, busqueda: string): string[] {
  if (!o.serializado) return [];
  return o.unidades.filter((u) => coincideSerie(u.serial, busqueda)).map((u) => u.serial);
}

/** Buscador de Inventario → Otros / categorías: nombre, descripción o el
 * número de serie de alguna de sus unidades. */
export function coincideBusquedaOtro(o: OtroItem, busqueda: string): boolean {
  const needle = busqueda.trim().toLowerCase();
  if (!needle) return true;
  return (
    o.nombre.toLowerCase().includes(needle) ||
    (o.descripcion ?? "").toLowerCase().includes(needle) ||
    serialesQueCoinciden(o, busqueda).length > 0
  );
}

/** ¿Tiene stock? Serializado: alguna unidad no vendida (disponible o
 * reservada). Por cantidad: cantidad > 0. Misma regla que el trigger
 * `categorias_inventario_cambio_modo`. */
export function otroTieneStock(o: OtroItem): boolean {
  return o.serializado
    ? o.unidades.some((u) => (u.estado ?? "disponible") !== "vendido")
    : o.cantidad > 0;
}

/** Columna «N.º de serie» de la tabla de Otros (categorías serializadas): las
 * series de las unidades en stock (no vendidas), primero las que coinciden con
 * la búsqueda. `principal` es la que se muestra y `mas` cuántas quedan
 * (chip «+N»). Por cantidad, o sin unidades en stock: `principal` vacío. */
export function seriesEnStock(
  o: OtroItem,
  busqueda = "",
): { principal?: string; mas: number; todas: string[] } {
  if (!o.serializado) return { mas: 0, todas: [] };
  const enStock = o.unidades
    .filter((u) => (u.estado ?? "disponible") !== "vendido")
    .map((u) => u.serial);
  const coinciden = enStock.filter((s) => coincideSerie(s, busqueda));
  const todas = [...coinciden, ...enStock.filter((s) => !coinciden.includes(s))];
  return { principal: todas[0], mas: Math.max(0, todas.length - 1), todas };
}
