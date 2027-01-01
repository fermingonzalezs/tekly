"use client";

import { Columnas, ListaBarras, enLargo, mayor } from "@/components/analiticas/barras";
import { PestanaAnalitica, GraficoAnalitica, Leyenda } from "@/components/analiticas/grafico-analitica";
import { LineaAcumulada } from "@/components/analiticas/linea-acumulada";
import { ModalidadSplit } from "@/components/analiticas/modalidad-split";
import { TendenciaRubros } from "@/components/analiticas/tendencia-rubros";
import { StatCard } from "@/components/ui/stat-card";
import { CHART_ACCENT, CHART_SUAVE, fmtUsdCompact } from "@/lib/chart";
import { fmtPorc, fmtUsd, plural } from "@/lib/format";
import type { ResumenVentasAnaliticas } from "@/lib/analiticas-resumen";

export function VentasTab({ resumen, vs }: { resumen: ResumenVentasAnaliticas; vs: string }) {
  const { deltas } = resumen;
  const { valores, anterior } = resumen.facturacionAcumulada;
  const contra = anterior[Math.min(valores.length, anterior.length) - 1] ?? 0;
  const diferencia = Math.round(resumen.facturacion - contra);
  const productos = resumen.productos.slice(0, 6);
  const top = mayor(productos.map((p) => ({ label: p.detalle, value: p.unidades })));
  const vendedor = mayor(resumen.porVendedor);
  const tienda = mayor(resumen.porTienda);
  const dia = mayor(resumen.porDiaSemana.map((d) => ({ label: d.dia, value: d.promedioUsd })));
  const canalTotal = resumen.porCanal.reduce((a, c) => a + c.value, 0);
  const canal = mayor(resumen.porCanal.filter((c) => c.label !== "Sin dato"));
  const maxRubro = Math.max(1, ...resumen.rentabilidadRubros.map((r) => r.facturacion));
  const rubro = mayor(resumen.rentabilidadRubros.map((r) => ({ label: r.label, value: r.ganancia ?? 0 })));
  const conParte = (filas: { label: string; value: number; operaciones: number; pct: number }[]) =>
    filas.map((f) => ({
      label: f.label,
      value: f.value,
      extra: `${plural(f.operaciones, "venta")} · ${fmtPorc(f.pct)}`,
    }));

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard label="Facturación" value={fmtUsd(resumen.facturacion)} delta={deltas.facturacion} deltaHint={vs} hint="en el período" />
          <StatCard label="Ticket promedio" value={fmtUsd(Math.round(resumen.ticketPromedio))} delta={deltas.ticketPromedio} deltaHint={vs} hint="por venta" />
          <StatCard label="Ventas" value={resumen.operaciones} delta={deltas.operaciones} deltaHint={vs} hint="en el período" />
          <StatCard
            label="Margen promedio"
            value={resumen.margenPct !== null ? fmtPorc(resumen.margenPct, 1) : "—"}
            hint={resumen.margenPct === null ? "sin costos cargados" : "sobre lo facturado"}
            delta={deltas.margen}
            deltaPuntos
            deltaHint={vs}
          />
        </>
      }
    >
      <GraficoAnalitica
        id="acumulada"
        titulo="Facturación acumulada"
        dato={{
          valor: fmtUsd(resumen.facturacion),
          texto:
            contra > 0
              ? diferencia === 0
                ? "igual que el período anterior a esta altura"
                : `${fmtUsd(Math.abs(diferencia))} ${diferencia > 0 ? "más" : "menos"} que el período anterior a esta altura`
              : "en el período",
        }}
        ancho
      >
        <LineaAcumulada data={resumen.facturacionAcumulada} />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="productos"
        titulo="Productos más vendidos"
        sub="Por unidades, sin regalos ni servicios"
        dato={top && { valor: top.label, texto: `es el más vendido: ${plural(top.value, "unidad", "unidades")}` }}
      >
        <ListaBarras
          filas={productos.map((p) => ({
            label: p.detalle,
            value: p.unidades,
            extra: fmtUsd(p.facturacionUsd),
          }))}
          fmt={(n) => `${n} u`}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="rubros"
        titulo="Rentabilidad por categoría"
        dato={rubro && { valor: rubro.label, texto: `es lo que más ganancia deja: ${fmtUsd(rubro.value)}` }}
      >
        <Leyenda
          items={[
            { label: "Ganancia", color: CHART_ACCENT },
            { label: "Resto de lo facturado", color: CHART_SUAVE },
          ]}
        />
        <ul className="mt-4 space-y-4">
          {resumen.rentabilidadRubros.map((r) => {
            const gana = Math.min(r.facturacion, Math.max(0, r.ganancia ?? 0));
            return (
              <li key={r.label}>
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="min-w-0 truncate text-neutral-900">{r.label}</span>
                  <span className="shrink-0 tabular-nums text-neutral-600">
                    {r.ganancia === null ? (
                      "sin costos"
                    ) : (
                      <span className={r.ganancia < 0 ? "font-semibold text-red-600" : "font-semibold text-neutral-900"}>
                        {fmtUsd(r.ganancia)}
                      </span>
                    )}{" "}
                    de {fmtUsd(r.facturacion)}
                    {r.margenPct !== null && (
                      <span className="ml-2 inline-block w-9 text-end text-xs">{fmtPorc(r.margenPct)}</span>
                    )}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="mt-1.5 flex h-4 gap-0.5 overflow-hidden rounded-r"
                  style={{ width: `${(r.facturacion / maxRubro) * 100}%`, minWidth: 4 }}
                >
                  {gana > 0 && <span style={{ flex: `${gana} 0 0`, background: CHART_ACCENT }} />}
                  {r.facturacion > gana && (
                    <span style={{ flex: `${r.facturacion - gana} 0 0`, background: CHART_SUAVE }} />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </GraficoAnalitica>

      <GraficoAnalitica
        id="vendedores"
        titulo="Ventas por vendedor"
        dato={
          vendedor && {
            valor: vendedor.label,
            texto: `hizo el ${fmtPorc(vendedor.pct)} de la facturación`,
          }
        }
      >
        <ListaBarras filas={conParte(resumen.porVendedor)} fmt={fmtUsd} />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="canales"
        titulo="Ventas por canal"
        sub="De dónde vino el cliente de cada venta"
        dato={
          canal && {
            valor: canal.label,
            texto: `trajo el ${fmtPorc((canal.value / canalTotal) * 100)} de la facturación`,
          }
        }
      >
        <ListaBarras
          filas={resumen.porCanal.map((c) => ({
            ...c,
            extra: canalTotal > 0 ? fmtPorc((c.value / canalTotal) * 100) : undefined,
          }))}
          fmt={fmtUsd}
        />
      </GraficoAnalitica>

      <ModalidadSplit data={resumen.porModalidad} />

      <GraficoAnalitica
        id="diaSemana"
        titulo="Venta promedio por día"
        dato={dia && { valor: enLargo(dia.label), texto: `es tu mejor día: ${fmtUsd(dia.value)} en promedio` }}
      >
        <Columnas
          filas={resumen.porDiaSemana.map((d) => ({ label: d.dia, value: d.promedioUsd }))}
          fmt={fmtUsd}
          fmtCorto={(n) => fmtUsdCompact(Math.round(n))}
        />
      </GraficoAnalitica>

      {resumen.porTienda.length > 0 && (
        <GraficoAnalitica
          id="tiendas"
          titulo="Ventas por tienda"
          dato={
            tienda && {
              valor: tienda.label,
              texto: `hizo el ${fmtPorc(tienda.pct)} de la facturación`,
            }
          }
          ancho
        >
          <ListaBarras filas={conParte(resumen.porTienda)} fmt={fmtUsd} />
        </GraficoAnalitica>
      )}

      <TendenciaRubros data={resumen.rubroMes} chip={resumen.rubroMesChip} />
    </PestanaAnalitica>
  );
}
