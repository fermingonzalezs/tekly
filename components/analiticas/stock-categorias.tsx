"use client";

import { useCatStockLabel } from "@/components/categorias-provider";
import { fmtPorc, fmtUsd, plural } from "@/lib/format";
import { CHART_ACCENT, CHART_SUAVE } from "@/lib/chart";
import { STOCK_CATS, type StockCategoria } from "@/lib/analiticas";
import { ListaBarras } from "./barras";
import { GraficoAnalitica, Leyenda } from "./grafico-analitica";
import { PeriodoChip } from "./periodo-chip";

/** Cuánta plata a costo hay en cada categoría, y cuántas unidades. */
export function StockCategorias({
  stock,
}: {
  stock: Record<StockCategoria, { unidades: number; valor: number }>;
}) {
  const label = useCatStockLabel();
  const total = STOCK_CATS.reduce((a, c) => a + stock[c].valor, 0);
  const filas = STOCK_CATS.filter((c) => stock[c].unidades > 0).sort(
    (a, b) => stock[b].valor - stock[a].valor,
  );
  return (
    <GraficoAnalitica
      id="stock"
      titulo="Stock por categoría"
      sub={
        <>
          Valor a costo <PeriodoChip>Estado actual</PeriodoChip>
        </>
      }
      dato={
        total > 0
          ? { valor: fmtPorc((stock[filas[0]].valor / total) * 100), texto: `de la plata está en ${label[filas[0]]}` }
          : null
      }
    >
      <ListaBarras
        fmt={fmtUsd}
        filas={filas.map((c) => ({
          label: label[c],
          value: stock[c].valor,
          extra: plural(stock[c].unidades, "unidad", "unidades"),
        }))}
      />
    </GraficoAnalitica>
  );
}

const ENTRO = CHART_ACCENT;
const SALIO = CHART_SUAVE;

/** Unidades que entraron y salieron en el período, con una sola escala para
 * todas las categorías. No cuadra con el stock actual: sale lo que entró antes. */
export function FlujoStock({
  entradas,
  salidas,
  bajas,
}: {
  entradas: Record<StockCategoria, number>;
  salidas: Record<StockCategoria, number>;
  bajas: number;
}) {
  const label = useCatStockLabel();
  const filas = STOCK_CATS.filter((c) => entradas[c] > 0 || salidas[c] > 0);
  const max = Math.max(1, ...filas.flatMap((c) => [entradas[c], salidas[c]]));
  const entro = filas.reduce((a, c) => a + entradas[c], 0);
  const salio = filas.reduce((a, c) => a + salidas[c], 0);
  const barra = (v: number, color: string, texto: string) => (
    <div className="flex items-center gap-2">
      <span className="sr-only">{texto}</span>
      <div className="min-w-0 flex-1">
        <div className="h-4 rounded-r" style={{ width: `${(v / max) * 100}%`, background: color }} />
      </div>
      <span className="w-8 shrink-0 text-end text-xs font-semibold tabular-nums">{v}</span>
    </div>
  );
  return (
    <GraficoAnalitica
      id="flujoStock"
      titulo="Movimiento del stock"
      sub="Unidades del período"
      dato={{
        valor:
          entro === salio
            ? "Parejo"
            : `${plural(Math.abs(entro - salio), "unidad", "unidades")} ${entro > salio ? "más" : "menos"}`,
        texto: `entraron ${entro} y salieron ${salio}`,
      }}
    >
      <Leyenda items={[{ label: "Entraron", color: ENTRO }, { label: "Salieron", color: SALIO }]} />
      <ul className="mt-4 space-y-4">
        {filas.map((c) => (
          <li key={c} className="grid grid-cols-[7.5rem_minmax(0,1fr)] items-center gap-3">
            <span className="truncate text-[13px] text-neutral-600">{label[c]}</span>
            <div className="space-y-0.5">
              {barra(entradas[c], ENTRO, "Entraron")}
              {barra(salidas[c], SALIO, "Salieron")}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-auto pt-4 text-xs text-neutral-500">
        Salidas: ventas y repuestos usados.
        {bajas > 0 && ` Además, ${plural(bajas, "baja")} en el período.`}
      </p>
    </GraficoAnalitica>
  );
}
