"use client";

import Link from "next/link";
import { useState } from "react";
import { GraficoAnalitica } from "../grafico-analitica";
import { cn } from "@/lib/utils";
import { fmtUsd, fmtDateSlash, fmtPorc } from "@/lib/format";
import { tinte } from "@/lib/chart";
import {
  COHORTE_MESES,
  clientesDeCelda,
  mesCorto,
  sumaMeses,
  type ClienteIntel,
  type CohorteFila,
} from "@/lib/clientes-inteligencia";
import { TooltipBox } from "./tooltip";

type Sel = { fila: CohorteFila; m: number };
type HoverCelda = { fila: CohorteFila; m: number } | null;

/** Cada fila es el mes en que un grupo hizo su primera operación y cada celda,
 * qué parte volvió ese mes. Tocar una celda muestra quiénes. */
export function CohortHeatmap({
  cohortes,
  intel,
}: {
  cohortes: CohorteFila[];
  intel: ClienteIntel[];
}) {
  const [sel, setSel] = useState<Sel | null>(null);
  const [hoverCelda, setHoverCelda] = useState<HoverCelda>(null);

  const delSel =
    sel != null ? clientesDeCelda(intel, sel.fila.key, sel.m) : [];

  const alMes = cohortes.filter((f) => f.iniciales > 0 && f.celdas[1]?.pct != null);
  const base = alMes.reduce((a, f) => a + f.iniciales, 0);
  const vuelven = alMes.reduce((a, f) => a + f.celdas[1].retornaron, 0);
  const max = Math.max(1, ...cohortes.flatMap((f) => f.celdas.slice(1).map((c) => c.pct ?? 0)));

  return (
    <GraficoAnalitica
      id="cohortes"
      titulo="Cuándo vuelven"
      sub="Cada fila son los que vinieron por primera vez ese mes. Tocá una celda para ver quiénes"
      dato={
        base > 0
          ? { valor: fmtPorc((vuelven / base) * 100), texto: "vuelve al mes siguiente" }
          : null
      }
      ancho
    >
      <div className="overflow-x-auto">
        <div className="min-w-[440px]">
          {/* header */}
          <div className="grid grid-cols-[52px_repeat(7,1fr)] gap-1.5 text-center text-[11px] font-medium text-neutral-500">
            <span />
            <span>Nuevos</span>
            {Array.from({ length: COHORTE_MESES }, (_, i) => (
              <span key={i}>{i === 0 ? "Al mes" : `A los ${i + 1}`}</span>
            ))}
          </div>
          {/* filas: cohortes viejas arriba, la actual abajo */}
          {cohortes.map((fila) => (
            <div
              key={fila.key}
              className="mt-1.5 grid grid-cols-[52px_repeat(7,1fr)] items-center gap-1.5"
            >
              <span className="text-[11px] tabular-nums text-neutral-500">
                {fila.label}
              </span>
              <span className="text-center text-[13px] font-semibold tabular-nums text-neutral-900">
                {fila.iniciales}
              </span>
              {fila.celdas.map((c, m) => {
                if (m === 0) return null; // el mes en que empezaron: siempre 100 %
                if (c.pct == null) {
                  return (
                    <div
                      key={m}
                      className="h-10 rounded-md border border-dashed border-neutral-100"
                    />
                  );
                }
                const esSel = sel?.fila.key === fila.key && sel?.m === m;
                return (
                  <div key={m} className="relative h-10">
                    <button
                      onClick={() =>
                        setSel(esSel ? null : { fila, m })
                      }
                      onMouseEnter={() => setHoverCelda({ fila, m })}
                      onMouseLeave={() => setHoverCelda(null)}
                      className={cn(
                        "h-full w-full rounded-md text-[13px] font-semibold tabular-nums transition-transform [@media(hover:hover)_and_(pointer:fine)]:hover:scale-[1.04]",
                        "text-neutral-900",
                        esSel && "ring-2 ring-accent ring-offset-1",
                      )}
                      style={{ background: c.pct > 0 ? tinte(c.pct, max) : "#fafafa" }}
                    >
                      {Math.round(c.pct)}%
                    </button>
                    {hoverCelda?.fila.key === fila.key && hoverCelda.m === m && (
                      <TooltipBox
                        title={`Empezaron en ${fila.label}`}
                        rows={[
                          [
                            "Mes",
                            `${mesCorto(sumaMeses(fila.key, m))}`,
                          ],
                          ["Eran", String(fila.iniciales)],
                          ["Volvieron", String(c.retornaron)],
                          ["Parte", `${Math.round(c.pct)}%`],
                        ]}
                        className={cn(
                          "bottom-full mb-2",
                          m >= 4
                            ? "right-0"
                            : "left-1/2 -translate-x-1/2",
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-neutral-500">
        Una reparación también cuenta como volver. El mes en curso está a medias.
      </p>

      {/* drill-down: quiénes son la celda clickeada */}
      {sel && (
        <div className="mt-3 rounded-xl border border-neutral-100 bg-neutral-50/60 p-3">
          <p className="text-[11px] font-medium text-neutral-500">
            Empezaron en {sel.fila.label} y volvieron en {mesCorto(sumaMeses(sel.fila.key, sel.m))}:{" "}
            {delSel.length} {delSel.length === 1 ? "cliente" : "clientes"}
          </p>
          {delSel.length === 0 ? (
            <p className="mt-2 text-xs text-neutral-500">Sin actividad en ese mes.</p>
          ) : (
            <div className="mt-2 space-y-0.5">
              {delSel.map((c) => (
                <Link
                  key={c.id}
                  href={`/clientes?open=${c.id}`}
                  className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-xs transition-colors hover:bg-white"
                >
                  <span className="truncate font-medium text-neutral-800">
                    {c.nombre}
                  </span>
                  <span className="ml-auto shrink-0 text-neutral-500">
                    {c.operaciones} ops
                  </span>
                  <span className="shrink-0 tabular-nums text-neutral-500">
                    {fmtUsd(c.gastadoUsd)}
                  </span>
                  <span className="shrink-0 tabular-nums text-neutral-500">
                    últ. {c.ultimaISO ? fmtDateSlash(c.ultimaISO) : "—"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </GraficoAnalitica>
  );
}
