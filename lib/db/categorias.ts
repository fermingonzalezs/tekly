import "server-only";
import { cache } from "react";
import { getDolarServer } from "@/lib/dolar-server";
import { createServerClient } from "@/lib/auth/supabase";
import {
  cambioVendePor,
  errorCambioVendePor,
  errorCategoria,
  ordenarCategorias,
} from "@/lib/categorias";
import type { OtroUnidad } from "@/lib/types";
import type { CategoriaInventario } from "@/lib/types";

type CategoriaRow = {
  id: string;
  tipo: CategoriaInventario["tipo"];
  clave: string | null;
  nombre: string;
  orden: number;
  en_pestana: boolean;
  activa: boolean;
  vende_por: "unidad" | "cantidad";
  pide_bateria: boolean;
  garantia: string;
  moneda_precio: "usd" | "ars";
};

const COLS = "id, tipo, clave, nombre, orden, en_pestana, activa, vende_por, pide_bateria, garantia, moneda_precio";

function toCategoria(r: CategoriaRow): CategoriaInventario {
  return {
    id: r.id,
    tipo: r.tipo,
    clave: r.clave ?? undefined,
    nombre: r.nombre,
    orden: r.orden,
    enPestana: r.en_pestana,
    activa: r.activa,
    vendePor: r.vende_por,
    pideBateria: r.pide_bateria,
    garantia: r.garantia,
    monedaPrecio: r.moneda_precio,
  };
}

/** Categorías de inventario de la organización (plan 030), ordenadas. */
export const listCategorias = cache(async (): Promise<CategoriaInventario[]> => {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("categorias_inventario").select(COLS);
  if (error) throw error;
  return ordenarCategorias((data as CategoriaRow[]).map(toCategoria));
});

export type DatosCategoria = {
  nombre: string;
  enPestana: boolean;
  activa: boolean;
  vendePor: "unidad" | "cantidad";
  pideBateria: boolean;
  garantia: string;
  /** Moneda de los precios de venta (Otros). Sin dato = la actual / `usd`. */
  monedaPrecio?: "usd" | "ars";
};

/** Alta de una categoría de Otros (las de Celulares/Notebooks ya existen).
 * Va al final del orden. */
export async function createCategoria(datos: DatosCategoria): Promise<CategoriaInventario> {
  const existentes = await listCategorias();
  const err = errorCategoria(datos, existentes);
  if (err) throw new Error(err);
  const orden = Math.max(9, ...existentes.map((c) => c.orden)) + 1;
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("categorias_inventario")
    .insert({
      tipo: "otro",
      nombre: datos.nombre.trim(),
      orden,
      en_pestana: datos.enPestana,
      activa: datos.activa,
      vende_por: datos.vendePor,
      pide_bateria: datos.pideBateria,
      garantia: datos.garantia.trim(),
      moneda_precio: datos.monedaPrecio ?? "usd",
    })
    .select(COLS)
    .single();
  if (error) throw error;
  return toCategoria(data as CategoriaRow);
}

/** Edita una categoría. Celulares/Notebooks: solo el nombre (la base además
 * exige pestaña propia y activa). */
export async function updateCategoria(id: string, datos: DatosCategoria): Promise<CategoriaInventario> {
  const existentes = await listCategorias();
  const actual = existentes.find((c) => c.id === id);
  if (!actual) throw new Error("La categoría no existe.");
  const err = errorCategoria(datos, existentes, id);
  if (err) throw new Error(err);
  if (actual.tipo === "otro" && datos.vendePor !== actual.vendePor) {
    // Serializada ↔ por cantidad: con stock en el otro modo no se puede (el
    // trigger `categorias_inventario_cambio_modo` lo vuelve a validar y pasa
    // solos los productos sin stock).
    const { bloquean } = await productosEnCambioDeModo(id, datos.vendePor);
    const errModo = errorCambioVendePor(actual.nombre, datos.vendePor, bloquean);
    if (errModo) throw new Error(errModo);
  }
  const patch =
    actual.tipo === "otro"
      ? {
          nombre: datos.nombre.trim(),
          en_pestana: datos.enPestana,
          activa: datos.activa,
          vende_por: datos.vendePor,
          pide_bateria: datos.pideBateria,
          garantia: datos.garantia.trim(),
          moneda_precio: datos.monedaPrecio ?? actual.monedaPrecio ?? "usd",
        }
      : { nombre: datos.nombre.trim() };
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("categorias_inventario")
    .update(patch)
    .eq("id", id)
    .select(COLS)
    .single();
  if (error) throw new Error(error.message);
  const moneda = datos.monedaPrecio ?? actual.monedaPrecio ?? "usd";
  if (actual.tipo === "otro" && moneda !== (actual.monedaPrecio ?? "usd")) {
    await convertirPreciosCategoria(id, moneda);
  }
  return toCategoria(data as CategoriaRow);
}

/** Al cambiar la moneda de una categoría, sus productos conservan su precio:
 * a pesos → `precio_ars` = precio en U$ × cotización de hoy (redondeado al
 * peso); a dólares → se borra `precio_ars` (queda el `precio_usd`, que ya
 * era el convertido). */
async function convertirPreciosCategoria(id: string, moneda: "usd" | "ars") {
  const supabase = createServerClient();
  if (moneda === "usd") {
    const { error } = await supabase.from("otros_items").update({ precio_ars: null }).eq("categoria_id", id);
    if (error) throw error;
    return;
  }
  const dolar = (await getDolarServer()).venta;
  const { data, error } = await supabase
    .from("otros_items")
    .select("id, precio_usd")
    .eq("categoria_id", id)
    .is("precio_ars", null);
  if (error) throw error;
  for (const r of data ?? []) {
    const { error: e } = await supabase
      .from("otros_items")
      .update({ precio_ars: Math.round(Number(r.precio_usd) * dolar) })
      .eq("id", r.id);
    if (e) throw e;
  }
}

/** Cuántos productos activos de la categoría bloquean / se convierten si
 * pasa a `nuevo` (`cambioVendePor`). */
export async function productosEnCambioDeModo(
  categoriaId: string,
  nuevo: "unidad" | "cantidad",
): Promise<{ bloquean: number; seConvierten: number }> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("otros_items")
    .select("serializado, cantidad, unidades")
    .eq("categoria_id", categoriaId)
    .eq("activo", true);
  if (error) throw error;
  const productos = (data ?? []).map((r) =>
    r.serializado
      ? { categoriaId, serializado: true as const, unidades: (r.unidades ?? []) as OtroUnidad[] }
      : { categoriaId, serializado: false as const, cantidad: (r.cantidad as number | null) ?? 0 },
  );
  return cambioVendePor(categoriaId, nuevo, productos);
}

/** Guarda un orden nuevo (`moverCategoria`). */
export async function reordenarCategorias(cambios: { id: string; orden: number }[]): Promise<void> {
  const supabase = createServerClient();
  for (const c of cambios) {
    const { error } = await supabase
      .from("categorias_inventario")
      .update({ orden: c.orden })
      .eq("id", c.id)
      .eq("tipo", "otro");
    if (error) throw error;
  }
}

/** Borra una categoría de Otros sin productos. Con productos (aunque estén
 * dados de baja: la FK los sigue referenciando) se desactiva en su lugar. */
export async function deleteCategoria(id: string): Promise<void> {
  const supabase = createServerClient();
  const { count, error: countError } = await supabase
    .from("otros_items")
    .select("id", { count: "exact", head: true })
    .eq("categoria_id", id);
  if (countError) throw countError;
  if ((count ?? 0) > 0) {
    throw new Error("La categoría tiene productos: desactivala en vez de borrarla.");
  }
  const { error } = await supabase
    .from("categorias_inventario")
    .delete()
    .eq("id", id)
    .eq("tipo", "otro");
  if (error) throw error;
}
