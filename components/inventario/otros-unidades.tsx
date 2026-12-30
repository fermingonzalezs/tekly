"use client";

import { Card } from "@/components/ui/card";
import { chartColor } from "@/lib/chart";
import { indiceColorCategoria, nombreCategoria } from "@/lib/categorias";
import { fmtPorc, fmtUsd } from "@/lib/format";
import { filasUnidadesOtros, margenPct, type FilaUnidadOtro } from "@/lib/inventario-agrupado";
import { precioOtroLabel } from "@/lib/precios";
import { condicionLabel } from "@/lib/variantes";
import { cn } from "@/lib/utils";
import type { CategoriaInventario, OtroItem, OtroUnidadEstado } from "@/lib/types";
import { AccionesOtro } from "./acciones-otro";
import { ChipEstado } from "./detalle-equipo";

/** Inventario → Otros · «Unidades»: la misma tabla plana que Celulares y
 * Notebooks, una fila por unidad (los productos por cantidad van en una sola
 * fila con su stock). Click en la fila = ficha del producto. */
export function OtrosUnidades({
  otros,
  categorias,
  conCategoria,
  busqueda,
  estado,
  verVendidos,
  puedeVerCosto,
  onAbrir,
}: {
  otros: OtroItem[];
  categorias: CategoriaInventario[];
  /** Pestaña «Otros» (varias categorías): muestra la columna Categoría. */
  conCategoria: boolean;
  busqueda: string;
  estado?: OtroUnidadEstado;
  verVendidos: boolean;
  puedeVerCosto: boolean;
  onAbrir: (id: string) => void;
}) {
  const filas = filasUnidadesOtros(otros, { busqueda, estado, verVendidos });
  const conBateria = filas.some((f) => f.bateria !== undefined);
  const columnas = 8 + (conCategoria ? 1 : 0) + (conBateria ? 1 : 0) + (puedeVerCosto ? 2 : 0);
  const th = "whitespace-nowrap px-3 py-3";

  const categoria = (id: string) => (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ background: chartColor(indiceColorCategoria(categorias, id)) }}
      />
      {nombreCategoria(categorias, id)}
    </span>
  );
  const condicion = (f: FilaUnidadOtro) => (f.condicion ? condicionLabel(f.condicion) : "—");
  const margen = (f: FilaUnidadOtro) => {
    const m = margenPct(f.costoUsd, f.producto.precioUsd);
    return m === null ? "—" : fmtPorc(m, 0);
  };

  return (
    <>
      <div className="space-y-2 md:hidden">
        {filas.map((f) => (
          <Card
            key={f.key}
            onClick={() => onAbrir(f.producto.id)}
            className="cursor-pointer overflow-hidden p-0"
          >
            <div className="flex items-center gap-2 bg-table-header px-4 py-2 text-white">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{f.producto.nombre}</p>
              {!f.serial && <span className="shrink-0 text-xs tabular-nums">×{f.stock}</span>}
            </div>
            <div className="flex items-stretch gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-neutral-500">
                  {f.serial ? <span className="font-mono">{f.serial}</span> : "Por cantidad"}
                  {f.color ? ` · ${f.color}` : ""}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                  <span>{condicion(f)}</span>
                  {f.bateria !== undefined && <span>Batería {f.bateria}%</span>}
                  {puedeVerCosto && <span>Costo {fmtUsd(f.costoUsd)}</span>}
                  {conCategoria && categoria(f.producto.categoriaId)}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-l border-neutral-100 pl-3">
                <p className="text-base font-semibold tabular-nums">{precioOtroLabel(f.producto)}</p>
                <EstadoFila f={f} />
                <AccionesOtro producto={f.producto} unidad={f.unidad} />
              </div>
            </div>
          </Card>
        ))}
        {filas.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
            Sin unidades para esta búsqueda.
          </p>
        )}
      </div>

      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs">
              <th className={cn(th, "pl-5")} style={{ textAlign: "left" }}>
                Producto
              </th>
              {conCategoria && <th className={th}>Categoría</th>}
              <th className={th}>N.º de serie</th>
              <th className={th}>Color</th>
              {conBateria && <th className={th}>Batería</th>}
              <th className={th}>Condición</th>
              {puedeVerCosto && <th className={th}>Costo</th>}
              <th className={th}>Venta</th>
              {puedeVerCosto && <th className={th}>Margen</th>}
              <th className={th}>Estado</th>
              <th className={th}>Stock</th>
              <th className={th}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr
                key={f.key}
                onClick={() => onAbrir(f.producto.id)}
                className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
              >
                <td
                  className="max-w-[240px] truncate px-5 py-2 font-medium"
                  style={{ textAlign: "left" }}
                  title={[f.producto.nombre, f.producto.descripcion, f.notas].filter(Boolean).join(" · ")}
                >
                  {f.producto.nombre}
                </td>
                {conCategoria && <td className="whitespace-nowrap px-3 py-2">{categoria(f.producto.categoriaId)}</td>}
                <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-neutral-500">{f.serial || "—"}</td>
                <td className="max-w-[120px] truncate px-3 py-2 text-neutral-500" title={f.color}>{f.color || "—"}</td>
                {conBateria && (
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums">{f.bateria !== undefined ? `${f.bateria}%` : "—"}</td>
                )}
                <td className="whitespace-nowrap px-3 py-2 text-neutral-500">{condicion(f)}</td>
                {puedeVerCosto && (
                  <td className="whitespace-nowrap px-3 py-2 tabular-nums text-neutral-500">{fmtUsd(f.costoUsd)}</td>
                )}
                <td className="whitespace-nowrap px-3 py-2 font-semibold tabular-nums">
                  {precioOtroLabel(f.producto)}
                </td>
                {puedeVerCosto && <td className="whitespace-nowrap px-3 py-2 tabular-nums text-emerald-700">{margen(f)}</td>}
                <td className="whitespace-nowrap px-3 py-2">
                  <EstadoFila f={f} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 font-medium tabular-nums">{f.stock}</td>
                <td className="w-px whitespace-nowrap px-3 py-2">
                  <AccionesOtro producto={f.producto} unidad={f.unidad} />
                </td>
              </tr>
            ))}
            {filas.length === 0 && (
              <tr>
                <td colSpan={columnas} className="px-5 py-10 text-sm text-neutral-500">
                  Sin unidades para esta búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function EstadoFila({ f }: { f: FilaUnidadOtro }) {
  if (f.estado) return <ChipEstado estado={f.estado} />;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
      Sin stock
    </span>
  );
}
