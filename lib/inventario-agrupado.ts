import { hoyISO } from "@/lib/date-presets";
import { categoriasOtros, nombreCategoria } from "@/lib/categorias";
import { diasEnStock } from "@/lib/inventario";
import { estadoUnidad, serialesQueCoinciden, unidadEnStock } from "@/lib/otros";
import { CONDICIONES_CELULAR } from "@/lib/status";
import {
  condicionLabel,
  normalizar,
  rangoPrecio,
  stockDeVariante,
} from "@/lib/variantes";
import type {
  CategoriaInventario,
  Celular,
  Notebook,
  OtroItem,
  OtroUnidad,
  OtroUnidadEstado,
  Repuesto,
  Variante,
} from "@/lib/types";

/** Un par clave/valor que el componente dibuja como chip (ver `DatoChip`):
 * la clave va chiquita en mayúscula y el valor al lado. `mono` es para
 * IMEI/serie/números de serie. */
export type DatoChip = { clave: string; valor: string; mono?: boolean };

export type UnidadAgrupada = Celular | Notebook;

/** Días en stock de la unidad más vieja de una lista (`null` si ninguna tiene
 * fecha de ingreso o ya se vendió). */
export function diasDeLaMasVieja(
  unidades: UnidadAgrupada[],
  hoy: string = hoyISO(),
): number | null {
  const dias = unidades
    .map((u) => diasEnStock(u, hoy))
    .filter((d): d is number => d !== null);
  return dias.length ? Math.max(...dias) : null;
}

export type ResumenVariante = {
  disponibles: number;
  reservadas: number;
  enRevision: number;
  precioMin: number;
  precioMax: number;
  /** Días de la unidad más vieja de la variante. */
  dias: number | null;
};

/** Resumen de una variante para la fila de la vista Agrupada: stock por
 * estado, rango de precio de sus unidades y días de la más vieja. */
export function resumenVariante(
  variante: Variante,
  unidades: UnidadAgrupada[],
  hoy: string = hoyISO(),
): ResumenVariante {
  const stock = stockDeVariante(variante, unidades);
  const [precioMin, precioMax] = rangoPrecio(variante, unidades);
  return {
    ...stock,
    precioMin,
    precioMax,
    dias: diasDeLaMasVieja(
      unidades.filter((u) => u.varianteId === variante.id),
      hoy,
    ),
  };
}

export type ResumenGrupo = {
  /** Variantes del grupo que se están mostrando. */
  variantes: number;
  /** Variantes sin ninguna unidad disponible. */
  sinStock: number;
  disponibles: number;
  precioMin: number;
  precioMax: number;
  /** Días de la unidad más vieja del grupo. */
  dias: number | null;
};

/** Resumen de la fila de grupo: stock total, rango de precio entre sus
 * variantes, cuántas quedaron sin stock y los días del equipo más viejo. */
export function resumenGrupoVariantes(
  variantes: Variante[],
  unidades: UnidadAgrupada[],
  hoy: string = hoyISO(),
): ResumenGrupo {
  const stocks = variantes.map((v) => stockDeVariante(v, unidades));
  const rangos = variantes.map((v) => rangoPrecio(v, unidades));
  return {
    variantes: variantes.length,
    sinStock: stocks.filter((s) => s.disponibles === 0).length,
    disponibles: stocks.reduce((a, s) => a + s.disponibles, 0),
    precioMin: rangos.length ? Math.min(...rangos.map((r) => r[0])) : 0,
    precioMax: rangos.length ? Math.max(...rangos.map((r) => r[1])) : 0,
    dias: diasDeLaMasVieja(unidades, hoy),
  };
}

/** Margen % de una unidad (redondeado). `null` sin precio o sin costo
 * cargado -- no se inventa un 100 %. */
export function margenPct(costoUsd: number, precioUsd: number): number | null {
  if (!precioUsd || precioUsd <= 0 || costoUsd <= 0) return null;
  return Math.round(((precioUsd - costoUsd) / precioUsd) * 100);
}

/** Chips de una variante de celulares: almacenamiento, condición y color
 * («Cualquiera» cuando la variante no fija uno). */
export function chipsVarianteCelular(variante: Variante): DatoChip[] {
  return [
    { clave: "Almac.", valor: variante.almacenamiento || "—" },
    { clave: "Cond.", valor: condicionLabel(variante.condicion) || "—" },
    { clave: "Color", valor: variante.color || "Cualquiera" },
  ];
}

/** Chips de una variante de notebooks: memoria, almacenamiento, pantalla y
 * condición (los vacíos no se muestran). */
export function chipsVarianteNotebook(variante: Variante): DatoChip[] {
  return [
    { clave: "Mem.", valor: variante.memoria },
    { clave: "Almac.", valor: variante.almacenamiento },
    { clave: "Pantalla", valor: variante.pantalla },
    { clave: "Cond.", valor: condicionLabel(variante.condicion) },
  ]
    .filter((c) => c.valor)
    .map((c) => ({ clave: c.clave, valor: c.valor }));
}

/** Chips de una unidad de celular: todos sus datos de identificación. */
export function chipsUnidadCelular(u: Celular): DatoChip[] {
  return [
    { clave: "Color", valor: u.color || "—" },
    { clave: "IMEI", valor: u.imei || "—", mono: true },
    { clave: "Bat.", valor: `${u.bateria ?? 0}%` },
    { clave: "Almac.", valor: u.almacenamiento || "—" },
    { clave: "Cond.", valor: u.condicion || "—" },
  ];
}

/** Chips de una unidad de notebook: serie, CPU/GPU, color, resolución,
 * ciclos y batería (estos dos últimos solo si hay dato). */
export function chipsUnidadNotebook(u: Notebook): DatoChip[] {
  const chips: DatoChip[] = [{ clave: "Serie", valor: u.numeroSerie || "—", mono: true }];
  if (u.cpu) chips.push({ clave: "CPU", valor: u.cpu });
  if (u.gpu) chips.push({ clave: "GPU", valor: u.gpu });
  if (u.color) chips.push({ clave: "Color", valor: u.color });
  if (u.resolucion) chips.push({ clave: "Res.", valor: u.resolucion });
  if (u.ciclosBateria !== null) chips.push({ clave: "Ciclos", valor: String(u.ciclosBateria) });
  if (u.condicion === "usado" && u.bateria !== null) {
    chips.push({ clave: "Bat.", valor: `${u.bateria}%` });
  }
  chips.push({ clave: "Cond.", valor: condicionLabel(u.condicion) || "—" });
  return chips;
}

/** Chips de la fila de 2º nivel según la categoría. */
export function chipsVariante(variante: Variante): DatoChip[] {
  return variante.categoria === "notebook"
    ? chipsVarianteNotebook(variante)
    : chipsVarianteCelular(variante);
}

/** Chips de la fila de unidad (3er nivel) según la categoría. */
export function chipsUnidad(unidad: UnidadAgrupada): DatoChip[] {
  return "numeroSerie" in unidad ? chipsUnidadNotebook(unidad) : chipsUnidadCelular(unidad);
}

// ───────────────────────── Otros y Repuestos (fase 2) ─────────────────────────

/** Unidades de un producto serializado que siguen en stock (no vendidas). */
export function unidadesEnStockOtro(o: OtroItem): OtroUnidad[] {
  return o.serializado
    ? o.unidades.filter((u) => (u.estado ?? "disponible") !== "vendido")
    : [];
}

/** Stock de un producto de Otros: unidades ni vendidas ni extraviadas
 * (serializado) o la cantidad. */
export function stockDeOtro(o: OtroItem): number {
  return o.serializado ? o.unidades.filter(unidadEnStock).length : Math.max(0, o.cantidad);
}

/** Chips del producto (2º nivel de Otros): condición (los de cantidad) y
 * garantía si tiene. */
export function chipsProductoOtro(o: OtroItem): DatoChip[] {
  const chips: DatoChip[] = [];
  if (!o.serializado && o.condicion) {
    chips.push({ clave: "Cond.", valor: condicionLabel(o.condicion) });
  }
  if (o.garantia) chips.push({ clave: "Garantía", valor: o.garantia });
  return chips;
}

/** Chips de una unidad serializada de Otros: serie (mono), condición,
 * batería y color. Las notas van aparte (en itálica). */
export function chipsUnidadOtro(u: OtroUnidad): DatoChip[] {
  const chips: DatoChip[] = [{ clave: "Serie", valor: u.serial || "—", mono: true }];
  if (u.condicion) chips.push({ clave: "Cond.", valor: condicionLabel(u.condicion) });
  if (u.bateria !== undefined && u.bateria !== null) {
    chips.push({ clave: "Bat.", valor: `${u.bateria}%` });
  }
  if (u.color) chips.push({ clave: "Color", valor: u.color });
  return chips;
}

/** Chips de un repuesto: SKU (mono) y proveedor. */
export function chipsRepuesto(r: Repuesto): DatoChip[] {
  const chips: DatoChip[] = [];
  if (r.sku) chips.push({ clave: "SKU", valor: r.sku, mono: true });
  if (r.proveedor && r.proveedor !== "—") {
    chips.push({ clave: "Proveedor", valor: r.proveedor });
  }
  return chips;
}

/** Tono del número de stock: rojo sin stock, ámbar por debajo (o igual) al
 * mínimo. `minimo` 0 = sin aviso de mínimo. */
export function tonoStock(stock: number, minimo = 0): "red" | "amber" | undefined {
  if (stock <= 0) return "red";
  if (minimo > 0 && stock <= minimo) return "amber";
  return undefined;
}

export type GrupoOtros = { clave: string; nombre: string; productos: OtroItem[] };

/** Agrupa productos de Otros por categoría, en el orden de las categorías de
 * la tienda (una categoría sin productos no genera grupo; un producto con una
 * categoría que ya no existe cae al final con su nombre resuelto). */
export function agruparOtrosPorCategoria(
  otros: OtroItem[],
  categorias: CategoriaInventario[],
): GrupoOtros[] {
  const orden = categoriasOtros(categorias).map((c) => c.id);
  const porCategoria = new Map<string, OtroItem[]>();
  for (const o of otros) {
    const lista = porCategoria.get(o.categoriaId);
    if (lista) lista.push(o);
    else porCategoria.set(o.categoriaId, [o]);
  }
  const posicion = (id: string) => {
    const i = orden.indexOf(id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return Array.from(porCategoria.entries())
    .map(([clave, productos]) => ({
      clave,
      nombre: nombreCategoria(categorias, clave),
      productos,
    }))
    .sort(
      (a, b) =>
        posicion(a.clave) - posicion(b.clave) ||
        a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }),
    );
}

export type ResumenProductosOtros = {
  productos: number;
  stock: number;
  sinStock: number;
  reservadas: number;
  precioMin: number;
  precioMax: number;
};

/** Resumen de la fila de grupo de Otros: stock total (unidades no vendidas o
 * cantidad), cuántos productos quedaron sin stock, reservadas y rango de
 * precio. */
export function resumenProductosOtros(productos: OtroItem[]): ResumenProductosOtros {
  const precios = productos.map((p) => p.precioUsd).filter((p) => p > 0);
  return {
    productos: productos.length,
    stock: productos.reduce((a, p) => a + stockDeOtro(p), 0),
    sinStock: productos.filter((p) => stockDeOtro(p) === 0).length,
    reservadas: productos.reduce(
      (a, p) =>
        a +
        (p.serializado
          ? p.unidades.filter((u) => u.estado === "reservado").length
          : 0),
      0,
    ),
    precioMin: precios.length ? Math.min(...precios) : 0,
    precioMax: precios.length ? Math.max(...precios) : 0,
  };
}

export type GrupoRepuestos = { clave: string; modelo: string; repuestos: Repuesto[] };

/** Agrupa repuestos por modelo de equipo compatible (`Repuesto.modelo`),
 * alfabético. */
export function agruparRepuestosPorModelo(repuestos: Repuesto[]): GrupoRepuestos[] {
  const porModelo = new Map<string, Repuesto[]>();
  for (const r of repuestos) {
    const clave = normalizar(r.modelo) || "sin modelo";
    const lista = porModelo.get(clave);
    if (lista) lista.push(r);
    else porModelo.set(clave, [r]);
  }
  return Array.from(porModelo.entries())
    .map(([clave, items]) => ({
      clave,
      modelo: items[0].modelo || "Sin modelo",
      repuestos: items,
    }))
    .sort((a, b) =>
      a.modelo.localeCompare(b.modelo, "es", { sensitivity: "base" }),
    );
}

export type ResumenRepuestos = {
  repuestos: number;
  stock: number;
  sinStock: number;
  bajoMinimo: number;
};

/** Resumen de la fila de grupo de Repuestos. */
export function resumenRepuestosGrupo(repuestos: Repuesto[]): ResumenRepuestos {
  return {
    repuestos: repuestos.length,
    stock: repuestos.reduce((a, r) => a + r.stock, 0),
    sinStock: repuestos.filter((r) => r.stock <= 0).length,
    bajoMinimo: repuestos.filter((r) => r.stock > 0 && r.stock <= r.stockMin).length,
  };
}

// ───────────────────── Otros: variantes y unidades (29/12) ─────────────────────

export type VarianteOtro = {
  clave: string;
  condicion?: string;
  color?: string;
  unidades: OtroUnidad[];
  /** Unidades que cuentan como stock (ni vendidas ni extraviadas). */
  stock: number;
  reservadas: number;
};

/** «Variantes» de un producto serializado de Otros: sus unidades juntadas por
 * condición + color (no son filas de la base: salen de los datos de cada
 * unidad). Nuevas primero; después por condición y color. */
export function variantesDeOtro(unidades: OtroUnidad[]): VarianteOtro[] {
  const porClave = new Map<string, VarianteOtro>();
  for (const u of unidades) {
    const condicion = u.condicion?.trim() || undefined;
    const color = u.color?.trim() || undefined;
    const clave = `${normalizar(condicion ?? "")}|${normalizar(color ?? "")}`;
    const v = porClave.get(clave) ?? { clave, condicion, color, unidades: [], stock: 0, reservadas: 0 };
    v.unidades.push(u);
    if (unidadEnStock(u)) v.stock++;
    if (u.estado === "reservado") v.reservadas++;
    porClave.set(clave, v);
  }
  const orden = (c?: string) => {
    const i = (CONDICIONES_CELULAR as readonly string[]).indexOf((c ?? "").toUpperCase());
    return i === -1 ? CONDICIONES_CELULAR.length : i;
  };
  return [...porClave.values()].sort(
    (a, b) =>
      orden(a.condicion) - orden(b.condicion) || (a.color ?? "").localeCompare(b.color ?? "", "es"),
  );
}

export type FilaUnidadOtro = {
  key: string;
  producto: OtroItem;
  /** La unidad (solo serializados). */
  unidad?: OtroUnidad;
  serial?: string;
  color?: string;
  condicion?: string;
  bateria?: number;
  notas?: string;
  costoUsd: number;
  /** Sin dato = producto por cantidad que quedó en 0. */
  estado?: OtroUnidadEstado;
  stock: number;
};

/** Filas de la vista «Unidades» de Otros: una por unidad serializada y una por
 * producto por cantidad. Lo vendido solo aparece si se lo busca (por estado o
 * por su serie, o con `verVendidos`) y va al final. */
export function filasUnidadesOtros(
  otros: OtroItem[],
  {
    busqueda = "",
    estado,
    verVendidos = false,
  }: { busqueda?: string; estado?: OtroUnidadEstado; verVendidos?: boolean } = {},
): FilaUnidadOtro[] {
  const filas = otros.flatMap((o): FilaUnidadOtro[] => {
    if (!o.serializado) {
      return [
        {
          key: o.id,
          producto: o,
          condicion: o.condicion,
          costoUsd: o.costoUsd,
          estado: o.cantidad > 0 ? "disponible" : undefined,
          stock: Math.max(0, o.cantidad),
        },
      ];
    }
    const buscadas = new Set(serialesQueCoinciden(o, busqueda));
    return o.unidades
      .map((u, i) => ({ u, i }))
      .filter(({ u }) =>
        (estado ? estadoUnidad(u) === estado : verVendidos || buscadas.size > 0 || estadoUnidad(u) !== "vendido") &&
        (buscadas.size === 0 || buscadas.has(u.serial)),
      )
      .map(({ u, i }) => ({
        key: `${o.id}:${u.serial}:${i}`,
        producto: o,
        unidad: u,
        serial: u.serial,
        color: u.color,
        condicion: u.condicion,
        bateria: u.bateria ?? undefined,
        notas: u.notas,
        costoUsd: u.costoUsd,
        estado: estadoUnidad(u),
        stock: unidadEnStock(u) ? 1 : 0,
      }));
  });
  // Lo vendido, siempre al final.
  return [
    ...filas.filter((f) => f.estado !== "vendido"),
    ...filas.filter((f) => f.estado === "vendido"),
  ];
}
