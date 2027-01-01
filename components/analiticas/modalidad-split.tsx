import { GraficoAnalitica } from "./grafico-analitica";
import { CHART_ACCENT, CHART_SUAVE } from "@/lib/chart";
import { fmtUsd, fmtPorc } from "@/lib/format";
import type { ModalidadVenta } from "@/lib/types";
import type { ResumenModalidad } from "@/lib/ventas";

/** Color fijo por modalidad (identidad estable entre períodos). */
const COLOR: Record<ModalidadVenta, string> = {
  minorista: CHART_ACCENT,
  mayorista: CHART_SUAVE,
};

/** Minorista vs mayorista: barra 100 % apilada con la parte de cada una en la
 * facturación + comparación de facturación/operaciones/ticket/margen. */
export function ModalidadSplit({ data }: { data: ResumenModalidad[] }) {
  const principal = data.reduce((a, r) => (r.pct > a.pct ? r : a));
  const filas: { label: string; valor: (r: ResumenModalidad) => string }[] = [
    { label: "Facturación", valor: (r) => fmtUsd(Math.round(r.facturacion)) },
    { label: "Operaciones", valor: (r) => String(r.operaciones) },
    { label: "Ticket promedio", valor: (r) => (r.operaciones ? fmtUsd(Math.round(r.ticketPromedio)) : "—") },
    { label: "Margen", valor: (r) => (r.margenPct !== null ? fmtPorc(r.margenPct, 1) : "—") },
  ];

  return (
    <GraficoAnalitica
      id="modalidad"
      titulo="Minorista y mayorista"
      dato={
        principal.pct > 0
          ? { valor: fmtPorc(principal.pct), texto: `de lo facturado es ${principal.label.toLowerCase()}` }
          : null
      }
    >
          <div
            className="flex h-7 w-full gap-0.5 overflow-hidden rounded"
            role="img"
            aria-label={data.map((r) => `${r.label} ${fmtPorc(r.pct)}`).join(", ")}
          >
            {data
              .filter((r) => r.pct > 0)
              .map((r) => (
                <span key={r.modalidad} style={{ width: `${r.pct}%`, background: COLOR[r.modalidad] }} />
              ))}
          </div>

          <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-6 gap-y-2.5 text-sm">
            <span />
            {data.map((r) => (
              <span
                key={r.modalidad}
                className="flex items-center justify-end gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500"
              >
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR[r.modalidad] }} />
                {r.label}
              </span>
            ))}
            {filas.map((f) => (
              <Fila key={f.label} label={f.label} valores={data.map(f.valor)} />
            ))}
          </div>
    </GraficoAnalitica>
  );
}

function Fila({ label, valores }: { label: string; valores: string[] }) {
  return (
    <>
      <span className="border-t border-neutral-100 pt-2.5 text-neutral-500">{label}</span>
      {valores.map((v, i) => (
        <span
          key={i}
          className="border-t border-neutral-100 pt-2.5 text-right font-semibold tabular-nums text-neutral-900"
        >
          {v}
        </span>
      ))}
    </>
  );
}
