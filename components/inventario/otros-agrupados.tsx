"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fmtUsd } from "@/lib/format";
import {
  agruparOtrosPorCategoria,
  chipsProductoOtro,
  chipsUnidadOtro,
  margenPct,
  resumenProductosOtros,
  stockDeOtro,
  tonoStock,
  unidadesEnStockOtro,
  variantesDeOtro,
} from "@/lib/inventario-agrupado";
import { dotClass } from "@/lib/status";
import { cn } from "@/lib/utils";
import { estadoUnidad, serialesQueCoinciden } from "@/lib/otros";
import { precioOtroLabel } from "@/lib/precios";
import { condicionLabel } from "@/lib/variantes";
import { AccionesOtro } from "./acciones-otro";
import { ChipsDatos } from "./dato-chip";
import { ChipEstado } from "./detalle-equipo";
import { NumeroStock, TablaAgrupada, type FilaAgrupada } from "./tabla-agrupada";
import type { CategoriaInventario, OtroItem, OtroUnidad, OtroUnidadEstado } from "@/lib/types";

const CHIP = "inline-flex items-center gap-1 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600";

/** Vista Agrupada de Inventario → Otros (plan 031 fase 2). Con `agrupar` el
 * primer nivel es la categoría; en una pestaña de una sola categoría los
 * productos van arriba de todo. El 2º nivel es el producto y, si es
 * serializado, el 3º son sus variantes (condición + color, si hay más de una)
 * y después sus unidades no vendidas. */
export function OtrosAgrupados({
  otros,
  categorias,
  agrupar,
  hayFiltro,
  busqueda,
  estado,
  puedeVerCosto,
  onAbrir,
  onIngreso,
}: {
  otros: OtroItem[];
  categorias: CategoriaInventario[];
  /** `true` = pestaña «Otros» (grupo = categoría); `false` = pestaña de una
   * sola categoría (iPad, AirPods, `cat-<id>`). */
  agrupar: boolean;
  hayFiltro: boolean;
  /** Texto buscado: si es una serie, se listan solo esas unidades. */
  busqueda: string;
  /** Filtro por estado: de los serializados se listan solo esas unidades. */
  estado?: OtroUnidadEstado;
  puedeVerCosto: boolean;
  onAbrir: (id: string) => void;
  onIngreso: (producto: OtroItem) => void;
}) {
  const [gruposInvertidos, setGruposInvertidos] = useState<Set<string>>(new Set());
  const [variantesAbiertas, setVariantesAbiertas] = useState<Set<string>>(new Set());
  const [productosAbiertos, setProductosAbiertos] = useState<Set<string>>(new Set());

  function toggle(set: Set<string>, clave: string): Set<string> {
    const next = new Set(set);
    next.has(clave) ? next.delete(clave) : next.add(clave);
    return next;
  }

  if (otros.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
        Sin productos para esta búsqueda.
      </p>
    );
  }

  const grupos = agrupar
    ? agruparOtrosPorCategoria(otros, categorias)
    : [{ clave: "todos", nombre: "", productos: otros }];

  const productoFila = (o: OtroItem, sinSangria: boolean): FilaAgrupada[] => {
    const stock = stockDeOtro(o);
    const reservadas = o.serializado
      ? o.unidades.filter((u) => u.estado === "reservado").length
      : 0;
    const buscadas = serialesQueCoinciden(o, busqueda);
    const unidades =
      estado && o.serializado
        ? o.unidades.filter((u) => estadoUnidad(u) === estado)
        : unidadesEnStockOtro(o).filter((u) => buscadas.length === 0 || buscadas.includes(u.serial));
    const abierto = hayFiltro !== productosAbiertos.has(o.id);
    const margen = o.serializado ? null : margenPct(o.costoUsd, o.precioUsd);
    const filas: FilaAgrupada[] = [
      {
        key: `producto:${o.id}`,
        nivel: "item",
        sinSangria,
        abierta: abierto,
        etiqueta: o.nombre,
        onToggle:
          unidades.length > 0
            ? () => setProductosAbiertos((s) => toggle(s, o.id))
            : undefined,
        onClick: () => onAbrir(o.id),
        contenido: (
          <>
            <span className="min-w-0 truncate font-semibold text-neutral-900">{o.nombre}</span>
            <ChipsDatos datos={chipsProductoOtro(o)} />
          </>
        ),
        stock: (
          <span className="inline-flex items-center justify-center gap-1.5">
            <NumeroStock n={stock} tono={tonoStock(stock)} title="Stock" />
            {reservadas > 0 && (
              <span className={CHIP} title="Reservadas">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.blue)} />
                {reservadas}
              </span>
            )}
          </span>
        ),
        precio: <span className="font-semibold">{precioOtroLabel(o)}</span>,
        costo: o.serializado ? "" : fmtUsd(o.costoUsd),
        margen:
          margen === null ? "" : <span className="text-emerald-700">{margen}%</span>,
        dias: "",
        acciones: (
          <span className="inline-flex items-center gap-1">
            {!o.serializado && <AccionesOtro producto={o} />}
            <Button variant="tonal" size="sm" onClick={() => onIngreso(o)}>
              Ingreso
            </Button>
          </span>
        ),
      },
    ];

    if (!abierto) return filas;

    const variantes = o.serializado ? variantesDeOtro(unidades) : [];
    // Con una sola variante el nivel no agrega nada: van directo las unidades.
    if (variantes.length < 2) return [...filas, ...unidades.map((u, i) => unidadFila(o, u, i, false))];
    for (const v of variantes) {
      const clave = `${o.id}|${v.clave}`;
      const abierta = hayFiltro !== variantesAbiertas.has(clave);
      const costo = v.unidades.reduce((a, u) => a + u.costoUsd, 0) / v.unidades.length;
      const m = margenPct(costo, o.precioUsd);
      const nombre = [v.condicion && condicionLabel(v.condicion), v.color].filter(Boolean).join(" · ");
      filas.push({
        key: `variante:${clave}`,
        nivel: "variante",
        abierta,
        etiqueta: `${o.nombre} ${nombre}`,
        onToggle: () => setVariantesAbiertas((s) => toggle(s, clave)),
        contenido: (
          <span className="min-w-0 truncate text-[13px] font-medium text-neutral-800">
            {nombre || "Sin condición ni color"}
          </span>
        ),
        stock: (
          <span className="inline-flex items-center justify-center gap-1.5">
            <NumeroStock n={v.stock} tono={tonoStock(v.stock)} title="Stock" />
            {v.reservadas > 0 && (
              <span className={CHIP} title="Reservadas">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.blue)} />
                {v.reservadas}
              </span>
            )}
          </span>
        ),
        precio: <span className="font-semibold">{precioOtroLabel(o)}</span>,
        costo: fmtUsd(costo),
        margen: m === null ? "" : <span className="text-emerald-700">{m}%</span>,
        dias: "",
      });
      if (abierta) filas.push(...v.unidades.map((u, i) => unidadFila(o, u, i, true)));
    }
    return filas;
  };

  function unidadFila(o: OtroItem, unidad: OtroUnidad, i: number, sangriaExtra: boolean): FilaAgrupada {
      const margenUnidad = margenPct(unidad.costoUsd, o.precioUsd);
      return {
        sangriaExtra,
        key: `unidad:${o.id}:${unidad.condicion ?? ""}:${unidad.color ?? ""}:${unidad.serial}:${i}`,
        nivel: "unidad",
        onClick: () => onAbrir(o.id),
        contenido: (
          <>
            <ChipsDatos datos={chipsUnidadOtro(unidad)} />
            {unidad.notas && (
              <span className="text-xs italic text-neutral-500">“{unidad.notas}”</span>
            )}
          </>
        ),
        stock: <ChipEstado estado={estadoUnidad(unidad)} />,
        precio: <span className="font-semibold">{precioOtroLabel(o)}</span>,
        costo: fmtUsd(unidad.costoUsd),
        margen:
          margenUnidad === null ? (
            ""
          ) : (
            <span className="text-emerald-700">{margenUnidad}%</span>
          ),
        dias: "",
        acciones: <AccionesOtro producto={o} unidad={unidad} />,
      };
  }

  const filas: FilaAgrupada[] = [];

  for (const grupo of grupos) {
    if (agrupar) {
      const abierto = hayFiltro !== gruposInvertidos.has(grupo.clave);
      const resumen = resumenProductosOtros(grupo.productos);
      filas.push({
        key: `grupo:${grupo.clave}`,
        nivel: "grupo",
        abierta: abierto,
        etiqueta: grupo.nombre,
        onToggle: () => setGruposInvertidos((s) => toggle(s, grupo.clave)),
        contenido: (
          <>
            <span className="min-w-0 truncate text-[15px] font-medium text-neutral-900">
              {grupo.nombre}
            </span>
            <span className="whitespace-nowrap text-xs font-normal text-neutral-500">
              {resumen.productos} {resumen.productos === 1 ? "producto" : "productos"}
              {resumen.sinStock > 0 && (
                <>
                  {" · "}
                  <span className="text-red-600">{resumen.sinStock} sin stock</span>
                </>
              )}
            </span>
          </>
        ),
        stock: <NumeroStock n={resumen.stock} tono={tonoStock(resumen.stock)} />,
        precio:
          resumen.precioMin === resumen.precioMax
            ? fmtUsd(resumen.precioMin)
            : `${fmtUsd(resumen.precioMin)} – ${fmtUsd(resumen.precioMax)}`,
        costo: "",
        margen: "",
        dias: "",
      });
      if (!abierto) continue;
      for (const o of grupo.productos) filas.push(...productoFila(o, false));
    } else {
      for (const o of grupo.productos) filas.push(...productoFila(o, true));
    }
  }

  return (
    <TablaAgrupada
      filas={filas}
      puedeVerCosto={puedeVerCosto}
      primeraColumna={agrupar ? "Grupo / producto / variante / unidad" : "Producto / variante / unidad"}
    />
  );
}
