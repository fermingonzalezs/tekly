"use client";

import { Fragment, useState } from "react";
import { ChevronDown, Trash2, type LucideIcon } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { agruparCarrito, type GrupoCarrito, type ItemCompraStock, type TipoItemCompra } from "@/lib/compras";
import { fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Productos de Nueva compra: los iguales van en una fila («× 10») que se abre
 * para ver —y sacar— cada serie. Tabla desde `sm`, lista en el celular. */
export function CarritoCompra({
  items,
  iconos,
  onQuitarGrupo,
  onQuitarSerie,
}: {
  items: ItemCompraStock[];
  iconos: Record<TipoItemCompra, LucideIcon>;
  /** Posiciones en el carrito de los ítems a sacar. */
  onQuitarGrupo: (indices: number[]) => void;
  onQuitarSerie: (idx: number, serie: string) => void;
}) {
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const alternar = (clave: string) =>
    setAbiertos((p) => {
      const n = new Set(p);
      if (!n.delete(clave)) n.add(clave);
      return n;
    });

  const nombre = (g: GrupoCarrito) => {
    const Icono = iconos[g.tipo];
    return (
      <span className="inline-flex min-w-0 items-center gap-2 font-medium">
        <Icono aria-hidden className="h-4 w-4 shrink-0 text-neutral-400" />
        <span>
          {g.detalle}
          {g.cantidad > 1 && <span className="ml-1.5 whitespace-nowrap font-semibold text-accent">× {g.cantidad}</span>}
        </span>
      </span>
    );
  };
  const serie = (g: GrupoCarrito) =>
    g.series.length > 1 ? (
      <button
        type="button"
        aria-expanded={abiertos.has(g.clave)}
        onClick={() => alternar(g.clave)}
        className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-accent outline-none hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {abiertos.has(g.clave) ? "Ocultar" : "Ver"} las {g.series.length}
        <ChevronDown aria-hidden className={cn("h-3.5 w-3.5 transition-transform", abiertos.has(g.clave) && "rotate-180")} />
      </button>
    ) : g.series.length === 1 ? (
      <span className="break-all font-mono text-xs">{g.series[0].serie}</span>
    ) : null;
  const series = (g: GrupoCarrito) => (
    <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
      {g.series.map((s, i) => (
        <li
          key={`${s.idx}-${s.serie}-${i}`}
          className="flex items-center justify-between gap-1 rounded-lg border border-neutral-200 bg-white pl-2.5"
        >
          <span className="min-w-0 break-all text-start font-mono text-xs text-neutral-800">{s.serie}</span>
          <IconButton
            aria-label={`Quitar ${s.serie}`}
            icon={Trash2}
            variant="danger-ghost"
            size="sm"
            onClick={() => onQuitarSerie(s.idx, s.serie)}
          />
        </li>
      ))}
    </ul>
  );
  const quitar = (g: GrupoCarrito) => (
    <IconButton
      aria-label={g.cantidad > 1 ? `Quitar ${g.detalle} (${g.cantidad})` : `Quitar ${g.detalle}`}
      icon={Trash2}
      variant="danger-ghost"
      size="sm"
      onClick={() => onQuitarGrupo(g.indices)}
    />
  );

  const grupos = agruparCarrito(items);
  const abierto = (g: GrupoCarrito) => g.series.length > 1 && abiertos.has(g.clave);
  return (
    <>
      <table className="hidden w-full text-[13px] sm:table">
        <thead>
          <tr className="text-xs">
            <th className="px-3 py-2">Producto</th>
            <th className="px-3 py-2">IMEI / serie</th>
            <th className="px-3 py-2">Cant.</th>
            <th className="px-3 py-2">Costo unit.</th>
            <th className="px-3 py-2">Subtotal</th>
            <th className="w-10 px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          {grupos.map((g) => (
            <Fragment key={g.clave}>
              <tr>
                <td className="px-3 py-2" style={{ textAlign: "start" }}>
                  {nombre(g)}
                </td>
                <td className="px-3 py-1">{serie(g) ?? "—"}</td>
                <td className="px-3 py-2 tabular-nums">{g.cantidad}</td>
                <td className="whitespace-nowrap px-3 py-2 tabular-nums">{fmtUsd(g.costoUsd)}</td>
                <td className="whitespace-nowrap px-3 py-2 font-semibold tabular-nums">{fmtUsd(g.subtotalUsd)}</td>
                <td className="px-2 py-1">{quitar(g)}</td>
              </tr>
              {abierto(g) && (
                <tr className="!bg-accent-soft">
                  <td colSpan={6} className="px-3 py-2.5">
                    {series(g)}
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-neutral-200 sm:hidden">
        {grupos.map((g) => (
          <li key={g.clave} className="p-3 text-start text-[13px]">
            <div className="flex items-start gap-2.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                {nombre(g)}
                {g.series.length > 0 && <div className={cn(g.series.length > 1 && "-ml-2")}>{serie(g)}</div>}
                <p className="flex justify-between gap-2 tabular-nums text-neutral-600">
                  {g.cantidad} × {fmtUsd(g.costoUsd)}
                  <span className="font-semibold text-neutral-900">{fmtUsd(g.subtotalUsd)}</span>
                </p>
              </div>
              {quitar(g)}
            </div>
            {abierto(g) && <div className="mt-2">{series(g)}</div>}
          </li>
        ))}
      </ul>
    </>
  );
}
