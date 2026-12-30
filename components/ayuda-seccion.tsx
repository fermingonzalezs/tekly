"use client";

import { ConNombre } from "@/components/ui/con-nombre";
import { createContext, useContext } from "react";
import { HelpCircle } from "lucide-react";
import { SECCION_LABEL, type SeccionAyuda } from "@/lib/ayuda-secciones";
import { SITE_URL } from "@/lib/marketing/seo";
import { cn } from "@/lib/utils";

/** En producción la ayuda vive en tekly.tech (dominio canónico, con la landing
 * detrás del nav); en sistema.tekly.tech un `/` o `/#modulos` caería en el
 * login. En dev (mismo host) alcanza el path relativo. */
const AYUDA_BASE = process.env.NODE_ENV === "production" ? SITE_URL : "";

const AyudaContext = createContext<SeccionAyuda | undefined>(undefined);

/** Componente propio (no `AyudaContext.Provider` directo): `Section` se usa
 * desde server components, que no pueden renderizar un contexto importado. */
export function AyudaProvider({
  value,
  children,
}: {
  value?: SeccionAyuda;
  children: React.ReactNode;
}) {
  return <AyudaContext.Provider value={value}>{children}</AyudaContext.Provider>;
}

/** El `?` de ayuda contextual de la sección (`/ayuda/<seccion>`, pestaña
 * nueva). La sección sale del `Section` que lo contiene; sin ayuda, nada. */
export function AyudaSeccion({ className }: { className?: string }) {
  const ayuda = useContext(AyudaContext);
  if (!ayuda) return null;
  return (
    <ConNombre nombre="Ayuda" className={className}>
    <a
      href={`${AYUDA_BASE}/ayuda/${ayuda}`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Abrir ayuda de ${SECCION_LABEL[ayuda]}`}
      className={cn(
        "grid h-7 w-7 shrink-0 place-items-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:ring-offset-1",
      )}
    >
      <HelpCircle className="h-4 w-4" />
    </a>
    </ConNombre>
  );
}
