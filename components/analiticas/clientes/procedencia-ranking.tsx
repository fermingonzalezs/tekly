import { SIN_PROCEDENCIA, type ProcedenciaRow } from "@/lib/clientes-inteligencia";
import { fmtUsd, plural } from "@/lib/format";
import { ListaBarras, mayor } from "../barras";
import { GraficoAnalitica } from "../grafico-analitica";

/** Por qué canal llegó cada cliente (el de su primera venta) y cuánto gastaron
 * en total los de cada uno. */
export function ProcedenciaRanking({ ranking }: { ranking: ProcedenciaRow[] }) {
  const filas = ranking.map((f) => ({
    label: f.label,
    value: f.clientes,
    extra: f.valorUsd > 0 ? `gastaron ${fmtUsd(f.valorUsd)}` : undefined,
  }));
  const canal = mayor(filas.filter((f) => f.label !== SIN_PROCEDENCIA));
  return (
    <GraficoAnalitica
      id="canalClientes"
      titulo="Clientes por canal"
      sub="Por dónde llegó cada uno en su primera venta"
      dato={canal && { valor: canal.label, texto: `es el que más trae: ${plural(canal.value, "cliente")}` }}
    >
      <ListaBarras filas={filas} />
    </GraficoAnalitica>
  );
}
