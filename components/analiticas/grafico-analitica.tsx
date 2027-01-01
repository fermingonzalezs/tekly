"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { cn } from "@/lib/utils";
import {
  contarPocos,
  nivelMuestra,
  textoMuestra,
  type GraficoId,
  type Muestra,
  type Muestras,
} from "@/lib/analiticas-muestra";

/** La conclusión de un gráfico: «Jueves · es tu mejor día: U$ 521». */
export type Dato = { valor: React.ReactNode; texto: React.ReactNode; tono?: "mal" | "alerta" };

type Ctx = {
  muestras: Muestras;
  abiertos: ReadonlySet<GraficoId>;
  abrir: (id: GraficoId, si: boolean) => void;
};

const Contexto = createContext<Ctx>({ muestras: {}, abiertos: new Set(), abrir: () => {} });

/** Una pestaña de Analíticas: tarjetas arriba, notas, y los gráficos en dos
 * columnas. Guarda cuáles gráficos con pocos datos se abrieron igual; se
 * reinicia al cambiar de pestaña o de período (`key` en el uso). */
export function PestanaAnalitica({
  muestras,
  tarjetas,
  nota,
  children,
}: {
  muestras: Muestras;
  tarjetas: React.ReactNode;
  nota?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [abiertos, setAbiertos] = useState<ReadonlySet<GraficoId>>(new Set());
  const valor = useMemo<Ctx>(
    () => ({
      muestras,
      abiertos,
      abrir: (id, si) =>
        setAbiertos((prev) => {
          const next = new Set(prev);
          if (si) next.add(id);
          else next.delete(id);
          return next;
        }),
    }),
    [muestras, abiertos],
  );

  const pocos = contarPocos(muestras);
  const total = Object.keys(muestras).length;
  const todosAbiertos = pocos > 0 && abiertos.size >= pocos;

  return (
    <Contexto.Provider value={valor}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tarjetas}</div>
        {nota}
        {pocos >= 2 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-neutral-600">
            <p>
              {pocos} de {total} gráficos todavía tienen pocos datos.
            </p>
            <Button
              variant="link"
              size="sm"
              className="min-h-9 sm:min-h-0"
              onClick={() =>
                setAbiertos(
                  todosAbiertos
                    ? new Set()
                    : new Set(
                        Object.values(muestras)
                          .filter((m) => nivelMuestra(m) === "pocos")
                          .map((m) => m.id),
                      ),
                )
              }
            >
              {todosAbiertos ? "Ocultarlos" : "Ver todos igual"}
            </Button>
          </div>
        )}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-2">{children}</div>
      </div>
    </Contexto.Provider>
  );
}

/** Barras grises de fondo cuando no hay ni un dato. */
const FANTASMA = [35, 60, 45, 80, 55, 95, 70];

/** Tarjeta de **todo** gráfico de Analíticas. `dato` es la conclusión, escrita
 * arriba del dibujo. Con menos datos que el mínimo de
 * `lib/analiticas-muestra.ts` el gráfico queda borroso y encima va un cartel
 * con «Ver igual»; sin ninguno, solo avisa que está vacío. */
export function GraficoAnalitica({
  id,
  titulo,
  sub,
  dato,
  action,
  ancho = false,
  children,
  className,
}: {
  /** Regla de mínimo. Sin `id`, el contenido se muestra siempre (una lista). */
  id?: GraficoId;
  titulo: React.ReactNode;
  sub?: React.ReactNode;
  dato?: Dato | null;
  action?: React.ReactNode;
  /** Ocupa las dos columnas. */
  ancho?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const { muestras, abiertos, abrir } = useContext(Contexto);
  const muestra: Muestra | undefined = id ? muestras[id] : undefined;
  const nivel = muestra ? nivelMuestra(muestra) : "ok";
  const abierto = muestra !== undefined && abiertos.has(muestra.id);
  const tapado = nivel === "pocos" && !abierto;

  const contenido = (
    <>
      {dato && (
        <p className="mb-4 flex min-w-0 flex-wrap items-baseline gap-x-2 text-[13px] text-neutral-600">
          <span
            className={cn(
              "min-w-0 break-words font-grotesk text-xl font-semibold tabular-nums",
              dato.tono === "mal"
                ? "text-red-600"
                : dato.tono === "alerta"
                  ? "text-amber-700"
                  : "text-neutral-900",
            )}
          >
            {dato.valor}
          </span>
          <span>{dato.texto}</span>
        </p>
      )}
      {children}
    </>
  );

  return (
    <Card className={cn("flex h-full min-w-0 flex-col p-5", ancho && "xl:col-span-2", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <ChartTitle align="left" sub={sub}>
            {titulo}
          </ChartTitle>
        </div>
        {nivel === "pocos" && abierto && muestra ? (
          <Button
            variant="link"
            size="sm"
            className="-my-1 shrink-0"
            onClick={() => abrir(muestra.id, false)}
          >
            Ocultar
          </Button>
        ) : (
          !tapado && nivel !== "vacio" && action && <div className="shrink-0">{action}</div>
        )}
      </div>

      {nivel === "vacio" && muestra ? (
        <div className="relative flex min-h-52 flex-1 items-center justify-center">
          <div aria-hidden="true" className="absolute inset-0 flex items-end gap-3">
            {FANTASMA.map((h, i) => (
              <span key={i} className="flex-1 rounded-t bg-neutral-50" style={{ height: `${h}%` }} />
            ))}
          </div>
          <p className="relative rounded-lg bg-white px-3 py-1.5 text-center text-[13px] text-neutral-500">
            {textoMuestra(muestra)}
          </p>
        </div>
      ) : tapado && muestra ? (
        <div className="relative flex min-h-52 flex-1 flex-col">
          {/* `inert`: lo borroso no se toca, no se enfoca ni se lee.
              Los tipos de React 18 todavía no traen el atributo. */}
          <div
            {...({ inert: true } as object)}
            aria-hidden="true"
            className="pointer-events-none flex min-w-0 flex-1 select-none flex-col opacity-70 blur-[7px]"
          >
            {contenido}
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="max-w-[17rem] rounded-2xl border border-neutral-200 bg-white px-5 py-4 text-center shadow-sm">
              <p className="text-sm font-semibold text-neutral-900">Todavía hay pocos datos</p>
              <p className="mt-1 text-[13px] text-neutral-500">{textoMuestra(muestra)}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => abrir(muestra.id, true)}
              >
                Ver igual
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">{contenido}</div>
      )}
    </Card>
  );
}

/** Leyenda chica de un gráfico: el color va en el punto, nunca en el texto. */
export function Leyenda({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
