"use client";

import { Card } from "@/components/ui/card";
import { divisorDias } from "@/lib/ui-styles";
import { cn } from "@/lib/utils";
import { diaCorto, pedidosDelDia, semanasDelMes } from "@/lib/agenda";
import { PedidoChip } from "./pedido-chip";
import { turnoBlockClass } from "@/lib/status";
import { TURNO_ICONO } from "./turno-icono";
import type { Pedido, Turno } from "@/lib/types";

const MAX_POR_DIA = 3;

/** Vista Mes: semanas lunes a sábado. Arriba de cada día van los pedidos
 * (todo el día) y debajo hasta 3 turnos y «+N más». */
export function CalendarioMes({
  fecha,
  turnos,
  pedidos,
  hoy,
  onAbrirTurno,
  onAbrirDia,
  onAbrirPedido,
}: {
  fecha: string;
  turnos: Turno[];
  pedidos: Pedido[];
  hoy: string;
  onAbrirTurno: (id: string) => void;
  onAbrirDia: (fecha: string) => void;
  onAbrirPedido: (id: string) => void;
}) {
  const semanas = semanasDelMes(fecha);
  const mes = fecha.slice(0, 7);
  return (
    <Card className="overflow-x-auto p-0">
      <div className="min-w-[640px]">
        <div className="grid grid-cols-6 bg-table-header">
          {semanas[0].map((d, i) => (
            <div
              key={d}
              className={cn(
                "px-2 py-2 text-center text-[11px] font-bold uppercase tracking-wide text-white/70",
                i < 5 && divisorDias,
              )}
            >
              {diaCorto(d)}
            </div>
          ))}
        </div>
        {semanas.map((sem) => (
          <div key={sem[0]} className="grid grid-cols-6 border-b border-neutral-100 last:border-b-0">
            {sem.map((d) => {
              const delDia = turnos
                .filter((t) => t.fecha === d && t.estado !== "cancelado")
                .sort((a, b) => a.hora.localeCompare(b.hora));
              return (
                <div
                  key={d}
                  className={cn(
                    "min-h-[104px] border-l border-neutral-100 p-1 first:border-l-0",
                    d.slice(0, 7) !== mes && "bg-neutral-50/70",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onAbrirDia(d)}
                    aria-label={`Abrir el día ${d.slice(8, 10)}/${d.slice(5, 7)}`}
                    className={cn(
                      "mb-1 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold tabular-nums transition-colors hover:bg-accent-soft",
                      d === hoy ? "bg-accent text-white hover:bg-accent" : "text-neutral-700",
                      d.slice(0, 7) !== mes && d !== hoy && "text-neutral-500",
                    )}
                  >
                    {Number(d.slice(8, 10))}
                  </button>
                  <div className="space-y-0.5">
                    {pedidosDelDia(pedidos, d, { conCancelados: false }).map((p) => (
                      <PedidoChip
                        key={p.id}
                        pedido={p}
                        hoy={hoy}
                        conDescripcion={false}
                        onClick={() => onAbrirPedido(p.id)}
                      />
                    ))}
                    {delDia.slice(0, MAX_POR_DIA).map((t) => {
                      const Icono = TURNO_ICONO[t.tipo];
                      const activo = t.estado === "pendiente" || t.estado === "confirmado";
                      return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => onAbrirTurno(t.id)}
                        className={cn(
                          "flex w-full min-w-0 items-center gap-1 rounded border px-1 py-0.5 text-left text-[11px] leading-tight",
                          t.estado === "pendiente"
                            ? turnoBlockClass[t.tipo].soft
                            : t.estado === "confirmado"
                              ? turnoBlockClass[t.tipo].solid
                              : "border-neutral-200 bg-neutral-100 text-neutral-500",
                        )}
                      >
                        <Icono
                          aria-hidden
                          className={cn("h-3 w-3 shrink-0", activo && turnoBlockClass[t.tipo].icono)}
                        />
                        <span className="truncate">
                          <span className="tabular-nums">{t.hora}</span> {t.cliente}
                        </span>
                      </button>
                      );
                    })}
                    {delDia.length > MAX_POR_DIA && (
                      <button
                        type="button"
                        onClick={() => onAbrirDia(d)}
                        className="px-1 text-[11px] font-medium text-accent hover:underline"
                      >
                        +{delDia.length - MAX_POR_DIA} más
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Card>
  );
}
