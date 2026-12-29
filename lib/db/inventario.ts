import "server-only";
import { getDolarServer } from "@/lib/dolar-server";
import { bateriaCelular, celularStatus } from "@/lib/status";
import { cambiarCondicionOtro, cambiarEstadoUnidad, conservarEstados, movimientoStockOtro } from "@/lib/otros";
import { createServerClient } from "@/lib/auth/supabase";
import { requireUser, requireRole } from "@/lib/auth";
import type { SessionUser } from "@/lib/auth/types";
import { fechaISOAR, fmtDayMonth, fmtTime } from "@/lib/format";
import { diffCelular, diffRepuesto, diffOtro } from "@/lib/inventario-diff";
import { camposDesdeVariante } from "@/lib/variantes";
import { varianteParaUnidad, variantesParaUnidades } from "@/lib/db/variantes";
import type {
  Celular,
  CelularStatus,
  Movimiento,
  MovimientoItem,
  MovimientoTipo,
  OtroItem,
  OtroUnidad,
  OtroUnidadEstado,
  Recuento,
  RecuentoLineaCantidad,
  RecuentoLineaCelular,
  RecuentoResolucion,
  Repuesto,
  Variante,
} from "@/lib/types";

// ─────────────────────────── Celulares ───────────────────────────

type CelularRow = {
  id: string;
  modelo: string;
  almacenamiento: string | null;
  color: string | null;
  imei: string | null;
  bateria: number | null;
  condicion: string | null;
  costo_usd: number;
  precio_usd: number;
  estado: CelularStatus;
  variante_id: string;
  precio_propio: boolean;
  precio_mayorista_usd?: number | string | null;
  created_at?: string | null;
};

function toCelular(row: CelularRow): Celular {
  return {
    id: row.id,
    modelo: row.modelo,
    almacenamiento: row.almacenamiento ?? "",
    color: row.color ?? "—",
    imei: row.imei ?? "—",
    bateria: row.bateria ?? 0,
    condicion: row.condicion ?? "",
    costoUsd: row.costo_usd,
    precioUsd: row.precio_usd,
    estado: row.estado,
    varianteId: row.variante_id,
    precioPropio: row.precio_propio,
    precioMayoristaUsd:
      row.precio_mayorista_usd === null || row.precio_mayorista_usd === undefined
        ? null
        : Number(row.precio_mayorista_usd),
    ingresoEl: row.created_at ?? undefined,
  };
}

const CELULAR_COLS =
  "id, modelo, almacenamiento, color, imei, bateria, condicion, costo_usd, precio_usd, estado, variante_id, precio_propio, precio_mayorista_usd, created_at";

export async function listCelulares(): Promise<Celular[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("celulares")
    .select(CELULAR_COLS)
    .eq("activo", true)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(toCelular);
}

/** Compra que originó un ingreso (plan 025): se guarda en la unidad y en
 * `movimientos_stock.compra_id`. */
export type IngresoCompra = { compraId: string; numero: number };

export function detalleIngreso(compra: IngresoCompra | undefined, base = "Ingreso a inventario") {
  return compra ? `${base} · compra C-${compra.numero}` : base;
}

export type CelularInput = {
  /** Obligatoria: el modelo/almacenamiento/condición (y el color, si la
   * variante lo define) se copian de acá, nunca del resto del input. */
  varianteId: string;
  modelo: string;
  almacenamiento: string;
  color: string;
  imei: string;
  bateria: number;
  condicion: string;
  costoUsd: number;
  precioUsd: number;
  estado: CelularStatus;
  /** false (default) = el precio es el de la variante. */
  precioPropio: boolean;
  /** Mayorista propio; `null` = el de la variante; omitido = no se toca. */
  precioMayoristaUsd?: number | null;
};

/** Fila efectiva de una unidad: los datos clave salen de la variante (color
 * y precio solo si la unidad no los define). */
function camposDeUnidad(data: CelularInput, variante: Variante) {
  const campos = camposDesdeVariante(variante);
  return {
    modelo: campos.modelo,
    almacenamiento: campos.almacenamiento || null,
    color: (campos.color || data.color) || null,
    condicion: campos.condicion || null,
    precio_usd: data.precioPropio ? data.precioUsd : variante.precioUsd,
    precio_propio: data.precioPropio,
    variante_id: variante.id,
    // Omitido = no se toca (un cambio de estado no borra el mayorista).
    ...(data.precioMayoristaUsd !== undefined
      ? { precio_mayorista_usd: data.precioMayoristaUsd }
      : {}),
  };
}

/** Id de un celular **dado de baja** (`activo = false`) con ese IMEI, o
 * `null`. La baja es lógica y el `UNIQUE (organization_id, imei)` incluye a
 * los inactivos: sin esto, un equipo eliminado nunca podría volver a
 * ingresar. */
async function celularDeBajaPorImei(imei: string | null): Promise<string | null> {
  if (!imei) return null;
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("celulares")
    .select("id")
    .eq("imei", imei)
    .eq("activo", false)
    .limit(1);
  if (error) throw error;
  return data[0]?.id ?? null;
}

/** IMEI/serie limpio y obligatorio (alta, edición e importación). `"—"` es
 * el «sin dato» de la UI: tampoco vale. */
function imeiObligatorio(imei: string): string {
  const limpio = (imei ?? "").trim();
  if (!limpio || limpio === "—") throw new Error("El IMEI/serial es obligatorio.");
  return limpio;
}

export const DETALLE_REINGRESO = "Reingreso a inventario (estaba dado de baja)";

export async function createCelular(
  data: CelularInput,
  compra?: IngresoCompra,
): Promise<Celular> {
  const supabase = createServerClient();
  const variante = await varianteParaUnidad(data.varianteId);
  const imei = imeiObligatorio(data.imei);
  const fila = {
    ...camposDeUnidad(data, variante),
    imei,
    bateria: bateriaCelular(variante.condicion, data.bateria),
    costo_usd: data.costoUsd,
    estado: data.estado,
  };

  // Un IMEI que ya estuvo en el inventario y se eliminó: se reactiva la misma
  // fila con los datos nuevos (conserva su historial y las ventas viejas que
  // la referencian). `compra_id` pasa a ser el del ingreso nuevo (o null),
  // así borrar la compra vieja ya no lo saca del stock.
  const deBaja = await celularDeBajaPorImei(imei);
  if (deBaja) {
    const { data: row, error } = await supabase
      .from("celulares")
      .update({ ...fila, activo: true, compra_id: compra?.compraId ?? null })
      .eq("id", deBaja)
      .select(CELULAR_COLS)
      .single();
    if (error) throw error;
    await addMovimiento(
      "celular",
      row.id,
      detalleIngreso(compra, DETALLE_REINGRESO),
      "ingreso",
      compra?.compraId,
    );
    return toCelular(row);
  }

  const { data: row, error } = await supabase
    .from("celulares")
    .insert({ ...fila, ...(compra ? { compra_id: compra.compraId } : {}) })
    .select(CELULAR_COLS)
    .single();
  // Sin traducir: `createVenta` (canje) mira `code === "23505"`.
  if (error) throw error;
  await addMovimiento("celular", row.id, detalleIngreso(compra), "ingreso", compra?.compraId);
  return toCelular(row);
}

export async function updateCelular(id: string, data: CelularInput): Promise<Celular> {
  const supabase = createServerClient();
  const variante = await varianteParaUnidad(data.varianteId);
  const { data: antesRow } = await supabase
    .from("celulares")
    .select(CELULAR_COLS)
    .eq("id", id)
    .single();
  const { data: row, error } = await supabase
    .from("celulares")
    .update({
      ...camposDeUnidad(data, variante),
      imei: imeiObligatorio(data.imei),
      bateria: bateriaCelular(variante.condicion, data.bateria),
      costo_usd: data.costoUsd,
      estado: data.estado,
    })
    .eq("id", id)
    .select(CELULAR_COLS)
    .single();
  if (error) throw error;
  const despues = toCelular(row);
  const detalle = antesRow ? diffCelular(toCelular(antesRow), despues) : "Editado";
  await addMovimiento("celular", id, detalle, "edicion");
  return despues;
}

/** Baja lógica -- nunca `DELETE` real: `venta_items.celular_id` referencia
 * `celulares.id` con `NO ACTION`, así que un equipo que alguna vez se vendió
 * rompería el borrado en duro. Queda desactivado (afuera de `listCelulares`)
 * y con su baja registrada en `movimientos_stock`, igual que cualquier
 * otro cambio del ítem. */
export async function deleteCelular(id: string): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase.from("celulares").update({ activo: false }).eq("id", id);
  if (error) throw error;
  await addMovimiento("celular", id, "Baja de inventario", "baja");
}

/** IMEIs de celulares **activos** de la organización (sin nulos) -- usado
 * por Nueva compra y el importador para rechazar IMEIs repetidos. Los dados
 * de baja no cuentan: `createCelular`/`createCelularesBulk` los reactivan. */
export async function listImeisExistentes(): Promise<Set<string>> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("celulares")
    .select("imei")
    .eq("activo", true)
    .not("imei", "is", null);
  if (error) throw error;
  return new Set(data.map((r) => r.imei as string));
}

/** Alta masiva (importación de celulares existentes): un solo insert para
 * `celulares` + un solo insert para `movimientos_stock` -- nunca un loop de
 * `addMovimiento`, que haría N round-trips y N `requireUser()` redundantes. */
export async function createCelularesBulk(
  rows: CelularInput[],
): Promise<{ inserted: number; celulares: Celular[] }> {
  if (rows.length === 0) return { inserted: 0, celulares: [] };
  const user = await requireUser();
  const supabase = createServerClient();
  const variantes = await variantesParaUnidades(rows.map((r) => r.varianteId));
  const filas = rows.map((r) => {
    const variante = variantes.get(r.varianteId);
    if (!variante) throw new Error("Alguna fila quedó sin una variante válida.");
    return {
      ...camposDeUnidad(r, variante),
      imei: imeiObligatorio(r.imei) as string | null,
      bateria: bateriaCelular(variante.condicion, r.bateria),
      costo_usd: r.costoUsd,
      estado: r.estado,
    };
  });

  // IMEIs de celulares dados de baja: esas filas se reactivan (mismo
  // criterio que `createCelular`) en vez de chocar con el UNIQUE.
  const imeis = filas.map((f) => f.imei).filter((i): i is string => !!i);
  const deBaja = new Map<string, string>();
  if (imeis.length > 0) {
    const { data: bajas, error: bajasError } = await supabase
      .from("celulares")
      .select("id, imei")
      .eq("activo", false)
      .in("imei", imeis);
    if (bajasError) throw bajasError;
    for (const b of bajas) deBaja.set(b.imei as string, b.id);
  }

  const nuevas = filas.filter((f) => !f.imei || !deBaja.has(f.imei));
  const resultado: { row: Parameters<typeof toCelular>[0]; detalle: string }[] = [];
  if (nuevas.length > 0) {
    const { data, error } = await supabase.from("celulares").insert(nuevas).select(CELULAR_COLS);
    if (error) throw error;
    for (const row of data) resultado.push({ row, detalle: "Importación inicial" });
  }
  for (const f of filas) {
    const id = f.imei ? deBaja.get(f.imei) : undefined;
    if (!id) continue;
    const { data: row, error } = await supabase
      .from("celulares")
      .update({ ...f, activo: true, compra_id: null })
      .eq("id", id)
      .select(CELULAR_COLS)
      .single();
    if (error) throw error;
    resultado.push({ row, detalle: `Importación · ${DETALLE_REINGRESO}` });
  }

  const movimientos = resultado.map(({ row, detalle }) => ({
    item_type: "celular" as const,
    item_id: row.id,
    detalle,
    tipo: "ingreso" as const,
    usuario_id: user.id,
    usuario_nombre: user.nombre,
  }));
  const { error: movError } = await supabase.from("movimientos_stock").insert(movimientos);
  if (movError) throw movError;

  return { inserted: resultado.length, celulares: resultado.map(({ row }) => toCelular(row)) };
}

/** Recuento (auditoría física): `draft` mapea id de equipo -> si se
 * encontró al revisarlo; `comentarios`, id de equipo -> nota libre cargada
 * al tildarlo "no encontrado" (ver `RecuentoLineaCelular.comentario`, vacío
 * para el resto). Registra qué se encontró y qué no, pero NO toca
 * `celulares.estado` todavía -- queda `pendiente` hasta que un admin lo
 * revise (`resolverRecuento`). Solo las diferencias (esperaba una cosa,
 * contó otra) entran a `lineas`; lo que coincide con lo esperado igual deja
 * su registro en `movimientos_stock`, pero no requiere revisión. */
export async function crearRecuentoCelulares(
  draft: Record<string, boolean>,
  comentarios: Record<string, string>,
  comentarioGeneral?: string,
): Promise<Recuento> {
  const ids = Object.keys(draft);
  const user = await requireUser();
  const lineas: RecuentoLineaCelular[] = [];

  if (ids.length > 0) {
    const supabase = createServerClient();
    const { data: actuales, error: readError } = await supabase
      .from("celulares")
      .select("id, modelo, almacenamiento, imei, estado")
      .in("id", ids);
    if (readError) throw readError;

    for (const eq of actuales) {
      const encontrado = draft[eq.id];
      const eraExtraviado = (eq.estado as CelularStatus) === "extraviado";
      const detalle = `${eq.modelo} ${eq.almacenamiento ?? ""} · ${eq.imei ?? "—"}`.trim();
      if (encontrado && eraExtraviado) {
        await addMovimiento("celular", eq.id, "Recuento: reapareció (pendiente de revisión)", "recuento");
        lineas.push({ itemId: eq.id, detalle, eraExtraviado: true, encontrado: true, resolucion: "pendiente" });
      } else if (encontrado) {
        await addMovimiento("celular", eq.id, "Recuento: presente", "recuento");
      } else if (eraExtraviado) {
        await addMovimiento("celular", eq.id, "Recuento: sigue sin encontrarse", "recuento");
      } else {
        const comentario = comentarios[eq.id]?.trim() || undefined;
        await addMovimiento(
          "celular",
          eq.id,
          `Recuento: no encontrado (pendiente de revisión)${comentario ? ` -- ${comentario}` : ""}`,
          "recuento",
        );
        lineas.push({
          itemId: eq.id,
          detalle,
          eraExtraviado: false,
          encontrado: false,
          resolucion: "pendiente",
          comentario,
        });
      }
    }
  }

  return crearRecuento("celulares", user, lineas, comentarioGeneral);
}

// ─────────────────────────── Repuestos ───────────────────────────

type RepuestoRow = {
  id: string;
  sku: string | null;
  nombre: string;
  modelo: string | null;
  stock: number;
  stock_min: number;
  costo_usd: number;
  proveedores: { nombre: string } | null;
};

const REPUESTO_COLS =
  "id, sku, nombre, modelo, stock, stock_min, costo_usd, proveedores(nombre)";

function toRepuesto(row: RepuestoRow): Repuesto {
  return {
    id: row.id,
    sku: row.sku ?? "—",
    nombre: row.nombre,
    modelo: row.modelo ?? "—",
    stock: row.stock,
    stockMin: row.stock_min,
    costoUsd: row.costo_usd,
    proveedor: row.proveedores?.nombre ?? "—",
  };
}

/** `Repuesto.proveedor` es texto libre en la UI (no un selector), pero en
 * la base es una FK a `proveedores` (compartida con Compras) -- resuelve
 * el id creando el proveedor si el nombre es nuevo para esta organización. */
export async function resolveProveedorId(nombre: string): Promise<string | null> {
  const limpio = nombre.trim();
  if (!limpio || limpio === "—") return null;
  const supabase = createServerClient();
  const { data: existente } = await supabase
    .from("proveedores")
    .select("id")
    .ilike("nombre", limpio)
    .maybeSingle();
  if (existente) return existente.id;
  const { data: nuevo, error } = await supabase
    .from("proveedores")
    .insert({ nombre: limpio })
    .select("id")
    .single();
  if (error) throw error;
  return nuevo.id;
}

export async function listRepuestos(): Promise<Repuesto[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("repuestos")
    .select(REPUESTO_COLS)
    .eq("activo", true)
    .order("nombre");
  if (error) throw error;
  return (data as unknown as RepuestoRow[]).map(toRepuesto);
}

export type RepuestoInput = {
  sku: string;
  nombre: string;
  modelo: string;
  stock: number;
  stockMin: number;
  costoUsd: number;
  proveedor: string;
};

export async function updateRepuesto(id: string, data: RepuestoInput): Promise<Repuesto> {
  const supabase = createServerClient();
  const [proveedorId, { data: antesRow }] = await Promise.all([
    resolveProveedorId(data.proveedor),
    supabase.from("repuestos").select(REPUESTO_COLS).eq("id", id).single(),
  ]);
  const { data: row, error } = await supabase
    .from("repuestos")
    .update({
      sku: data.sku || null,
      nombre: data.nombre,
      modelo: data.modelo || null,
      stock: data.stock,
      stock_min: data.stockMin,
      costo_usd: data.costoUsd,
      proveedor_id: proveedorId,
    })
    .eq("id", id)
    .select(REPUESTO_COLS)
    .single();
  if (error) throw error;
  const despues = toRepuesto(row as unknown as RepuestoRow);
  const detalle = antesRow
    ? diffRepuesto(toRepuesto(antesRow as unknown as RepuestoRow), despues)
    : "Editado";
  await addMovimiento("repuesto", id, detalle, "edicion");
  return despues;
}

export async function crearRepuesto(
  nombre: string,
  precioCompra: number,
  cantidad: number,
  compra?: IngresoCompra,
): Promise<Repuesto> {
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("repuestos")
    .insert({ nombre, stock: cantidad, stock_min: 2, costo_usd: precioCompra })
    .select(REPUESTO_COLS)
    .single();
  if (error) throw error;
  await addMovimiento(
    "repuesto",
    row.id,
    detalleIngreso(compra, `Ingreso: +${cantidad} unidades`),
    "ingreso",
    compra?.compraId,
  );
  return toRepuesto(row as unknown as RepuestoRow);
}

export async function ingresoRepuesto(
  id: string,
  cantidad: number,
  precioCompra: number,
  compra?: IngresoCompra,
): Promise<Repuesto> {
  const supabase = createServerClient();
  const { data: actual, error: readError } = await supabase
    .from("repuestos")
    .select("stock")
    .eq("id", id)
    .single();
  if (readError) throw readError;
  const { data: row, error } = await supabase
    .from("repuestos")
    .update({ stock: actual.stock + cantidad, costo_usd: precioCompra })
    .eq("id", id)
    .select(REPUESTO_COLS)
    .single();
  if (error) throw error;
  await addMovimiento(
    "repuesto",
    id,
    detalleIngreso(compra, `Ingreso: +${cantidad} unidades`),
    "ingreso",
    compra?.compraId,
  );
  return toRepuesto(row as unknown as RepuestoRow);
}

/** Igual criterio que `crearRecuentoCelulares`: no ajusta `stock` todavía,
 * queda pendiente de revisión. `draft` solo trae los ítems que el usuario
 * efectivamente contó (el modal de recuento arranca "Cantidad real" vacío,
 * no pre-cargado con el stock del sistema) -- lo que no se cuenta no entra
 * acá, ni como movimiento ni como diferencia. `comentarios` es la nota por
 * fila del modal (id de repuesto -> texto), `comentarioGeneral` la nota
 * única de todo el recuento. */
export async function crearRecuentoRepuestos(
  draft: Record<string, number>,
  comentarios: Record<string, string> = {},
  comentarioGeneral?: string,
): Promise<Recuento> {
  const ids = Object.keys(draft);
  const user = await requireUser();
  const lineas: RecuentoLineaCantidad[] = [];

  if (ids.length > 0) {
    const supabase = createServerClient();
    const { data: actuales, error: readError } = await supabase
      .from("repuestos")
      .select("id, nombre, stock")
      .in("id", ids);
    if (readError) throw readError;

    for (const r of actuales) {
      const contado = draft[r.id];
      const comentario = comentarios[r.id]?.trim() || undefined;
      await addMovimiento(
        "repuesto",
        r.id,
        `Recuento: contado ${contado} (sistema ${r.stock})${comentario ? ` -- ${comentario}` : ""}`,
        "recuento",
      );
      if (contado !== r.stock) {
        lineas.push({
          itemId: r.id,
          detalle: r.nombre,
          cantidadSistema: r.stock,
          cantidadContada: contado,
          resolucion: "pendiente",
          comentario,
        });
      }
    }
  }

  return crearRecuento("repuestos", user, lineas, comentarioGeneral);
}

/** Baja lógica (nada referencia `repuestos.id` con FK, pero se usa el mismo
 * criterio que celulares por consistencia: nunca un `DELETE` real, siempre
 * queda la baja en `movimientos_stock`). */
export async function deleteRepuesto(id: string): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase.from("repuestos").update({ activo: false }).eq("id", id);
  if (error) throw error;
  await addMovimiento("repuesto", id, "Baja de inventario", "baja");
}

// ─────────────────────────── Otros ───────────────────────────

type OtroRow = {
  id: string;
  nombre: string;
  descripcion: string | null;
  categoria_id: string;
  condicion: string | null;
  garantia: string | null;
  precio_usd: number;
  precio_ars: number | string | null;
  serializado: boolean;
  cantidad: number | null;
  costo_usd: number | null;
  unidades: OtroUnidad[] | null;
};

const OTRO_COLS =
  "id, nombre, descripcion, categoria_id, condicion, garantia, precio_usd, precio_ars, serializado, cantidad, costo_usd, unidades";

function toOtro(row: OtroRow): OtroItem {
  const base = {
    id: row.id,
    nombre: row.nombre,
    descripcion: row.descripcion ?? undefined,
    categoriaId: row.categoria_id,
    condicion: row.condicion ?? undefined,
    garantia: row.garantia || undefined,
    precioUsd: row.precio_usd,
    precioArs: row.precio_ars != null ? Number(row.precio_ars) : undefined,
  };
  return row.serializado
    ? { ...base, serializado: true, unidades: row.unidades ?? [] }
    : { ...base, serializado: false, cantidad: row.cantidad ?? 0, costoUsd: row.costo_usd ?? 0 };
}

export async function getOtroItem(id: string): Promise<OtroItem> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("otros_items").select(OTRO_COLS).eq("id", id).single();
  if (error) throw error;
  return toOtro(data as unknown as OtroRow);
}

export async function listOtros(): Promise<OtroItem[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("otros_items")
    .select(OTRO_COLS)
    .eq("activo", true)
    .order("nombre");
  if (error) throw error;
  return (data as unknown as OtroRow[]).map(toOtro);
}

/** La categoría de un producto de Otros tiene que ser de la organización y
 * de tipo `otro` (RLS ya filtra por organización). Al editar se acepta una
 * desactivada si es la que ya tenía. */
async function validarCategoriaOtro(
  categoriaId: string,
  actual?: string,
  /** Serializado del producto, si hay que validarlo contra la categoría
   * (alta, o cambio de categoría / modo). Ver `esSerializada`. */
  serializado?: boolean,
): Promise<"usd" | "ars"> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("categorias_inventario")
    .select("id, tipo, activa, vende_por, moneda_precio")
    .eq("id", categoriaId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.tipo !== "otro") throw new Error("Elegí una categoría de Otros.");
  if (!data.activa && categoriaId !== actual) throw new Error("Esa categoría está desactivada.");
  if (serializado !== undefined && serializado !== (data.vende_por === "unidad")) {
    throw new Error(
      data.vende_por === "unidad"
        ? "Esa categoría es serializada: cargá cada unidad con su número de serie."
        : "Esa categoría se maneja por cantidad, sin número de serie.",
    );
  }
  return data.moneda_precio === "ars" ? "ars" : "usd";
}

/** Columnas de precio de un producto de Otros según la moneda de su
 * categoría: en pesos guarda el precio fijo (`precio_ars`, al peso) y su
 * equivalente en U$ de hoy como referencia; en dólares, solo `precio_usd`. */
async function columnasPrecioOtro(
  moneda: "usd" | "ars",
  precio: { usd: number; ars?: number | null },
): Promise<{ precio_usd: number; precio_ars: number | null }> {
  if (moneda === "usd") return { precio_usd: precio.usd, precio_ars: null };
  const dolar = (await getDolarServer()).venta;
  const ars = precio.ars != null ? Math.round(precio.ars) : Math.round(precio.usd * dolar);
  return { precio_ars: ars, precio_usd: Math.round((ars / dolar) * 100) / 100 };
}

export async function updateOtro(id: string, item: OtroItem): Promise<OtroItem> {
  const supabase = createServerClient();
  const { data: antesRow } = await supabase
    .from("otros_items")
    .select(OTRO_COLS)
    .eq("id", id)
    .single();
  const antes = antesRow as unknown as OtroRow | null;
  // Un producto viejo que no sigue a su categoría se puede seguir editando;
  // solo se valida el modo si cambia la categoría o el modo.
  const cambiaModo =
    !antes || antes.categoria_id !== item.categoriaId || antes.serializado !== item.serializado;
  const moneda = await validarCategoriaOtro(
    item.categoriaId,
    antes?.categoria_id,
    cambiaModo ? item.serializado : undefined,
  );
  const precios = await columnasPrecioOtro(moneda, { usd: item.precioUsd, ars: item.precioArs });
  const { data: row, error } = await supabase
    .from("otros_items")
    .update({
      nombre: item.nombre,
      descripcion: item.descripcion ?? null,
      categoria_id: item.categoriaId,
      condicion: item.serializado ? null : item.condicion?.trim() || null,
      garantia: item.garantia?.trim() ?? "",
      ...precios,
      serializado: item.serializado,
      cantidad: item.serializado ? null : item.cantidad,
      costo_usd: item.serializado ? null : item.costoUsd,
      unidades: item.serializado ? conservarEstados(antes?.unidades ?? [], item.unidades) : null,
    })
    .eq("id", id)
    .select(OTRO_COLS)
    .single();
  if (error) throw error;
  const despues = toOtro(row as unknown as OtroRow);
  const detalle = antesRow ? diffOtro(toOtro(antesRow as unknown as OtroRow), despues) : "Editado";
  await addMovimiento("otro", id, detalle, "edicion");
  return despues;
}

/** Cambia el estado de una unidad serializada (reglas en
 * `cambiarEstadoUnidad`) y lo deja en el historial del producto. */
export async function setEstadoUnidadOtro(
  id: string,
  serial: string,
  estado: OtroUnidadEstado,
): Promise<OtroItem> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("otros_items").select(OTRO_COLS).eq("id", id).single();
  if (error) throw error;
  const otro = toOtro(data as unknown as OtroRow);
  const r = cambiarEstadoUnidad(otro, serial, estado);
  if (!r.ok) throw new Error(r.error);
  if (r.anterior === estado) return otro;
  const { data: row, error: updError } = await supabase
    .from("otros_items")
    .update({ unidades: r.unidades })
    .eq("id", id)
    .select(OTRO_COLS)
    .single();
  if (updError) throw updError;
  await addMovimiento(
    "otro",
    id,
    `${serial}: estado ${celularStatus[r.anterior].label} → ${celularStatus[estado].label}`,
    "edicion",
  );
  return toOtro(row as unknown as OtroRow);
}

/** Cambia la condición del producto (por cantidad) o de una unidad, sin pasar
 * por el formulario, y lo deja en el historial. */
export async function setCondicionOtro(id: string, condicion: string, serial?: string): Promise<OtroItem> {
  const supabase = createServerClient();
  const otro = await getOtroItem(id);
  const r = cambiarCondicionOtro(otro, condicion, serial);
  if (!r.ok) throw new Error(r.error);
  if (r.anterior === condicion) return otro;
  const { data: row, error } = await supabase
    .from("otros_items")
    .update(r.patch)
    .eq("id", id)
    .select(OTRO_COLS)
    .single();
  if (error) throw error;
  await addMovimiento(
    "otro",
    id,
    `${serial ? `${serial}: ` : ""}condición ${r.anterior || "—"} → ${condicion}`,
    "edicion",
  );
  return toOtro(row as unknown as OtroRow);
}

export async function ingresoOtroExistente(
  id: string,
  cantidad: number,
  precioCompra: number,
  unidadesNuevas?: OtroUnidad[],
  compra?: IngresoCompra,
): Promise<OtroItem> {
  const supabase = createServerClient();
  const { data: actual, error: readError } = await supabase
    .from("otros_items")
    .select(OTRO_COLS)
    .eq("id", id)
    .single();
  if (readError) throw readError;
  const row = actual as unknown as OtroRow;

  const patch = row.serializado
    ? { unidades: [...(row.unidades ?? []), ...(unidadesNuevas ?? [])] }
    : { cantidad: (row.cantidad ?? 0) + cantidad, costo_usd: precioCompra };

  const { data: updated, error } = await supabase
    .from("otros_items")
    .update(patch)
    .eq("id", id)
    .select(OTRO_COLS)
    .single();
  if (error) throw error;
  await addMovimiento(
    "otro",
    id,
    detalleIngreso(compra, `Ingreso: +${cantidad} unidades`),
    "ingreso",
    compra?.compraId,
  );
  return toOtro(updated as unknown as OtroRow);
}

export async function crearOtro(data: {
  nombre: string;
  precioCompra: number;
  cantidad: number;
  categoriaId: string;
  /** Condición del producto por cantidad (los serializados, por unidad). */
  condicion?: string;
  unidades?: OtroUnidad[];
  /** Precio de venta. Sin él (flujos viejos) se sugiere costo + 30 %. */
  precioVenta?: number;
  /** Garantía del producto ("" = la del negocio). */
  garantia?: string;
}, compra?: IngresoCompra): Promise<OtroItem> {
  const supabase = createServerClient();
  const serializado = !!data.unidades;
  const moneda = await validarCategoriaOtro(data.categoriaId, undefined, serializado);
  // `precioVenta` viene en la moneda de la categoría; sin él (flujos viejos),
  // costo + 30 % en U$.
  const conPrecio = !!(data.precioVenta && data.precioVenta > 0);
  const precios = await columnasPrecioOtro(
    moneda,
    conPrecio
      ? moneda === "ars"
        ? { usd: 0, ars: data.precioVenta }
        : { usd: data.precioVenta! }
      : { usd: Math.round(data.precioCompra * 1.3) },
  );
  const { data: row, error } = await supabase
    .from("otros_items")
    .insert({
      nombre: data.nombre,
      categoria_id: data.categoriaId,
      condicion: serializado ? null : data.condicion?.trim() || null,
      garantia: data.garantia?.trim() ?? "",
      ...precios,
      serializado,
      cantidad: serializado ? null : data.cantidad,
      costo_usd: serializado ? null : data.precioCompra,
      unidades: serializado ? data.unidades : null,
    })
    .select(OTRO_COLS)
    .single();
  if (error) throw error;
  await addMovimiento("otro", row.id, detalleIngreso(compra), "ingreso", compra?.compraId);
  return toOtro(row as unknown as OtroRow);
}

/** Igual criterio que `crearRecuentoRepuestos`: `draft` solo trae los ítems
 * contados (no serializados -- mismo alcance que tenía el recuento inmediato,
 * el cliente ya arma el `draft` así). */
export async function crearRecuentoOtros(
  draft: Record<string, number>,
  comentarios: Record<string, string> = {},
  comentarioGeneral?: string,
): Promise<Recuento> {
  const ids = Object.keys(draft);
  const user = await requireUser();
  const lineas: RecuentoLineaCantidad[] = [];

  if (ids.length > 0) {
    const supabase = createServerClient();
    const { data: actuales, error: readError } = await supabase
      .from("otros_items")
      .select("id, nombre, cantidad")
      .in("id", ids);
    if (readError) throw readError;

    for (const o of actuales) {
      const contado = draft[o.id];
      const sistema = o.cantidad ?? 0;
      const comentario = comentarios[o.id]?.trim() || undefined;
      await addMovimiento(
        "otro",
        o.id,
        `Recuento: contado ${contado} (sistema ${sistema})${comentario ? ` -- ${comentario}` : ""}`,
        "recuento",
      );
      if (contado !== sistema) {
        lineas.push({
          itemId: o.id,
          detalle: o.nombre,
          cantidadSistema: sistema,
          cantidadContada: contado,
          resolucion: "pendiente",
          comentario,
        });
      }
    }
  }

  return crearRecuento("otros", user, lineas, comentarioGeneral);
}

/** Baja lógica, mismo criterio que celulares/repuestos. */
export async function deleteOtro(id: string): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase.from("otros_items").update({ activo: false }).eq("id", id);
  if (error) throw error;
  await addMovimiento("otro", id, "Baja de inventario", "baja");
}

// ─────────────────────────── Movimientos de stock ───────────────────────────

export type ItemType = "celular" | "notebook" | "repuesto" | "otro";

export async function addMovimiento(
  itemType: ItemType,
  itemId: string,
  detalle: string,
  tipo: MovimientoTipo,
  compraId?: string,
) {
  const user = await requireUser();
  const supabase = createServerClient();
  const { error } = await supabase.from("movimientos_stock").insert({
    item_type: itemType,
    item_id: itemId,
    detalle,
    tipo,
    ...(compraId ? { compra_id: compraId } : {}),
    usuario_id: user.id,
    usuario_nombre: user.nombre,
  });
  if (error) throw error;
}

export async function listMovimientos(itemType: ItemType, itemId: string): Promise<Movimiento[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("movimientos_stock")
    .select("fecha, detalle, usuario_nombre, tipo")
    .eq("item_type", itemType)
    .eq("item_id", itemId)
    .order("fecha", { ascending: false });
  if (error) throw error;
  return data.map((m) => ({
    fecha: fmtDayMonth(m.fecha),
    hora: fmtTime(m.fecha),
    detalle: m.detalle,
    usuario: m.usuario_nombre,
    tipo: m.tipo as MovimientoTipo,
  }));
}

export type MovimientoStockBulk = {
  itemTipo: ItemType;
  itemId: string;
  tipo: MovimientoTipo;
  fechaISO: string;
  detalle: string;
};

/** Todos los movimientos que mueven stock (ingreso/egreso/baja) de todos
 * los ítems de una vez, para las métricas de Analíticas (antigüedad,
 * rotación, flujo) sin caer en el N+1 de `listMovimientos` (una query por
 * ítem). `edicion`/`recuento` no mueven stock, quedan afuera. Distinta de
 * `listMovimientosStock` (más abajo): esa resuelve nombres para la pestaña
 * "Movimientos" de /recuentos, esta trae los datos crudos sin resolver. */
export async function listMovimientosStockBulk(): Promise<MovimientoStockBulk[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("movimientos_stock")
    .select("item_type, item_id, tipo, fecha, detalle")
    .in("tipo", ["ingreso", "egreso", "baja"])
    .order("fecha", { ascending: true });
  if (error) throw error;
  return data.map((m) => ({
    itemTipo: m.item_type as ItemType,
    itemId: m.item_id,
    tipo: m.tipo as MovimientoTipo,
    fechaISO: fechaISOAR(m.fecha),
    detalle: m.detalle,
  }));
}

// ─────────────────────────── Recuentos ───────────────────────────
//
// Un recuento queda `pendiente` con sus diferencias (`lineas`) hasta que un
// admin lo revisa (`resolverRecuento`) -- recién ahí se toca el stock real.
// Mismo criterio que `Conciliacion` en Cajas. Las tres `crearRecuentoX` de
// arriba (Celulares/Repuestos/Otros) terminan acá.

type RecuentoRow = {
  id: string;
  tipo: Recuento["tipo"];
  fecha: string;
  responsable_nombre: string;
  estado: Recuento["estado"];
  revisado_por_nombre: string | null;
  revisado_en: string | null;
  lineas: RecuentoLineaCelular[] | RecuentoLineaCantidad[];
  comentario_general: string | null;
};

const RECUENTO_COLS =
  "id, tipo, fecha, responsable_id, responsable_nombre, estado, revisado_por_id, revisado_por_nombre, revisado_en, lineas, comentario_general";

function toRecuento(row: RecuentoRow): Recuento {
  return {
    id: row.id,
    tipo: row.tipo,
    fecha: fmtDayMonth(row.fecha),
    hora: fmtTime(row.fecha),
    fechaISO: fechaISOAR(row.fecha),
    responsable: row.responsable_nombre,
    estado: row.estado,
    revisadoPor: row.revisado_por_nombre ?? undefined,
    revisadoEn: row.revisado_en
      ? `${fmtDayMonth(row.revisado_en)} ${fmtTime(row.revisado_en)}`
      : undefined,
    lineas: row.lineas,
    comentarioGeneral: row.comentario_general ?? undefined,
  };
}

async function crearRecuento(
  tipo: Recuento["tipo"],
  user: SessionUser,
  lineas: RecuentoLineaCelular[] | RecuentoLineaCantidad[],
  comentarioGeneral?: string,
): Promise<Recuento> {
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("recuentos_stock")
    .insert({
      tipo,
      responsable_id: user.id,
      responsable_nombre: user.nombre,
      // Sin diferencias no hay nada que decidir -- se cierra solo, sin
      // `revisado_por` (no fue un admin el que lo resolvió).
      estado: lineas.length === 0 ? "revisado" : "pendiente",
      lineas,
      comentario_general: comentarioGeneral?.trim() || null,
    })
    .select(RECUENTO_COLS)
    .single();
  if (error) throw error;
  return toRecuento(row as unknown as RecuentoRow);
}

export async function listRecuentos(): Promise<Recuento[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("recuentos_stock")
    .select(RECUENTO_COLS)
    .order("fecha", { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data as unknown as RecuentoRow[]).map(toRecuento);
}

/** Admin revisa un recuento pendiente: cada línea necesita una resolución
 * (`confirmado`/`restaurado` para celulares, `ajustado`/`descartado` para
 * repuestos/otros). Recién acá se toca `celulares`/`repuestos`/`otros_items`
 * de verdad, y cada cambio deja su propio registro en `movimientos_stock`
 * (además del que ya había al contar) -- doble rastro: qué se contó y qué
 * se decidió hacer con eso. */
export async function resolverRecuento(
  id: string,
  resoluciones: Record<string, RecuentoResolucion>,
): Promise<Recuento> {
  const admin = await requireRole("admin");
  const supabase = createServerClient();
  const { data: row, error: readError } = await supabase
    .from("recuentos_stock")
    .select(RECUENTO_COLS)
    .eq("id", id)
    .single();
  if (readError) throw readError;
  const recuento = toRecuento(row as unknown as RecuentoRow);
  if (recuento.estado === "revisado") {
    throw new Error("Este recuento ya fue revisado.");
  }

  const lineasResueltas: (RecuentoLineaCelular | RecuentoLineaCantidad)[] = [];
  for (const linea of recuento.lineas) {
    const resolucion = resoluciones[linea.itemId];
    if (!resolucion || resolucion === "pendiente") {
      throw new Error(`Falta resolver "${linea.detalle}".`);
    }

    if (recuento.tipo === "celulares") {
      const l = linea as RecuentoLineaCelular;
      if (resolucion === "confirmado") {
        const { error } = await supabase
          .from("celulares")
          .update({ estado: "extraviado" })
          .eq("id", l.itemId);
        if (error) throw error;
        await addMovimiento(
          "celular",
          l.itemId,
          `Recuento revisado por ${admin.nombre}: confirmado extraviado`,
          "recuento",
        );
      } else if (resolucion === "restaurado") {
        const { error } = await supabase
          .from("celulares")
          .update({ estado: "disponible" })
          .eq("id", l.itemId);
        if (error) throw error;
        await addMovimiento(
          "celular",
          l.itemId,
          `Recuento revisado por ${admin.nombre}: restaurado a disponible`,
          "recuento",
        );
      } else if (resolucion === "descartado") {
        await addMovimiento(
          "celular",
          l.itemId,
          `Recuento revisado por ${admin.nombre}: descartado, sin cambios`,
          "recuento",
        );
      } else {
        throw new Error(`Resolución inválida para un equipo: ${resolucion}`);
      }
      lineasResueltas.push({ ...l, resolucion });
    } else {
      const l = linea as RecuentoLineaCantidad;
      const tabla = recuento.tipo === "repuestos" ? "repuestos" : "otros_items";
      const campo = recuento.tipo === "repuestos" ? "stock" : "cantidad";
      const itemType: ItemType = recuento.tipo === "repuestos" ? "repuesto" : "otro";
      if (resolucion === "ajustado") {
        const { error } = await supabase
          .from(tabla)
          .update({ [campo]: l.cantidadContada })
          .eq("id", l.itemId);
        if (error) throw error;
        // Tipo propio ("ajuste", no "recuento"): esto sí toca el stock real
        // -- se distingue del resto de movimientos de recuento (que solo
        // documentan qué se contó/decidió) tanto en tipo como en el detalle,
        // que aclara de dónde salió el ajuste y cuánto se sumó/descontó.
        const delta = l.cantidadContada - l.cantidadSistema;
        const signo = delta > 0 ? "+" : "";
        await addMovimiento(
          itemType,
          l.itemId,
          `Ajuste por recuento (revisado por ${admin.nombre}): ${l.cantidadSistema} → ${l.cantidadContada} (${signo}${delta})`,
          "ajuste",
        );
      } else if (resolucion === "descartado") {
        await addMovimiento(
          itemType,
          l.itemId,
          `Recuento revisado por ${admin.nombre}: descartado, sin cambios`,
          "recuento",
        );
      } else {
        throw new Error(`Resolución inválida para ${recuento.tipo}: ${resolucion}`);
      }
      lineasResueltas.push({ ...l, resolucion });
    }
  }

  const { data: updated, error } = await supabase
    .from("recuentos_stock")
    .update({
      estado: "revisado",
      revisado_por_id: admin.id,
      revisado_por_nombre: admin.nombre,
      revisado_en: new Date().toISOString(),
      lineas: lineasResueltas,
    })
    .eq("id", id)
    .select(RECUENTO_COLS)
    .single();
  if (error) throw error;
  return toRecuento(updated as unknown as RecuentoRow);
}

/** Vista consolidada de `movimientos_stock` mezclando celulares/repuestos/
 * otros en una sola tabla (para /recuentos → pestaña "Movimientos"; el
 * historial de UN ítem, en su dialog, sigue usando `listMovimientos`). Sin
 * FK a una tabla fija (`item_id` apunta a una de tres según `item_type`),
 * así que el nombre se resuelve acá con un `.in()` por tipo en vez de un
 * join de SQL -- funciona incluso para ítems dados de baja porque nunca se
 * borran de verdad (`activo = false`), siguen estando para el lookup. */
export async function listMovimientosStock(filtro: {
  tipo?: MovimientoTipo;
  itemTipo?: ItemType;
} = {}): Promise<MovimientoItem[]> {
  const supabase = createServerClient();
  let query = supabase
    .from("movimientos_stock")
    .select("item_type, item_id, fecha, detalle, usuario_nombre, tipo")
    .order("fecha", { ascending: false })
    .limit(200);
  if (filtro.tipo) query = query.eq("tipo", filtro.tipo);
  if (filtro.itemTipo) query = query.eq("item_type", filtro.itemTipo);
  const { data, error } = await query;
  if (error) throw error;

  const idsPorTipo: Record<ItemType, Set<string>> = {
    celular: new Set(),
    notebook: new Set(),
    repuesto: new Set(),
    otro: new Set(),
  };
  for (const m of data) idsPorTipo[m.item_type as ItemType].add(m.item_id);

  const [celularesMap, notebooksMap, repuestosMap, otrosMap] = await Promise.all([
    idsPorTipo.celular.size
      ? supabase
          .from("celulares")
          .select("id, modelo, almacenamiento")
          .in("id", [...idsPorTipo.celular])
          .then(({ data }) => new Map((data ?? []).map((e) => [e.id, `${e.modelo} ${e.almacenamiento ?? ""}`.trim()])))
      : Promise.resolve(new Map<string, string>()),
    idsPorTipo.notebook.size
      ? supabase
          .from("notebooks")
          .select("id, modelo, numero_serie")
          .in("id", [...idsPorTipo.notebook])
          .then(({ data }) => new Map((data ?? []).map((n) => [n.id, `${n.modelo} ${n.numero_serie ?? ""}`.trim()])))
      : Promise.resolve(new Map<string, string>()),
    idsPorTipo.repuesto.size
      ? supabase
          .from("repuestos")
          .select("id, nombre")
          .in("id", [...idsPorTipo.repuesto])
          .then(({ data }) => new Map((data ?? []).map((r) => [r.id, r.nombre])))
      : Promise.resolve(new Map<string, string>()),
    idsPorTipo.otro.size
      ? supabase
          .from("otros_items")
          .select("id, nombre")
          .in("id", [...idsPorTipo.otro])
          .then(({ data }) => new Map((data ?? []).map((o) => [o.id, o.nombre])))
      : Promise.resolve(new Map<string, string>()),
  ]);
  const nombrePorTipo: Record<ItemType, Map<string, string>> = {
    celular: celularesMap,
    notebook: notebooksMap,
    repuesto: repuestosMap,
    otro: otrosMap,
  };

  return data.map((m) => ({
    fecha: fmtDayMonth(m.fecha),
    hora: fmtTime(m.fecha),
    fechaISO: fechaISOAR(m.fecha),
    detalle: m.detalle,
    usuario: m.usuario_nombre,
    tipo: m.tipo as MovimientoTipo,
    itemTipo: m.item_type as ItemType,
    itemNombre: nombrePorTipo[m.item_type as ItemType].get(m.item_id) ?? "—",
  }));
}

/** Vende/regala (`egreso`) o devuelve (`ingreso`) stock de un producto de
 * «Otros» desde una venta. La regla vive en `movimientoStockOtro`
 * (lib/otros.ts): nunca deja stock negativo ni vende una unidad que no está
 * disponible. Deja el registro en `movimientos_stock`. */
export async function moverStockOtro(
  id: string,
  mov: { cantidad: number; serial?: string },
  sentido: "egreso" | "ingreso",
  detalle: string,
): Promise<void> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("otros_items").select(OTRO_COLS).eq("id", id).single();
  if (error) throw error;
  const otro = toOtro(data as unknown as OtroRow);
  const r = movimientoStockOtro(otro, mov, sentido);
  if (!r.ok) throw new Error(r.error);
  const { error: updError } = await supabase.from("otros_items").update(r.patch).eq("id", id);
  if (updError) throw updError;
  await addMovimiento("otro", id, detalle, sentido);
}
