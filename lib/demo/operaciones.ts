/** Operaciones puras sobre el `DemoState` (plan 014, paso 2): alta y baja de
 * venta sin React y sin Supabase. Replican el efecto de `createVenta`/
 * `deleteVenta` de `lib/db/ventas.ts` (contrato, no implementación): numerar
 * `V-<n>`, marcar celulares vendidos, descontar repuestos, snapshot ARS y
 * coherencia de los flags de movimiento. **No** generan movimientos de caja
 * ni de cuenta corriente reales (decisión 5 del plan). */

import type {
  CanjeEquipo,
  ClienteSeleccion,
  MedioPago,
  ModalidadVenta,
  Pago,
  Venta,
  VentaItem,
  VueltoVenta,
} from "@/lib/types";
import {
  conRecargoEnItems,
  margenVenta,
  montoConRecargo,
  preciosConDiferencia,
  preciosPorCobro,
  type ModoCobro,
} from "@/lib/ventas";
import { fechaDisplayDe, fechaISOLocal, type DemoState } from "@/lib/demo/seed";

export type CrearVentaDemoInput = {
  cliente: Exclude<ClienteSeleccion, { tipo: "libre" }>;
  vendedorId: string;
  vendedorNombre: string;
  procedencia?: string;
  modalidad: ModalidadVenta;
  items: VentaItem[];
  /** El valor de cada producto sale de lo cobrado (como `createVenta`). */
  cobro?: ModoCobro;
  /** Diferencia firmada (U$): >0 descuenta, <0 recarga. */
  ajusteUsd?: number;
  /** La venta entera es un regalo (total 0, sin pagos). */
  regalo?: boolean;
  /** Ignorados: se recalculan desde los ítems + diferencia. */
  totalUsd: number;
  pagos: (Pago & { canje?: CanjeEquipo })[];
  vuelto?: { cajaId: string; montoUsd: number; medio: MedioPago; item?: number };
  /** Aclaraciones libres (uso interno). */
  observaciones?: string;
  /** Lo que sobró, aceptado en el cartel «¿Seguro…?» (U$, < 0). */
  diferenciaAceptadaUsd?: number;
  margenPct: number;
  tipo: "venta" | "reparacion";
  dolarVenta: number;
};

/** Siguiente id `demo-cliente-<n>` libre (evita chocar con los del seed o con
 * altas previas). */
function proximoClienteId(clientes: DemoState["clientes"]): string {
  const max = clientes.reduce((m, c) => {
    const match = /^demo-cliente-(\d+)$/.exec(c.id);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `demo-cliente-${max + 1}`;
}

export function crearVentaDemo(
  state: DemoState,
  input: CrearVentaDemoInput,
  hoy: Date,
): { state: DemoState; venta: Venta } {
  const numero = state.contadorVentas + 1;
  const fechaISO = fechaISOLocal(hoy);

  // ── Cliente ── "nuevo" se persiste recién acá (misma promesa diferida que
  // `ClientePicker`); "existente" se resuelve contra la lista del store.
  let clientes = state.clientes;
  const seleccion = input.cliente;
  let clienteId: string;
  let clienteNombre: string;
  if (seleccion.tipo === "nuevo") {
    clienteId = proximoClienteId(state.clientes);
    clienteNombre = seleccion.nombre;
    clientes = [
      ...state.clientes,
      {
        id: clienteId,
        nombre: seleccion.nombre,
        telefono: seleccion.telefono ?? "",
        email: seleccion.email ?? "",
      },
    ];
  } else {
    clienteId = seleccion.id;
    clienteNombre =
      state.clientes.find((c) => c.id === seleccion.id)?.nombre ??
      seleccion.nombre;
  }

  // ── Pagos ── snapshot ARS igual que `createVenta`; el detalle de canje
  // nunca se persiste en `Venta.pagos`. Cuenta corriente se conserva como
  // pago (sin movimiento real), canje no debería llegar en demo.
  const pagos: Pago[] = input.pagos.map((pago) => {
    const { canje: _canje, ...resto } = pago;
    void _canje;
    const base: Pago = { ...resto, item: input.cobro === "junto" ? undefined : resto.item };
    if (base.caja === "ars" && base.cajaId) {
      return {
        ...base,
        montoArs: Math.round(
          montoConRecargo(base.montoUsd, base.recargoPct) * input.dolarVenta,
        ),
      };
    }
    return base;
  });

  const cajaVuelto = state.cajas.find((c) => c.id === input.vuelto?.cajaId);
  const vuelto: VueltoVenta | undefined =
    input.vuelto && cajaVuelto
      ? {
          ...input.vuelto,
          item: input.cobro === "junto" ? undefined : input.vuelto.item,
          caja: cajaVuelto.moneda,
          montoArs:
            cajaVuelto.moneda === "ars"
              ? Math.round(input.vuelto.montoUsd * input.dolarVenta)
              : undefined,
        }
      : undefined;
  const cobros = [
    ...input.pagos,
    ...(vuelto ? [{ montoUsd: -vuelto.montoUsd, item: vuelto.item }] : []),
  ];

  // ── Celulares vendidos y repuestos consumidos ──
  const celularIds = new Set(
    input.items.map((i) => i.celularId).filter((x): x is string => !!x),
  );
  const celulares = state.celulares.map((e): typeof e =>
    celularIds.has(e.id) ? { ...e, estado: "vendido" } : e,
  );

  const notebookIds = new Set(
    input.items.map((i) => i.notebookId).filter((x): x is string => !!x),
  );
  const notebooks = state.notebooks.map((n): typeof n =>
    notebookIds.has(n.id) ? { ...n, estado: "vendido" } : n,
  );

  const stockUsado = new Map<string, number>();
  for (const item of input.items) {
    for (const r of item.repuestos ?? []) {
      stockUsado.set(r.repuestoId, (stockUsado.get(r.repuestoId) ?? 0) + r.cantidad);
    }
  }
  const repuestos = state.repuestos.map((r): typeof r =>
    stockUsado.has(r.id)
      ? { ...r, stock: r.stock - (stockUsado.get(r.id) as number) }
      : r,
  );

  // Mismo criterio que `createVenta` (plan 026 revisado): regalo de la venta
  // entera, o regalos por ítem + descuento prorrateado (`preciosDeVenta`).
  const items = input.regalo
    ? input.items.map((item) => ({
        ...item,
        regalo: true,
        precioUsd: 0,
        precioListaUsd: undefined,
      }))
    : null;
  // Mismo criterio que `createVenta`: el faltante aceptado se reparte en los
  // ítems como el descuento (total = cobrado) y queda aparte en diferenciaUsd.
  const conDif = input.regalo
    ? null
    : input.cobro
      ? preciosPorCobro(input.items, cobros, input.cobro)
      : preciosConDiferencia(
        input.items,
        input.ajusteUsd ?? 0,
        cobros.reduce((a, p) => a + p.montoUsd, 0),
      );
  const itemsFinales = conRecargoEnItems(items ?? conDif!.items, pagos);
  const totalUsd = conDif ? conDif.totalUsd : 0;

  const venta: Venta = {
    id: `V-${numero}`,
    fecha: fechaDisplayDe(fechaISO),
    fechaISO,
    clienteId,
    cliente: clienteNombre,
    vendedorId: input.vendedorId,
    vendedor: input.vendedorNombre,
    procedencia: input.procedencia,
    modalidad: input.modalidad,
    items: itemsFinales,
    totalUsd,
    ajusteUsd: conDif ? conDif.ajusteUsd || undefined : undefined,
    regalo: input.regalo || undefined,
    observaciones: input.observaciones?.trim() || undefined,
    pagos,
    vuelto,
    // Una sola cotización por venta, como `createVenta`.
    cotizacion: input.dolarVenta > 0 ? input.dolarVenta : undefined,
    diferenciaUsd: conDif?.diferenciaUsd || undefined,
    margenPct: margenVenta(itemsFinales).margenPct ?? 0,
    tipo: input.tipo,
    tieneMovimientoCaja: pagos.some(
      (p) => p.medio !== "cuenta_corriente" && !!p.cajaId,
    ),
    tieneMovimientoCC: pagos.some((p) => p.medio === "cuenta_corriente"),
  };

  return {
    state: {
      ...state,
      ventas: [venta, ...state.ventas],
      celulares,
      notebooks,
      clientes,
      repuestos,
      contadorVentas: numero,
    },
    venta,
  };
}

export function eliminarVentaDemo(
  state: DemoState,
  id: string,
  opts: { restituirCelulares: boolean; restituirRepuestos: boolean },
): DemoState {
  const venta = state.ventas.find((v) => v.id === id);
  if (!venta) return state;

  let celulares = state.celulares;
  if (opts.restituirCelulares) {
    const ids = new Set(
      venta.items.map((i) => i.celularId).filter((x): x is string => !!x),
    );
    celulares = state.celulares.map((e): typeof e =>
      ids.has(e.id) ? { ...e, estado: "disponible" } : e,
    );
  }

  let notebooks = state.notebooks;
  if (opts.restituirCelulares) {
    const ids = new Set(
      venta.items.map((i) => i.notebookId).filter((x): x is string => !!x),
    );
    notebooks = state.notebooks.map((n): typeof n =>
      ids.has(n.id) ? { ...n, estado: "disponible" } : n,
    );
  }

  let repuestos = state.repuestos;
  if (opts.restituirRepuestos) {
    const devueltos = new Map<string, number>();
    for (const item of venta.items) {
      for (const r of item.repuestos ?? []) {
        devueltos.set(r.repuestoId, (devueltos.get(r.repuestoId) ?? 0) + r.cantidad);
      }
    }
    repuestos = state.repuestos.map((r): typeof r =>
      devueltos.has(r.id)
        ? { ...r, stock: r.stock + (devueltos.get(r.id) as number) }
        : r,
    );
  }

  return {
    ...state,
    ventas: state.ventas.filter((v) => v.id !== id),
    celulares,
    notebooks,
    repuestos,
  };
}
