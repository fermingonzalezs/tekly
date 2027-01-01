"use client";

import { InputFecha } from "@/components/ui/input-fecha";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Section } from "@/components/section";
import { Tabs } from "@/components/ui/tabs";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { AyudaSeccion } from "@/components/ayuda-seccion";
import { Select } from "@/components/ui/field";
import { DATE_PRESETS_ANALITICAS, contextoPeriodo, type DatePreset } from "@/lib/date-presets";
import { filterPill } from "@/lib/ui-styles";
import {
  TABS_ANALITICAS,
  queryDeAnaliticas,
  type FiltrosAnaliticas,
  type TabAnaliticas,
} from "@/lib/analiticas-filtros";
import type { Rango } from "@/lib/date-presets";
import { cn } from "@/lib/utils";
import { VentasTab } from "./tabs/ventas-tab";
import { ReparacionesTab } from "./tabs/reparaciones-tab";
import { FinanzasTab } from "./tabs/finanzas-tab";
import { InventarioTab } from "./tabs/inventario-tab";
import { ClientesTab } from "./tabs/clientes-tab";
import { TurnosTab } from "./tabs/turnos-tab";
import type {
  ResumenClientes,
  ResumenFinanzas,
  ResumenInventario,
  ResumenReparaciones,
  ResumenTurnos,
  ResumenVentasAnaliticas,
} from "@/lib/analiticas-resumen";
import type { AntiguedadTickets } from "@/lib/analiticas";

/** Shell de Analíticas: tab + período viven en la URL (fuente de verdad);
 * cada pestaña recibe su resumen ya calculado en el server. La transición
 * baja el contenido a `opacity-60` mientras carga (mismo patrón que Ventas,
 * ver plan 007). */
export function AnaliticasClient({
  filtros,
  rango,
  rangoAnterior,
  ventas,
  reparaciones,
  finanzas,
  inventario,
  clientes,
  turnos,
  antiguedadTickets,
}: {
  filtros: FiltrosAnaliticas;
  rango: Rango;
  rangoAnterior: Rango | null;
  ventas: ResumenVentasAnaliticas | null;
  reparaciones: ResumenReparaciones | null;
  finanzas: ResumenFinanzas | null;
  inventario: ResumenInventario | null;
  clientes: ResumenClientes | null;
  turnos: ResumenTurnos | null;
  antiguedadTickets: AntiguedadTickets[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function navegar(next: FiltrosAnaliticas) {
    const qs = queryDeAnaliticas(next);
    startTransition(() => {
      router.replace(qs ? `/analiticas?${qs}` : "/analiticas", { scroll: false });
    });
  }

  // Clientes mira ventanas fijas (90 y 180 días): el período no lo cambia.
  const comparado = ["ventas", "reparaciones", "finanzas"].includes(filtros.tab);
  const conPeriodo = filtros.tab !== "clientes";
  const vs = filtros.preset === "mes" || filtros.preset === "mes_anterior" ? "vs mes anterior" : "vs período anterior";

  const selector = conPeriodo && (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <Select
        value={filtros.preset}
        onChange={(e) => {
          const preset = e.target.value as DatePreset;
          navegar({ ...filtros, preset, desde: "", hasta: "" });
        }}
        className={cn("w-full sm:w-44", filterPill)}
        aria-label="Período"
      >
        {DATE_PRESETS_ANALITICAS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </Select>
      {filtros.preset === "personalizado" && (
        <div className="flex items-center gap-2">
          <InputFecha
            value={filtros.desde}
            onChange={(v) => navegar({ ...filtros, desde: v })}
            className="w-full sm:w-36"
            inputClassName={filterPill}
            aria-label="Desde"
          />
          <span className="text-xs text-neutral-500">a</span>
          <InputFecha
            value={filtros.hasta}
            onChange={(v) => navegar({ ...filtros, hasta: v })}
            className="w-full sm:w-36"
            inputClassName={filterPill}
            aria-label="Hasta"
          />
        </div>
      )}
    </div>
  );

  return (
    <Section title="Analíticas" ayuda="analiticas">
      <div className="space-y-3">
        <BarraFiltros
          tabs={
            <Tabs
              value={filtros.tab}
              onChange={(tab) => navegar({ ...filtros, tab })}
              options={TABS_ANALITICAS.map((c) => ({ value: c.value, label: c.label }))}
            />
          }
          accion={selector || undefined}
        />

        <div data-ayuda-en-fila className="flex items-center justify-between gap-3">
          <p className="text-xs text-neutral-500">
            {!conPeriodo
              ? "Toda la historia de tus clientes, al día de hoy"
              : contextoPeriodo(filtros.preset, rango) +
                (comparado && rangoAnterior && filtros.preset !== "todos"
                  ? ` · vs ${contextoPeriodo(filtros.preset, rangoAnterior).toLowerCase()}`
                  : "")}
          </p>
          <AyudaSeccion />
        </div>

        <div
          key={`${filtros.tab}:${rango.desde}:${rango.hasta}`}
          className={cn("transition-opacity", isPending && "opacity-60")}
        >
          {filtros.tab === "ventas" && ventas && <VentasTab resumen={ventas} vs={vs} />}
          {filtros.tab === "reparaciones" && reparaciones && (
            <ReparacionesTab resumen={reparaciones} antiguedad={antiguedadTickets} vs={vs} />
          )}
          {filtros.tab === "finanzas" && finanzas && <FinanzasTab resumen={finanzas} vs={vs} />}
          {filtros.tab === "inventario" && inventario && <InventarioTab resumen={inventario} />}
          {filtros.tab === "clientes" && clientes && <ClientesTab resumen={clientes} />}
          {filtros.tab === "turnos" && turnos && <TurnosTab resumen={turnos} />}
        </div>
      </div>
    </Section>
  );
}
