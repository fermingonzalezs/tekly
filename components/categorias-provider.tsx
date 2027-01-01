"use client";

import { createContext, useContext } from "react";
import { CATEGORIAS_DEFAULT, nombreTipo } from "@/lib/categorias";
import { CAT_STOCK_LABEL, type StockCategoria } from "@/lib/analiticas";
import type { CategoriaInventario } from "@/lib/types";

/** Categorías de inventario de la organización (plan 030). Las carga el
 * layout `(app)`; sin provider (demo, landing) quedan las de por defecto. */
const CategoriasContext = createContext<CategoriaInventario[]>(CATEGORIAS_DEFAULT);

export function CategoriasProvider({
  categorias,
  children,
}: {
  categorias: CategoriaInventario[];
  children: React.ReactNode;
}) {
  return <CategoriasContext.Provider value={categorias}>{children}</CategoriasContext.Provider>;
}

export function useCategorias(): CategoriaInventario[] {
  return useContext(CategoriasContext);
}

/** Labels de las categorías de stock de Analíticas → Inventario con el
 * nombre de Celulares de la tienda. */
export function useCatStockLabel(): Record<StockCategoria, string> {
  const cats = useCategorias();
  return {
    ...CAT_STOCK_LABEL,
    celular: nombreTipo(cats, "celular"),
    notebook: nombreTipo(cats, "notebook"),
  };
}

/** Nombre en singular de cada tipo de ítem de stock (chips y selectores de
 * Compras, Recuentos, Agenda), con los nombres de la tienda. */
export function useTipoItemLabel(): Record<"celular" | "notebook" | "repuesto" | "otro", string> {
  const cats = useCategorias();
  return {
    celular: nombreTipo(cats, "celular", { singular: true }),
    notebook: nombreTipo(cats, "notebook", { singular: true }),
    repuesto: "Repuesto",
    otro: "Otro producto",
  };
}

/** Renombra las filas Celulares/Notebooks de `valorInventario().porCategoria`
 * (Patrimonio, Analíticas) con los nombres de la tienda. */
export function useRenombrarInventario() {
  const cats = useCategorias();
  return <T extends { key: string; label: string }>(c: T): T =>
    c.key === "celulares"
      ? { ...c, label: nombreTipo(cats, "celular") }
      : c.key === "notebooks"
        ? { ...c, label: nombreTipo(cats, "notebook") }
        : c;
}
