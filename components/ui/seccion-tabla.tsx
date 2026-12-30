"use client";

import { ConNombre } from "@/components/ui/con-nombre";
import { BarChart3, LayoutGrid } from "lucide-react";
import { AyudaSeccion } from "@/components/ayuda-seccion";
import { useVisibilidadBloques } from "@/components/ui/use-visibilidad-bloques";
import { cn } from "@/lib/utils";
import type { BloqueVisible } from "@/lib/visibilidad-bloques";

const GRID_TARJETAS: Record<number, string> = {
  4: "grid-cols-2 gap-3 lg:grid-cols-4",
  5: "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5",
  8: "grid-cols-2 gap-3 sm:grid-cols-4 min-[1440px]:grid-cols-8 min-[1440px]:[&_p:first-child]:text-[10px] min-[1440px]:[&_p:first-child]:tracking-normal",
};

function BotonBloque({
  id,
  bloque,
  label,
  visible,
  onToggle,
}: {
  id: string;
  bloque: BloqueVisible;
  label: string;
  visible: boolean;
  onToggle: () => void;
}) {
  const Icon = bloque === "graficos" ? BarChart3 : LayoutGrid;
  return (
    <ConNombre nombre={`${visible ? "Ocultar" : "Ver"} ${label.toLowerCase()}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        aria-pressed={visible}
        aria-controls={visible ? `${id}-${bloque}` : undefined}
        className={cn(
          "flex h-7 items-center justify-center gap-1.5 rounded-full border border-neutral-900/10 px-2.5 text-xs font-semibold transition-colors md:w-7 md:px-0",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1",
          visible
            ? "bg-accent-soft text-accent"
            : "text-neutral-600 hover:border-neutral-900/20 hover:text-neutral-900",
        )}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {/* En el celular no hay hover: queda el texto. */}
        <span className="md:hidden">{label}</span>
      </button>
    </ConNombre>
  );
}

/**
 * Layout estándar de una sección con tabla (plan 009). Renderiza, siempre en
 * este orden: tabs de página → barra de visibilidad → Gráficos → Tarjetas →
 * Filtros → tabla. Cada bloque (Gráficos, Tarjetas) es independiente: se
 * ocultar por separado y la tabla sube al desmontarse.
 */
export function SeccionTabla({
  id,
  tabs,
  graficos,
  tarjetas,
  columnasTarjetas = 4,
  filtros,
  children,
}: {
  /** Clave para persistir la visibilidad (`tekly:ui:<id>`). */
  id: string;
  /** Tabs que cambian de entidad: van arriba de los gráficos. */
  tabs?: React.ReactNode;
  /** Exactamente 2 gráficos (cada uno ya envuelto en `GraficoCard`). */
  graficos?: React.ReactNode;
  /** 4 `StatCard` por defecto (8 en Reparaciones, 5 en Cajas). */
  tarjetas?: React.ReactNode;
  columnasTarjetas?: 4 | 5 | 8;
  /** Fila de filtros (normalmente un `<BarraFiltros>`). */
  filtros?: React.ReactNode;
  /** La tabla. */
  children: React.ReactNode;
}) {
  const { graficos: verGraficos, tarjetas: verTarjetas, toggle } =
    useVisibilidadBloques(id);
  const hayGraficos = Boolean(graficos);
  const hayTarjetas = Boolean(tarjetas);
  const hayBloques = hayGraficos || hayTarjetas;

  return (
    <div className="space-y-3">
      {tabs}

      {hayBloques && (
        <div data-ayuda-en-fila className="-mb-1 flex items-center justify-end gap-2">
          {hayGraficos && (
            <BotonBloque
              id={id}
              bloque="graficos"
              label="Gráficos"
              visible={verGraficos}
              onToggle={() => toggle("graficos")}
            />
          )}
          {hayTarjetas && (
            <BotonBloque
              id={id}
              bloque="tarjetas"
              label="Tarjetas"
              visible={verTarjetas}
              onToggle={() => toggle("tarjetas")}
            />
          )}
          <AyudaSeccion />
        </div>
      )}

      {hayGraficos && verGraficos && (
        <div id={`${id}-graficos`} className="grid grid-cols-[minmax(0,1fr)] gap-3 xl:grid-cols-2">
          {graficos}
        </div>
      )}

      {hayTarjetas && verTarjetas && (
        <div
          id={`${id}-tarjetas`}
          className={cn("grid", GRID_TARJETAS[columnasTarjetas] ?? GRID_TARJETAS[4])}
        >
          {tarjetas}
        </div>
      )}

      {filtros}

      {children}
    </div>
  );
}
