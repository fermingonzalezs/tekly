import { COLUMNAS_CELULAR, COLUMNAS_NOTEBOOK, CELULAR_CSV_HEADERS, NOTEBOOK_CSV_HEADERS, parseCelularRow, parseNotebookRow, type ColumnaImport, type ParseResult } from "@/lib/importacion";
import { serieDeItem, type ItemCompraStock } from "@/lib/compras";
import { precioPropioPorDefecto } from "@/lib/variantes";
import type { Variante } from "@/lib/types";

/** «Leer con IA» de Nueva compra: qué se puede leer. */
export const ENTIDADES_COMPRA = ["celulares", "notebooks"] as const;
export type EntidadCompra = (typeof ENTIDADES_COMPRA)[number];

/** Primero lo que hay que controlar en una compra: variante, serie y plata. */
function ordenCompra(headers: readonly string[], serie: string): string[] {
  const primero = ["varianteId", serie, "costoUsd", "precioUsd"];
  return [...primero, ...headers.filter((h) => !primero.includes(h))];
}

export const COLUMNAS_COMPRA: Record<
  EntidadCompra,
  { headers: readonly string[]; columnas: Record<string, ColumnaImport>; orden: string[] }
> = {
  celulares: { headers: CELULAR_CSV_HEADERS, columnas: COLUMNAS_CELULAR, orden: ordenCompra(CELULAR_CSV_HEADERS, "imei") },
  notebooks: { headers: NOTEBOOK_CSV_HEADERS, columnas: COLUMNAS_NOTEBOOK, orden: ordenCompra(NOTEBOOK_CSV_HEADERS, "numeroSerie") },
};

/** Fila revisada → ítem del carrito de la compra. Mismas reglas que Importar
 * datos, más el costo obligatorio (es el gasto de la compra; un 0 escrito a
 * mano vale). El precio sigue al de la variante si es el mismo, salvo en los
 * usados, que siempre tienen el suyo. */
export function filaAItemCompra(
  entidad: EntidadCompra,
  raw: Record<string, string>,
  rowNum: number,
  variantes: Variante[],
): ParseResult<ItemCompraStock> {
  const variante = variantes.find((v) => v.id === raw.varianteId) ?? null;
  const propio = (precio: number) =>
    precioPropioPorDefecto(variante) || !variante || precio !== variante.precioUsd;
  const sinCosto = !(raw.costoUsd ?? "").trim();
  const faltaCosto = { ok: false as const, rowNum, error: "Falta el costo" };

  if (entidad === "celulares") {
    const p = parseCelularRow(raw, rowNum);
    if (!p.ok) return p;
    if (sinCosto) return faltaCosto;
    const d = p.data;
    return {
      ok: true,
      rowNum,
      data: {
        tipo: "celular",
        detalle: [d.modelo, d.almacenamiento, d.color].filter(Boolean).join(" "),
        cantidad: 1,
        costoUsd: d.costoUsd,
        celular: { ...d, precioPropio: propio(d.precioUsd) },
      },
    };
  }
  const p = parseNotebookRow(raw, rowNum);
  if (!p.ok) return p;
  if (sinCosto) return faltaCosto;
  const d = p.data;
  return {
    ok: true,
    rowNum,
    data: {
      tipo: "notebook",
      detalle: [d.modelo, d.memoria, d.almacenamiento].filter(Boolean).join(" "),
      cantidad: 1,
      costoUsd: d.costoUsd,
      notebook: { ...d, precioPropio: propio(d.precioUsd) },
    },
  };
}

/** IMEI/serie repetido en la lista, ya cargado en la compra o en el stock. */
export function seriesRepetidas(
  filas: { rowNum: number; data: ItemCompraStock }[],
  enStock: Iterable<string>,
  enCompra: Iterable<string>,
): Map<number, string> {
  const norm = (s: string) => s.trim().toUpperCase();
  const stock = new Set([...enStock].map(norm));
  const compra = new Set([...enCompra].map(norm));
  const vistas = new Map<string, number>();
  const dup = new Map<number, string>();
  for (const { rowNum, data } of filas) {
    const serie = norm(serieDeItem(data));
    if (!serie) continue;
    const previa = vistas.get(serie);
    if (previa !== undefined) dup.set(rowNum, `IMEI/serie repetido (fila ${previa})`);
    else if (compra.has(serie)) dup.set(rowNum, "Ya está en esta compra");
    else if (stock.has(serie)) dup.set(rowNum, "Ya está cargado en el inventario");
    if (previa === undefined) vistas.set(serie, rowNum);
  }
  return dup;
}
