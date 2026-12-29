import { vendible } from "@/lib/carrito-venta";
import { CONDICIONES_CELULAR } from "@/lib/status";
import type { OtroItem, OtroUnidad, OtroUnidadEstado } from "@/lib/types";

/** Estados que se eligen a mano en una unidad serializada. «Vendido» no está:
 * lo pone la venta (y lo saca borrarla). */
export const ESTADOS_UNIDAD_OTRO: OtroUnidadEstado[] = [
  "en_revision",
  "disponible",
  "deposito",
  "reservado",
  "extraviado",
  "fallado",
];

/** Estado de una unidad; las viejas sin dato son disponibles. */
export const estadoUnidad = (u: Pick<OtroUnidad, "estado">): OtroUnidadEstado =>
  u.estado ?? "disponible";

/** ¿Cuenta como stock? Todo menos lo vendido y lo extraviado (mismo criterio
 * que celulares y notebooks en «Valor de inventario»). */
export const unidadEnStock = (u: Pick<OtroUnidad, "estado">): boolean =>
  estadoUnidad(u) !== "vendido" && estadoUnidad(u) !== "extraviado";

/** Cantidad total en stock de un producto de "Otros" (serializado o no). */
export function otroCantidad(o: OtroItem): number {
  return o.serializado ? o.unidades.filter(unidadEnStock).length : o.cantidad;
}

/** Costo promedio por unidad en stock — igual al costo único cuando no es
 * serializado. Sin stock, el promedio de las que tuvo. */
export function otroCostoPromedio(o: OtroItem): number {
  if (!o.serializado) return o.costoUsd;
  const enStock = o.unidades.filter(unidadEnStock);
  const base = enStock.length > 0 ? enStock : o.unidades;
  if (base.length === 0) return 0;
  return Math.round(base.reduce((a, u) => a + u.costoUsd, 0) / base.length);
}

/** Valor total del stock de este producto, a costo. */
export function otroValorStock(o: OtroItem): number {
  return o.serializado
    ? o.unidades.filter(unidadEnStock).reduce((a, u) => a + u.costoUsd, 0)
    : o.cantidad * o.costoUsd;
}

/** Unidades libres para vender: la cantidad, o las unidades serializadas
 * disponibles o en depósito (las reservadas se venden, pero no son libres). */
export function otroDisponibles(o: OtroItem): number {
  if (!o.serializado) return Math.max(0, o.cantidad);
  return o.unidades.filter((u) => vendible(estadoUnidad(u)) && u.estado !== "reservado").length;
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
    // Un equipo vendido puede volver a entrar con la misma serie: al vender se
    // mira la unidad que está en stock y al devolver, la vendida.
    const conSerie = (ok: (u: OtroUnidad) => boolean) =>
      o.unidades.findIndex((u) => u.serial === mov.serial && ok(u));
    const preferida = conSerie((u) =>
      sentido === "egreso" ? vendible(estadoUnidad(u)) : estadoUnidad(u) === "vendido",
    );
    const idx = preferida !== -1 ? preferida : conSerie(() => true);
    if (!mov.serial || idx === -1) {
      return { ok: false, error: `Falta la unidad (serial) de «${o.nombre}».` };
    }
    // Una unidad reservada (p. ej. por un turno) se puede vender igual.
    if (sentido === "egreso" && !vendible(estadoUnidad(o.unidades[idx]))) {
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

/** Cambia a mano el estado de una unidad. «Vendido» no se elige ni se toca: es
 * de la venta. Devuelve las unidades nuevas y el texto para el historial. */
export function cambiarEstadoUnidad(
  o: OtroItem,
  serial: string,
  estado: OtroUnidadEstado,
):
  | { ok: true; unidades: OtroUnidad[]; anterior: OtroUnidadEstado }
  | { ok: false; error: string } {
  if (!o.serializado) return { ok: false, error: "Este producto no se maneja por unidad." };
  if (!ESTADOS_UNIDAD_OTRO.includes(estado)) {
    return {
      ok: false,
      error:
        estado === "vendido"
          ? "«Vendido» lo pone la venta: no se elige a mano."
          : "Estado inválido.",
    };
  }
  const conSerie = o.unidades.some((u) => u.serial === serial);
  const idx = o.unidades.findIndex((u) => u.serial === serial && estadoUnidad(u) !== "vendido");
  if (idx === -1) {
    return {
      ok: false,
      error: conSerie
        ? `La unidad ${serial} está vendida: su estado no se cambia.`
        : `No se encontró la unidad ${serial}.`,
    };
  }
  return {
    ok: true,
    anterior: estadoUnidad(o.unidades[idx]),
    unidades: o.unidades.map((u, i) => (i === idx ? { ...u, estado } : u)),
  };
}

/** Cambia la condición de una unidad (`serial`) o del producto entero si es por
 * cantidad. Una unidad vendida no se toca. Pasarla a NUEVO le saca la batería
 * (solo se anota en usados). */
export function cambiarCondicionOtro(
  o: OtroItem,
  condicion: string,
  serial?: string,
):
  | { ok: true; anterior: string; patch: { condicion: string } | { unidades: OtroUnidad[] } }
  | { ok: false; error: string } {
  if (!(CONDICIONES_CELULAR as readonly string[]).includes(condicion)) {
    return { ok: false, error: "Condición inválida." };
  }
  if (!o.serializado) {
    return { ok: true, anterior: o.condicion ?? "", patch: { condicion } };
  }
  const idx = o.unidades.findIndex((u) => u.serial === serial && estadoUnidad(u) !== "vendido");
  if (!serial || idx === -1) {
    return {
      ok: false,
      error: o.unidades.some((u) => u.serial === serial)
        ? `La unidad ${serial} está vendida: su condición no se cambia.`
        : `No se encontró la unidad ${serial ?? ""}.`,
    };
  }
  return {
    ok: true,
    anterior: o.unidades[idx].condicion ?? "",
    patch: {
      unidades: o.unidades.map((u, i) =>
        i === idx ? { ...u, condicion, bateria: condicion === "NUEVO" ? undefined : u.bateria } : u,
      ),
    },
  };
}

/** Al guardar el formulario del producto, el estado de cada unidad es el que
 * tiene la base y no el que quedó en la pantalla: mientras estaba abierto se
 * pudo vender o reservar. Las series nuevas quedan como vienen. */
export function conservarEstados(antes: OtroUnidad[], despues: OtroUnidad[]): OtroUnidad[] {
  const porSerie = new Map<string, (OtroUnidadEstado | undefined)[]>();
  for (const u of antes) porSerie.set(u.serial, [...(porSerie.get(u.serial) ?? []), u.estado]);
  return despues.map((u) => {
    const estados = porSerie.get(u.serial);
    if (!estados?.length) return u;
    const { estado: _pantalla, ...resto } = u;
    const estado = estados.shift();
    return estado ? { ...resto, estado } : resto;
  });
}

/** ¿El producto pasa el filtro por estado? Serializado: tiene alguna unidad
 * así. Por cantidad: lo que hay está siempre disponible. */
export function coincideEstadoOtro(o: OtroItem, estado: OtroUnidadEstado): boolean {
  return o.serializado
    ? o.unidades.some((u) => estadoUnidad(u) === estado)
    : estado === "disponible" && o.cantidad > 0;
}

/** Series que no se pueden volver a ingresar: las de unidades sin vender (una
 * vendida puede volver, p. ej. si se la recomprás al cliente). */
export function seriesOcupadasOtros(otros: OtroItem[]): string[] {
  return otros.flatMap((o) =>
    o.serializado
      ? o.unidades.filter((u) => estadoUnidad(u) !== "vendido" && u.serial).map((u) => u.serial)
      : [],
  );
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
