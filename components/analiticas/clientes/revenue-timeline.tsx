"use client";

import { useState } from "react";
import { Tabs } from "@/components/ui/tabs";
import { fmtPorc } from "@/lib/format";
import { CHART_ACCENT, CHART_SUAVE } from "@/lib/chart";
import type { IngresoMes } from "@/lib/clientes-inteligencia";
import { BarrasMes } from "../barras-mes";
import { GraficoAnalitica } from "../grafico-analitica";

type Vista = "total" | "compras" | "reparaciones";

/** Ingresos por mes separando clientes NUEVOS (primera operación ese mes) de
 *  EXISTENTES: dice si el mes se apoyó en gente nueva o en la que vuelve.
 *  Compras = `ventas.totalUsd`, reparaciones = `tickets.presupuestoUsd`. */
export function RevenueTimeline({ ingresos }: { ingresos: IngresoMes[] }) {
  const [vista, setVista] = useState<Vista>("total");
  const nuevos = ingresos.reduce((a, m) => a + m.totalNuevos, 0);
  const total = ingresos.reduce((a, m) => a + m.total, 0);
  return (
    <GraficoAnalitica
      id="ingresosClientes"
      titulo="Clientes nuevos y de antes"
      sub="Ingresos por mes. Abajo, la parte que pusieron los nuevos"
      dato={
        total > 0
          ? { valor: fmtPorc((nuevos / total) * 100), texto: "de los ingresos vino de gente que llegó ese mes" }
          : null
      }
    >
      <Tabs
        className="mb-3"
        value={vista}
        onChange={setVista}
        options={[
          { value: "total" as Vista, label: "Total" },
          { value: "compras" as Vista, label: "Compras" },
          { value: "reparaciones" as Vista, label: "Reparaciones" },
        ]}
      />
      <BarrasMes
        series={[
          { label: "Nuevos", color: CHART_ACCENT },
          { label: "De antes", color: CHART_SUAVE },
        ]}
        pieLabel="De nuevos"
        filas={ingresos.map((m) => {
          const [nuevos, existentes] =
            vista === "compras"
              ? [m.comprasNuevos, m.comprasExistentes]
              : vista === "reparaciones"
                ? [m.reparacionesNuevos, m.reparacionesExistentes]
                : [m.totalNuevos, m.totalExistentes];
          const total = nuevos + existentes;
          return {
            key: m.key,
            label: m.label,
            valores: [nuevos, existentes],
            pie: { texto: total > 0 ? fmtPorc((nuevos / total) * 100) : "—" },
          };
        })}
      />
    </GraficoAnalitica>
  );
}
