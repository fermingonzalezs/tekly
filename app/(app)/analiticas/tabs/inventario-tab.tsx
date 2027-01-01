"use client";

import { AntiguedadStock } from "@/components/analiticas/antiguedad-stock";
import { GraficoAnalitica, PestanaAnalitica } from "@/components/analiticas/grafico-analitica";
import { PeriodoChip } from "@/components/analiticas/periodo-chip";
import { FlujoStock, StockCategorias } from "@/components/analiticas/stock-categorias";
import { useCatStockLabel } from "@/components/categorias-provider";
import { ButtonLink } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { fmtPorc, fmtUsd, plural } from "@/lib/format";
import { atencionInventario, type ResumenInventario } from "@/lib/analiticas-resumen";

export function InventarioTab({ resumen }: { resumen: ResumenInventario }) {
  const label = useCatStockLabel();
  const atencion = atencionInventario(resumen.stockTodos);

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard label="Valor a costo" value={fmtUsd(resumen.valorInventario)} hint="del stock de hoy" />
          <StatCard label="Unidades" value={resumen.unidadesStock} hint="en stock hoy" />
          <StatCard
            label="Días hasta la venta"
            value={resumen.diasInventario ?? "—"}
            hint={resumen.diasInventario === null ? "sin celulares vendidos" : "promedio de los celulares"}
          />
          <StatCard
            label="Parado hace más de 90 días"
            value={fmtUsd(resumen.inmovilizado)}
            hint={`${fmtPorc(resumen.pctInmovilizado)} del valor`}
            valueClassName={resumen.inmovilizado > 0 ? "text-amber-700" : undefined}
          />
        </>
      }
    >
      <StockCategorias stock={resumen.stockPorCat} />
      <FlujoStock entradas={resumen.entradas} salidas={resumen.salidas} bajas={resumen.bajas} />
      <AntiguedadStock buckets={resumen.aging} pctInmovilizado={resumen.pctInmovilizado} />

      <GraficoAnalitica
        titulo="Stock que pide atención"
        sub={
          <>
            Más de 90 días, de mayor a menor valor <PeriodoChip>Estado actual</PeriodoChip>
          </>
        }
        action={
          <ButtonLink href="/inventario" variant="tonal" size="sm">
            Ver inventario
          </ButtonLink>
        }
      >
        {atencion.length === 0 ? (
          <p className="flex min-h-32 flex-1 items-center justify-center text-center text-[13px] text-neutral-500">
            Nada lleva más de 90 días en stock.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {atencion.map((i) => (
              <li
                key={`${i.categoria}:${i.id}`}
                className="flex items-center justify-between gap-4 py-2 text-[13px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-neutral-900" title={i.nombre}>
                    {i.nombre}
                  </p>
                  <p className="text-xs text-neutral-500">
                    {label[i.categoria]} · {plural(i.unidades, "unidad", "unidades")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-4 text-end tabular-nums">
                  <span className="text-amber-700">{i.dias} días</span>
                  <span className="min-w-16 font-semibold text-neutral-900">{fmtUsd(i.valorUsd)}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </GraficoAnalitica>
    </PestanaAnalitica>
  );
}
