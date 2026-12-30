"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { Pagination } from "@/components/ui/pagination";
import { PuntosNovedad } from "@/components/novedades/puntos-novedad";
import { fmtDateSlash } from "@/lib/format";
import type { NovedadVista } from "@/lib/novedades";

const POR_PAGINA = 10;

/** Historial de novedades, la más nueva primero, de a 10. */
export function ListaNovedades({ novedades }: { novedades: NovedadVista[] }) {
  const [page, setPage] = useState(1);
  const visibles = novedades.slice((page - 1) * POR_PAGINA, page * POR_PAGINA);

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-neutral-900">Novedades</h1>
        <p className="text-sm text-neutral-500">Los cambios que vamos sumando a Tekly.</p>
      </div>
      {novedades.length === 0 && (
        <Card className="p-8 text-center text-sm text-neutral-500">Todavía no hay novedades.</Card>
      )}
      {visibles.map((n) => (
        <Card key={n.numero} className="p-5">
          <ChartTitle align="left" divider sub={fmtDateSlash(n.fecha)}>
            {n.titulo}
          </ChartTitle>
          <PuntosNovedad puntos={n.puntos} />
        </Card>
      ))}
      <Pagination
        page={page}
        total={novedades.length}
        pageSize={POR_PAGINA}
        onPageChange={(p) => {
          setPage(p);
          window.scrollTo({ top: 0 });
        }}
      />
    </div>
  );
}
