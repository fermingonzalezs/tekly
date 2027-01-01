import type { agingBuckets } from "@/lib/analiticas";
import { fmtUsdCompact } from "@/lib/chart";
import { fmtPorc, fmtUsd } from "@/lib/format";
import { Columnas } from "./barras";
import { GraficoAnalitica } from "./grafico-analitica";
import { PeriodoChip } from "./periodo-chip";

/** Desde esta columna (91-180) el stock entra en «Stock que pide atención». */
const PRIMER_RANGO_VIEJO = 3;

/** Cuánta plata a costo hay según los días que lleva en stock. */
export function AntiguedadStock({
  buckets,
  pctInmovilizado,
}: {
  buckets: ReturnType<typeof agingBuckets>;
  pctInmovilizado: number;
}) {
  return (
    <GraficoAnalitica
      id="antiguedadStock"
      titulo="Hace cuánto está el stock"
      sub={
        <>
          Valor a costo, por días desde que entró <PeriodoChip>Estado actual</PeriodoChip>
        </>
      }
      dato={
        pctInmovilizado > 0
          ? { valor: fmtPorc(pctInmovilizado), texto: "de la plata lleva más de 90 días parada", tono: "alerta" }
          : { valor: "Todo al día", texto: "nada lleva más de 90 días" }
      }
    >
      <Columnas
        fmt={fmtUsd}
        fmtCorto={fmtUsdCompact}
        filas={buckets.map((b, i) => ({
          label: b.rango === "180+" ? "+180" : b.rango,
          value: Math.round(b.total.valor),
          pie: `${b.total.unidades} u`,
          alerta: i >= PRIMER_RANGO_VIEJO,
        }))}
      />
    </GraficoAnalitica>
  );
}
