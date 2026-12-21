// Buscador de Inventario sobre **todas** las categorías: la misma casilla
// sirve en cualquier pestaña, cada pestaña muestra cuántos resultados tiene y,
// si la activa no tiene ninguno y hay uno solo con resultados, se salta ahí.
// Puro (sin Supabase), con test en `inventario-busqueda.test.ts`.

import { coincideBusquedaOtro, coincideSerie } from "@/lib/otros";
import type { Celular, Notebook, OtroItem, Repuesto } from "@/lib/types";

export function coincideCelular(
  e: Pick<Celular, "modelo" | "color" | "imei">,
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    e.modelo.toLowerCase().includes(needle) ||
    e.color.toLowerCase().includes(needle) ||
    coincideSerie(e.imei, q)
  );
}

export function coincideNotebook(
  n: Pick<Notebook, "modelo" | "numeroSerie" | "cpu">,
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    n.modelo.toLowerCase().includes(needle) ||
    coincideSerie(n.numeroSerie, q) ||
    n.cpu.toLowerCase().includes(needle)
  );
}

export function coincideRepuesto(
  r: Pick<Repuesto, "nombre" | "sku" | "modelo" | "proveedor">,
  q: string,
): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return (
    r.nombre.toLowerCase().includes(needle) ||
    r.sku.toLowerCase().includes(needle) ||
    r.modelo.toLowerCase().includes(needle) ||
    r.proveedor.toLowerCase().includes(needle)
  );
}

/** Pestañas de Inventario: `cat-<id>` = categoría de Otros con pestaña propia;
 * `otros` = el resto. */
export type PestanaInventario =
  | "celulares"
  | "notebooks"
  | "repuestos"
  | "otros"
  | `cat-${string}`;

/** Resultados de la búsqueda (solo por texto, sin los filtros de estado de
 * cada pestaña, que se limpian al cambiar de pestaña) en cada pestaña.
 * `conPestana` = ids de las categorías de Otros con pestaña propia. */
export function resultadosPorPestana(
  datos: {
    celulares: Pick<Celular, "modelo" | "color" | "imei">[];
    notebooks: Pick<Notebook, "modelo" | "numeroSerie" | "cpu">[];
    repuestos: Pick<Repuesto, "nombre" | "sku" | "modelo" | "proveedor">[];
    otros: OtroItem[];
  },
  q: string,
  conPestana: string[],
): Map<PestanaInventario, number> {
  const res = new Map<PestanaInventario, number>([
    ["celulares", datos.celulares.filter((e) => coincideCelular(e, q)).length],
    ["notebooks", datos.notebooks.filter((n) => coincideNotebook(n, q)).length],
  ]);
  const propias = new Set(conPestana);
  for (const id of conPestana) res.set(`cat-${id}`, 0);
  res.set("repuestos", datos.repuestos.filter((r) => coincideRepuesto(r, q)).length);
  let resto = 0;
  for (const o of datos.otros) {
    if (!coincideBusquedaOtro(o, q)) continue;
    if (propias.has(o.categoriaId)) {
      const k = `cat-${o.categoriaId}` as const;
      res.set(k, (res.get(k) ?? 0) + 1);
    } else resto++;
  }
  res.set("otros", resto);
  return res;
}

/** Salto automático: si la pestaña activa no tiene resultados y hay
 * **exactamente una** que sí, esa. Si no (la activa tiene, no hay ninguna o
 * están repartidos en varias), `null`: se queda donde está. */
export function pestanaConResultados(
  resultados: Map<PestanaInventario, number>,
  activa: PestanaInventario,
): PestanaInventario | null {
  if ((resultados.get(activa) ?? 0) > 0) return null;
  const conAlgo = [...resultados].filter(([, n]) => n > 0).map(([k]) => k);
  return conAlgo.length === 1 ? conAlgo[0] : null;
}
