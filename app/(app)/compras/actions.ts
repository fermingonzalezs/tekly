"use server";

import { revalidatePath } from "next/cache";
import { requireRoleEscritura } from "@/lib/auth";
import { createCompra, marcarRecibida, deleteCompra, pasarCanjeAlStock } from "@/lib/db/compras";
import type { CelularInput } from "@/lib/db/inventario";
import type { ItemCompraStock } from "@/lib/compras";
import type { Compra, CompraItem, MedioPago } from "@/lib/types";
import {
  lecturasIaCompraDelMes,
  lecturasIaIlimitadas,
  registrarLecturaIa,
  ultimaLecturaIa,
} from "@/lib/db/ia-lecturas";
import { estructurarTextoConIa } from "@/lib/ia/importacion";
import { cupoIaCompra, validarTextoIa, type CupoIaCompra } from "@/lib/ia-lecturas";
import { ENTIDADES_COMPRA, type EntidadCompra } from "@/lib/compras-ia";

export async function createCompraAction(data: {
  proveedor: string;
  items: CompraItem[];
  totalUsd: number;
  medioPago: MedioPago;
  cajaId?: string;
  montoArs?: number;
  cotizacion?: number;
  /** Plan 025: con esto la compra sube al stock (el server recalcula
   * `items`/`totalUsd`). */
  stock?: ItemCompraStock[];
  costosAdicionalesUsd?: number;
  notas?: string;
}): Promise<{ ok: true; compra: Compra } | { ok: false; error: string }> {
  const user = await requireRoleEscritura("admin", "tecnico");
  try {
    // Desde la pantalla de Compras siempre es compra a proveedor (los canjes
    // los crea solo Nueva venta), y el proveedor es obligatorio.
    if (!data.proveedor?.trim()) return { ok: false, error: "El proveedor es obligatorio." };
    const compra = await createCompra({ ...data, origen: "proveedor", usuarioNombre: user.nombre });
    revalidatePath("/compras");
    revalidatePath("/cajas");
    if (data.stock) revalidatePath("/inventario");
    return { ok: true, compra };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo guardar la compra." };
  }
}

export async function marcarRecibidaAction(id: string) {
  await requireRoleEscritura("admin", "tecnico");
  const compra = await marcarRecibida(id);
  revalidatePath("/compras");
  return compra;
}

export async function deleteCompraAction(
  id: string,
  opciones: { eliminarMovimientoCaja: boolean; quitarDelStock: boolean },
) {
  await requireRoleEscritura("admin");
  const res = await deleteCompra(id, opciones);
  revalidatePath("/compras");
  revalidatePath("/cajas");
  if (opciones.quitarDelStock) revalidatePath("/inventario");
  return res;
}

/** Pasa al inventario un celular recibido en canje (elige la variante
 * recién acá). Mismos roles que crear una compra. */
export async function pasarCanjeAlStockAction(
  compraId: string,
  celular: CelularInput,
): Promise<{ ok: true; celularId: string } | { ok: false; error: string }> {
  const user = await requireRoleEscritura("admin", "tecnico");
  try {
    const { celularId } = await pasarCanjeAlStock(compraId, celular, user.nombre);
    revalidatePath("/compras");
    revalidatePath("/inventario");
    return { ok: true, celularId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "No se pudo pasar al stock." };
  }
}

export type LecturaCompraResult =
  | { ok: true; filas: Record<string, string>[]; cupo: CupoIaCompra }
  | { ok: false; error: string; cupo?: CupoIaCompra };

/** «Leer con IA» de Nueva compra: devuelve filas crudas que se revisan en la
 * tabla editable y recién entran al guardar la compra. Cupo mensual por plan;
 * solo cuenta una lectura que salió bien. Nunca tira: un error acá no puede
 * hacer perder la compra que se está cargando. */
export async function leerCompraConIaAction(
  entidad: EntidadCompra,
  texto: string,
): Promise<LecturaCompraResult> {
  const user = await requireRoleEscritura("admin", "tecnico");
  try {
    if (!ENTIDADES_COMPRA.includes(entidad)) return { ok: false, error: "Tipo inválido." };
    const [usadas, ilimitadas] = await Promise.all([lecturasIaCompraDelMes(), lecturasIaIlimitadas()]);
    const cupo = cupoIaCompra(user.suscripcion.plan, usadas, ilimitadas);
    if (cupo.restantes === 0) {
      return {
        ok: false,
        error: "Tu organización ya usó las lecturas con IA de este mes. Se renuevan el día 1.",
        cupo,
      };
    }
    const errorTexto = validarTextoIa(texto);
    if (errorTexto) return { ok: false, error: errorTexto, cupo };

    const lectura = await estructurarTextoConIa(entidad, texto.trim(), "compra");
    if (!lectura.ok) return { ok: false, error: lectura.error, cupo };
    if (lectura.filas.length === 0) {
      return { ok: false, error: `No se encontraron ${entidad} en el texto.`, cupo };
    }
    await registrarLecturaIa({
      organizationId: user.organizationId,
      usuarioId: user.id,
      entidad,
      origen: "compra",
      filas: lectura.filas,
      inputTokens: lectura.inputTokens,
      outputTokens: lectura.outputTokens,
    });
    return {
      ok: true,
      filas: lectura.filas,
      cupo: cupoIaCompra(user.suscripcion.plan, usadas + 1, ilimitadas),
    };
  } catch (err) {
    console.error("[compras/leer-con-ia]", err);
    return { ok: false, error: "No se pudo leer el texto. Probá de nuevo." };
  }
}

/** Trae de nuevo la última lectura de Nueva compra (no gasta cupo). */
export async function retomarLecturaCompraAction(
  entidad: EntidadCompra,
): Promise<Record<string, string>[] | null> {
  await requireRoleEscritura("admin", "tecnico");
  if (!ENTIDADES_COMPRA.includes(entidad)) return null;
  return ultimaLecturaIa(entidad, "compra").catch(() => null);
}
