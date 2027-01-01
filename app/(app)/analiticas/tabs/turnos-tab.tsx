"use client";

import { Columnas, ListaBarras, enLargo, mayor } from "@/components/analiticas/barras";
import { GraficoAnalitica, PestanaAnalitica } from "@/components/analiticas/grafico-analitica";
import { StatCard } from "@/components/ui/stat-card";
import { fmtPorc, plural } from "@/lib/format";
import type { ResumenTurnos } from "@/lib/analiticas-resumen";

export function TurnosTab({ resumen }: { resumen: ResumenTurnos }) {
  const parte = (n: number) => fmtPorc(resumen.total > 0 ? (n / resumen.total) * 100 : 0);
  const conParte = (filas: { label: string; value: number }[]) =>
    filas.map((f) => ({ ...f, extra: f.value > 0 ? parte(f.value) : undefined }));
  const estado = mayor(resumen.porEstado);
  const motivo = mayor(resumen.porTipo);
  const hora = mayor(resumen.porHora);
  const dia = mayor(resumen.porDia);

  return (
    <PestanaAnalitica
      muestras={resumen.muestras}
      tarjetas={
        <>
          <StatCard label="Turnos" value={resumen.total} hint="en el período, hasta hoy" />
          <StatCard
            label="Asistencia"
            value={resumen.tasaAsistencia === null ? "—" : fmtPorc(resumen.tasaAsistencia)}
            hint={`${resumen.atendidos} vinieron · ${resumen.noVino} no`}
          />
          <StatCard
            label="Cancelados"
            value={resumen.cancelados}
            hint={resumen.total > 0 ? `${fmtPorc((resumen.cancelados / resumen.total) * 100)} de los turnos` : "en el período"}
          />
          <StatCard
            label="Vencidos sin marcar"
            value={resumen.sinConfirmarPasados}
            valueClassName={resumen.sinConfirmarPasados > 0 ? "text-amber-700" : undefined}
            hint="falta marcar si vinieron"
          />
        </>
      }
    >
      <GraficoAnalitica
        id="estadoTurnos"
        titulo="Estado de los turnos"
        dato={estado && { valor: parte(estado.value), texto: `en estado «${estado.label.toLowerCase()}»` }}
      >
        <ListaBarras filas={conParte(resumen.porEstado)} />
      </GraficoAnalitica>
      <GraficoAnalitica
        id="motivoTurnos"
        titulo="Motivo de los turnos"
        dato={motivo && { valor: motivo.label, texto: `es el motivo más común: ${parte(motivo.value)}` }}
      >
        <ListaBarras filas={conParte(resumen.porTipo)} />
      </GraficoAnalitica>
      <GraficoAnalitica
        id="horaTurnos"
        titulo="Turnos por hora"
        dato={hora && { valor: `${hora.label} h`, texto: `es la hora más pedida: ${plural(hora.value, "turno")}` }}
      >
        <Columnas filas={resumen.porHora} />
      </GraficoAnalitica>
      <GraficoAnalitica
        id="diaTurnos"
        titulo="Turnos por día de la semana"
        dato={dia && { valor: enLargo(dia.label), texto: `es el día más cargado: ${plural(dia.value, "turno")}` }}
      >
        <Columnas filas={resumen.porDia} />
      </GraficoAnalitica>
    </PestanaAnalitica>
  );
}
