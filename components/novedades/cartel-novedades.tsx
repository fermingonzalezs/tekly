"use client";

import { useState } from "react";
import { marcarNovedadesLeidasAction } from "@/app/(app)/actions";
import { PuntosNovedad } from "@/components/novedades/puntos-novedad";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { NovedadVista } from "@/lib/novedades";

/** «Qué hay de nuevo»: se abre al entrar, una vez por usuario, con todas las
 * novedades importantes que no leyó. Cerrarlo de cualquier forma las marca. */
export function CartelNovedades({ novedades }: { novedades: NovedadVista[] }) {
  const [cerrado, setCerrado] = useState(false);
  if (novedades.length === 0) return null;

  function cerrar() {
    if (cerrado) return;
    setCerrado(true);
    // Best-effort: si falla, vuelve a aparecer la próxima vez que entre.
    void marcarNovedadesLeidasAction(novedades[0].numero, true).catch(() => {});
  }

  return (
    <Dialog
      open={!cerrado}
      onClose={cerrar}
      size="xl"
      title="Qué hay de nuevo"
      description="Los últimos cambios en Tekly"
      footer={
        <>
          <ButtonLink href="/novedades" variant="outline" onClick={cerrar} fullOnMobile>
            Ver todo
          </ButtonLink>
          <Button variant="primary" onClick={cerrar} fullOnMobile>
            Entendido
          </Button>
        </>
      }
    >
      <div className="space-y-6">
        {novedades.map((n) => (
          <section key={n.numero}>
            {novedades.length > 1 && (
              <p className="mb-3 border-b border-neutral-200 pb-1.5 text-sm font-semibold text-neutral-900">
                {n.titulo}
              </p>
            )}
            <PuntosNovedad puntos={n.puntos} />
          </section>
        ))}
      </div>
    </Dialog>
  );
}
