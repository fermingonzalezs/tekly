"use client";

import { GraficoAnalitica } from "./grafico-analitica";
import { plural } from "@/lib/format";
import { tinte } from "@/lib/chart";
import { ACTIVIDAD_FRANJAS } from "@/lib/analiticas";

const DOW = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DIA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

/** Heatmap de actividad: cuándo ingresan celulares, por día de la semana
 * (Lun..Dom) y franja horaria. La grilla se calcula en el server
 * (`actividadTickets`, lib/analiticas.ts) y llega como `grid`; el cliente
 * solo dibuja. Reemplaza al chart de "tickets por día de la semana": el
 * total por día es la suma de su columna. */
export function HeatmapActividad({
  grid,
}: {
  /** 3 franjas (mañana/tarde/noche) × 7 días (Lun..Dom). */
  grid: number[][];
}) {
  const max = Math.max(1, ...grid.flat());
  const f = Math.max(0, grid.findIndex((fila) => fila.includes(max)));
  const d = grid[f]?.indexOf(max) ?? -1;

  return (
    <GraficoAnalitica
      id="actividad"
      titulo="Cuándo entran los equipos"
      dato={
        d >= 0
          ? {
              valor: `${DIA[d]} a la ${ACTIVIDAD_FRANJAS[f].label.toLowerCase()}`,
              texto: `es lo más cargado: ${plural(max, "ingreso")}`,
            }
          : null
      }
    >
      <div tabIndex={0} role="region" aria-label="Actividad por día y hora" className="flex flex-1 flex-col justify-center overflow-x-auto">
        <div className="mx-auto w-full min-w-[320px]">
          <div className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] gap-1.5">
            <span />
            {DOW.map((d) => (
              <span
                key={d}
                className="text-center text-[11px] font-medium uppercase tracking-wide text-neutral-500"
              >
                {d}
              </span>
            ))}
          </div>
          <div className="mt-2 space-y-1.5">
            {ACTIVIDAD_FRANJAS.map((f, fi) => (
              <div
                key={f.label}
                className="grid grid-cols-[3rem_repeat(7,minmax(0,1fr))] items-center gap-1.5"
              >
                <span className="text-[11px] text-neutral-500">{f.label}</span>
                {(grid[fi] ?? []).map((count, di) => {
                  return (
                    <div
                      key={di}
                      title={`${DIA[di]}, ${f.label.toLowerCase()}: ${plural(count, "ingreso")}`}
                      className="flex h-12 items-center justify-center rounded-md text-[13px] font-semibold tabular-nums text-neutral-900"
                      style={{ background: count > 0 ? tinte(count, max) : "#fafafa" }}
                    >
                      {count > 0 ? count : ""}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </GraficoAnalitica>
  );
}
