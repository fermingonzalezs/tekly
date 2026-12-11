import { Gift, Laptop, Package, Smartphone, Tag, Wrench, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { VentaItem } from "@/lib/types";

export type CategoriaIcono = NonNullable<VentaItem["categoria"]>;

/** Ícono **de un solo color** por categoría (no emojis): el mismo en toda la
 * app — tablas de Ventas, Reparaciones, … Fuente única: no repetir el mapa. */
export const ICONO_CATEGORIA: Record<CategoriaIcono, LucideIcon> = {
  celular: Smartphone,
  notebook: Laptop,
  servicio: Wrench,
  otro: Package,
  libre: Tag,
};

/** Decorativo (`aria-hidden`): el texto al lado ya dice qué es. `regalo`
 * cambia el ícono por el del regalo. */
export function IconoCategoria({
  categoria,
  regalo,
  className,
}: {
  categoria?: CategoriaIcono;
  regalo?: boolean;
  className?: string;
}) {
  const Icono = regalo ? Gift : ICONO_CATEGORIA[categoria ?? "otro"] ?? Package;
  return <Icono aria-hidden className={cn("h-3.5 w-3.5 shrink-0 text-neutral-400", className)} />;
}
