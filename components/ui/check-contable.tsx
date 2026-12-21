"use client";

import { Circle, CircleCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** Fondo de una fila ya contabilizada: el suave del tema elegido (gana sobre
 * la cebra global, que vive en `@layer base`). */
export const FILA_CONTABILIZADA = "!bg-accent-soft hover:!bg-accent-soft/70";

/** Check «CONTAB» de las tablas de Ventas y Reparaciones: círculo vacío =
 * sin contabilizar, círculo con tilde en el color del tema = contabilizada.
 * Solo un admin lo cambia (`puedeEditar`); el resto lo ve. No abre la fila. */
export function CheckContable({
  marcado,
  onChange,
  puedeEditar,
  label,
}: {
  marcado: boolean;
  onChange: (v: boolean) => void;
  puedeEditar: boolean;
  /** Qué se marca, para el lector de pantalla (ej. «Venta V-1042»). */
  label: string;
}) {
  const Icono = marcado ? CircleCheck : Circle;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={marcado}
      aria-label={`${label}: ${marcado ? "contabilizada" : "sin contabilizar"}`}
      title={
        puedeEditar
          ? marcado
            ? "Contabilizada · click para desmarcar"
            : "Marcar como contabilizada"
          : marcado
            ? "Contabilizada"
            : "Sin contabilizar"
      }
      disabled={!puedeEditar}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!marcado);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={cn(
        "inline-flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        marcado ? "text-accent" : "text-neutral-400",
        puedeEditar ? "hover:bg-accent/10 hover:text-accent" : "cursor-default",
      )}
    >
      <Icono className="h-5 w-5" strokeWidth={2} />
    </button>
  );
}

/** Estado local optimista del check: lo marcado/desmarcado en esta pestaña
 * pisa lo que trajo el server hasta el próximo refresh; si la action falla
 * se vuelve atrás. */
export function contabilizadoEfectivo(
  overrides: Record<string, boolean>,
  id: string | number,
  delServer: boolean | undefined,
): boolean {
  const k = String(id);
  return k in overrides ? overrides[k] : !!delServer;
}
