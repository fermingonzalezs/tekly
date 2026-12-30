"use client";

import { useState } from "react";
import { marcarNovedadesLeidasAction } from "@/app/(app)/actions";
import { CarruselNovedades } from "@/components/novedades/carrusel-novedades";
import { PuntosNovedad } from "@/components/novedades/puntos-novedad";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { NovedadVista } from "@/lib/novedades";

/** «Qué hay de nuevo»: se abre al entrar, una vez por usuario, con todas las
 * novedades importantes que no leyó (si son varias, en carrusel). Cerrarlo de
 * cualquier forma las marca todas. */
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
      {novedades.length > 1 ? (
        <CarruselNovedades novedades={novedades} />
      ) : (
        <PuntosNovedad puntos={novedades[0].puntos} />
      )}
    </Dialog>
  );
}
