"use client";

import { useState } from "react";
import { useCategorias } from "@/components/categorias-provider";
import type { RubroMes } from "@/lib/analiticas";
import { CHART_APILADO, fmtUsdCompact } from "@/lib/chart";
import { fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import { RUBRO_ORDEN, rubroLabels } from "@/lib/ventas";
import { enLargo } from "./barras";
import { TooltipBox, posicionTooltip } from "./clientes/tooltip";
import { GraficoAnalitica, Leyenda } from "./grafico-analitica";
import { PeriodoChip } from "./periodo-chip";

/** Facturación de cada mes, partida por rubro: columnas apiladas con el total
 * arriba. El color sigue al rubro, no a su posición. */
export function TendenciaRubros({ data, chip }: { data: RubroMes[]; chip: string | null }) {
  const [hover, setHover] = useState<number | null>(null);
  const labels = rubroLabels(useCategorias());
  const cats = RUBRO_ORDEN.map((key, i) => ({ key, label: labels[key], color: CHART_APILADO[i] })).filter(
    (c) => data.some((m) => m[c.key] > 0),
  );
  const totales = data.map((m) => cats.reduce((a, c) => a + m[c.key], 0));
  const max = Math.max(1, ...totales);
  const mejor = totales.indexOf(Math.max(...totales));
  const n = data.length;

  return (
    <GraficoAnalitica
      id="tendencia"
      titulo="Facturación por mes y categoría"
      sub={chip && <PeriodoChip>{chip}</PeriodoChip>}
      dato={
        totales[mejor] > 0
          ? { valor: fmtUsd(totales[mejor]), texto: `en ${enLargo(data[mejor].mes)}, el mejor mes` }
          : null
      }
      ancho
    >
      <Leyenda items={cats} />
      <div
        className="relative mt-4 flex h-56 border-b border-neutral-300"
        onMouseLeave={() => setHover(null)}
      >
        {data.map((m, i) => (
          <div
            key={`${i}-${m.mes}`}
            role="img"
            aria-label={`${m.mes}: ${fmtUsd(totales[i])}`}
            onMouseEnter={() => setHover(i)}
            className={cn(
              "flex min-w-0 flex-1 flex-col items-center justify-end transition-opacity",
              hover !== null && hover !== i && "opacity-60",
            )}
          >
            <span
              className={cn(
                "whitespace-nowrap pb-1 text-xs tabular-nums",
                n > 6 && "hidden sm:inline",
                i === mejor ? "font-semibold text-neutral-900" : "text-neutral-600",
              )}
            >
              {totales[i] > 0 ? fmtUsdCompact(totales[i]) : ""}
            </span>
            <div
              className="flex w-[58%] max-w-16 shrink-0 flex-col-reverse gap-0.5 overflow-hidden rounded-t"
              style={{ height: `calc((100% - 24px) * ${totales[i] / max})` }}
            >
              {cats.map(
                (c) =>
                  m[c.key] > 0 && (
                    <span
                      key={c.key}
                      className="min-h-0.5"
                      style={{ flexGrow: m[c.key], flexBasis: 0, background: c.color }}
                    />
                  ),
              )}
            </div>
          </div>
        ))}
        {hover !== null && (
          <TooltipBox
            title={`${data[hover].mes} · ${fmtUsd(totales[hover])}`}
            rows={cats.map((c): [string, string] => [c.label, fmtUsd(data[hover][c.key])])}
            style={posicionTooltip(hover, n)}
          />
        )}
      </div>
      <div className="mt-2 flex">
        {data.map((m, i) => (
          <span key={`${i}-${m.mes}`} className="min-w-0 flex-1 text-center text-xs text-neutral-600">
            {m.mes}
          </span>
        ))}
      </div>
    </GraficoAnalitica>
  );
}
