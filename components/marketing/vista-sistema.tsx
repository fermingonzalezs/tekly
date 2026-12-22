"use client";

import { useRef } from "react";
import { motion, useScroll, useTransform } from "framer-motion";

import { CapturaApp } from "./ui/captura-app";
import { SECTION_WRAP } from "./ui/section-heading";
import { useReducedMotionSafe } from "./ui/use-reduced-motion";

/**
 * "Container scroll": la captura del Dashboard entra inclinada hacia atrás y
 * se endereza a medida que se baja. El progreso se mide sobre el contenedor
 * (que no se transforma), no sobre la captura.
 */
export function MarketingVistaSistema() {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotionSafe();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "center center"],
  });
  const rotateX = useTransform(scrollYProgress, [0.1, 1], [28, 0]);
  const scale = useTransform(scrollYProgress, [0.1, 1], [0.88, 1]);

  return (
    <section className={`${SECTION_WRAP} pb-16 sm:pb-28`}>
      <div ref={ref} className="mx-auto max-w-[1120px] [perspective:1200px]">
        <motion.div style={reduced ? { rotateX: 0, scale: 1 } : { rotateX, scale }}>
          <CapturaApp
            pantalla="dashboard"
            alt="Dashboard de Tekly con las ventas del mes, la agenda del local y el objetivo de facturación"
          />
        </motion.div>
      </div>
    </section>
  );
}
