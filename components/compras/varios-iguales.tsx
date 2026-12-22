"use client";

import { Layers, Smartphone, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { OpcionTarjeta } from "@/components/ui/opcion-tarjeta";
import { fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { RevisionSeries } from "@/lib/series-lote";

/** «Uno / Varios iguales»: la misma elección en todos los formularios de
 * Nueva compra que cargan productos con número de serie. */
export function SelectorLote({
  varios,
  onCambiar,
  icon = Smartphone,
  uno = { titulo: "Uno", detalle: "Un equipo con su número" },
}: {
  varios: boolean;
  onCambiar: (v: boolean) => void;
  icon?: LucideIcon;
  uno?: { titulo: string; detalle: string };
}) {
  return (
    <div role="group" aria-label="Cuántos vas a cargar" className="grid gap-2.5 sm:grid-cols-2">
      <OpcionTarjeta
        icon={icon}
        titulo={uno.titulo}
        detalle={uno.detalle}
        activa={!varios}
        onClick={() => onCambiar(false)}
      />
      <OpcionTarjeta
        icon={Layers}
        titulo="Varios iguales"
        detalle="Los datos una vez y la lista de series"
        activa={varios}
        onClick={() => onCambiar(true)}
      />
    </div>
  );
}

/** Casilla de las series, una por renglón (escritas, pegadas o con lector de
 * código de barras), con el contador y los avisos de repetidas. */
export function CampoSeries({
  etiqueta,
  texto,
  onTexto,
  revision,
  costoUsd,
}: {
  /** «IMEI» o «N.º de serie». */
  etiqueta: string;
  texto: string;
  onTexto: (t: string) => void;
  revision: RevisionSeries;
  costoUsd: number;
}) {
  const n = revision.series.length;
  return (
    <div>
      <Field label={`${etiqueta} · uno por renglón`}>
        <Textarea
          aria-label={`${etiqueta}, uno por renglón`}
          rows={7}
          value={texto}
          onChange={(e) => onTexto(e.target.value)}
          placeholder="Escribilos, pegalos o usá un lector de código de barras"
          className="font-mono"
          spellCheck={false}
          autoComplete="off"
        />
      </Field>
      <p aria-live="polite" className={cn("mt-1.5 text-[13px]", n ? "font-medium text-neutral-800" : "text-neutral-500")}>
        {n === 0
          ? "Todavía no hay ninguno"
          : `${n} ${n === 1 ? "equipo" : "equipos"}${costoUsd > 0 ? ` · ${fmtUsd(n * costoUsd)}` : ""}`}
      </p>
      {revision.problemas.length > 0 && (
        <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-start text-[13px] text-red-700">
          <ul className="max-h-28 space-y-0.5 overflow-y-auto">
            {revision.problemas.map((p, i) => (
              <li key={i}>
                <span className="font-mono">{p.serie}</span> {p.motivo}
              </li>
            ))}
          </ul>
          <Button variant="link" size="sm" onClick={() => onTexto(revision.series.join("\n"))}>
            Quitar {revision.problemas.length === 1 ? "ese" : `esos ${revision.problemas.length}`} de la lista
          </Button>
        </div>
      )}
    </div>
  );
}
