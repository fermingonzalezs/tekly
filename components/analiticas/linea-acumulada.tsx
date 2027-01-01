"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { fmtUsd, fmtDateSlash } from "@/lib/format";
import { CHART_ACCENT, fmtUsdCompact, ticksEje } from "@/lib/chart";
import { mesCorto } from "@/lib/clientes-inteligencia";
import type { ResumenVentasAnaliticas } from "@/lib/analiticas-resumen";
import { Leyenda } from "./grafico-analitica";
import { TooltipBox } from "./clientes/tooltip";

/** Contexto, no protagonista: gris. */
const ANTERIOR = "#a1a1aa";

/** Etiqueta corta del eje: «12/10» o «oct 26». */
const corta = (e: string) => (e.length === 7 ? mesCorto(e) : `${Number(e.slice(8))}/${Number(e.slice(5, 7))}`);

/** Venta acumulada del período contra el mismo tramo del anterior. */
export function LineaAcumulada({ data }: { data: ResumenVentasAnaliticas["facturacionAcumulada"] }) {
  const [hover, setHover] = useState<number | null>(null);
  // Sin período anterior con qué comparar, los días en cero de antes de la
  // primera venta solo aplastan la línea.
  const desde = data.anterior.some((v) => v > 0)
    ? 0
    : Math.max(0, data.valores.findIndex((v) => v > 0) - 1);
  const valores = data.valores.slice(desde);
  const etiquetas = data.etiquetas.slice(desde);
  const n = valores.length;
  // Punto a punto: el período anterior puede tener algún día más.
  const anterior = data.anterior.slice(0, n);
  const conAnterior = anterior.some((v) => v > 0);

  const ticks = ticksEje(Math.max(valores[n - 1] ?? 0, conAnterior ? anterior[anterior.length - 1] : 0));
  const max = ticks[2];
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 100 - (v / max) * 100;
  const trazo = (vs: number[]) => vs.map((v, i) => `${i ? "L" : "M"} ${x(i)} ${y(v)}`).join(" ");

  const marcas = Math.min(n, 5);
  const indices = [
    ...new Set(Array.from({ length: marcas }, (_, k) => Math.round((k * (n - 1)) / Math.max(1, marcas - 1)))),
  ];

  return (
    <div className="flex flex-1 flex-col">
      {conAnterior && (
        <Leyenda
          items={[
            { label: "Este período", color: CHART_ACCENT },
            { label: "Período anterior", color: ANTERIOR },
          ]}
        />
      )}
      <div className="mt-4 flex h-52">
        <div className="relative w-14 shrink-0 text-[11px] tabular-nums text-neutral-500">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute left-0 -translate-y-1/2 whitespace-nowrap"
              style={{ top: `${y(t)}%` }}
            >
              {fmtUsdCompact(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <div
              key={t}
              aria-hidden="true"
              className="absolute inset-x-0 border-t border-neutral-100"
              style={{ top: `${y(t)}%` }}
            />
          ))}
          <svg
            className="absolute inset-0 h-full w-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            role="img"
            aria-label={`Facturación acumulada: ${fmtUsd(valores[n - 1] ?? 0)}`}
          >
            {n > 1 && (
              <path d={`${trazo(valores)} L 100 100 L 0 100 Z`} fill={CHART_ACCENT} opacity="0.08" />
            )}
            {conAnterior && (
              <path
                d={trazo(anterior)}
                fill="none"
                stroke={ANTERIOR}
                strokeWidth="2"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={trazo(valores)}
              fill="none"
              stroke={CHART_ACCENT}
              strokeWidth="2.5"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="absolute inset-0 flex">
            {valores.map((_, i) => (
              <div key={i} className="h-full flex-1" onMouseEnter={() => setHover(i)} />
            ))}
          </div>
          {n > 0 && (
            <span
              className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white"
              style={{
                left: `${x(hover ?? n - 1)}%`,
                top: `${y(valores[hover ?? n - 1])}%`,
                borderColor: CHART_ACCENT,
              }}
            />
          )}
          {hover !== null && (
            <TooltipBox
              title={etiquetas[hover].length === 7 ? mesCorto(etiquetas[hover]) : fmtDateSlash(etiquetas[hover])}
              rows={[
                ["Acumulado", fmtUsd(valores[hover])],
                ...(conAnterior && anterior[hover] !== undefined
                  ? [["Período anterior", fmtUsd(anterior[hover])] as [string, string]]
                  : []),
              ]}
              style={
                x(hover) > 50
                  ? { right: `max(0px, min(${100 - x(hover)}% + 12px, 100% - 13rem))`, top: 4 }
                  : { left: `max(0px, min(${x(hover)}% + 12px, 100% - 13rem))`, top: 4 }
              }
            />
          )}
        </div>
      </div>
      <div className="relative ml-14 mt-2 h-4 text-[11px] tabular-nums text-neutral-500">
        {indices.map((i, k) => (
          <span
            key={i}
            className={cn(
              "absolute whitespace-nowrap",
              n === 1 ? "-translate-x-1/2" : k === 0 ? "" : k === indices.length - 1 ? "-translate-x-full" : "-translate-x-1/2",
            )}
            style={{ left: `${x(i)}%` }}
          >
            {corta(etiquetas[i])}
          </span>
        ))}
      </div>
    </div>
  );
}
