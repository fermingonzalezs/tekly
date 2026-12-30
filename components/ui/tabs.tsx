"use client";

import { ConNombre } from "@/components/ui/con-nombre";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Acción chica dentro de la píldora del tab activo (ej. el engranaje
 * «Editar categoría» de Inventario). Es un `<button>` **hermano** del tab,
 * posicionado encima a la derecha (nunca anidado: botón dentro de botón es
 * HTML inválido); no cambia de tab al tocarlo. */
export type TabAccionActiva = {
  /** `aria-label` + `title`. */
  label: string;
  icon: LucideIcon;
  onClick: () => void;
};

export function Tabs<T extends string>({
  value,
  onChange,
  options,
  accent,
  className,
  accionActiva,
  reservaAccion,
}: {
  value: T;
  onChange: (v: T) => void;
  /** `atenuado`: el tab sigue andando pero se ve apagado (ej. una pestaña
   * sin resultados para la búsqueda de Inventario). */
  options: { value: T; label: string; count?: number; atenuado?: boolean }[];
  /** Color del estado activo (hex). Default: el `accent` de Tailwind. */
  accent?: string;
  className?: string;
  /** Acción que aparece solo dentro del tab activo. */
  accionActiva?: TabAccionActiva | null;
  /** Tabs que pueden llevar la acción (cuando están activos). Los inactivos
   * no reservan lugar: sin acción no queda un hueco vacío en la píldora. */
  reservaAccion?: (v: T) => boolean;
}) {
  return (
    <div className={cn("inline-flex flex-wrap items-center gap-2", className)}>
      {options.map((o) => {
        const active = value === o.value;
        const reserva = !!reservaAccion?.(o.value);
        const accion = active && reserva ? accionActiva : null;
        const Icon = accion?.icon;
        return (
          <span key={o.value} className="relative inline-flex">
            <button
              type="button"
              onClick={() => onChange(o.value)}
              aria-pressed={active}
              className={cn(
                // Misma altura (36px), radio (pill), borde y foco que un
                // `Button` outline (plan 010) para que una fila de filtros se vea
                // pareja; no es un Button, es un toggle de navegación.
                "flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1",
                // Lugar de la acción (20px + 6px de separación), solo en el
                // tab que la muestra.
                accion && "pr-[34px]",
                active
                  ? accent
                    ? ""
                    : "border-accent text-accent"
                  : o.atenuado
                    ? "border-dashed border-neutral-900/15 text-neutral-500 hover:border-neutral-900/25 hover:text-neutral-900"
                    : "border-neutral-900/10 text-neutral-600 hover:border-neutral-900/20 hover:text-neutral-900",
              )}
              style={
                active && accent
                  ? { borderColor: accent, color: accent }
                  : undefined
              }
            >
              {o.label}
              {o.count !== undefined && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    active
                      ? "bg-accent/10 text-accent"
                      : "bg-neutral-100 text-neutral-600",
                  )}
                >
                  {o.count}
                </span>
              )}
            </button>
            {accion && Icon && (
              <ConNombre
                nombre={accion.label}
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
              >
              <button
                type="button"
                aria-label={accion.label}
                onClick={accion.onClick}
                className="animate-fade-in flex h-6 w-6 items-center justify-center rounded-full text-accent/70 transition-colors hover:bg-accent/10 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                style={accent ? { color: accent } : undefined}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </button>
              </ConNombre>
            )}
          </span>
        );
      })}
    </div>
  );
}
