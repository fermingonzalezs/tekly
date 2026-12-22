"use server";

import { revalidatePath } from "next/cache";
import { requireEscritura, requireRoleEscritura, setMemberNombre } from "@/lib/auth";
import type { AuthResult } from "@/lib/auth/types";
import { resolveCliente } from "@/lib/db/clientes";
import { registrarCambio, type RegistrarCambioInput } from "@/lib/db/cambios";
import {
  createVenta,
  deleteVenta,
  listUsuariosVenta,
  preciosDelStock,
  setVentaContabilizada,
  type DeleteVentaOpts,
} from "@/lib/db/ventas";
import { errorPrecioFinal } from "@/lib/precios";
import { errorAjuste, resolverVendedor } from "@/lib/ventas";
import { resolveTiendaId } from "@/lib/db/tiendas";
import { getNegocio } from "@/lib/db/configuracion";
import {
  getTurno,
  liberarStockTurno,
  marcarTurnoVendido,
  pagoSenaTurno,
  reservarStockTurno,
} from "@/lib/db/turnos";
import { puedePasarAVenta } from "@/lib/turno-venta";
import type {
  CanjeEquipo,
  ClienteSeleccion,
  MedioPago,
  ModalidadVenta,
  Pago,
  TiendaSeleccion,
  VentaItem,
} from "@/lib/types";

export async function createVentaAction(input: {
  cliente: Exclude<ClienteSeleccion, { tipo: "libre" }>;
  vendedorId: string;
  vendedorNombre: string;
  /** Omitido = la tienda principal. */
  tienda?: TiendaSeleccion;
  procedencia?: string;
  modalidad: ModalidadVenta;
  /** Ítems con precio de lista (plan 026 revisado). */
  items: VentaItem[];
  /** Descuento sobre el total (U$, ≥ 0). Los regalos van por ítem. */
  ajusteUsd: number;
  /** La venta entera es un regalo (compatibilidad; Nueva venta ya no lo usa). */
  regalo?: boolean;
  /** Ignorados: `createVenta` recalcula total y margen. */
  totalUsd?: number;
  pagos: (Pago & { canje?: CanjeEquipo })[];
  /** Vuelto entregado: caja + monto en U$ (medio y moneda los pone la caja). */
  vuelto?: { cajaId: string; montoUsd: number; medio: MedioPago };
  /** Aclaraciones libres (uso interno). */
  observaciones?: string;
  /** Lo que sobró, aceptado en el cartel «¿Seguro…?» (U$, < 0). */
  diferenciaAceptadaUsd?: number;
  margenPct?: number;
  tipo: "venta" | "reparacion";
  dolarVenta: number;
  /** «Pasar a venta» desde un turno de la Agenda. */
  turnoId?: string;
}) {
  const user = await requireEscritura();

  // Turno de origen: se lee de la base (RLS = de la org) y se pasa a venta
  // una sola vez. Su seña ya está en caja: cuenta como pagada.
  const turno = input.turnoId ? await getTurno(input.turnoId) : undefined;
  if (turno && !puedePasarAVenta(turno)) {
    throw new Error("Este turno ya se pasó a una venta o está cancelado.");
  }

  // Precio final (21/12): cualquier rol lo elige en el modal; el precio del
  // stock es solo referencia. Se valida que el ítem siga en el stock y que el
  // monto sea válido. Un precio cargado en pesos se convierte acá con la
  // cotización de la venta (nunca se confía en el U$ que mande el modal).
  const items = input.items.map((item) => {
    if (item.regalo || item.precioArs === undefined) return { ...item, precioArs: undefined };
    if (!(item.precioArs > 0) || !(input.dolarVenta > 0)) {
      throw new Error(`El precio en pesos de «${item.detalle}» no es válido.`);
    }
    return { ...item, precioUsd: Math.round((item.precioArs / input.dolarVenta) * 100) / 100 };
  });
  for (const item of items) {
    const error = errorPrecioFinal(item.detalle, item.precioUsd);
    if (error) throw new Error(error);
  }
  const delStock = items.filter((i) => !i.regalo && (i.celularId || i.notebookId || i.otroId));
  if (delStock.length > 0) {
    const precios = await preciosDelStock(delStock);
    for (const item of delStock) {
      const clave = item.celularId
        ? "c:" + item.celularId
        : item.notebookId
          ? "n:" + item.notebookId
          : "o:" + item.otroId;
      if (!precios.get(clave)) throw new Error(`«${item.detalle}» ya no está en el stock.`);
    }
  }
  // Pago por ítem: el índice tiene que ser de un ítem de la venta (es solo
  // informativo, pero no se guarda uno inválido).
  const pagosValidos = input.pagos.map((p) =>
    p.item !== undefined && !(Number.isInteger(p.item) && p.item >= 0 && p.item < items.length)
      ? { ...p, item: undefined }
      : p,
  );

  // Plan 026 (revisado): la diferencia (descuento o recargo) se valida acá
  // además de en `createVenta`; el regalo es de la venta entera.
  if (items.length === 0) throw new Error("La venta necesita al menos un ítem.");
  if (!input.regalo) {
    const subtotal = items.reduce(
      (a, i) => a + Math.max(0, i.precioUsd) * i.cantidad,
      0,
    );
    const errorAjusteMsg = errorAjuste(subtotal, input.ajusteUsd ?? 0);
    if (errorAjusteMsg) throw new Error(errorAjusteMsg);
  }

  // Cualquier rol puede registrar la venta a nombre de otro usuario activo
  // de la organización o escribir el vendedor a mano. El nombre de un
  // usuario se toma de `profiles`, nunca del cliente.
  const vendedor = resolverVendedor(
    { vendedorId: input.vendedorId, vendedorNombre: input.vendedorNombre },
    await listUsuariosVenta(),
  );
  if (!vendedor.ok) throw new Error(vendedor.error);
  const { vendedorId, vendedorNombre } = vendedor;
  const tiendaId = await resolveTiendaId(input.tienda, (await getNegocio()).nombre);

  const cliente = await resolveCliente(input.cliente);

  const senaTurno = turno ? await pagoSenaTurno(turno, input.dolarVenta) : undefined;
  // Lo que el turno reservó vuelve al stock para que la venta lo descuente
  // una sola vez; si la venta falla, se vuelve a reservar.
  if (turno) await liberarStockTurno(turno);
  let venta: Awaited<ReturnType<typeof createVenta>>;
  try {
    venta = await createVenta({
    clienteId: cliente.id,
    cliente: cliente.nombre,
    vendedorId,
    vendedorNombre,
    tiendaId,
    procedencia: input.procedencia,
    modalidad: input.modalidad,
    items,
    ajusteUsd: input.ajusteUsd ?? 0,
    regalo: input.regalo,
    // `senaTurnoId` solo lo pone el server (pagoSenaTurno).
    pagos: pagosValidos.map(({ senaTurnoId: _ignorado, ...p }) => p),
    vuelto: input.vuelto,
    senaTurno,
    diferenciaAceptadaUsd: input.diferenciaAceptadaUsd ?? 0,
    observaciones: input.observaciones,
    tipo: input.tipo,
    dolarVenta: input.dolarVenta,
  });
  } catch (e) {
    if (turno) await reservarStockTurno(turno).catch(() => {});
    throw e;
  }
  if (turno) {
    await marcarTurnoVendido(turno.id, venta.id);
    revalidatePath("/agenda");
    revalidatePath("/dashboard");
  }
  revalidatePath("/ventas");
  revalidatePath("/inventario");
  revalidatePath("/cajas");
  revalidatePath("/cuentas-corrientes");
  revalidatePath("/compras");
  return venta;
}

export async function deleteVentaAction(id: string, opts: DeleteVentaOpts) {
  await requireRoleEscritura("admin");
  const aviso = await deleteVenta(id, opts);
  revalidatePath("/ventas");
  revalidatePath("/inventario");
  revalidatePath("/cajas");
  revalidatePath("/cuentas-corrientes");
  revalidatePath("/compras");
  revalidatePath("/dashboard");
  return aviso;
}

/** «Registrar cambio» de un producto fallado (ver `lib/db/cambios.ts`). */
export async function registrarCambioAction(input: RegistrarCambioInput) {
  await requireEscritura();
  const venta = await registrarCambio(input);
  revalidatePath("/ventas");
  revalidatePath("/inventario");
  revalidatePath("/cajas");
  revalidatePath("/dashboard");
  return venta;
}

/** Lápiz «Editar nombre de usuario» junto a Vendedor en Nueva venta: el admin
 * corrige el nombre de un usuario de la org sin ir a Configuración. Es el
 * mismo `setMemberNombre` (valida admin y que sea de su organización). */
export async function renombrarUsuarioAction(
  profileId: string,
  nombre: string,
): Promise<AuthResult> {
  const result = await setMemberNombre(profileId, nombre);
  if (!result.error) {
    revalidatePath("/ventas");
    revalidatePath("/configuracion");
  }
  return result;
}

/** Check «CONTAB» de la tabla de Ventas (solo admin). */
export async function setVentaContabilizadaAction(id: string, contabilizada: boolean) {
  await requireRoleEscritura("admin");
  await setVentaContabilizada(id, contabilizada);
  revalidatePath("/ventas");
}
