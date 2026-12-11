import { Store } from "lucide-react";
import { cn } from "@/lib/utils";

/** Etiqueta de la tienda / página (chip gris con ícono de tienda). `chica`:
 * versión de la columna Cliente de las tablas, debajo del nombre. La usan
 * Ventas y Reparaciones. */
export function TiendaTag({
  nombre,
  className,
  chica,
}: {
  nombre: string;
  className?: string;
  chica?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex max-w-[160px] items-center gap-1 rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700",
        chica && "max-w-full gap-0.5 px-1.5 text-[10px] leading-4",
        className,
      )}
      title={`Tienda: ${nombre}`}
    >
      <Store aria-hidden className={cn("h-3 w-3 shrink-0 text-accent", chica && "h-2.5 w-2.5")} />
      <span className="truncate">{nombre}</span>
    </span>
  );
}
