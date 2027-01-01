"use client";

import { Columnas, ListaBarras, mayor } from "@/components/analiticas/barras";
import { FunnelReparaciones } from "@/components/analiticas/funnel-reparaciones";
import { PestanaAnalitica, GraficoAnalitica } from "@/components/analiticas/grafico-analitica";
import { HeatmapActividad } from "@/components/analiticas/heatmap-actividad";
import { PeriodoChip } from "@/components/analiticas/periodo-chip";
import { StatCard } from "@/components/ui/stat-card";
import { fmtNum1, fmtPorc, fmtUsd, plural } from "@/lib/format";
import type { AntiguedadTickets } from "@/lib/analiticas";
import type { ResumenReparaciones } from "@/lib/analiticas-resumen";

const dias = (n: number) => `${fmtNum1(n)} ${n === 1 ? "día" : "días"}`;

export function ReparacionesTab({
  resumen,
  antiguedad,
  vs,
}: {
  resumen: ResumenReparaciones;
  antiguedad: AntiguedadTickets[];
  vs: string;
}) {
  const { cobrado, tiempos, sinCotizacionReparaciones: sinCot } = resumen;
  const abiertas = antiguedad.reduce((a, r) => a + r.tickets, 0);
  const rapidas = tiempos.rangos.slice(0, 2).reduce((a, r) => a + r.tickets, 0);
  const falla = mayor(resumen.porFalla.map((f) => ({ label: f.falla, value: f.totalUsd })));
  const tecnico = mayor(resumen.porTecnico.map((t) => ({ label: t.label, value: t.tickets })));

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard
            label="Cobrado"
            value={fmtUsd(cobrado.totalUsd)}
            delta={resumen.cobradoDelta}
            deltaHint={vs}
            hint={cobrado.ccUsd > 0 ? `${fmtUsd(cobrado.ccUsd)} a cuenta corriente` : "en el período"}
          />
          <StatCard label="Reparaciones" value={resumen.cantidad} hint="ingresaron en el período" />
          <StatCard
            label="Ganancia"
            value={fmtUsd(resumen.gananciaFinal)}
            hint={`después de ${fmtUsd(resumen.gastoRepuestos)} en repuestos`}
          />
          <StatCard
            label="Tiempo de entrega"
            value={tiempos.promedioDias === null ? "—" : dias(tiempos.promedioDias)}
            hint={
              tiempos.entregadas > 0
                ? `promedio de ${plural(tiempos.entregadas, "entrega")}`
                : "sin entregas en el período"
            }
          />
        </>
      }
      nota={
        sinCot.cantidad > 0 && (
          <p className="text-xs text-neutral-500">
            No se {sinCot.cantidad === 1 ? "incluye" : "incluyen"}{" "}
            {plural(sinCot.cantidad, "cobro en pesos", "cobros en pesos")} de antes de guardar la cotización.
          </p>
        )
      }
    >
      <FunnelReparaciones etapas={resumen.funnel} aceptacion={resumen.aceptacion} />

      <GraficoAnalitica
        id="antiguedad"
        titulo="Reparaciones abiertas"
        sub={
          <>
            Por los días desde que ingresaron <PeriodoChip>Estado actual</PeriodoChip>
          </>
        }
        dato={{ valor: abiertas, texto: abiertas === 1 ? "sigue sin entregar" : "siguen sin entregar" }}
      >
        <Columnas
          filas={antiguedad.map((r, i) => ({
            label: r.rango,
            value: r.tickets,
            alerta: i === antiguedad.length - 1,
          }))}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="fallas"
        titulo="Fallas más comunes"
        sub="Por lo presupuestado en el período"
        dato={
          falla && { valor: falla.label, texto: `es la que más plata mueve: ${fmtUsd(falla.value)}` }
        }
      >
        <ListaBarras
          filas={resumen.porFalla.slice(0, 8).map((f) => ({
            label: f.falla,
            value: f.totalUsd,
            extra: plural(f.tickets, "equipo"),
          }))}
          fmt={fmtUsd}
        />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="tiempos"
        titulo="Tiempo de entrega"
        sub="Del ingreso a la entrega"
        dato={
          tiempos.entregadas > 0
            ? { valor: fmtPorc((rapidas / tiempos.entregadas) * 100), texto: "se entregó en 2 días o menos" }
            : null
        }
      >
        <Columnas filas={tiempos.rangos.map((r) => ({ label: r.rango, value: r.tickets }))} />
      </GraficoAnalitica>

      <GraficoAnalitica
        id="tecnicos"
        titulo="Reparaciones por técnico"
        sub="Ingresadas en el período"
        dato={
          tecnico && {
            valor: tecnico.label,
            texto: `es quien más tiene: ${plural(tecnico.value, "reparación", "reparaciones")}`,
          }
        }
      >
        <ListaBarras
          filas={resumen.porTecnico.map((t) => ({
            label: t.label,
            value: t.tickets,
            extra: `${plural(t.entregados, "entregada")}${t.diasPromedio !== null ? ` · ${dias(t.diasPromedio)}` : ""}`,
          }))}
        />
      </GraficoAnalitica>

      <HeatmapActividad grid={resumen.actividadGrid} />
    </PestanaAnalitica>
  );
}
