import { gastoPorCliente, type ClienteIntel } from "@/lib/clientes-inteligencia";
import { fmtPorc } from "@/lib/format";
import { Columnas } from "../barras";
import { GraficoAnalitica } from "../grafico-analitica";

/** Cuántos clientes hay en cada rango de gasto, y cuánto pesan los mejores. */
export function GastoClientes({ intel }: { intel: ClienteIntel[] }) {
  const { rangos, mejores, pctMejores } = gastoPorCliente(intel);
  return (
    <GraficoAnalitica
      id="valorClientes"
      titulo="Cuánto gasta cada cliente"
      sub="Clientes según el total de sus compras, en U$"
      dato={
        mejores > 0
          ? {
              valor: fmtPorc(pctMejores),
              texto: `de las ventas ${mejores === 1 ? "es de tu mejor cliente" : `es de tus ${mejores} mejores clientes`}`,
            }
          : null
      }
    >
      <Columnas filas={rangos.map((r) => ({ label: r.label, value: r.clientes }))} />
    </GraficoAnalitica>
  );
}
