import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import { requireUser } from "@/lib/auth";
import { addMovimiento, getOtroItem, moverStockOtro } from "@/lib/db/inventario";
import { getVenta } from "@/lib/db/ventas";
import {
  costoTrasCambio,
  destinoDevuelto,
  errorCambio,
  unidadesConFallada,
  type DiferenciaTipo,
} from "@/lib/cambios";
import { margenVenta } from "@/lib/ventas";
import { precioOtroUsd } from "@/lib/precios";
import { vendible } from "@/lib/carrito-venta";
import { estadoUnidad } from "@/lib/otros";
import type { CambioItem, Venta } from "@/lib/types";

export type RegistrarCambioInput = {
  ventaId: string; // «V-1042»
  itemId: string; // venta_items.id
  cantidad: number;
  motivo: string;
  /** Lo que elige el usuario en el buscador: qué unidad del stock se lleva. */
  nuevo: { celularId?: string; notebookId?: string; otroId?: string; otroSerial?: string; detalle: string };
  diferencia: { tipo: DiferenciaTipo; usd: number; cajaId?: string };
  dolarVenta: number;
};

/** La unidad de reemplazo leída del stock (nunca del cliente): costo, precio,
 * serie y si se puede vender. */
async function leerReemplazo(n: RegistrarCambioInput["nuevo"], dolar: number): Promise<CambioItem> {
  const supabase = createServerClient();
  const detalle = n.detalle.trim().slice(0, 200) || "Producto";
  if (n.celularId) {
    const { data, error } = await supabase
      .from("celulares")
      .select("id, imei, estado, costo_usd, precio_usd, activo")
      .eq("id", n.celularId)
      .single();
    if (error) throw error;
    if (!data.activo || !["disponible", "deposito", "reservado"].includes(data.estado)) {
      throw new Error("El celular de reemplazo ya no está disponible.");
    }
    return {
      detalle, categoria: "celular", celularId: data.id, serial: data.imei ?? undefined,
      precioUsd: Number(data.precio_usd), costoUsd: data.costo_usd != null ? Number(data.costo_usd) : undefined,
    };
  }
  if (n.notebookId) {
    const { data, error } = await supabase
      .from("notebooks")
      .select("id, numero_serie, estado, costo_usd, precio_usd, activo")
      .eq("id", n.notebookId)
      .single();
    if (error) throw error;
    if (!data.activo || !["disponible", "deposito", "reservado"].includes(data.estado)) {
      throw new Error("La notebook de reemplazo ya no está disponible.");
    }
    return {
      detalle, categoria: "notebook", notebookId: data.id, serial: data.numero_serie ?? undefined,
      precioUsd: Number(data.precio_usd), costoUsd: data.costo_usd != null ? Number(data.costo_usd) : undefined,
    };
  }
  if (n.otroId) {
    const o = await getOtroItem(n.otroId);
    if (o.serializado) {
      const u = o.unidades.find((x) => x.serial === n.otroSerial && vendible(estadoUnidad(x)));
      if (!u) {
        throw new Error("La unidad de reemplazo ya no está disponible.");
      }
      return {
        detalle, categoria: "otro", otroId: o.id, otroSerial: u.serial, serial: u.serial,
        precioUsd: precioOtroUsd(o, dolar), costoUsd: u.costoUsd,
      };
    }
    return { detalle, categoria: "otro", otroId: o.id, precioUsd: precioOtroUsd(o, dolar), costoUsd: o.costoUsd };
  }
  throw new Error("Elegí el producto de reemplazo.");
}

/**
 * Registra el cambio de un producto fallado (ver `lib/cambios.ts`):
 * 1. valida todo y lee del stock el reemplazo;
 * 2. guarda el cambio (`cambios_venta`);
 * 3. saca el reemplazo del stock y devuelve el fallado (serializado →
 *    «fallado»; por cantidad → movimiento de baja, no vuelve);
 * 4. la línea de la venta pasa al reemplazo (si se cambia una parte de una
 *    línea por cantidad, se parte en dos) y se recalcula el margen;
 * 5. la diferencia, si hay, entra o sale por caja.
 * No es una transacción real (igual que `createVenta`): todo lo validable se
 * valida antes de escribir.
 */
export async function registrarCambio(input: RegistrarCambioInput): Promise<Venta> {
  const user = await requireUser();
  const supabase = createServerClient();
  const venta = await getVenta(input.ventaId);
  if (!venta) throw new Error("No se encontró la venta.");
  const item = venta.items.find((i) => i.itemId === input.itemId);
  if (!item) throw new Error("No se encontró el producto en la venta.");

  const nuevo = await leerReemplazo(input.nuevo, input.dolarVenta);
  const err = errorCambio({ item, nuevo, cantidad: input.cantidad, motivo: input.motivo, diferencia: input.diferencia });
  if (err) throw new Error(err);

  let caja: { id: string; moneda: "usd" | "ars"; medio_pago: string } | null = null;
  if (input.diferencia.tipo !== "ninguna") {
    const { data, error } = await supabase
      .from("cajas")
      .select("id, moneda, medio_pago, activa")
      .eq("id", input.diferencia.cajaId!)
      .maybeSingle();
    if (error) throw error;
    if (!data || !data.activa) throw new Error("Elegí una caja activa para la diferencia.");
    if (data.moneda === "ars" && !(input.dolarVenta > 0)) throw new Error("Falta la cotización del dólar.");
    caja = data;
  }

  const { data: ventaRow, error: vErr } = await supabase
    .from("ventas")
    .select("id")
    .eq("numero", Number(venta.id.replace(/^V-/, "")))
    .single();
  if (vErr) throw vErr;

  const devuelto: CambioItem = {
    detalle: item.detalle,
    categoria: item.celularId ? "celular" : item.notebookId ? "notebook" : "otro",
    serial: item.serial,
    celularId: item.celularId,
    notebookId: item.notebookId,
    otroId: item.otroId,
    otroSerial: item.otroSerial,
    precioUsd: item.precioUsd,
    costoUsd: item.costoUsd,
  };
  const destino = destinoDevuelto(item);
  const diferenciaUsd = input.diferencia.tipo === "ninguna" ? 0 : Math.round(input.diferencia.usd * 100) / 100;

  // 2. El cambio.
  const { data: cambio, error: cErr } = await supabase
    .from("cambios_venta")
    .insert({
      venta_id: ventaRow.id,
      venta_item_id: input.itemId,
      motivo: input.motivo.trim().slice(0, 500),
      usuario_id: user.id,
      usuario_nombre: user.nombre,
      cantidad: input.cantidad,
      devuelto,
      nuevo,
      destino,
      diferencia_tipo: input.diferencia.tipo,
      diferencia_usd: diferenciaUsd,
    })
    .select("id")
    .single();
  if (cErr) throw cErr;

  const ref = `cambio en ${venta.id}`;
  // 3a. El reemplazo sale del stock.
  if (nuevo.celularId) {
    const { error } = await supabase.from("celulares").update({ estado: "vendido" }).eq("id", nuevo.celularId);
    if (error) throw error;
    await addMovimiento("celular", nuevo.celularId, `Sale por ${ref} (reemplazo)`, "egreso");
  } else if (nuevo.notebookId) {
    const { error } = await supabase.from("notebooks").update({ estado: "vendido" }).eq("id", nuevo.notebookId);
    if (error) throw error;
    await addMovimiento("notebook", nuevo.notebookId, `Sale por ${ref} (reemplazo)`, "egreso");
  } else if (nuevo.otroId) {
    await moverStockOtro(
      nuevo.otroId,
      { cantidad: input.cantidad, serial: nuevo.otroSerial },
      "egreso",
      `Sale por ${ref} (reemplazo)`,
    );
  }

  // 3b. Lo que vuelve.
  const motivo = input.motivo.trim();
  if (item.celularId) {
    const { error } = await supabase.from("celulares").update({ estado: "fallado" }).eq("id", item.celularId);
    if (error) throw error;
    await addMovimiento("celular", item.celularId, `Vuelve por ${ref} · fallado: ${motivo}`, "ingreso");
  } else if (item.notebookId) {
    const { error } = await supabase.from("notebooks").update({ estado: "fallado" }).eq("id", item.notebookId);
    if (error) throw error;
    await addMovimiento("notebook", item.notebookId, `Vuelve por ${ref} · fallado: ${motivo}`, "ingreso");
  } else if (item.otroId && item.otroSerial) {
    const o = await getOtroItem(item.otroId);
    const unidades = unidadesConFallada(o, item.otroSerial);
    if (unidades) {
      const { error } = await supabase.from("otros_items").update({ unidades }).eq("id", item.otroId);
      if (error) throw error;
    }
    await addMovimiento("otro", item.otroId, `Unidad ${item.otroSerial} vuelve por ${ref} · fallada: ${motivo}`, "ingreso");
  } else if (item.otroId) {
    // Por cantidad: no vuelve al stock, queda registrado.
    await addMovimiento(
      "otro",
      item.otroId,
      `${input.cantidad} u. fallada${input.cantidad > 1 ? "s" : ""} descartada${input.cantidad > 1 ? "s" : ""} por ${ref}: ${motivo}`,
      "baja",
    );
  }

  // 4. La línea de la venta pasa al reemplazo.
  const costo = costoTrasCambio(nuevo, devuelto, destino);
  const lineaNueva = {
    detalle: nuevo.detalle,
    costo_usd: costo ?? null,
    celular_id: nuevo.celularId ?? null,
    notebook_id: nuevo.notebookId ?? null,
    otro_id: nuevo.otroId ?? null,
    otro_serial: nuevo.otroSerial ?? null,
    categoria: nuevo.categoria,
  };
  if (input.cantidad === item.cantidad) {
    const { error } = await supabase.from("venta_items").update(lineaNueva).eq("id", input.itemId);
    if (error) throw error;
  } else {
    // Cambio parcial de una línea por cantidad: la original queda con lo que
    // no se cambió y se suma una línea con el reemplazo, al mismo precio.
    const { error: e1 } = await supabase
      .from("venta_items")
      .update({ cantidad: item.cantidad - input.cantidad })
      .eq("id", input.itemId);
    if (e1) throw e1;
    const { error: e2 } = await supabase.from("venta_items").insert({
      venta_id: ventaRow.id,
      ...lineaNueva,
      cantidad: input.cantidad,
      precio_usd: item.precioUsd,
      precio_lista_usd: item.precioListaUsd ?? null,
      regalo: !!item.regalo,
    });
    if (e2) throw e2;
  }
  const actualizada = await getVenta(venta.id);
  if (actualizada) {
    const { error } = await supabase
      .from("ventas")
      .update({ margen_pct: margenVenta(actualizada.items).margenPct ?? 0 })
      .eq("id", ventaRow.id);
    if (error) throw error;
  }

  // 5. Diferencia por caja.
  if (caja && diferenciaUsd > 0) {
    const monto = caja.moneda === "ars" ? Math.round(diferenciaUsd * input.dolarVenta) : diferenciaUsd;
    const { error } = await supabase.from("movimientos_caja").insert({
      caja_id: caja.id,
      concepto: `Cambio ${venta.id} · ${input.diferencia.tipo === "cobra" ? "diferencia cobrada" : "diferencia devuelta"} · ${venta.cliente}`,
      medio_pago: caja.medio_pago,
      tipo: input.diferencia.tipo === "cobra" ? "ingreso" : "egreso",
      monto,
      cotizacion: input.dolarVenta > 0 ? input.dolarVenta : null,
      usuario_id: user.id,
      usuario_nombre: user.nombre,
      venta_id: ventaRow.id,
      cambio_id: cambio.id,
      etiqueta: "cambio",
    });
    if (error) throw error;
  }

  return (await getVenta(venta.id))!;
}
