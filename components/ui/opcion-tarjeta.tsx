import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Opción grande de un formulario (ícono + título + qué pasa si la elegís).
 * Va de a dos o tres dentro de un `role="group"` con `aria-label`; reemplaza a
 * un checkbox cuando la decisión cambia lo que hace el formulario. */
export function OpcionTarjeta({
  icon: Icono,
  titulo,
  detalle,
  activa,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  titulo: string;
  detalle: string;
  activa: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex min-h-[58px] w-full items-center gap-2.5 rounded-[14px] border px-3.5 py-2 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50",
        activa
          ? "border-accent bg-accent-soft ring-1 ring-inset ring-accent"
          : "border-neutral-300 bg-white/70 hover:border-neutral-400",
      )}
    >
      <Icono aria-hidden className={cn("h-5 w-5 shrink-0", activa ? "text-accent" : "text-neutral-500")} />
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-neutral-900">{titulo}</span>
        <span className="block text-xs leading-snug text-neutral-600">{detalle}</span>
      </span>
    </button>
  );
}
