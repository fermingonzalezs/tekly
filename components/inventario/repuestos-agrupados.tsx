"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { fmtUsd } from "@/lib/format";
import {
  agruparRepuestosPorModelo,
  chipsRepuesto,
  resumenRepuestosGrupo,
  tonoStock,
} from "@/lib/inventario-agrupado";
import { ChipsDatos } from "./dato-chip";
import { NumeroStock, TablaAgrupada, type FilaAgrupada } from "./tabla-agrupada";
import type { Repuesto } from "@/lib/types";

/** Vista Agrupada de Inventario → Repuestos (plan 031 fase 2): grupo = modelo
 * de equipo compatible; cada fila es el repuesto, con su SKU y proveedor, el
 * stock contra el mínimo (sin precio de venta) y la acción «Ingreso». */
export function RepuestosAgrupados({
  repuestos,
  hayFiltro,
  puedeVerCosto,
  onAbrir,
  onIngreso,
}: {
  repuestos: Repuesto[];
  hayFiltro: boolean;
  puedeVerCosto: boolean;
  onAbrir: (id: string) => void;
  onIngreso: (repuesto: Repuesto) => void;
}) {
  const [gruposInvertidos, setGruposInvertidos] = useState<Set<string>>(new Set());

  function toggle(set: Set<string>, clave: string): Set<string> {
    const next = new Set(set);
    next.has(clave) ? next.delete(clave) : next.add(clave);
    return next;
  }

  if (repuestos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
        Sin repuestos para esta búsqueda.
      </p>
    );
  }

  const filas: FilaAgrupada[] = [];

  for (const grupo of agruparRepuestosPorModelo(repuestos)) {
    const abierto = hayFiltro !== gruposInvertidos.has(grupo.clave);
    const resumen = resumenRepuestosGrupo(grupo.repuestos);
    filas.push({
      key: `grupo:${grupo.clave}`,
      nivel: "grupo",
      abierta: abierto,
      etiqueta: grupo.modelo,
      onToggle: () => setGruposInvertidos((s) => toggle(s, grupo.clave)),
      contenido: (
        <>
          <span className="min-w-0 truncate text-[15px] font-medium text-neutral-900">
            {grupo.modelo}
          </span>
          <span className="whitespace-nowrap text-xs font-normal text-neutral-500">
            {resumen.repuestos} {resumen.repuestos === 1 ? "repuesto" : "repuestos"}
            {resumen.sinStock > 0 && (
              <>
                {" · "}
                <span className="text-red-600">{resumen.sinStock} sin stock</span>
              </>
            )}
          </span>
        </>
      ),
      stock: <NumeroStock n={resumen.stock} tono={tonoStock(resumen.stock)} />,
      precio: "",
      costo: "",
      margen: "",
      dias: "",
    });

    if (!abierto) continue;

    for (const r of grupo.repuestos) {
      filas.push({
        key: r.id,
        nivel: "item",
        onClick: () => onAbrir(r.id),
        contenido: (
          <>
            <span className="min-w-0 truncate font-semibold text-neutral-900">{r.nombre}</span>
            <ChipsDatos datos={chipsRepuesto(r)} />
          </>
        ),
        stock: (
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5">
            <NumeroStock
              n={r.stock}
              tono={tonoStock(r.stock, r.stockMin)}
              title={r.stock <= 0 ? "Sin stock" : `Stock mínimo: ${r.stockMin}`}
            />
            {r.stockMin > 0 && (
              <span className="text-[11px] text-neutral-500">/ mín {r.stockMin}</span>
            )}
          </span>
        ),
        precio: "",
        costo: fmtUsd(r.costoUsd),
        margen: "",
        dias: "",
        acciones: (
          <Button variant="tonal" size="sm" onClick={() => onIngreso(r)}>
            Ingreso
          </Button>
        ),
      });
    }
  }

  return (
    <TablaAgrupada
      filas={filas}
      puedeVerCosto={puedeVerCosto}
      primeraColumna="Grupo / repuesto"
    />
  );
}
