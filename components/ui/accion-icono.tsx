import type { LucideIcon } from "lucide-react";
import { Button, ButtonLink, IconButton } from "@/components/ui/button";
import { ConNombre } from "@/components/ui/con-nombre";
import { cn } from "@/lib/utils";

/** Fila de acciones de una sección (`BarraFiltros.accion`): apiladas en el
 * celular, íconos en línea en escritorio. */
export function AccionesSeccion({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex w-full flex-col gap-2 md:w-auto md:flex-row md:items-center", className)}>
      {children}
    </div>
  );
}

/** Acción de una sección (alta, recuento, importar…). En escritorio es un
 * ícono redondo con su nombre al pasar el mouse; en el celular, donde no hay
 * hover, un botón con texto. `principal` = la única en `accent`. */
export function AccionIcono({
  icon: Icon,
  nombre,
  principal = false,
  onClick,
  href,
}: {
  icon: LucideIcon;
  nombre: string;
  principal?: boolean;
} & ({ onClick: () => void; href?: undefined } | { href: string; onClick?: undefined })) {
  const variant = principal ? "tonal" : "outline";
  return (
    <>
      {href !== undefined ? (
        <ButtonLink href={href} icon={Icon} variant={variant} className="w-full md:hidden">
          {nombre}
        </ButtonLink>
      ) : (
        <Button icon={Icon} variant={variant} className="w-full md:hidden" onClick={onClick}>
          {nombre}
        </Button>
      )}
      <ConNombre nombre={nombre} className="hidden md:inline-flex">
        {href !== undefined ? (
          <ButtonLink
            href={href}
            variant={principal ? "primary" : "outline"}
            aria-label={nombre}
            className="!w-9 !px-0"
          >
            <Icon className="h-4 w-4" />
          </ButtonLink>
        ) : (
          <IconButton
            icon={Icon}
            variant={principal ? "primary" : "outline"}
            size="lg"
            aria-label={nombre}
            onClick={onClick}
          />
        )}
      </ConNombre>
    </>
  );
}
