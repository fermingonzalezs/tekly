import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { PuntosNovedad } from "@/components/novedades/puntos-novedad";
import { fmtDateSlash } from "@/lib/format";
import type { NovedadVista } from "@/lib/novedades";

/** Historial de novedades, la más nueva primero. */
export function ListaNovedades({ novedades }: { novedades: NovedadVista[] }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-lg font-semibold text-neutral-900">Novedades</h1>
        <p className="text-sm text-neutral-500">Los cambios que vamos sumando a Tekly.</p>
      </div>
      {novedades.length === 0 && (
        <Card className="p-8 text-center text-sm text-neutral-500">Todavía no hay novedades.</Card>
      )}
      {novedades.map((n) => (
        <Card key={n.numero} className="p-5">
          <ChartTitle align="left" divider sub={fmtDateSlash(n.fecha)}>
            {n.titulo}
          </ChartTitle>
          <PuntosNovedad puntos={n.puntos} />
        </Card>
      ))}
    </div>
  );
}
