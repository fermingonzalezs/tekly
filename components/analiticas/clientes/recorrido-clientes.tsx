import { DIAS_RIESGO, type FlujoClientes } from "@/lib/clientes-inteligencia";
import { fmtPorc, plural } from "@/lib/format";
import { ListaBarras } from "../barras";
import { GraficoAnalitica } from "../grafico-analitica";

/** Cuántos clientes llegan a la segunda y a la tercera operación. */
export function RecorridoClientes({ flujo }: { flujo: FlujoClientes }) {
  const total = flujo.conOperaciones;
  const segunda = flujo.segunda.compra + flujo.segunda.reparacion;
  const { soloCompras, soloReparaciones, mixtos } = flujo.recurrentes;
  const tercera = soloCompras + soloReparaciones + mixtos;
  const inactivos = flujo.inactivos.reduce((a, i) => a + i.clientes, 0);
  const pct = (n: number) => fmtPorc(total > 0 ? (n / total) * 100 : 0);
  return (
    <GraficoAnalitica
      id="recorrido"
      titulo="Cuántos vuelven"
      sub="Compras y reparaciones cuentan por igual"
      dato={total > 0 ? { valor: pct(segunda), texto: "volvió al menos una vez" } : null}
    >
      <ListaBarras
        filas={[
          { label: "Vinieron una vez", value: total, extra: "100%" },
          { label: "Volvieron", value: segunda, extra: pct(segunda) },
          { label: "Vinieron 3 veces o más", value: tercera, extra: pct(tercera) },
        ]}
      />
      {inactivos > 0 && (
        <p className="mt-auto pt-4 text-xs text-neutral-500">
          {plural(inactivos, "cliente lleva", "clientes llevan")} más de {DIAS_RIESGO} días sin venir.
        </p>
      )}
    </GraficoAnalitica>
  );
}
