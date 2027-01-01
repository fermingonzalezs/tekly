"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { CHART_ACCENT, CHART_SUAVE, FILA_FUERTE, FILA_SUAVE } from "@/lib/chart";
import { TooltipBox, posicionTooltip } from "./clientes/tooltip";

export type FilaBarra = {
  label: string;
  value: number;
  /** Dato secundario, en gris antes del valor. */
  extra?: string;
  tono?: "bien";
};

/** La fila más alta. `null` si están todas en cero o si hay empate arriba: ahí
 * no hay un ganador que marcar ni que nombrar. */
export function mayor<T extends { value: number }>(filas: T[]): T | null {
  const max = Math.max(0, ...filas.map((f) => f.value));
  const primeras = filas.filter((f) => f.value === max);
  return max > 0 && primeras.length === 1 ? primeras[0] : null;
}

const LARGOS: Record<string, string> = {
  Lun: "Lunes", Mar: "Martes", Mié: "Miércoles", Jue: "Jueves", Vie: "Viernes", Sáb: "Sábado", Dom: "Domingo",
  ene: "enero", feb: "febrero", mar: "marzo", abr: "abril", may: "mayo", jun: "junio",
  jul: "julio", ago: "agosto", sep: "septiembre", oct: "octubre", nov: "noviembre", dic: "diciembre",
};

/** «Vie» → «Viernes», «dic 26» → «diciembre»: para las frases, no los ejes. */
export const enLargo = (corto: string) => LARGOS[corto.split(" ")[0]] ?? corto;

/** Ranking: la barra es el fondo de la fila, así el nombre y el valor se leen
 * en un renglón. La más alta va marcada. */
export function ListaBarras({
  filas,
  fmt = String,
  escala,
}: {
  filas: FilaBarra[];
  fmt?: (n: number) => string;
  /** Contra qué mide el largo. Sin ella, contra la fila más alta. */
  escala?: number;
}) {
  const top = mayor(filas);
  const max = escala ?? Math.max(1, ...filas.map((f) => f.value));
  return (
    <ul className="space-y-1.5">
      {filas.map((f) => (
        <li key={f.label} className="relative flex h-9 items-center gap-3 px-3 text-[13px]">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 rounded-md"
            style={{
              width: `${(Math.max(0, f.value) / max) * 100}%`,
              minWidth: f.value > 0 ? 4 : 0,
              background: f.tono === "bien" ? "#a7f3d0" : f === top ? FILA_FUERTE : FILA_SUAVE,
            }}
          />
          <span
            title={f.label}
            className={cn(
              "relative min-w-0 truncate",
              f.value > 0 ? "text-neutral-900" : "text-neutral-500",
              f === top && "font-medium",
            )}
          >
            {f.label}
          </span>
          <span className="relative ml-auto flex shrink-0 items-baseline gap-3 tabular-nums">
            {f.extra && <span className="text-xs text-neutral-600">{f.extra}</span>}
            <span className="min-w-8 text-end font-semibold text-neutral-900">{fmt(f.value)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export type FilaColumna = {
  label: string;
  value: number;
  /** Segundo renglón de la etiqueta («12 u»). */
  pie?: string;
  /** En ámbar: es un estado, no una categoría. */
  alerta?: boolean;
};

/** Columnas de una serie, con el valor arriba de cada una y la más alta
 * marcada. */
export function Columnas({
  filas,
  fmt = String,
  fmtCorto = fmt,
}: {
  filas: FilaColumna[];
  fmt?: (n: number) => string;
  /** Para la etiqueta de arriba, si `fmt` no entra. */
  fmtCorto?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...filas.map((f) => f.value));
  const top = mayor(filas);
  const n = filas.length;
  return (
    <div className="flex min-h-48 flex-1 flex-col">
      <div className="relative flex flex-1 border-b border-neutral-300" onMouseLeave={() => setHover(null)}>
        {filas.map((f, i) => (
          <div
            key={f.label}
            role="img"
            aria-label={`${f.label}: ${fmt(f.value)}${f.pie ? `, ${f.pie}` : ""}`}
            onMouseEnter={() => setHover(i)}
            className="flex min-w-0 flex-1 flex-col items-center justify-end"
          >
            <span
              className={cn(
                "whitespace-nowrap pb-1 text-[11px] tabular-nums sm:text-xs",
                f === top ? "font-semibold text-neutral-900" : "text-neutral-600",
              )}
            >
              {f.value > 0 ? fmtCorto(f.value) : ""}
            </span>
            <span
              className={cn(
                "w-[62%] max-w-14 shrink-0 rounded-t transition-opacity",
                hover !== null && hover !== i && "opacity-60",
              )}
              style={{
                height: `calc((100% - 24px) * ${f.value / max})`,
                minHeight: f.value > 0 ? 3 : 0,
                background: f.alerta ? "#fbbf24" : f === top ? CHART_ACCENT : CHART_SUAVE,
              }}
            />
          </div>
        ))}
        {hover !== null && (
          <TooltipBox
            title={filas[hover].label}
            rows={[["Total", fmt(filas[hover].value)], ...(filas[hover].pie ? [["Cantidad", filas[hover].pie!] as [string, string]] : [])]}
            style={posicionTooltip(hover, n)}
          />
        )}
      </div>
      <div className="mt-2 flex">
        {filas.map((f) => (
          <span
            key={f.label}
            className="min-w-0 flex-1 px-0.5 text-center text-[11px] leading-tight text-neutral-600 sm:text-xs"
          >
            {f.label}
            {f.pie && <span className="block text-[11px] tabular-nums text-neutral-500">{f.pie}</span>}
          </span>
        ))}
      </div>
    </div>
  );
}
