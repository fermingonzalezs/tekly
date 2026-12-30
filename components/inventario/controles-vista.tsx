"use client";

import { EyeOff, List, ListTree, PackageCheck } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { ConNombre } from "@/components/ui/con-nombre";
import { cn } from "@/lib/utils";

const ACTIVO = "!bg-accent-soft !text-accent";

/** Controles de vista de Inventario, al final de la fila de filtros: solo
 * íconos chicos (el nombre sale al pasar el mouse, `ConNombre`), para que en la fila se lean el
 * buscador y los filtros. */
export function ControlesVista({
  plana,
  agrupado,
  onAgrupado,
  vendidos,
  desactivadas,
}: {
  /** Nombre de la vista plana: «Unidades», o «Lista» en Repuestos. */
  plana: string;
  agrupado: boolean;
  onAgrupado: (v: boolean) => void;
  /** Sin `cantidad` y apagado, el botón no se dibuja. */
  vendidos?: { cantidad: number; ver: boolean; onVer: (v: boolean) => void };
  desactivadas?: { cantidad: number; ver: boolean; onVer: (v: boolean) => void };
}) {
  const textoVendidos = vendidos?.ver ? "Ocultar vendidos" : `Ver vendidos (${vendidos?.cantidad})`;
  const textoDesactivadas = desactivadas?.ver
    ? "Ver variantes activas"
    : `Ver variantes desactivadas (${desactivadas?.cantidad})`;
  return (
    <div className="flex shrink-0 items-center gap-1 md:ml-auto">
      {vendidos && vendidos.cantidad > 0 && (
        <ConNombre nombre={textoVendidos}>
          <IconButton
            icon={PackageCheck}
            aria-label={textoVendidos}
            aria-pressed={vendidos.ver}
            className={cn(vendidos.ver && ACTIVO)}
            onClick={() => vendidos.onVer(!vendidos.ver)}
          />
        </ConNombre>
      )}
      {desactivadas && (desactivadas.cantidad > 0 || desactivadas.ver) && (
        <ConNombre nombre={textoDesactivadas}>
          <IconButton
            icon={EyeOff}
            aria-label={textoDesactivadas}
            aria-pressed={desactivadas.ver}
            className={cn(desactivadas.ver && ACTIVO)}
            onClick={() => desactivadas.onVer(!desactivadas.ver)}
          />
        </ConNombre>
      )}
      <div
        role="group"
        aria-label="Vista"
        className="flex items-center rounded-full border border-neutral-900/10 bg-white p-0.5"
      >
        <ConNombre nombre={plana}>
          <IconButton
            icon={List}
            aria-label={plana}
            aria-pressed={!agrupado}
            className={cn(!agrupado && ACTIVO)}
            onClick={() => onAgrupado(false)}
          />
        </ConNombre>
        <ConNombre nombre="Agrupado">
          <IconButton
            icon={ListTree}
            aria-label="Agrupado"
            aria-pressed={agrupado}
            className={cn(agrupado && ACTIVO)}
            onClick={() => onAgrupado(true)}
          />
        </ConNombre>
      </div>
    </div>
  );
}
