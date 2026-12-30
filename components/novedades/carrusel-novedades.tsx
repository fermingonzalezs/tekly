"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PuntosNovedad } from "@/components/novedades/puntos-novedad";
import { IconButton } from "@/components/ui/button";
import { fmtDateSlash } from "@/lib/format";
import type { NovedadVista } from "@/lib/novedades";
import { cn } from "@/lib/utils";

const capa = (visible: boolean) =>
  cn("col-start-1 row-start-1", visible ? "animate-fade-in" : "invisible");

/** Varias novedades pendientes, de a una: flechas (también las del teclado),
 * puntitos y deslizar en el celular. Todas ocupan la misma celda de la grilla,
 * así el alto lo da la más larga y el cartel no salta al pasar. */
export function CarruselNovedades({ novedades }: { novedades: NovedadVista[] }) {
  const [actual, setActual] = useState(0);
  const toque = useRef<{ x: number; y: number } | null>(null);
  const total = novedades.length;
  const mover = (paso: number) => setActual((i) => (i + paso + total) % total);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      const paso = e.key === "ArrowRight" ? 1 : -1;
      setActual((i) => (i + paso + total) % total);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [total]);

  return (
    <div
      onTouchStart={(e) => {
        toque.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      }}
      onTouchEnd={(e) => {
        if (!toque.current) return;
        const dx = e.changedTouches[0].clientX - toque.current.x;
        const dy = e.changedTouches[0].clientY - toque.current.y;
        toque.current = null;
        // Solo si el gesto es horizontal: el vertical es para scrollear.
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) mover(dx < 0 ? 1 : -1);
      }}
    >
      {/* Arriba y no al pie: en el celular el pie queda fuera de la pantalla. */}
      <div className="mb-4 flex items-center gap-3 border-b border-neutral-200 pb-3">
        <IconButton icon={ChevronLeft} size="lg" variant="outline" aria-label="Novedad anterior" onClick={() => mover(-1)} />
        <div className="min-w-0 flex-1 text-center">
          <div aria-live="polite" className="grid grid-cols-[minmax(0,1fr)] items-center">
            {novedades.map((n, i) => (
              <div key={n.numero} aria-hidden={i !== actual} className={capa(i === actual)}>
                <p className="text-sm font-semibold leading-snug text-neutral-900">{n.titulo}</p>
                <p className="mt-0.5 text-xs text-neutral-500">{fmtDateSlash(n.fecha)}</p>
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-center">
            {novedades.map((n, i) => (
              <button
                key={n.numero}
                type="button"
                aria-label={`Novedad ${i + 1} de ${total}: ${n.titulo}`}
                aria-current={i === actual}
                onClick={() => setActual(i)}
                className="group grid h-6 min-w-6 place-items-center px-1"
              >
                <span
                  className={cn(
                    "h-2 rounded-full transition-all duration-150",
                    i === actual ? "w-6 bg-accent" : "w-2 bg-neutral-300 group-hover:bg-neutral-400",
                  )}
                />
              </button>
            ))}
          </div>
        </div>
        <IconButton icon={ChevronRight} size="lg" variant="outline" aria-label="Novedad siguiente" onClick={() => mover(1)} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)]">
        {novedades.map((n, i) => (
          <section key={n.numero} aria-hidden={i !== actual} className={capa(i === actual)}>
            <PuntosNovedad puntos={n.puntos} />
          </section>
        ))}
      </div>
    </div>
  );
}
