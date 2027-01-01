"use client";

import { fmtPorc } from "@/lib/format";
import { ticketStatus } from "@/lib/status";
import type { FunnelEtapa, TasaAceptacion } from "@/lib/analiticas";
import { ListaBarras } from "./barras";
import { GraficoAnalitica } from "./grafico-analitica";

/** Embudo sobre los estados reales del flujo (`TICKET_FLOW`): la barra son las
 * reparaciones que llegaron a la etapa o más allá; al lado, las que siguen ahí. */
export function FunnelReparaciones({
  etapas,
  aceptacion,
}: {
  etapas: FunnelEtapa[];
  aceptacion: TasaAceptacion;
}) {
  return (
    <GraficoAnalitica
      id="embudo"
      titulo="Embudo de reparaciones"
      sub="Cuántas llegaron a cada etapa"
      dato={
        aceptacion.presupuestadas > 0
          ? {
              valor: fmtPorc(aceptacion.pct),
              texto: `aceptó el presupuesto (${aceptacion.aceptadas} de ${aceptacion.presupuestadas})`,
            }
          : null
      }
    >
      <ListaBarras
        filas={etapas.map((e) => ({
          label: ticketStatus[e.estado].label,
          value: e.alcanzados,
          extra: e.ahora > 0 && e.estado !== "entregado" ? `${e.ahora} ahí ahora` : undefined,
        }))}
      />
    </GraficoAnalitica>
  );
}
