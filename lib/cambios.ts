/**
 * Cambio de un producto fallado dentro de una venta (10/12). Lógica pura,
 * sin Supabase: la usan el diálogo «Registrar cambio» y `registrarCambio`
 * (`lib/db/cambios.ts`), que la repite en el server.
 */
import type { CambioItem, OtroItem, OtroUnidad, VentaItem } from "@/lib/types";

export type DiferenciaTipo = "ninguna" | "cobra" | "devuelve";

/** El ítem es serializado (una unidad puntual con IMEI / serie). */
export function esSerializadoItem(
  i: Pick<VentaItem, "celularId" | "notebookId" | "otroSerial"> | Pick<CambioItem, "celularId" | "notebookId" | "otroSerial">,
): boolean {
  return !!(i.celularId || i.notebookId || i.otroSerial);
}

/** A dónde va lo que devuelve el cliente: un serializado vuelve al stock como
 * «fallado» (no se puede vender); uno por cantidad no vuelve (se descarta y se
 * registra el movimiento). */
export function destinoDevuelto(i: Parameters<typeof esSerializadoItem>[0]): "fallado" | "descartado" {
  return esSerializadoItem(i) ? "fallado" : "descartado";
}

export const DESTINO_TEXTO: Record<"fallado" | "descartado", string> = {
  fallado:
    "Vuelve al stock como «Fallado»: queda en Inventario con su número de serie, pero no se puede vender.",
  descartado:
    "No vuelve al stock: se registra como unidad fallada descartada en el historial del producto y su costo pasa a pérdida.",
};

/** Se puede cambiar: un ítem que salió del stock (no servicios ni ítems libres). */
export function itemCambiable(i: VentaItem): boolean {
  return !!(i.itemId && (i.celularId || i.notebookId || i.otroId));
}

/** Diferencia sugerida entre lo que se cobró del ítem y lo que vale el nuevo
 * (por la cantidad que se cambia). Positiva → se cobra; negativa → se devuelve. */
export function diferenciaSugerida(
  precioDevueltoUsd: number,
  precioNuevoUsd: number,
  cantidad: number,
): { tipo: DiferenciaTipo; usd: number } {
  const d = Math.round((precioNuevoUsd - precioDevueltoUsd) * cantidad * 100) / 100;
  if (Math.abs(d) < 0.005) return { tipo: "ninguna", usd: 0 };
  return d > 0 ? { tipo: "cobra", usd: d } : { tipo: "devuelve", usd: -d };
}

/** Costo unitario de la línea después del cambio: el del reemplazo y, si el
 * devuelto se descarta (no vuelve al stock), también el suyo (es pérdida). */
export function costoTrasCambio(
  nuevo: Pick<CambioItem, "costoUsd">,
  devuelto: Pick<CambioItem, "costoUsd">,
  destino: "fallado" | "descartado",
): number | undefined {
  if (nuevo.costoUsd === undefined) return undefined;
  const extra = destino === "descartado" ? (devuelto.costoUsd ?? 0) : 0;
  return Math.round((nuevo.costoUsd + extra) * 100) / 100;
}

/** Validación del cambio (misma en el diálogo y en el server). `null` = ok. */
export function errorCambio(c: {
  item: VentaItem;
  nuevo: Pick<CambioItem, "celularId" | "notebookId" | "otroId" | "otroSerial"> | null;
  cantidad: number;
  motivo: string;
  diferencia: { tipo: DiferenciaTipo; usd: number; cajaId?: string };
}): string | null {
  if (!itemCambiable(c.item)) return "Solo se pueden cambiar productos que salieron del stock.";
  if (!c.nuevo || !(c.nuevo.celularId || c.nuevo.notebookId || c.nuevo.otroId)) {
    return "Elegí el producto de reemplazo.";
  }
  if (!Number.isInteger(c.cantidad) || c.cantidad < 1 || c.cantidad > c.item.cantidad) {
    return `La cantidad a cambiar va de 1 a ${c.item.cantidad}.`;
  }
  if ((esSerializadoItem(c.item) || esSerializadoItem(c.nuevo)) && c.cantidad !== 1) {
    return "Un producto con número de serie se cambia de a una unidad.";
  }
  if (
    (c.nuevo.celularId && c.nuevo.celularId === c.item.celularId) ||
    (c.nuevo.notebookId && c.nuevo.notebookId === c.item.notebookId) ||
    (c.nuevo.otroSerial && c.nuevo.otroId === c.item.otroId && c.nuevo.otroSerial === c.item.otroSerial)
  ) {
    return "El reemplazo no puede ser la misma unidad que vuelve.";
  }
  if (!c.motivo.trim()) return "Contá qué falla tiene el producto.";
  if (c.diferencia.tipo !== "ninguna") {
    if (!(c.diferencia.usd > 0)) return "Poné el monto de la diferencia.";
    if (!c.diferencia.cajaId) return "Elegí la caja de la diferencia.";
  }
  return null;
}

/** Marca como «fallado» la unidad `serial` de un producto serializado de Otros
 * (vuelve por un cambio). */
export function unidadesConFallada(o: OtroItem, serial: string): OtroUnidad[] | null {
  if (!o.serializado) return null;
  // La vendida primero: la misma serie pudo volver a entrar al stock.
  const vendida = o.unidades.findIndex((u) => u.serial === serial && u.estado === "vendido");
  const idx = vendida !== -1 ? vendida : o.unidades.findIndex((u) => u.serial === serial);
  if (idx === -1) return null;
  return o.unidades.map((u, i) => (i === idx ? { ...u, estado: "fallado" as const } : u));
}
