"use client";

import { vendible } from "@/lib/carrito-venta";
import { BotonCarrito } from "@/components/ventas/carrito-venta";
import { useMemo, useState } from "react";
import {
  Link2,
  Pencil,
  Plus,
  Power,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { CopiarTexto } from "@/components/copiar-texto";
import { ChipsDatos } from "@/components/inventario/dato-chip";
import {
  NumeroStock,
  TablaAgrupada,
  type FilaAgrupada,
} from "@/components/inventario/tabla-agrupada";
import { IconButton } from "@/components/ui/button";
import { MenuAcciones, type AccionMenu } from "@/components/ui/menu-acciones";
import { copyCelular, copyNotebook } from "@/lib/difusion";
import { hoyISO } from "@/lib/date-presets";
import { fmtUsd } from "@/lib/format";
import { porPrecioDesc } from "@/lib/inventario";
import {
  chipsUnidad,
  chipsVariante,
  diasDeLaMasVieja,
  margenPct,
  resumenGrupoVariantes,
  resumenVariante,
} from "@/lib/inventario-agrupado";
import { celularStatus, dotClass } from "@/lib/status";
import { agruparPorGrupo, ordenarGrupos, stockDeVariante } from "@/lib/variantes";
import { cn } from "@/lib/utils";
import type { Celular, Notebook, Variante, VarianteCategoria } from "@/lib/types";

/** Vista agrupada de Inventario → Celulares / Notebooks: grupo › variante ›
 * unidades, en **una sola tabla** con un solo encabezado (plan 031). El nivel
 * se lee por la sangría de la primera celda y el fondo, no por tablas
 * anidadas ni encabezados repetidos.
 * Los filtros de la sección (búsqueda/estado) se aplican a las **unidades**:
 * una variante sin unidades que coincidan no se muestra (salvo que no haya
 * ningún filtro activo, donde se ven todas para poder cargarles stock). */

const CHIP_STOCK = "inline-flex items-center gap-1 rounded-md bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600";

export function VariantesTabla({
  categoria = "celular",
  variantes: todasLasVariantes,
  celulares = [],
  notebooks = [],
  unidadesFiltradas,
  hayFiltro,
  verDesactivadas,
  esAdmin,
  puedeVerCosto,
  hoy = hoyISO(),
  onAbrirUnidad,
  onAgregarUnidad,
  onEditar,
  onRenombrarGrupo,
  onUnir,
  onDesactivar,
  onEliminar,
  onReactivar,
}: {
  categoria?: VarianteCategoria;
  /** Todas (activas y no), ya ordenadas por grupo/sku desde el server. Se
   * filtran a la `categoria`. */
  variantes: Variante[];
  celulares?: Celular[];
  notebooks?: Notebook[];
  unidadesFiltradas: { id: string }[];
  hayFiltro: boolean;
  verDesactivadas: boolean;
  esAdmin: boolean;
  puedeVerCosto: boolean;
  /** «Hoy» en hora de Argentina (server) -- evita el mismatch de hidratación
   * al medir «Días en stock» en cada lado. */
  hoy?: string;
  onAbrirUnidad: (id: string) => void;
  onAgregarUnidad: (variante: Variante) => void;
  onEditar: (variante: Variante) => void;
  onRenombrarGrupo: (grupo: string) => void;
  onUnir: (variante: Variante) => void;
  onDesactivar: (variante: Variante) => void;
  onEliminar: (variante: Variante) => void;
  onReactivar: (variante: Variante) => void;
}) {
  // Los grupos arrancan plegados (se ve el resumen de cada uno); con una
  // búsqueda o filtro activos arrancan abiertos, para ver qué coincidió. El
  // set guarda los grupos que el usuario invirtió con el chevron.
  const [gruposInvertidos, setGruposInvertidos] = useState<Set<string>>(new Set());
  const [variantesAbiertas, setVariantesAbiertas] = useState<Set<string>>(new Set());

  const esNotebook = categoria === "notebook";
  const variantes = useMemo(
    () => todasLasVariantes.filter((v) => v.categoria === categoria),
    [todasLasVariantes, categoria],
  );
  const unidades: (Celular | Notebook)[] = esNotebook ? notebooks : celulares;
  const idsFiltrados = useMemo(
    () => new Set(unidadesFiltradas.map((u) => u.id)),
    [unidadesFiltradas],
  );
  const unidadesDe = (varianteId: string) =>
    unidades.filter((u) => u.varianteId === varianteId && idsFiltrados.has(u.id));

  const grupos = useMemo(() => {
    const visibles = variantes.filter((v) =>
      verDesactivadas ? !v.activa : v.activa,
    );
    return ordenarGrupos(agruparPorGrupo(visibles)).filter((g) =>
      g.variantes.some((v) => !hayFiltro || unidadesDe(v.id).length > 0),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantes, verDesactivadas, hayFiltro, idsFiltrados]);

  function toggle(set: Set<string>, clave: string): Set<string> {
    const next = new Set(set);
    next.has(clave) ? next.delete(clave) : next.add(clave);
    return next;
  }

  if (grupos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
        {verDesactivadas
          ? "No hay variantes desactivadas."
          : hayFiltro
            ? "Sin variantes para esta búsqueda."
            : "Todavía no hay variantes cargadas."}
      </p>
    );
  }

  const filas: FilaAgrupada[] = [];

  for (const grupo of grupos) {
    const abierto = hayFiltro !== gruposInvertidos.has(grupo.clave);
    const variantesVisibles = grupo.variantes.filter(
      (v) => !hayFiltro || unidadesDe(v.id).length > 0,
    );
    const unidadesGrupo = variantesVisibles.flatMap((v) => unidadesDe(v.id));
    const resumen = resumenGrupoVariantes(variantesVisibles, unidadesGrupo, hoy);
    // Alerta del grupo: sin stock (rojo) o alguna variante activa por debajo
    // de su stock mínimo (ámbar). Mismo criterio que el chip «Stock bajo» de
    // cada variante, con el stock real (sin filtros).
    const variantesBajas = variantesVisibles.filter(
      (v) =>
        v.activa &&
        v.stockMinimo > 0 &&
        stockDeVariante(v, unidades).disponibles < v.stockMinimo,
    ).length;
    const alertaGrupo: "red" | "amber" | null =
      resumen.disponibles === 0 ? "red" : variantesBajas > 0 ? "amber" : null;

    filas.push({
      key: `grupo:${grupo.clave}`,
      nivel: "grupo",
      abierta: abierto,
      etiqueta: grupo.grupo,
      onToggle: () => setGruposInvertidos((s) => toggle(s, grupo.clave)),
      contenido: (
        <>
          <span className="min-w-0 truncate text-[15px] font-medium text-neutral-900">
            {grupo.grupo}
          </span>
          <span className="whitespace-nowrap text-xs font-normal text-neutral-500">
            {resumen.variantes} {resumen.variantes === 1 ? "variante" : "variantes"}
            {resumen.sinStock > 0 && (
              <>
                {" · "}
                <span className="text-red-600">{resumen.sinStock} sin stock</span>
              </>
            )}
          </span>
        </>
      ),
      stock: (
        <NumeroStock
          n={resumen.disponibles}
          tono={alertaGrupo ?? undefined}
          title={
            alertaGrupo === "red"
              ? "Sin stock disponible"
              : variantesBajas === 1
                ? "1 variante con stock bajo"
                : variantesBajas > 1
                  ? `${variantesBajas} variantes con stock bajo`
                  : undefined
          }
        />
      ),
      precio:
        resumen.precioMin === resumen.precioMax
          ? fmtUsd(resumen.precioMin)
          : `${fmtUsd(resumen.precioMin)} – ${fmtUsd(resumen.precioMax)}`,
      costo: "",
      margen: "",
      dias: "",
      acciones: (
        <IconButton
          aria-label={`Renombrar grupo ${grupo.grupo}`}
          icon={Pencil}
          size="sm"
          variant="ghost"
          onClick={(e) => {
            e.stopPropagation();
            onRenombrarGrupo(grupo.grupo);
          }}
        />
      ),
    });

    if (!abierto) continue;

    for (const variante of variantesVisibles) {
      const unidadesVariante = porPrecioDesc(unidadesDe(variante.id));
      const resumenV = resumenVariante(variante, unidades, hoy);
      const expandida = variantesAbiertas.has(variante.id);
      const tieneUnidades = unidadesVariante.length > 0;
      const bajoMinimo =
        variante.activa &&
        variante.stockMinimo > 0 &&
        resumenV.disponibles < variante.stockMinimo;
      const acciones: AccionMenu[] = [
        { label: "Editar variante", icon: Pencil, onClick: () => onEditar(variante) },
        { label: "Agregar unidad", icon: Plus, onClick: () => onAgregarUnidad(variante) },
        ...(esAdmin
          ? [
              { label: "Unir con…", icon: Link2, onClick: () => onUnir(variante) },
              variante.activa
                ? { label: "Desactivar", icon: Power, onClick: () => onDesactivar(variante) }
                : { label: "Reactivar", icon: RotateCcw, onClick: () => onReactivar(variante) },
              { label: "Eliminar", icon: Trash2, peligro: true, onClick: () => onEliminar(variante) },
            ]
          : []),
      ];

      filas.push({
        key: variante.id,
        nivel: "item",
        abierta: expandida,
        etiqueta: variante.sku,
        onToggle: tieneUnidades
          ? () => setVariantesAbiertas((s) => toggle(s, variante.id))
          : undefined,
        atenuada: !variante.activa,
        contenido: (
          <>
            <span className="min-w-0 truncate font-mono text-xs font-semibold text-accent">
              {variante.sku}
            </span>
            <ChipsDatos datos={chipsVariante(variante)} />
          </>
        ),
        stock: (
          // Grilla 1fr · auto · 1fr: el número queda siempre en el centro de
          // la columna (alineado con el de las otras filas) y los chips de
          // reservadas / en revisión van a su derecha sin correrlo.
          <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
            <span aria-hidden />
            <NumeroStock
              n={resumenV.disponibles}
              tono={
                resumenV.disponibles === 0 && variante.activa
                  ? "red"
                  : bajoMinimo
                    ? "amber"
                    : undefined
              }
              title={
                bajoMinimo
                  ? `Disponibles · bajo el stock mínimo (${variante.stockMinimo})`
                  : "Disponibles"
              }
            />
            <span className="flex flex-wrap items-center justify-start gap-1">
            {resumenV.reservadas > 0 && (
              <span className={CHIP_STOCK} title="Reservadas">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.blue)} />
                {resumenV.reservadas}
              </span>
            )}
            {resumenV.enRevision > 0 && (
              <span className={CHIP_STOCK} title="En revisión">
                <span className={cn("h-1.5 w-1.5 rounded-full", dotClass.amber)} />
                {resumenV.enRevision}
              </span>
            )}
            {!variante.activa && (
              <span className={cn(CHIP_STOCK, "text-neutral-500")}>Desactivada</span>
            )}
            </span>
          </span>
        ),
        precio:
          resumenV.precioMin === resumenV.precioMax
            ? fmtUsd(resumenV.precioMin)
            : `${fmtUsd(resumenV.precioMin)} – ${fmtUsd(resumenV.precioMax)}`,
        costo: "",
        margen: "",
        dias: "",
        acciones: (
          <span className="inline-flex items-center gap-0.5">
            <IconButton
              aria-label={`Agregar unidad a ${variante.sku}`}
              icon={Plus}
              size="sm"
              variant="ghost"
              onClick={() => onAgregarUnidad(variante)}
            />
            <MenuAcciones
              label={`Acciones de ${variante.sku}`}
              acciones={acciones}
              variant="ghost"
            />
          </span>
        ),
      });

      if (!expandida) continue;

      for (const unidad of unidadesVariante) {
        const margen = margenPct(unidad.costoUsd, unidad.precioUsd);
        filas.push({
          key: unidad.id,
          nivel: "unidad",
          onClick: () => onAbrirUnidad(unidad.id),
          contenido: (
            <>
              <ChipsDatos datos={chipsUnidad(unidad)} />
              {"notas" in unidad && unidad.notas && (
                <span className="text-xs italic text-neutral-500">“{unidad.notas}”</span>
              )}
            </>
          ),
          stock: (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  dotClass[celularStatus[unidad.estado].tone],
                )}
              />
              {celularStatus[unidad.estado].label}
            </span>
          ),
          precio: (
            <span className="font-semibold">{fmtUsd(unidad.precioUsd)}</span>
          ),
          costo: fmtUsd(unidad.costoUsd),
          margen:
            margen === null ? (
              ""
            ) : (
              <span className="text-emerald-600">{margen}%</span>
            ),
          dias: diasDeLaMasVieja([unidad], hoy) ?? "",
          acciones: (
            <span className="inline-flex items-center gap-1">
              {vendible(unidad.estado) && (
                <BotonCarrito
                  tipo={esNotebook ? "notebook" : "celular"}
                  id={unidad.id}
                  nombre={
                    esNotebook
                      ? [(unidad as Notebook).modelo, (unidad as Notebook).cpu, (unidad as Notebook).memoria]
                          .filter(Boolean)
                          .join(" ")
                      : [(unidad as Celular).modelo, (unidad as Celular).almacenamiento, (unidad as Celular).color]
                          .filter(Boolean)
                          .join(" ")
                  }
                  precioUsd={unidad.precioUsd}
                />
              )}
              <CopiarTexto
                texto={
                  esNotebook
                    ? copyNotebook(unidad as Notebook)
                    : copyCelular(unidad as Celular)
                }
              />
            </span>
          ),
        });
      }
    }
  }

  return (
    <TablaAgrupada
      filas={filas}
      puedeVerCosto={puedeVerCosto}
      primeraColumna="Grupo / variante / unidad"
    />
  );
}
