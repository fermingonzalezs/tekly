"use client";

import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Nivel de una fila de la vista Agrupada: define el fondo, la sangría y el
 * tamaño del texto (el encabezado es único, el nivel se lee por la primera
 * celda). */
export type NivelFila = "grupo" | "item" | "variante" | "unidad";

/** Una fila ya armada de la vista Agrupada (ver `TablaAgrupada`). La lógica de
 * qué mostrar en cada columna vive en los helpers `chips…`/`resumen…` de
 * `lib/inventario-agrupado.ts`; acá solo se dibuja. */
export type FilaAgrupada = {
  key: string;
  nivel: NivelFila;
  /** Si viene, la fila tiene chevron y se pliega/despliega. */
  abierta?: boolean;
  onToggle?: () => void;
  /** Nombre del elemento para el `aria-label` del chevron. */
  etiqueta?: string;
  /** Click en la fila (abrir el detalle). Si no hay `onClick`, la fila
   * entera pliega/despliega con `onToggle`. */
  onClick?: () => void;
  /** Fila atenuada: variante desactivada. */
  atenuada?: boolean;
  /** Sin sangría de 2º nivel (Otros en una pestaña de una sola categoría: no
   * hay nivel de grupo). */
  sinSangria?: boolean;
  /** Unidad que cuelga de una variante (4º nivel, solo Otros). */
  sangriaExtra?: boolean;
  /** Primera celda: lo que va después del chevron. */
  contenido: ReactNode;
  stock: ReactNode;
  precio: ReactNode;
  costo?: ReactNode;
  margen?: ReactNode;
  dias: ReactNode;
  acciones?: ReactNode;
};

/** Fondo heredado del `tr` (que define el nivel: blanco / `#fcfcfe`) -- las
 * celdas tienen que pintarlo para tapar la cebra global de las filas pares.
 * El `!` del fondo del `tr` es necesario: la regla global
 * `tbody tr:nth-child(even)` (dos tipos + pseudo-clase) le gana en
 * especificidad a un `bg-*` común, y las rayitas se verían a través. */
const CELDA = "bg-inherit px-2 py-2";

const FILA: Record<NivelFila, string> = {
  grupo: "border-t border-neutral-200 !bg-white first:border-t-0 hover:!bg-neutral-50",
  item: "border-t border-neutral-100 !bg-[#fcfcfe] hover:!bg-[#f0eff9]",
  variante: "border-t border-neutral-100 !bg-white hover:!bg-neutral-50",
  unidad: "border-t border-neutral-100 !bg-white hover:!bg-neutral-50",
};

const COLUMNA_ARBOL = "flex min-w-0 items-center justify-start gap-x-2";

/** Número de stock grande de la vista Agrupada (rojo sin stock, ámbar bajo el
 * mínimo). `tono` lo decide quien arma la fila. */
export function NumeroStock({
  n,
  tono,
  title,
}: {
  n: number;
  tono?: "red" | "amber";
  title?: string;
}) {
  return (
    <span
      className={cn(
        "text-[15px] font-medium tabular-nums",
        tono === "red" ? "text-red-600" : tono === "amber" ? "text-amber-700" : undefined,
      )}
      title={title}
    >
      {n}
    </span>
  );
}

/** Valor con su etiqueta chiquita arriba (reemplaza al título de columna).
 * Sin valor, la celda queda en blanco. */
function ConEtiqueta({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  if (children == null || children === "" || children === false) return null;
  return (
    <span className="inline-flex flex-col items-center leading-tight">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{etiqueta}</span>
      {children}
    </span>
  );
}

/** Días en stock como «15D», con color por antigüedad: hasta 30 días verde,
 * hasta 60 ámbar, más rojo (urgencia, no color de serie). */
function Tiempo({ dias }: { dias: number }) {
  return (
    <span
      className={cn(
        "font-medium",
        dias <= 30 ? "text-emerald-700" : dias <= 60 ? "text-amber-700" : "text-red-600",
      )}
      title={`${dias} ${dias === 1 ? "día" : "días"} en stock`}
    >
      {dias}D
    </span>
  );
}

/** Vista Agrupada genérica de Inventario: **una sola tabla** con un solo
 * encabezado para grupo › elemento › unidad. Usada por variantes (plan 031
 * fase 1), Otros y Repuestos (fase 2). */
export function TablaAgrupada({
  filas,
  puedeVerCosto,
  primeraColumna = "Grupo / variante / unidad",
}: {
  filas: FilaAgrupada[];
  puedeVerCosto: boolean;
  primeraColumna?: string;
}) {
  // Repuestos no tiene precio de venta: la columna queda, sin título.
  const conPrecio = filas.some((f) => f.precio != null && f.precio !== "" && f.precio !== false);
  const th = "px-4 py-3";

  return (
    <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
      <table className="w-full min-w-[960px] table-fixed text-sm">
        {/* Anchos fijos y siempre las mismas columnas: la tabla no se mueve al
            cambiar de categoría ni al abrir una fila. La primera toma el resto. */}
        <colgroup>
          <col />
          <col className="w-[128px]" />
          <col className="w-[168px]" />
          {puedeVerCosto && <col className="w-[88px]" />}
          {puedeVerCosto && <col className="w-[76px]" />}
          <col className="w-[72px]" />
          <col className="w-[176px]" />
        </colgroup>
        <thead>
          <tr className="text-xs">
            <th className={th} style={{ textAlign: "left" }}>
              {primeraColumna}
            </th>
            <th className={cn(th, "whitespace-nowrap")}>Stock</th>
            <th className={th}>{conPrecio ? "Precio" : <span className="sr-only">Sin precio de venta</span>}</th>
            {/* Costo / Margen / Tiempo van sin título de columna: cada valor
                lleva su etiqueta chiquita arriba (`ConEtiqueta`). */}
            <th className="px-4 py-3" colSpan={puedeVerCosto ? 3 : 1}>
              <span className="sr-only">
                {puedeVerCosto ? "Costo, margen y tiempo en stock" : "Tiempo en stock"}
              </span>
            </th>
            {/* Sin separador a la izquierda (`before:hidden` le gana al
                `th + th::before` global). */}
            <th className="whitespace-nowrap px-3 py-3 before:hidden">Acciones</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => {
            const clickeable = !!(fila.onClick || fila.onToggle);
            const chevron = fila.onToggle ? (
              <button
                type="button"
                aria-expanded={!!fila.abierta}
                aria-label={`${fila.abierta ? "Contraer" : "Expandir"} ${fila.etiqueta ?? ""}`.trim()}
                onClick={(e) => {
                  e.stopPropagation();
                  fila.onToggle?.();
                }}
                className="-m-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-neutral-500 transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {fila.abierta ? (
                  <ChevronDown className={cn(fila.nivel === "grupo" ? "h-4 w-4" : "h-3.5 w-3.5")} />
                ) : (
                  <ChevronRight className={cn(fila.nivel === "grupo" ? "h-4 w-4" : "h-3.5 w-3.5")} />
                )}
              </button>
            ) : fila.nivel === "item" && !fila.sinSangria ? (
              <span className="w-3.5 shrink-0" />
            ) : null;
            return (
              <tr
                key={fila.key}
                onClick={
                  fila.onClick ?? (fila.onToggle ? () => fila.onToggle?.() : undefined)
                }
                className={cn(
                  FILA[fila.nivel],
                  clickeable && "group cursor-pointer",
                  fila.atenuada && "text-neutral-500",
                )}
              >
                <td
                  className={cn(
                    CELDA,
                    fila.nivel === "grupo" && "py-3",
                    fila.sinSangria
                      ? "pl-4"
                      : fila.nivel === "grupo"
                        ? "pl-4"
                        : fila.nivel === "item"
                          ? "pl-7"
                          : fila.nivel === "variante"
                            ? "pl-11"
                            : fila.nivel === "unidad" && fila.sangriaExtra
                              ? "pl-[72px]"
                              : "pl-12",
                  )}
                >
                  <span className={COLUMNA_ARBOL}>
                    {chevron}
                    {/* Un solo renglón: lo que no entra se corta con «…» y se lee
                        entero al pasar el mouse. */}
                    <span
                      className="block min-w-0 flex-1 truncate text-start [&>*]:align-middle [&>*+*]:ml-2"
                      onMouseEnter={(e) => {
                        const el = e.currentTarget;
                        el.title =
                          el.scrollWidth > el.clientWidth ? el.innerText.replace(/\s+/g, " ") : "";
                      }}
                    >
                      {fila.contenido}
                    </span>
                  </span>
                </td>
                <td className={cn(CELDA, "whitespace-nowrap")}>{fila.stock}</td>
                <td className={cn(CELDA, "whitespace-nowrap tabular-nums")}>{fila.precio}</td>
                {puedeVerCosto && (
                  <td className={cn(CELDA, "whitespace-nowrap tabular-nums text-neutral-600")}>
                    <ConEtiqueta etiqueta="Costo">{fila.costo}</ConEtiqueta>
                  </td>
                )}
                {puedeVerCosto && (
                  <td className={cn(CELDA, "whitespace-nowrap tabular-nums")}>
                    <ConEtiqueta etiqueta="Margen">{fila.margen}</ConEtiqueta>
                  </td>
                )}
                <td className={cn(CELDA, "tabular-nums")}>
                  <ConEtiqueta etiqueta="Tiempo">
                    {typeof fila.dias === "number" ? <Tiempo dias={fila.dias} /> : fila.dias}
                  </ConEtiqueta>
                </td>
                <td
                  className={cn(CELDA, "whitespace-nowrap px-3 py-2")}
                  onClick={(e) => e.stopPropagation()}
                >
                  {fila.acciones}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
