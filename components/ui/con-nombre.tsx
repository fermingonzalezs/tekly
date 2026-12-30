"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

/** Distancia al borde de la pantalla desde la que el cartelito deja de ir
 * centrado y se alinea con el ícono (px). */
const MARGEN_BORDE = 110;

/** Nombre de un control de solo ícono, en un cartelito propio al pasar el
 * mouse o al enfocarlo con el teclado (en vez del `title` del navegador). El
 * control igual lleva su `aria-label`. Portal + `fixed`: las tablas recortan. */
export function ConNombre({
  nombre,
  siempre = false,
  className,
  children,
}: {
  nombre: string;
  /** Sigue abierto después del click (ej. copiar, que cambia a «¡Copiado!»). */
  siempre?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [ancla, setAncla] = useState<DOMRect | null>(null);

  const cerrar = () => {
    if (timer.current) clearTimeout(timer.current);
    setAncla(null);
  };
  const abrir = () => {
    if (timer.current) clearTimeout(timer.current);
    // Pequeña demora: cruzar la fila con el mouse no abre uno por ícono.
    timer.current = setTimeout(() => {
      if (ref.current) setAncla(ref.current.getBoundingClientRect());
    }, 100);
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  // Un scroll mueve el ícono: se cierra en vez de quedar flotando.
  useEffect(() => {
    if (!ancla) return;
    const fuera = () => setAncla(null);
    window.addEventListener("scroll", fuera, true);
    return () => window.removeEventListener("scroll", fuera, true);
  }, [ancla]);

  return (
    <span
      ref={ref}
      className={cn("inline-flex", className)}
      onPointerEnter={(e) => e.pointerType === "mouse" && abrir()}
      onPointerLeave={cerrar}
      onFocus={(e) => (e.target as HTMLElement).matches(":focus-visible") && abrir()}
      onBlur={cerrar}
      // En captura: un hijo con `stopPropagation` (fila de tabla, carrito) no
      // deja el cartel colgado después del click.
      onClickCapture={siempre ? undefined : cerrar}
    >
      {children}
      {ancla && createPortal(<Cartelito nombre={nombre} ancla={ancla} />, document.body)}
    </span>
  );
}

function Cartelito({ nombre, ancla }: { nombre: string; ancla: DOMRect }) {
  const centro = ancla.left + ancla.width / 2;
  const abajo = ancla.bottom + 44 <= window.innerHeight;
  const horizontal =
    centro > window.innerWidth - MARGEN_BORDE
      ? { right: Math.max(8, window.innerWidth - ancla.right) }
      : centro < MARGEN_BORDE
        ? { left: Math.max(8, ancla.left) }
        : { left: centro, transform: "translateX(-50%)" };
  return (
    <div
      role="tooltip"
      style={{
        position: "fixed",
        ...horizontal,
        ...(abajo ? { top: ancla.bottom + 6 } : { bottom: window.innerHeight - ancla.top + 6 }),
      }}
      className="pointer-events-none z-50 whitespace-nowrap rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg"
    >
      {nombre}
    </div>
  );
}
