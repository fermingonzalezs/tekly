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
} from "@/lib/inventario-agrupado";
import { dotClass } from "@/lib/status";
import { cn } from "@/lib/utils";
import { ChipsDatos } from "./dato-chip";
import { NumeroStock, TablaAgrupada, type FilaAgrupada } from "./tabla-agrupada";
import type { CategoriaInventario, OtroItem } from "@/lib/types";

const CHIP = "inline-flex items-center gap-1 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600";

/** Estado de una unidad serializada de Otros (las vendidas no se listan). */
function EstadoUnidadOtro({ estado }: { estado: "disponible" | "reservado" }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
      <span className={cn("h-1.5 w-1.5 rounded-full", estado === "reservado" ? dotClass.blue : dotClass.green)} />
      {estado === "reservado" ? "Reservado" : "Disponible"}
    </span>
  );
}

/** Vista Agrupada de Inventario → Otros (plan 031 fase 2). Con `agrupar` el
 * primer nivel es la categoría; en una pestaña de una sola categoría los
 * productos van arriba de todo. El 2º nivel es el producto y, si es
 * serializado, el 3º son sus unidades no vendidas. */
export function OtrosAgrupados({
  otros,
  categorias,
  agrupar,
  hayFiltro,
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
  puedeVerCosto: boolean;
  onAbrir: (id: string) => void;
  onIngreso: (producto: OtroItem) => void;
}) {
  const [gruposInvertidos, setGruposInvertidos] = useState<Set<string>>(new Set());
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
    const unidades = unidadesEnStockOtro(o);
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
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
            <NumeroStock n={stock} tono={tonoStock(stock)} title="Stock" />
            {reservadas > 0 && (
              <span className={CHIP} title="Reservadas">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.blue)} />
                {reservadas}
              </span>
            )}
          </span>
        ),
        precio: <span className="font-semibold">{fmtUsd(o.precioUsd)}</span>,
        costo: o.serializado ? "" : fmtUsd(o.costoUsd),
        margen:
          margen === null ? "" : <span className="text-emerald-600">{margen}%</span>,
        dias: "",
        acciones: (
          <Button variant="tonal" size="sm" onClick={() => onIngreso(o)}>
            Ingreso
          </Button>
        ),
      },
    ];

    if (!abierto) return filas;

    for (const unidad of unidades) {
      const estado = unidad.estado === "reservado" ? "reservado" : "disponible";
      const margenUnidad = margenPct(unidad.costoUsd, o.precioUsd);
      filas.push({
        key: `unidad:${o.id}:${unidad.serial}`,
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
        stock: <EstadoUnidadOtro estado={estado} />,
        precio: <span className="font-semibold">{fmtUsd(o.precioUsd)}</span>,
        costo: fmtUsd(unidad.costoUsd),
        margen:
          margenUnidad === null ? (
            ""
          ) : (
            <span className="text-emerald-600">{margenUnidad}%</span>
          ),
        dias: "",
      });
    }

    return filas;
  };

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
      primeraColumna={agrupar ? "Grupo / producto / unidad" : "Producto / unidad"}
    />
  );
}
