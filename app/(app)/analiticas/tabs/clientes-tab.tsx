"use client";

import { ListaBarras, mayor } from "@/components/analiticas/barras";
import { AtencionClientes } from "@/components/analiticas/clientes/atencion-clientes";
import { CohortHeatmap } from "@/components/analiticas/clientes/cohort-heatmap";
import { GastoClientes } from "@/components/analiticas/clientes/gasto-clientes";
import { ProcedenciaRanking } from "@/components/analiticas/clientes/procedencia-ranking";
import { RecorridoClientes } from "@/components/analiticas/clientes/recorrido-clientes";
import { RevenueTimeline } from "@/components/analiticas/clientes/revenue-timeline";
import { GraficoAnalitica, PestanaAnalitica } from "@/components/analiticas/grafico-analitica";
import { StatCard } from "@/components/ui/stat-card";
import { DIAS_ACTIVO, DIAS_RIESGO } from "@/lib/clientes-inteligencia";
import { fmtNum1, fmtPorc, fmtUsd } from "@/lib/format";
import type { ResumenClientes } from "@/lib/analiticas-resumen";

const SEGMENTO_TEXTO: Record<string, string> = {
  "Solo compran": "de los clientes solo compra",
  "Solo reparan": "de los clientes solo repara",
  "Compran y reparan": "de los clientes compra y repara",
};

export function ClientesTab({ resumen }: { resumen: ResumenClientes }) {
  const { kpis, intel } = resumen;
  const segmentos = resumen.segmentos.map((s) => ({
    label: s.label,
    value: s.clientes,
    pct: s.pct,
    extra: s.clientes > 0 ? `${fmtNum1(s.opsPromedio)} op. cada uno · ${fmtPorc(s.pct)}` : undefined,
  }));
  const segmento = mayor(segmentos);

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard
            label="Clientes activos"
            value={kpis.activos}
            delta={kpis.deltaActivos ?? undefined}
            deltaHint={`vs ${DIAS_ACTIVO} días previos`}
            hint={`en los últimos ${DIAS_ACTIVO} días`}
          />
          <StatCard
            label="Gasto por cliente activo"
            value={fmtUsd(Math.round(kpis.valorPromedio))}
            delta={kpis.deltaValorPromedio ?? undefined}
            deltaHint={`vs ${DIAS_ACTIVO} días previos`}
            hint={`en los últimos ${DIAS_ACTIVO} días`}
          />
          <StatCard label="Vuelven" value={fmtPorc(kpis.tasaRecurrencia)} hint="tienen 2 operaciones o más" />
          <StatCard
            label="En riesgo"
            value={kpis.enRiesgo}
            valueClassName={kpis.enRiesgo > 0 ? "text-red-600" : undefined}
            hint={
              kpis.enRiesgo > 0
                ? `${DIAS_RIESGO} días sin volver · gastaron ${fmtUsd(kpis.riesgoValorUsd)}`
                : `nadie lleva ${DIAS_RIESGO} días sin volver`
            }
          />
        </>
      }
    >
      <AtencionClientes intel={intel} />
      <ProcedenciaRanking ranking={resumen.ranking} />
      <GastoClientes intel={intel} />
      <GraficoAnalitica
        id="segmentos"
        titulo="Compran, reparan o las dos"
        dato={segmento && { valor: fmtPorc(segmento.pct), texto: SEGMENTO_TEXTO[segmento.label] ?? segmento.label }}
      >
        <ListaBarras filas={segmentos} />
      </GraficoAnalitica>
      <RevenueTimeline ingresos={resumen.ingresos} />
      <RecorridoClientes flujo={resumen.flujo} />
      <CohortHeatmap cohortes={resumen.cohortes} intel={intel} />
    </PestanaAnalitica>
  );
}
