"use client";

import { ConNombre } from "@/components/ui/con-nombre";
import { useState } from "react";
import { Bug, Search, ShoppingCart } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { CommandPalette } from "@/components/command-palette/command-palette";
import { ReportarBugFab } from "@/components/reportar-bug-fab";
import {
  PanelCarrito,
  useCarritoVenta,
} from "@/components/ventas/carrito-venta";
import type { Rol } from "@/lib/auth/types";
import { cn } from "@/lib/utils";

/** Margen del dock con el costado derecho (px). */
const MARGEN = 4;

/** En reposo el dock queda corrido a la derecha, con el 65 % de la píldora
 * fuera de la pantalla: lo que asoma entra en el margen de la página (24 px)
 * y no tapa el borde de las tablas (el menú ⋯). */
const APARTADO = `translateX(calc(65% + ${MARGEN}px))`;

/** Botones flotantes de la app, en una sola píldora vertical abajo a la
 * derecha: "Reportar un problema" (chico, arriba), el carrito y "Buscar o
 * crear" (el principal, redondo en `accent`, abajo). Los diálogos que abren
 * van como hermanos del wrapper fixed -- anidados quedarían atrapados en su
 * stacking context y pintarían debajo de otros fixed z-50. El reporte se
 * oculta en mobile: ahí compite con los demás controles fixed (nav, toasts).
 *
 * **Medio escondido mientras no se usa**: siempre corrido a la derecha
 * (`APARTADO`), y entero al pasar el mouse por lo que queda a la vista, al
 * enfocarlo con Tab o con el carrito abierto. Ctrl K abre el buscador
 * siempre. */
export function FabDock({ roles }: { roles: Rol[] }) {
  const [paletaAbierta, setPaletaAbierta] = useState(false);
  const [bugAbierto, setBugAbierto] = useState(false);
  const [carritoAbierto, setCarritoAbierto] = useState(false);
  const { carrito } = useCarritoVenta();
  const [encima, setEncima] = useState(false);

  // El carrito abierto o el mouse/foco encima lo muestran entero.
  const apartado = !carritoAbierto && !encima;

  return (
    <>
      {/* Zona de hover = el dock + el margen hasta el borde: al traerlo desde
          lo que queda a la vista, el mouse sigue adentro y no parpadea. */}
      <div
        onMouseEnter={() => setEncima(true)}
        onMouseLeave={() => setEncima(false)}
        onFocus={() => setEncima(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null))
            setEncima(false);
        }}
        style={{ paddingRight: MARGEN }}
        className="fixed bottom-6 right-0 z-40"
      >
        <div
          style={
            apartado
              ? { transform: APARTADO }
              : undefined
          }
          className={cn(
            "flex flex-col items-center gap-1 rounded-full border border-neutral-200 bg-white p-1.5 shadow-lg transition-[transform,opacity] duration-200 ease-out",
            apartado && "opacity-70",
          )}
        >
          <ConNombre nombre="Reportar un problema" className="hidden md:inline-flex">
            <IconButton
              aria-label="Reportar un problema"
              icon={Bug}
              variant="ghost"
              size="lg"
              onClick={() => setBugAbierto(true)}
            />
          </ConNombre>
          {/* Carrito «Vender desde el stock» (se llena con 🛒 en Inventario). */}
          <span className="relative">
            <ConNombre nombre="Venta en armado">
              <IconButton
                aria-label={`Venta en armado${carrito.length ? ` (${carrito.length})` : ""}`}
                icon={ShoppingCart}
                variant="ghost"
                size="lg"
                aria-expanded={carritoAbierto}
                // El panel se cierra con un mousedown afuera: sin frenarlo acá,
                // tocar el botón con el panel abierto lo cerraba y reabría.
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => setCarritoAbierto((v) => !v)}
              />
            </ConNombre>
            {carrito.length > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -left-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold tabular-nums text-white"
              >
                {carrito.length}
              </span>
            )}
          </span>
          <ConNombre nombre="Buscar o crear (Ctrl K)">
            <IconButton
              aria-label="Buscar o crear"
              icon={Search}
              variant="primary"
              size="xl"
              onClick={() => setPaletaAbierta(true)}
            />
          </ConNombre>
        </div>
      </div>

      <PanelCarrito
        open={carritoAbierto}
        onClose={() => setCarritoAbierto(false)}
      />
      <ReportarBugFab open={bugAbierto} onOpenChange={setBugAbierto} />
      <CommandPalette
        roles={roles}
        open={paletaAbierta}
        onOpenChange={setPaletaAbierta}
      />
    </>
  );
}
