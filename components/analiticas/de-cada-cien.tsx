import type { MargenPorTipo } from "@/lib/analiticas";
import { CHART_ACCENT, CHART_SUAVE } from "@/lib/chart";
import { fmtUsd } from "@/lib/format";
import { ListaBarras, type FilaBarra } from "./barras";
import { GraficoAnalitica } from "./grafico-analitica";

/** De cada U$ 100 vendidos, cuánto se lleva el costo de cada categoría y
 * cuánto queda. Solo entra lo que tiene costo cargado (`margenPorTipo`). */
export function DeCadaCien({ rows }: { rows: MargenPorTipo[] }) {
  const ingresos = rows.reduce((a, r) => a + r.facturacionUsd, 0);
  const ganancia = rows.reduce((a, r) => a + r.gananciaUsd, 0);
  const cien = (v: number) => (ingresos > 0 ? (v / ingresos) * 100 : 0);
  const queda = cien(ganancia);

  const filas: FilaBarra[] = rows
    .map((r) => ({ tipo: r.tipo, costo: r.facturacionUsd - r.gananciaUsd }))
    .filter((c) => c.costo > 0)
    .sort((a, b) => b.costo - a.costo)
    .map((c) => ({ label: `Costo de ${c.tipo}`, value: cien(c.costo), extra: fmtUsd(c.costo) }));
  if (queda > 0) filas.push({ label: "Te queda", value: queda, extra: fmtUsd(ganancia), tono: "bien" });

  return (
    <GraficoAnalitica
      id="puente"
      titulo="De cada U$ 100 que vendés"
      sub="Solo lo vendido con costo cargado"
      dato={
        ingresos > 0
          ? queda >= 0
            ? { valor: fmtUsd(queda), texto: "te quedan de ganancia" }
            : { valor: fmtUsd(-queda), texto: "perdés: el costo supera a la venta", tono: "mal" }
          : null
      }
    >
      <div aria-hidden="true" className="mb-4 flex h-5 gap-0.5 overflow-hidden rounded">
        {filas.map((f, i) => (
          <span
            key={f.label}
            style={{
              flexGrow: f.value,
              flexBasis: 0,
              background: f.tono === "bien" ? "#10b981" : i === 0 ? CHART_ACCENT : CHART_SUAVE,
            }}
          />
        ))}
      </div>
      <ListaBarras filas={filas} fmt={(n) => (n < 0.5 ? "menos de U$ 1" : fmtUsd(n))} escala={Math.max(100, ...filas.map((f) => f.value))} />
    </GraficoAnalitica>
  );
}
