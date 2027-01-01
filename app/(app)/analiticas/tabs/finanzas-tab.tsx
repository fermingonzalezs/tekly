"use client";

import { ListaBarras, enLargo, mayor } from "@/components/analiticas/barras";
import { BarrasMes } from "@/components/analiticas/barras-mes";
import { DeCadaCien } from "@/components/analiticas/de-cada-cien";
import { PestanaAnalitica, GraficoAnalitica } from "@/components/analiticas/grafico-analitica";
import { PeriodoChip } from "@/components/analiticas/periodo-chip";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_ACCENT, CHART_SUAVE } from "@/lib/chart";
import { fmtArs, fmtNum1, fmtPorc, fmtUsd } from "@/lib/format";
import type { ResumenFinanzas } from "@/lib/analiticas-resumen";

const veces = (n: number) => `${fmtNum1(n)}×`;

export function FinanzasTab({ resumen, vs }: { resumen: ResumenFinanzas; vs: string }) {
  const { sinCotizacion, deltas } = resumen;
  const chip = resumen.mesesChip && <PeriodoChip>{resumen.mesesChip}</PeriodoChip>;
  const mejorMes = resumen.rentabilidadMes.reduce<(typeof resumen.rentabilidadMes)[number] | null>(
    (a, m) => (a && a.ganancia >= m.ganancia ? a : m),
    null,
  );
  const netoMeses = Math.round(resumen.flujoMes.reduce((a, m) => a + m.neto, 0));
  const medio = mayor(resumen.porMedio.map((m) => ({ label: m.label, value: m.pct })));
  const gasto = mayor(resumen.gastosPorCategoria.filas.map((g) => ({ ...g, value: g.monto })));

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard label="Ingresos de caja" value={fmtUsd(resumen.ingresosUsd)} delta={deltas.ingresos} deltaHint={vs} hint="en el período" />
          <StatCard label="Egresos de caja" value={fmtUsd(resumen.egresosUsd)} delta={deltas.egresos} deltaInverso deltaHint={vs} hint="en el período" />
          <StatCard
            label="Neto de caja"
            value={fmtUsd(resumen.netoUsd)}
            valueClassName={resumen.netoUsd < 0 ? "text-red-600" : undefined}
            delta={deltas.neto}
            deltaHint={vs}
            hint="ingresos menos egresos"
          />
          <StatCard label="Ganancia de ventas" value={fmtUsd(resumen.gananciaVentas)} delta={deltas.ganancia} deltaHint={vs} hint="en el período" />
        </>
      }
      nota={
        sinCotizacion.cantidad > 0 && (
          <p className="text-xs text-neutral-500">
            No se incluyen {fmtArs(sinCotizacion.ingresosArs)} de ingresos y{" "}
            {fmtArs(sinCotizacion.egresosArs)} de egresos en pesos de antes de guardar la cotización.
          </p>
        )
      }
    >
      <GraficoAnalitica
        id="rentabilidad"
        titulo="Facturación y ganancia por mes"
        sub={<>Abajo, el margen de cada mes {chip}</>}
        dato={
          mejorMes && mejorMes.ganancia > 0
            ? { valor: fmtUsd(mejorMes.ganancia), texto: `de ganancia en ${enLargo(mejorMes.mes)}, el mejor mes` }
            : null
        }
      >
        <BarrasMes
          series={[
            { label: "Facturación", color: CHART_SUAVE },
            { label: "Ganancia", color: CHART_ACCENT },
          ]}
          pieLabel="Margen"
          filas={resumen.rentabilidadMes.map((m, i) => ({
            key: `${i}-${m.mes}`,
            label: m.mes,
            valores: [m.facturacion, m.ganancia],
            pie: { texto: m.facturacion > 0 ? fmtPorc(m.margenPct) : "—" },
          }))}
        />
      </GraficoAnalitica>

      <DeCadaCien rows={resumen.margenPorTipo} />

      <GraficoAnalitica
        id="flujo"
        titulo="Flujo de caja"
        sub={<>Abajo, lo que quedó cada mes {chip}</>}
        dato={
          netoMeses < 0
            ? { valor: fmtUsd(-netoMeses), texto: "más salieron que los que entraron, sumando estos meses", tono: "mal" }
            : { valor: fmtUsd(netoMeses), texto: "quedaron en caja, sumando estos meses" }
        }
      >
        <BarrasMes
          series={[
            { label: "Ingresos", color: "#10b981" },
            { label: "Egresos", color: "#f87171" },
          ]}
          pieLabel="Neto"
          filas={resumen.flujoMes.map((m) => ({
            key: m.key,
            label: m.label,
            valores: [m.ingresos, m.egresos],
            pie: { texto: fmtUsd(Math.round(m.neto)), tono: m.neto < 0 ? "mal" : "bien" },
          }))}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="comprasVentas"
        titulo="Compras y ventas"
        sub={<>Abajo, cuántas veces se vendió lo comprado {chip}</>}
        dato={
          resumen.cobertura !== null
            ? {
                valor: fmtUsd(resumen.cobertura * 100),
                texto: "vendidos por cada U$ 100 comprados en el período",
                tono: resumen.cobertura < 1 ? "alerta" : undefined,
              }
            : null
        }
      >
        <BarrasMes
          series={[
            { label: "Ventas", color: CHART_ACCENT },
            { label: "Compras", color: CHART_SUAVE },
          ]}
          pieLabel="Ventas ÷ compras"
          filas={resumen.comprasVentasMes.map((m) => {
            const ratio = m.compras > 0 ? m.ventas / m.compras : null;
            return {
              key: m.key,
              label: m.label,
              valores: [m.ventas, m.compras],
              pie: {
                texto: ratio === null ? "—" : veces(ratio),
                tono: ratio === null ? undefined : ratio >= 1 ? "bien" : "mal",
              },
            };
          })}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="medios"
        titulo="Cómo te pagan"
        sub="Lo cobrado en ventas del período"
        dato={medio && { valor: `${medio.value}%`, texto: `de lo cobrado es ${medio.label.toLowerCase()}` }}
      >
        <ListaBarras
          filas={resumen.porMedio.map((m) => ({ label: m.label, value: m.pct, extra: m.valueLabel }))}
          fmt={(n) => `${n}%`}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="gastos"
        titulo="Gastos por categoría"
        sub="Egresos de caja del período"
        dato={gasto && { valor: gasto.categoria, texto: `se lleva el ${fmtPorc(gasto.pct)} de lo que sale` }}
      >
        <ListaBarras
          filas={resumen.gastosPorCategoria.filas
            .slice(0, 8)
            .map((g) => ({ label: g.categoria, value: g.monto, extra: fmtPorc(g.pct) }))}
          fmt={fmtUsd}
        />
      </GraficoAnalitica>
    </PestanaAnalitica>
  );
}
