"use client";

import { useRef, useState } from "react";
import { motion, useScroll, useSpring, useTransform, type MotionValue } from "framer-motion";

import { cn } from "@/lib/utils";
import { CapturaApp } from "./ui/captura-app";
import { SectionHeading, SECTION_WRAP } from "./ui/section-heading";
import { useReducedMotionSafe } from "./ui/use-reduced-motion";

/**
 * Recorrido con "sticky scroll": desde `lg` los textos pasan por la izquierda
 * y a la derecha las capturas se apilan: cada una sube desde abajo atada al
 * scroll y tapa a la anterior, que se achica y queda asomada atrás. Debajo de `lg` cada paso lleva su propia captura.
 */
const PASOS = [
  {
    pantalla: "ventas",
    titulo: "Cobrás y queda todo registrado",
    detalle:
      "Efectivo, transferencia, canje o varios medios en la misma venta. El stock baja, la caja sube y ves la ganancia de cada operación.",
    alt: "Pantalla de Ventas con operaciones, formas de pago y ganancia de cada venta",
  },
  {
    pantalla: "inventario",
    titulo: "Cada equipo, con su IMEI",
    detalle:
      "Sabés qué tenés, cuánto te costó y a cuánto lo vendés. Celulares, notebooks, repuestos y accesorios en un solo lugar.",
    alt: "Pantalla de Inventario con los celulares en stock, su IMEI, estado y precio",
  },
  {
    pantalla: "reparaciones",
    titulo: "Ninguna reparación se pierde",
    detalle:
      "Del ingreso a la entrega: quién lo tiene, qué falla trajo, cuánto se presupuestó y cuáles están listas para retirar.",
    alt: "Pantalla de Reparaciones con los tickets por estado, técnico y presupuesto",
  },
] as const;

const NOMBRE = { ventas: "Ventas", inventario: "Inventario", reparaciones: "Reparaciones" };

/** Una captura de la pila. `paso` va de 0 a PASOS.length - 1 con el scroll. */
function CapturaApilada({
  i,
  paso,
  activo,
}: {
  i: number;
  paso: MotionValue<number>;
  activo: number;
}) {
  const reduced = useReducedMotionSafe();
  // Entra entre un paso y el siguiente, con un respiro quieto en cada punta.
  const entrada = (v: number, n: number) =>
    n === 0 ? 1 : Math.min(1, Math.max(0, (v - (n - 1) - 0.15) / 0.7));
  // Cuántas capturas tiene encima (con decimales mientras la próxima sube).
  const tapada = (v: number) =>
    PASOS.reduce((acc, _, n) => (n > i ? acc + entrada(v, n) : acc), 0);
  const y = useTransform(paso, (v) => `calc(${(1 - entrada(v, i)) * 100}vh - ${tapada(v) * 26}px)`);
  const scale = useTransform(paso, (v) => 1 - tapada(v) * 0.05);
  const p = PASOS[i];

  return (
    <motion.div
      aria-hidden={activo !== i}
      style={reduced ? { y: 0, scale: 1, opacity: activo === i ? 1 : 0 } : { y, scale, opacity: 1 }}
      className="origin-top [grid-area:1/1]"
    >
      <CapturaApp pantalla={p.pantalla} alt={p.alt} />
    </motion.div>
  );
}

export function MarketingRecorrido() {
  const [activo, setActivo] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  // Mismo tramo en que la pila está fija (debajo del nav de 64px).
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 64px", "end end"] });
  const suave = useSpring(scrollYProgress, { stiffness: 220, damping: 36, mass: 0.5 });
  const paso = useTransform(suave, (v) => v * (PASOS.length - 1));

  return (
    <section id="recorrido" className={`${SECTION_WRAP} scroll-mt-20 pb-20 sm:pb-36`}>
      <SectionHeading
        eyebrow="El sistema por dentro"
        title="Así se ve trabajando"
        lead="Tres pantallas que tu equipo va a usar todos los días, con datos de ejemplo."
      />

      <div ref={ref} className="mt-12 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:gap-14">
        <ol className="flex flex-col gap-16 lg:gap-0">
          {PASOS.map((p, i) => (
            <motion.li
              key={p.pantalla}
              onViewportEnter={() => setActivo(i)}
              viewport={{ margin: "-50% 0px -50% 0px" }}
              className="flex flex-col justify-center lg:min-h-[calc(100vh-4rem)]"
            >
              <div
                className={cn(
                  "flex flex-col gap-3 transition-opacity duration-300",
                  activo !== i && "lg:opacity-40",
                )}
              >
                <span className="text-[13px] font-semibold uppercase tracking-[.1em] text-[var(--chart-1)]">
                  {NOMBRE[p.pantalla]}
                </span>
                <h3 className="font-display text-[clamp(1.75rem,2.6vw,2.5rem)] font-bold leading-[1.05] tracking-[-0.02em] text-neutral-900">
                  {p.titulo}
                </h3>
                <p className="text-[17px] leading-relaxed text-neutral-600">{p.detalle}</p>
              </div>
              <CapturaApp pantalla={p.pantalla} alt={p.alt} className="mt-6 lg:hidden" />
            </motion.li>
          ))}
        </ol>

        <div className="hidden lg:block">
          <div className="sticky top-16 flex h-[calc(100vh-4rem)] items-center">
            <div className="grid w-full">
              {PASOS.map((p, i) => (
                <CapturaApilada key={p.pantalla} i={i} paso={paso} activo={activo} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
