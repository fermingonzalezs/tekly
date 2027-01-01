"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { fmtUsd } from "@/lib/format";
import { fmtUsdCompact, ticksEje } from "@/lib/chart";
import { Leyenda } from "./grafico-analitica";
import { TooltipBox, posicionTooltip } from "./clientes/tooltip";

export type FilaMes = {
  key: string;
  label: string;
  /** Un valor por serie, en el mismo orden que `series`. */
  valores: number[];
  /** Dato derivado del mes, abajo de la etiqueta (margen, neto, cobertura). */
  pie?: { texto: string; tono?: "bien" | "mal" };
};

/** Barras agrupadas por mes con eje Y: el único dibujo de los gráficos
 * mensuales en U$ de Analíticas. Soporta valores negativos. */
export function BarrasMes({
  filas,
  series,
  pieLabel,
}: {
  filas: FilaMes[];
  series: { label: string; color: string }[];
  /** Nombre del dato del pie, para el tooltip. */
  pieLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const todos = filas.flatMap((f) => f.valores);
  const arriba = ticksEje(Math.max(1, ...todos));
  const min = Math.min(0, ...todos);
  const piso = min < 0 ? -ticksEje(-min)[2] : 0;
  const ticks = piso < 0 ? [piso, ...arriba] : arriba;
  const max = arriba[arriba.length - 1];
  const pct = (v: number) => ((v - piso) / (max - piso)) * 100;

  return (
    <div className="flex flex-1 flex-col">
      <Leyenda items={series} />
      <div className="mt-4 flex min-h-48 flex-1">
        <div className="relative w-14 shrink-0 text-[11px] tabular-nums text-neutral-500">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute left-0 translate-y-1/2 whitespace-nowrap"
              style={{ bottom: `${pct(t)}%` }}
            >
              {t < 0 ? `−${fmtUsdCompact(-t)}` : fmtUsdCompact(t)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <div
              key={t}
              aria-hidden="true"
              className={cn(
                "absolute inset-x-0 border-t",
                t === 0 ? "border-neutral-300" : "border-neutral-100",
              )}
              style={{ bottom: `${pct(t)}%` }}
            />
          ))}
          <div className="absolute inset-0 flex">
            {filas.map((f, i) => (
              <div
                key={f.key}
                onMouseEnter={() => setHover(i)}
                role="img"
                aria-label={`${f.label}: ${series.map((s, k) => `${s.label} ${fmtUsd(f.valores[k])}`).join(", ")}`}
                className={cn(
                  "relative flex h-full min-w-0 flex-1 justify-center gap-0.5 transition-opacity",
                  hover !== null && hover !== i && "opacity-50",
                )}
              >
                {f.valores.map((v, k) => (
                  <div key={k} className="relative h-full w-[32%] max-w-7">
                    <div
                      className={cn("absolute inset-x-0", v < 0 ? "rounded-b" : "rounded-t")}
                      style={{
                        bottom: `${pct(Math.min(0, v))}%`,
                        height: `${(Math.abs(v) / (max - piso)) * 100}%`,
                        minHeight: v !== 0 ? 2 : 0,
                        background: series[k].color,
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
          {hover !== null && (
            <TooltipBox
              title={filas[hover].label}
              rows={[
                ...series.map((s, k): [string, string] => [
                  s.label,
                  fmtUsd(filas[hover].valores[k]),
                ]),
                ...(pieLabel && filas[hover].pie
                  ? [[pieLabel, filas[hover].pie!.texto] as [string, string]]
                  : []),
              ]}
              style={posicionTooltip(hover, filas.length)}
            />
          )}
        </div>
      </div>
      <div className="ml-14 mt-2 flex">
        {filas.map((f) => (
          <div key={f.key} className="min-w-0 flex-1 text-center">
            <p className="whitespace-nowrap text-[11px] text-neutral-500">
              {/* El año va solo en el tooltip. */}
              <span className={cn(filas.length > 6 && "hidden sm:inline")}>{f.label.split(" ")[0]}</span>
              {filas.length > 6 && <span className="sm:hidden">{f.label.slice(0, 1).toUpperCase()}</span>}
            </p>
            {f.pie && (
              <p
                className={cn(
                  "whitespace-nowrap text-[11px] font-medium tabular-nums",
                  filas.length > 6 && "hidden sm:block",
                  f.pie.tono === "bien"
                    ? "text-emerald-700"
                    : f.pie.tono === "mal"
                      ? "text-red-600"
                      : "text-neutral-700",
                )}
              >
                {f.pie.texto}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
