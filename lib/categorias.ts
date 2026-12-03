// Categorías de inventario por organización (plan 030). Lógica pura, sin
// Supabase: la usan Configuración, Inventario, Ventas, Difusión, Compras y la
// demo. La tabla es `categorias_inventario`; ver `lib/db/categorias.ts`.

import type { CategoriaInventario, TipoCategoria } from "@/lib/types";

export const NOMBRE_CATEGORIA_MAX = 40;
export const GARANTIA_CATEGORIA_MAX = 80;
/** Largo máximo de la garantía de un producto de Otros (CHECK espejo:
 * `otros_items_garantia_largo`, 200). */
export const GARANTIA_PRODUCTO_MAX = 80;

/** Las mismas que siembra `sembrar_categorias` en la base. Las usan la demo
 * (no tiene base) y los tests; `id` = `clave` para que sean estables. */
export const CATEGORIAS_DEFAULT: CategoriaInventario[] = [
  cat("celular", "celular", "Celulares", 0, true, "unidad", false),
  cat("notebook", "notebook", "Notebooks", 1, true, "unidad", false),
  cat("otro", "ipad", "iPad", 10, true, "unidad", true),
  cat("otro", "airpods", "AirPods", 11, true, "unidad", false),
  cat("otro", "watch", "Watch", 12, true, "unidad", true),
  cat("otro", "tablet", "Tablet", 13, false, "unidad", true),
  cat("otro", "accesorio", "Accesorios", 14, false, "cantidad", false),
  cat("otro", "otro", "Otro", 15, false, "cantidad", false),
];

function cat(
  tipo: TipoCategoria,
  clave: string,
  nombre: string,
  orden: number,
  enPestana: boolean,
  vendePor: "unidad" | "cantidad",
  pideBateria: boolean,
): CategoriaInventario {
  return { id: clave, tipo, clave, nombre, orden, enPestana, activa: true, vendePor, pideBateria, garantia: "" };
}

const normalizar = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

export function ordenarCategorias(cats: CategoriaInventario[]): CategoriaInventario[] {
  return [...cats].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, "es"));
}

/** Categorías de «Otros» (tipo `otro`), ordenadas. `soloActivas` para los
 * selectores de alta. */
export function categoriasOtros(cats: CategoriaInventario[], soloActivas = false): CategoriaInventario[] {
  return ordenarCategorias(cats).filter((c) => c.tipo === "otro" && (!soloActivas || c.activa));
}

/** Las de «Otros» que tienen pestaña propia en Inventario (activas). */
export function categoriasConPestana(cats: CategoriaInventario[]): CategoriaInventario[] {
  return categoriasOtros(cats, true).filter((c) => c.enPestana);
}

/** Las de «Otros» que van dentro de la pestaña «Otros» (sin pestaña propia,
 * o desactivadas: sus productos siguen visibles ahí). */
export function categoriasEnOtros(cats: CategoriaInventario[]): CategoriaInventario[] {
  return categoriasOtros(cats).filter((c) => !c.enPestana || !c.activa);
}

/** Nombre de Celulares / Notebooks que eligió la tienda («iPhones»,
 * «MacBooks»…). `singular` saca la «s» final si la tiene (para chips como
 * «Celular»); si el nombre no termina en «s» queda igual. */
export function nombreTipo(
  cats: CategoriaInventario[],
  tipo: "celular" | "notebook",
  opts: { singular?: boolean } = {},
): string {
  const nombre =
    cats.find((c) => c.tipo === tipo)?.nombre ?? (tipo === "celular" ? "Celulares" : "Notebooks");
  return opts.singular ? singular(nombre) : nombre;
}

/** Singular simple para chips («Celulares» → «Celular», «MacBooks» →
 * «MacBook», «iPhones» → «iPhone»). Solo saca «es» tras r/l (Celulares,
 * Cargadores); si no, la «s» final. */
export function singular(nombre: string): string {
  const n = nombre.trim();
  if (/[rl]es$/i.test(n)) return n.slice(0, -2);
  if (/s$/i.test(n) && !/ss$/i.test(n)) return n.slice(0, -1);
  return n;
}

/** Categoría por id, o por la clave vieja ('ipad', 'airpods'…) que guardan
 * las listas de Difusión anteriores al plan 030. */
export function resolverCategoria(
  cats: CategoriaInventario[],
  idOClave: string | undefined,
): CategoriaInventario | undefined {
  if (!idOClave) return undefined;
  return cats.find((c) => c.id === idOClave) ?? cats.find((c) => c.clave === idOClave);
}

export function nombreCategoria(cats: CategoriaInventario[], id: string | undefined): string {
  return resolverCategoria(cats, id)?.nombre ?? "Sin categoría";
}

/** Garantía de un producto de Otros para el recibo: la del producto (se
 * elige por producto); si no tiene, la de su categoría (campo viejo, ya no se
 * edita) y si no, la general del negocio. */
export function garantiaDeProducto(
  producto: { garantia?: string } | undefined,
  c: Pick<CategoriaInventario, "garantia"> | undefined,
  garantiaNegocio: string,
): string {
  return (
    producto?.garantia?.trim() || c?.garantia.trim() || garantiaNegocio.trim() || "—"
  );
}

export type BorradorCategoria = {
  nombre: string;
  garantia?: string;
};

/** Valida el alta / edición de una categoría. `id` = la que se edita. */
export function errorCategoria(
  b: BorradorCategoria,
  existentes: Pick<CategoriaInventario, "id" | "nombre">[],
  id?: string,
): string | null {
  const nombre = b.nombre.trim();
  if (!nombre) return "Escribí el nombre de la categoría.";
  if (nombre.length > NOMBRE_CATEGORIA_MAX)
    return `El nombre puede tener hasta ${NOMBRE_CATEGORIA_MAX} caracteres.`;
  if (existentes.some((c) => c.id !== id && normalizar(c.nombre) === normalizar(nombre)))
    return "Ya hay una categoría con ese nombre.";
  if ((b.garantia ?? "").trim().length > GARANTIA_CATEGORIA_MAX)
    return `La garantía puede tener hasta ${GARANTIA_CATEGORIA_MAX} caracteres.`;
  return null;
}

/** Nuevo orden al mover una categoría de Otros un lugar (↑/↓). Devuelve los
 * pares id → orden a guardar (solo las de tipo `otro`). */
export function moverCategoria(
  cats: CategoriaInventario[],
  id: string,
  dir: -1 | 1,
): { id: string; orden: number }[] {
  const lista = categoriasOtros(cats);
  const i = lista.findIndex((c) => c.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= lista.length) return [];
  const nueva = [...lista];
  [nueva[i], nueva[j]] = [nueva[j], nueva[i]];
  // Arrancan en 10: Celulares (0) y Notebooks (1) siempre primero.
  return nueva.map((c, k) => ({ id: c.id, orden: 10 + k }));
}

/** Índice de color de una categoría (`chartColor(i)`): su posición entre las
 * de Otros, estable aunque se filtre la lista. */
export function indiceColorCategoria(cats: CategoriaInventario[], id: string): number {
  return Math.max(0, categoriasOtros(cats).findIndex((c) => c.id === id));
}

/** ¿La categoría es serializada (cada unidad con su número de serie / IMEI)?
 * Celulares y Notebooks siempre; las de Otros según `vendePor`. Es la regla:
 * un producto nuevo de Otros es serializado si y solo si su categoría lo es
 * (trigger `otros_items_modo_de_categoria`). */
export function esSerializada(c: Pick<CategoriaInventario, "tipo" | "vendePor">): boolean {
  return c.tipo !== "otro" || c.vendePor === "unidad";
}

/** Serializado esperado para un producto de la categoría `id` (`undefined`
 * si la categoría no está). */
export function serializadoDeCategoria(cats: CategoriaInventario[], id: string): boolean | undefined {
  const c = cats.find((x) => x.id === id);
  return c ? esSerializada(c) : undefined;
}

type ProductoModo =
  | { categoriaId: string; serializado: true; unidades: { estado?: string }[] }
  | { categoriaId: string; serializado: false; cantidad: number };

/**
 * Cambio de «Se vende» (serializada ↔ por cantidad) de una categoría de Otros
 * que ya tiene productos. Espejo de `categorias_inventario_cambio_modo`:
 * - `bloquean`: productos en el otro modo **con stock** → el cambio no se
 *   permite (no se inventan series ni se descartan unidades);
 * - `seConvierten`: productos en el otro modo **sin stock** → pasan solos al
 *   modo nuevo.
 */
export function cambioVendePor(
  categoriaId: string,
  nuevo: "unidad" | "cantidad",
  productos: ProductoModo[],
): { bloquean: number; seConvierten: number } {
  const serializada = nuevo === "unidad";
  let bloquean = 0;
  let seConvierten = 0;
  for (const p of productos) {
    if (p.categoriaId !== categoriaId || p.serializado === serializada) continue;
    const conStock = p.serializado
      ? p.unidades.some((u) => (u.estado ?? "disponible") !== "vendido")
      : p.cantidad > 0;
    if (conStock) bloquean++;
    else seConvierten++;
  }
  return { bloquean, seConvierten };
}

/** Mensaje para el usuario si `cambioVendePor` bloquea (o `null`). */
export function errorCambioVendePor(
  nombre: string,
  nuevo: "unidad" | "cantidad",
  bloquean: number,
): string | null {
  if (bloquean === 0) return null;
  const tipo = nuevo === "unidad" ? "por cantidad (sin número de serie)" : "con número de serie";
  return `No se puede cambiar: ${bloquean} producto(s) de «${nombre.trim()}» tienen stock ${tipo}. Vendé o ajustá ese stock primero, o pasá esos productos a otra categoría.`;
}
