"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { enSeccion, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Segunda barra: las subsecciones de la categoría abierta, a un click. No es
 * fija a propósito: al bajar, el alto es para la tabla. */
export function SubNav({ items, pathname }: { items: NavItem[]; pathname: string }) {
  const activo = useRef<HTMLAnchorElement>(null);
  // En el celular no entran todas: que la actual quede a la vista.
  useEffect(() => {
    const a = activo.current;
    const barra = a?.parentElement;
    if (a && barra) barra.scrollLeft = a.offsetLeft - (barra.clientWidth - a.clientWidth) / 2;
  }, [pathname]);

  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Subsecciones"
      className="relative flex h-10 overflow-x-auto border-b border-neutral-200 bg-white px-2 [scrollbar-width:none] md:px-5 [&::-webkit-scrollbar]:hidden"
    >
      {items.map(({ href, label, icon: Icon }, i) => {
        const active = enSeccion(pathname, href);
        return (
          <Link
            key={href}
            ref={active ? activo : undefined}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40",
              // Márgenes automáticos: centra si entran, scrollea si no.
              i === 0 && "ml-auto",
              i === items.length - 1 && "mr-auto",
              active
                ? "border-accent text-accent"
                : "border-transparent text-neutral-600 hover:text-neutral-900",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
