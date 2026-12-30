import type { CategoriaInventario } from "@/lib/types";
import { nombreTipo } from "@/lib/categorias";
/** Lógica pura del form de "Nueva venta" -- sin Supabase, testeable sin
 * red. Extraída de `app/ventas/page.tsx` (antes vivía inline en el
 * componente del modal). */

import type { CelularStatus, MedioPagoVenta, ModalidadVenta, Pago, Venta, VentaItem, Vendedor } from "@/lib/types";
import { fmtArs, fmtUsd } from "@/lib/format";
import { hoyISO } from "@/lib/date-presets";
import { diferenciaDeVenta, textoDeMonto } from "@/lib/precios";

export type PagoDraft = { montoUsd: number };

export type Rubro = NonNullable<VentaItem["categoria"]>;

/** Nombres por defecto de los rubros. Celulares/Notebooks toman el nombre que
 * eligió la tienda con `rubroLabels(categorias)` (plan 030); `otro` agrupa
 * todas las categorías de «Otros». */
export const RUBRO_LABEL: Record<Rubro, string> = {
  celular: "Celulares",
  notebook: "Notebooks",
  servicio: "Reparaciones",
  otro: "Otros productos",
  libre: "Ítems libres",
};

export type RubroLabels = Record<Rubro, string>;

/** Rubros con los nombres de Celulares/Notebooks de la tienda. */
export function rubroLabels(categorias: CategoriaInventario[]): RubroLabels {
  return {
    ...RUBRO_LABEL,
    celular: nombreTipo(categorias, "celular"),
    notebook: nombreTipo(categorias, "notebook"),
  };
}

export const RUBRO_ORDEN = Object.keys(RUBRO_LABEL) as Rubro[];

/** Ventas de antes de trackear `VentaItem.categoria` sólo permiten inferir
 * con certeza el caso "celular" (tiene `celularId`); el resto cae en "Otros"
 * en vez de adivinar servicio/producto/libre. Compartida entre
 * `ventasPorRubro` (dashboard) y `margenPorTipo` (analíticas) -- una sola
 * fuente de verdad para el rubro de un ítem. */
/** `false` para un pago en canje («Mercadería») o a cuenta corriente: son
 * los dos medios que **no** son una caja ni generan `movimientos_caja`
 * (plan 020). La caja real la elige el usuario, va en `cajaId`. */
export function pagoGeneraMovimientoCaja(p: Pick<Pago, "medio" | "senaTurnoId">): boolean {
  // La seña de un turno ya entró a caja al agendarlo.
  return p.medio !== "cuenta_corriente" && p.medio !== "canje" && !p.senaTurnoId;
}

/** El celular que entró por un canje solo se puede dar de baja al eliminar
 * la venta si sigue `en_revision` o `disponible`: si ya se vendió, reservó
 * o extravió, se conserva (plan 020). */
export function celularCanjeBorrable(estado: CelularStatus): boolean {
  return estado === "en_revision" || estado === "disponible" || estado === "deposito";
}

export function categoriaDe(item: VentaItem): Rubro {
  return item.categoria ?? (item.celularId ? "celular" : "libre");
}

/** % de margen sobre precio -- 0 si no hay precio (evita división por 0). */
export function calcularMargenPct(totalPrecio: number, totalCosto: number): number {
  if (totalPrecio <= 0) return 0;
  return ((totalPrecio - totalCosto) / totalPrecio) * 100;
}

/** Lo que falta (positivo) o sobra (negativo) para cubrir el total con los
 * pagos cargados hasta ahora, descontado el vuelto que se le devolvió al
 * cliente (Σ pagos − vuelto = cobrado). Redondeado a centavos. */
export function calcularRestante(
  totalPrecio: number,
  pagos: PagoDraft[],
  vueltoUsd = 0,
): number {
  return Math.round((totalPrecio - cobradoNeto(pagos, vueltoUsd)) * 100) / 100;
}

/** Lo que realmente quedó de la venta: Σ pagos − vuelto (U$, sin recargo). */
export function cobradoNeto(pagos: PagoDraft[], vueltoUsd = 0): number {
  const pagado = pagos.reduce((a, p) => a + p.montoUsd, 0);
  return Math.round((pagado - Math.max(0, vueltoUsd)) * 100) / 100;
}

/** Valida el vuelto de una venta: monto > 0 y no más que lo pagado (no se
 * puede devolver más de lo que entró). `null` = válido o sin vuelto. */
export function errorVuelto(
  vuelto: { montoUsd: number; cajaId?: string } | undefined,
  pagos: PagoDraft[],
): string | null {
  if (!vuelto) return null;
  if (!Number.isFinite(vuelto.montoUsd) || vuelto.montoUsd <= 0)
    return "Completá el monto del vuelto";
  if (!vuelto.cajaId) return "Elegí de qué caja sale el vuelto";
  const pagado = pagos.reduce((a, p) => a + p.montoUsd, 0);
  if (vuelto.montoUsd > pagado + 0.005) return "El vuelto no puede superar lo que pagó el cliente";
  return null;
}

/** Montos por medio de una venta con el vuelto restado de su medio (para
 * «Ingresos por medio de pago»: lo que se devolvió no es ingreso). */
export function montosPorMedio(
  v: Pick<Venta, "pagos" | "vuelto">,
): { medio: MedioPagoVenta; montoUsd: number }[] {
  const out: { medio: MedioPagoVenta; montoUsd: number }[] = v.pagos.map((p) => ({
    medio: p.medio,
    montoUsd: p.montoUsd,
  }));
  if (v.vuelto) out.push({ medio: v.vuelto.medio, montoUsd: -v.vuelto.montoUsd });
  return out;
}

/** Texto del monto del vuelto ya guardado (mismo criterio que
 * `montoPagoLabel`: el snapshot en pesos, nunca recalculado). */
export function montoVueltoLabel(v: NonNullable<Venta["vuelto"]>): string {
  return montoDobleLabel(montoDobleVuelto(v));
}

/** Un monto ya cobrado/devuelto: siempre en U$ y, si entró/salió por una
 * caja en pesos, también los pesos reales (snapshot, nunca recalculado). En
 * pantalla va U$ arriba y «($ …)» abajo, más chico (`MontoDoble`). */
export type MontoDoble = { usd: number; ars?: number };

/** U$ que representa un pago (recargo incluido, igual que `montoArs`) y los
 * pesos que se cobraron de verdad, si fue a una caja ARS. */
export function montoDoblePago(p: Pick<Pago, "montoUsd" | "recargoPct" | "montoArs">): MontoDoble {
  const usd = montoConRecargo(p.montoUsd, p.recargoPct);
  return p.montoArs !== undefined ? { usd, ars: p.montoArs } : { usd };
}

export function montoDobleVuelto(v: Pick<NonNullable<Venta["vuelto"]>, "montoUsd" | "montoArs">): MontoDoble {
  return v.montoArs !== undefined ? { usd: v.montoUsd, ars: v.montoArs } : { usd: v.montoUsd };
}

/** Lo que se cobró de verdad, solo en su moneda («$ 2.166.759» / «U$ 1.470»):
 * así va en el recibo del cliente. */
export function montoCobradoLabel(m: MontoDoble): string {
  return m.ars !== undefined ? fmtArs(m.ars) : fmtUsd(m.usd);
}

/** Precio de lista unitario de un ítem para el recibo: el del stock (el
 * mayorista si la venta fue mayorista) o, si no hay, el que guardó la venta. */
function precioDeRecibo(i: VentaItem, v: Pick<Venta, "modalidad" | "cambios">): number {
  const guardado = i.precioListaUsd ?? i.precioUsd;
  // Tras un cambio, la línea apunta al equipo nuevo: su precio no es el de la venta.
  if (v.cambios?.length) return guardado;
  const stock =
    (v.modalidad === "mayorista" ? i.precioStockMayoristaUsd : undefined) ?? i.precioStockUsd;
  if (!stock || stock <= 0) return guardado;
  // Un producto por cantidad puede haber aumentado después de la venta: nunca
  // se imprime un precio más alto que el que se cargó.
  return i.celularId || i.notebookId ? stock : Math.min(stock, guardado);
}

/**
 * Montos del recibo de una venta: cada producto a su precio de lista. Lo que
 * se cobró por encima (ej. redondeo en pesos) no se muestra como recargo: se
 * ve en «Forma de pago» con el monto real. Lo que se cobró por debajo va como
 * descuento, para que el total cierre.
 */
export function montosRecibo(
  v: Pick<Venta, "items" | "totalUsd" | "regalo" | "modalidad" | "cambios">,
): { unitarios: number[]; descuentoUsd: number; totalUsd: number } {
  if (v.regalo) return { unitarios: v.items.map(() => 0), descuentoUsd: 0, totalUsd: 0 };
  const unitarios = v.items.map((i) => (i.regalo ? 0 : precioDeRecibo(i, v)));
  const subtotal = v.items.reduce((a, i, k) => a + i.cantidad * unitarios[k], 0);
  const descuento = subtotal - v.totalUsd;
  // Menos de medio dólar es redondeo: el recibo no muestra centavos.
  return descuento >= 0.5
    ? { unitarios, descuentoUsd: descuento, totalUsd: v.totalUsd }
    : { unitarios, descuentoUsd: 0, totalUsd: subtotal };
}

/** «U$ 50 ($ 72.500)» -- versión de una línea (recibos, `title`). */
export function montoDobleLabel(m: MontoDoble): string {
  return m.ars !== undefined ? `${fmtUsd(m.usd)} (${fmtArs(m.ars)})` : fmtUsd(m.usd);
}

/** Cotización con la que se cobró un pago. Se guarda **una vez por venta**
 * (`ventas.cotizacion`); un pago solo trae la suya si es de antes de esa
 * columna o la seña de un turno (se cobró otro día, a otro dólar). */
export function cotizacionDePago(
  p: Pick<Pago, "cotizacion" | "senaTurnoId">,
  cotizacionVenta: number | undefined,
): number | undefined {
  if (p.senaTurnoId && p.cotizacion) return p.cotizacion;
  return cotizacionVenta ?? p.cotizacion;
}

/** La venta tiene algún monto en pesos (pago o vuelto) → vale mostrar su
 * cotización. */
export function ventaTienePesos(v: Pick<Venta, "pagos" | "vuelto">): boolean {
  return v.pagos.some((p) => p.montoArs !== undefined) || v.vuelto?.montoArs !== undefined;
}

/** Ajusta el último pago para que la suma cierre exacto con el total
 * (botón "Saldar"). No deja el monto negativo. */
export function saldarUltimoPago<T extends PagoDraft & { medio?: string }>(
  pagos: T[],
  restante: number,
): T[] {
  // El pago en canje no se ajusta: su monto es el precio de compra del
  // equipo recibido (se edita en su modal). Se salda el último de los otros.
  let idx = -1;
  for (let i = pagos.length - 1; i >= 0; i--) {
    if (pagos[i].medio !== "canje") {
      idx = i;
      break;
    }
  }
  if (idx === -1) return pagos;
  const monto = Math.max(0, Math.round((pagos[idx].montoUsd + restante) * 100) / 100);
  return pagos.map((p, i) => (i === idx ? { ...p, montoUsd: monto } : p));
}

/** Monto real cobrado/movido por un pago con recargo -- `montoUsd` sigue
 * siendo la parte del total de la venta que ese pago cubre (no cambia
 * `calcularRestante`/`saldarUltimoPago`); esto es solo lo que el medio con
 * recargo hace pagar de más por arriba, para el movimiento de caja/cuenta
 * corriente que genera y para el aviso en "Nueva venta". */
export function montoConRecargo(montoUsd: number, recargoPct: number | undefined): number {
  if (!recargoPct) return montoUsd;
  return Math.round(montoUsd * (1 + recargoPct / 100) * 100) / 100;
}

/** Lo que el recargo de los medios sumó por arriba del total de la venta (U$). */
export function recargoDePagos(pagos: Pick<Pago, "montoUsd" | "recargoPct">[]): number {
  const extra = pagos.reduce((a, p) => a + montoConRecargo(p.montoUsd, p.recargoPct) - p.montoUsd, 0);
  return Math.round(extra * 100) / 100;
}

/** Reparte el recargo de los pagos en los ítems (`recargoUsd`), para que sume a
 * la ganancia de cada uno: el de un pago cargado en un ítem va a ese ítem; el
 * de un pago general, prorrateado por precio entre los que no son regalo. */
export function conRecargoEnItems<
  T extends Pick<VentaItem, "cantidad" | "precioUsd" | "regalo" | "recargoUsd">,
>(items: T[], pagos: Pick<Pago, "montoUsd" | "recargoPct" | "item">[]): T[] {
  if (recargoDePagos(pagos) === 0) return items;
  const extra = items.map(() => 0);
  const pesos = items.map((i) => (i.regalo ? 0 : i.precioUsd * i.cantidad));
  const base = pesos.reduce((a, n) => a + n, 0);
  for (const p of pagos) {
    const r = recargoDePagos([p]);
    if (r === 0) continue;
    if (p.item !== undefined && items[p.item]) extra[p.item] += r;
    else if (base > 0) pesos.forEach((n, k) => (extra[k] += (r * n) / base));
  }
  return items.map((i, k) => (extra[k] > 0 ? { ...i, recargoUsd: extra[k] } : i));
}

/** Lo que dejó una línea: precio + recargo del medio de pago. Base única de la
 * ganancia y el margen en toda la app. */
export function ingresoItem(i: Pick<VentaItem, "cantidad" | "precioUsd" | "recargoUsd">): number {
  return i.precioUsd * i.cantidad + (i.recargoUsd ?? 0);
}

/** Pagos cargados en cada ítem (mismo orden que `items`), para mostrar cuánto
 * se cobró por cada uno. `null` si ninguno lo indica (ventas viejas, o todo con
 * seña/canje): ahí no se sabe y no se inventa un reparto. */
export function pagosPorItem(v: Pick<Venta, "items" | "pagos">): Pago[][] | null {
  const porItem = v.items.map((_, k) => v.pagos.filter((p) => p.item === k));
  return porItem.some((ps) => ps.length > 0) ? porItem : null;
}

/** Texto del monto de un pago ya guardado: U$ y, si fue en pesos, el
 * snapshot (`montoArs`, recargo incluido) entre paréntesis -- «U$ 50
 * ($ 72.500)». Una venta vieja sin snapshot queda en U$; nunca se recalcula
 * con la cotización de hoy. */
export function montoPagoLabel(p: Pago): string {
  return montoDobleLabel(montoDoblePago(p));
}

/** Margen de una venta: solo sobre los ítems con `costoUsd` cargado
 * (mismo criterio que `margenPorTipo` en lib/analiticas.ts). `null` si
 * ningún ítem tiene costo -- "sin dato", no 100 %. */
export function margenVenta<T extends Pick<VentaItem, "cantidad" | "precioUsd" | "costoUsd" | "recargoUsd">>(items: T[]): {
  costoUsd: number;
  gananciaUsd: number;
  margenPct: number | null;
} {
  let precio = 0;
  let costo = 0;
  let conCosto = false;
  for (const i of items) {
    if (i.costoUsd === undefined) continue;
    conCosto = true;
    precio += ingresoItem(i);
    costo += i.costoUsd * i.cantidad;
  }
  if (!conCosto) return { costoUsd: 0, gananciaUsd: 0, margenPct: null };
  return {
    costoUsd: costo,
    gananciaUsd: precio - costo,
    margenPct: precio > 0 ? ((precio - costo) / precio) * 100 : 0,
  };
}

/** Costo unitario efectivo de un ítem de venta: su costo propio más los
 * repuestos usados (al costo del repuesto, repartido por la cantidad del
 * ítem). `undefined` = sin dato: ni costo propio ni repuestos con costo
 * conocido -- así un servicio o un ítem libre sin costo cargado no cuenta
 * como 100 % de margen. */
export function costoUnitarioItem(
  item: Pick<VentaItem, "costoUsd" | "cantidad" | "repuestos">,
  costoRepuesto: (repuestoId: string) => number | undefined,
): number | undefined {
  let repuestos = 0;
  let conRepuestos = false;
  for (const r of item.repuestos ?? []) {
    const c = costoRepuesto(r.repuestoId);
    if (c === undefined) continue;
    conRepuestos = true;
    repuestos += c * r.cantidad;
  }
  if (!conRepuestos) return item.costoUsd;
  const unitario = (item.costoUsd ?? 0) + repuestos / Math.max(1, item.cantidad);
  return Math.round(unitario * 100) / 100;
}

/** Margen agregado de un conjunto de ventas, ponderado por facturación:
 * Σ ganancia / Σ precio, solo ítems con costo. `null` si ninguna tiene
 * costos cargados. Acepta cualquier objeto con `items` -- lo usan tanto
 * `Venta[]` como el resumen liviano del server (plan 007). */
export function margenPonderado(
  ventas: { items: { cantidad: number; precioUsd: number; costoUsd?: number; recargoUsd?: number }[] }[],
): number | null {
  let precio = 0;
  let ganancia = 0;
  let conCosto = false;
  for (const v of ventas) {
    for (const i of v.items) {
      if (i.costoUsd === undefined) continue;
      conCosto = true;
      precio += ingresoItem(i);
      ganancia += ingresoItem(i) - i.costoUsd * i.cantidad;
    }
  }
  if (!conCosto) return null;
  return precio > 0 ? (ganancia / precio) * 100 : 0;
}

// ───────────────────── Minorista / mayorista ─────────────────────

export const MODALIDAD_LABEL: Record<ModalidadVenta, string> = {
  minorista: "Minorista",
  mayorista: "Mayorista",
};

/** Orden fijo de las modalidades (minorista primero: es el default). */
export const MODALIDADES: ModalidadVenta[] = ["minorista", "mayorista"];

export type ResumenModalidad = {
  modalidad: ModalidadVenta;
  label: string;
  facturacion: number;
  operaciones: number;
  ticketPromedio: number;
  /** Ponderado por facturación (`margenPonderado`); null = sin costos cargados. */
  margenPct: number | null;
  /** % de la facturación total del conjunto (0 si no hay facturación). */
  pct: number;
};

/** Facturación, operaciones, ticket promedio y margen por modalidad. Siempre
 * devuelve las dos modalidades (en `MODALIDADES`), aunque una no tenga ventas. */
export function resumenPorModalidad(
  ventas: {
    modalidad: ModalidadVenta;
    totalUsd: number;
    items: { cantidad: number; precioUsd: number; costoUsd?: number }[];
  }[],
): ResumenModalidad[] {
  const total = ventas.reduce((a, v) => a + v.totalUsd, 0);
  return MODALIDADES.map((modalidad) => {
    const deEsta = ventas.filter((v) => v.modalidad === modalidad);
    const facturacion = deEsta.reduce((a, v) => a + v.totalUsd, 0);
    const operaciones = deEsta.length;
    return {
      modalidad,
      label: MODALIDAD_LABEL[modalidad],
      facturacion,
      operaciones,
      ticketPromedio: operaciones > 0 ? facturacion / operaciones : 0,
      margenPct: margenPonderado(deEsta),
      pct: total > 0 ? (facturacion / total) * 100 : 0,
    };
  });
}

// ───────────────────────── Resumen (KPIs) ─────────────────────────

/** Input liviano del resumen -- lo que devuelve `resumenVentas` (plan 007)
 * sin traer la venta completa. */
export type VentaParaResumen = {
  totalUsd: number;
  items: { cantidad: number; precioUsd: number; costoUsd?: number; recargoUsd?: number }[];
};

export type ResumenVentas = {
  operaciones: number;
  facturado: number;
  ticketPromedio: number;
  itemsVendidos: number;
  /** `margenPonderado` sobre todo el período filtrado; `null` sin costos. */
  margenPct: number | null;
  /** Σ ganancia (precio − costo) de los ítems con costo; `null` sin costos.
   * Mismo criterio que `margenVenta`. */
  gananciaUsd: number | null;
};

/** KPIs del período filtrado completo (no solo la página). Lógica pura para
 * poder testearla sin Supabase. */
export function resumenDeVentas(ventas: VentaParaResumen[]): ResumenVentas {
  const operaciones = ventas.length;
  const facturado = ventas.reduce((a, v) => a + v.totalUsd, 0);
  const itemsVendidos = ventas.reduce(
    (a, v) => a + v.items.reduce((b, i) => b + i.cantidad, 0),
    0,
  );
  return {
    operaciones,
    facturado,
    ticketPromedio: operaciones > 0 ? facturado / operaciones : 0,
    itemsVendidos,
    margenPct: margenPonderado(ventas),
    gananciaUsd: gananciaTotal(ventas),
  };
}

/** Ganancia sumada de un conjunto de ventas (solo ítems con costo).
 * `null` si ninguna venta tiene costos cargados. */
export function gananciaTotal(ventas: Pick<VentaParaResumen, "items">[]): number | null {
  let total = 0;
  let conCosto = false;
  for (const v of ventas) {
    const m = margenVenta(v.items);
    if (m.margenPct === null) continue;
    conCosto = true;
    total += m.gananciaUsd;
  }
  return conCosto ? total : null;
}

// ───────────────────── Gráficos de sección (plan 009) ─────────────────────

export type VentaParaGraficos = {
  /** Timestamp ISO de la venta (con hora). */
  fechaISO: string;
  totalUsd: number;
  /** Rubro + monto de cada ítem, ya resuelto por quien consulta. */
  rubros: { rubro: Rubro; monto: number }[];
};

export type BarraDato = { label: string; value: number };

export type GraficosVentas = {
  /** Facturación por día (hora argentina), orden cronológico. */
  porDia: BarraDato[];
  /** Mix por rubro del período, orden fijo `RUBRO_ORDEN`. */
  porRubro: BarraDato[];
};

/** Agrega la facturación por día y el mix por rubro del período filtrado.
 * Puro para testear sin Supabase; `lib/db/ventas.ts` le pasa las filas. */
export function graficosDeVentas(
  ventas: VentaParaGraficos[],
  labels: RubroLabels = RUBRO_LABEL,
): GraficosVentas {
  const porDia = new Map<string, number>();
  const porRubro = new Map<Rubro, number>();
  for (const v of ventas) {
    // `hoyISO` formatea en hora argentina (no `toISOString`, que es UTC).
    const dia = hoyISO(new Date(v.fechaISO));
    porDia.set(dia, (porDia.get(dia) ?? 0) + v.totalUsd);
    for (const r of v.rubros) {
      porRubro.set(r.rubro, (porRubro.get(r.rubro) ?? 0) + r.monto);
    }
  }
  const labelDia = (iso: string) => {
    const [, m, d] = iso.split("-");
    return `${d}/${m}`;
  };
  return {
    porDia: [...porDia.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([iso, value]) => ({ label: labelDia(iso), value })),
    porRubro: RUBRO_ORDEN.filter((r) => (porRubro.get(r) ?? 0) > 0).map((r) => ({
      label: labels[r],
      value: porRubro.get(r)!,
    })),
  };
}

// ─────────────────── Motivo bloqueante de "Nueva venta" ───────────────────
export type MotivoInput = {
  /** Vendedor elegido; vacío = falta elegirlo. Omitido = no se valida. */
  vendedorNombre?: string;
  clienteNombre: string;
  items: { detalle?: string; precioUsd: number; regalo?: boolean }[];
  pagos: { montoUsd: number; medio: MedioPagoVenta; canjeEquipo?: string; sena?: boolean }[];
  /** Vuelto entregado (tilde «Dio vuelto»); omitido = sin vuelto. */
  vuelto?: { montoUsd: number; cajaId?: string };
  /** Ajuste firmado sobre el total: >0 descuenta, <0 recarga. Con
   * `subtotalUsd` se valida antes de conciliar los pagos. */
  ajusteUsd?: number;
  subtotalUsd?: number;
  /** La venta entera es un regalo: total 0, sin pagos. */
  regalo?: boolean;
  totalPrecio: number;
  /** Si **sobra** plata no bloquea: se avisa, se confirma con el cartel
   * «¿Seguro…?» y se guarda como `Venta.diferenciaUsd` (< 0). Lo que **falta**
   * bloquea siempre: se cobra o se pasa a descuento. */
  permitirSobrante?: boolean;
};

/** Primer motivo por el que "Nueva venta" no se puede confirmar, o `null` si
 * está lista. Orden pensado para guiar al vendedor paso a paso (plan 007);
 * el botón deshabilitado muestra este texto en el footer. */
export function motivoNoConfirmable(i: MotivoInput): string | null {
  if (!i.clienteNombre.trim()) return "Elegí un cliente";
  if (i.vendedorNombre !== undefined && !i.vendedorNombre.trim())
    return "Elegí un vendedor";
  if (i.items.length === 0) return "Agregá al menos un ítem";
  if (i.items.some((it) => !(it.detalle ?? "").trim()))
    return "Hay un ítem sin nombre";
  if (i.regalo) {
    // El regalo es de la venta entera: no se cobra nada.
    if (i.pagos.some((p) => p.montoUsd > 0)) return "Un regalo no lleva pagos";
    return null;
  }
  // Los regalos van en 0 a propósito; el resto necesita precio. Si todo es
  // regalo, la venta es «Regalo»: no se cobra nada.
  if (i.items.every((it) => it.regalo)) {
    if (i.pagos.some((p) => p.montoUsd > 0)) return "Un regalo no lleva pagos";
    return null;
  }
  if (i.items.some((it) => !it.regalo && it.precioUsd <= 0)) return "Hay un ítem sin precio";
  if (i.subtotalUsd !== undefined && i.ajusteUsd !== undefined) {
    const err = errorAjuste(i.subtotalUsd, i.ajusteUsd);
    if (err) return err;
  }

  // Sin «Saldar» los pagos se cargan a mano: una venta sin ningún pago no
  // se confirma (para fiar está «Cuenta corriente»).
  if (i.permitirSobrante && i.pagos.length === 0) return "Cargá al menos un pago";
  if (i.pagos.some((p) => p.sena && p.montoUsd <= 0)) return "Completá el monto de la seña";
  const errVuelto = errorVuelto(i.vuelto, i.pagos);
  if (errVuelto) return errVuelto;
  if (i.pagos.some((p) => p.medio === "canje" && !(p.canjeEquipo ?? "").trim()))
    return "Falta cargar el equipo del canje";
  if (i.pagos.some((p) => p.montoUsd <= 0)) return "Completá el monto de cada pago";
  // Con centavos si los hay: «Faltan U$ 0,35», no «Faltan U$ 0».
  const restante = calcularRestante(i.totalPrecio, i.pagos, i.vuelto?.montoUsd ?? 0);
  if (restante > 0.005) return `Faltan U$ ${textoDeMonto(restante)} por cobrar`;
  if (restante < -0.005 && !i.permitirSobrante) return `Sobran U$ ${textoDeMonto(-restante)}`;
  return null;
}

/** Largo máximo de las observaciones de una venta (espejo del CHECK de
 * `ventas.observaciones`). */
export const OBSERVACIONES_VENTA_MAX = 1000;

/**
 * Vendedor de una venta nueva: siempre uno activo de la lista que arma el
 * admin en Configuración. El nombre sale de la lista, nunca del cliente.
 */
export function resolverVendedor(
  id: string,
  vendedores: Vendedor[],
): { ok: true; vendedor: Vendedor } | { ok: false; error: string } {
  const vendedor = vendedores.find((v) => v.id === id && v.activo);
  return vendedor
    ? { ok: true, vendedor }
    : { ok: false, error: "Elegí un vendedor activo de la lista." };
}

// ── Descuento de la venta y regalos (plan 026) ──────────────────────────────

export type ItemParaDescuento = { cantidad: number; precioUsd: number; regalo?: boolean };

export type ResultadoDescuento = {
  /** Mismo orden que la entrada: precio unitario efectivo y, si cambió, el de lista. */
  items: { precioUsd: number; precioListaUsd?: number }[];
  subtotalUsd: number;
  descuentoUsd: number;
  totalUsd: number;
};

const aCentavos = (n: number) => Math.round(n * 100);

/** Descuento en USD a partir de un %, redondeado a centavos. */
export function descuentoDesdePct(subtotalUsd: number, pct: number): number {
  if (!Number.isFinite(pct) || pct <= 0) return 0;
  return aCentavos((subtotalUsd * pct) / 100) / 100;
}

/** `null` si el descuento es válido para ese subtotal (sin regalos). */
export function errorDescuento(subtotalUsd: number, descuentoUsd: number): string | null {
  if (!Number.isFinite(descuentoUsd) || descuentoUsd < 0) return "El descuento no puede ser negativo";
  if (descuentoUsd > 0 && aCentavos(descuentoUsd) >= aCentavos(subtotalUsd)) {
    return "El descuento tiene que ser menor que el subtotal";
  }
  return null;
}

/**
 * Prorratea `descuentoUsd` entre los ítems que no son regalo, proporcional a
 * su subtotal (cantidad × precio de lista), en centavos exactos. El resto de
 * redondeo va a un ítem donde cierre exacto (preferentemente `cantidad = 1`,
 * el de mayor subtotal). Regalos → precio 0, sin descuento.
 */
export function aplicarDescuentoVenta(
  items: ItemParaDescuento[],
  descuentoUsd: number,
): ResultadoDescuento {
  const precios = items.map((i) => (i.regalo ? 0 : Math.max(0, aCentavos(i.precioUsd))));
  const cant = items.map((i) => Math.max(1, Math.round(i.cantidad)));
  const subs = precios.map((p, k) => p * cant[k]);
  const subtotal = subs.reduce((a, s) => a + s, 0);
  const desc = Math.min(Math.max(0, aCentavos(descuentoUsd)), subtotal);

  // Descuento por unidad de cada línea (en centavos, hacia abajo).
  const porUnidad = subs.map((s, k) =>
    subtotal > 0 ? Math.floor((desc * s) / subtotal / cant[k]) : 0,
  );
  let resto = desc - porUnidad.reduce((a, u, k) => a + u * cant[k], 0);

  // Repartir el resto: primero en unidades enteras de cada línea (más caras primero),
  // y lo que no divida exacto va a una línea de cantidad 1.
  const orden = subs
    .map((s, k) => k)
    .filter((k) => subs[k] > 0)
    .sort((a, b) => subs[b] - subs[a]);
  for (const k of orden) {
    if (resto <= 0) break;
    const extra = Math.floor(resto / cant[k]);
    const max = precios[k] - porUnidad[k];
    const usar = Math.min(extra, max);
    porUnidad[k] += usar;
    resto -= usar * cant[k];
  }
  if (resto > 0) {
    const k = orden.find((j) => cant[j] === 1 && precios[j] - porUnidad[j] >= resto);
    if (k !== undefined) {
      porUnidad[k] += resto;
      resto = 0;
    }
  }
  const aplicado = desc - resto; // si no cerró (caso extremo), se aplica lo que se pudo

  return {
    items: items.map((it, k) => {
      const efectivo = (precios[k] - porUnidad[k]) / 100;
      const lista = it.regalo ? 0 : precios[k] / 100;
      return porUnidad[k] > 0 ? { precioUsd: efectivo, precioListaUsd: lista } : { precioUsd: efectivo };
    }),
    subtotalUsd: subtotal / 100,
    descuentoUsd: aplicado / 100,
    totalUsd: (subtotal - aplicado) / 100,
  };
}

export type ResultadoAjuste = {
  /** Mismo orden que la entrada: precio efectivo + precio de lista si cambió. */
  items: { precioUsd: number; precioListaUsd?: number }[];
  subtotalUsd: number;
  /** Firmado: >0 descuento, <0 recargo. Ya prorrateado en los ítems. */
  ajusteUsd: number;
  totalUsd: number;
};

/** Diferencia en USD a partir de un % firmado (positivo descuenta, negativo
 * recarga), redondeado a centavos. */
export function ajusteDesdePct(subtotalUsd: number, pct: number): number {
  if (!Number.isFinite(pct) || pct === 0) return 0;
  const monto = aCentavos((subtotalUsd * Math.abs(pct)) / 100) / 100;
  return pct > 0 ? monto : -monto;
}

/** Cómo se carga el descuento de la venta: U$, pesos o porcentaje. */
export type DescuentoTipo = "usd" | "ars" | "pct";

/** Descuento cargado → U$ (lo único que se guarda). Los pesos se convierten
 * con la cotización de la venta. */
export function descuentoEnUsd(
  tipo: DescuentoTipo,
  valor: number,
  subtotalUsd: number,
  cotizacion: number,
): number {
  if (tipo === "pct") return ajusteDesdePct(subtotalUsd, valor);
  if (tipo === "usd") return valor;
  return cotizacion > 0 ? aCentavos(valor / cotizacion) / 100 : 0;
}

/** `null` si la diferencia es válida. Un descuento no puede dejar el total en
 * 0 o menos; un recargo (negativo) no tiene tope. */
export function errorAjuste(subtotalUsd: number, ajusteUsd: number): string | null {
  if (!Number.isFinite(ajusteUsd)) return "El descuento no es un monto válido";
  if (ajusteUsd < 0) return "El descuento no puede ser negativo";
  if (ajusteUsd > 0 && aCentavos(ajusteUsd) >= aCentavos(subtotalUsd)) {
    return "El descuento no puede cubrir todo el subtotal";
  }
  return null;
}

/** Ajuste firmado sobre el total (plan 026 revisado): >0 descuenta (mismo
 * prorrateo que `aplicarDescuentoVenta`), <0 recarga proporcional. En ambos
 * casos Σ precio × cantidad = total. */
export function aplicarAjusteVenta(
  items: ItemParaDescuento[],
  ajusteUsd: number,
): ResultadoAjuste {
  const monto = Number.isFinite(ajusteUsd) ? ajusteUsd : 0;
  if (monto >= 0) {
    const r = aplicarDescuentoVenta(items, monto);
    return {
      items: r.items,
      subtotalUsd: r.subtotalUsd,
      ajusteUsd: r.descuentoUsd,
      totalUsd: r.totalUsd,
    };
  }

  // Recargo: espejo del descuento, sumando centavos proporcionalmente.
  const precios = items.map((i) => (i.regalo ? 0 : Math.max(0, aCentavos(i.precioUsd))));
  const cant = items.map((i) => Math.max(1, Math.round(i.cantidad)));
  const subs = precios.map((p, k) => p * cant[k]);
  const subtotal = subs.reduce((a, s) => a + s, 0);
  const totalRecargo = aCentavos(-monto);

  const porUnidad = subs.map(() => 0);
  let resto = totalRecargo;
  if (subtotal > 0) {
    for (let k = 0; k < subs.length; k += 1) {
      porUnidad[k] = Math.floor((totalRecargo * subs[k]) / subtotal / cant[k]);
    }
    resto = totalRecargo - porUnidad.reduce((a, u, k) => a + u * cant[k], 0);
    const orden = subs
      .map((s, k) => k)
      .filter((k) => subs[k] > 0)
      .sort((a, b) => subs[b] - subs[a]);
    for (const k of orden) {
      if (resto <= 0) break;
      const extra = Math.floor(resto / cant[k]);
      if (extra > 0) {
        porUnidad[k] += extra;
        resto -= extra * cant[k];
      }
    }
  } else {
    // Sin subtotal (ítems en 0): todo el recargo va al primer ítem que no
    // sea regalo.
    const k = items.findIndex((i) => !i.regalo);
    if (k >= 0) {
      porUnidad[k] = Math.floor(totalRecargo / cant[k]);
      resto = totalRecargo - porUnidad[k] * cant[k];
    }
  }
  if (resto > 0) {
    const k = items.findIndex((it, idx) => !it.regalo && cant[idx] === 1);
    if (k >= 0) {
      porUnidad[k] += resto;
      resto = 0;
    }
  }
  const aplicado = totalRecargo - resto;

  return {
    items: items.map((it, k) => {
      const efectivo = (precios[k] + porUnidad[k]) / 100;
      const lista = it.regalo ? 0 : precios[k] / 100;
      return porUnidad[k] > 0
        ? { precioUsd: efectivo, precioListaUsd: lista }
        : { precioUsd: efectivo };
    }),
    subtotalUsd: subtotal / 100,
    ajusteUsd: -aplicado / 100,
    totalUsd: (subtotal + aplicado) / 100,
  };
}

/**
 * Precios finales de una venta nueva (plan 026, regalos por ítem): los ítems
 * de regalo quedan en 0 (conservan su costo) y el descuento se prorratea en
 * el resto. La usan `createVenta`, la demo y Nueva venta: misma cuenta en
 * los tres lados. `ajusteUsd` es el descuento ≥ 0.
 */
export function preciosDeVenta<T extends Pick<VentaItem, "cantidad" | "precioUsd" | "regalo">>(
  items: T[],
  ajusteUsd: number,
): { items: (T & { precioListaUsd?: number })[]; totalUsd: number; ajusteUsd: number } {
  const base = items.map((i) => ({ ...i, regalo: i.regalo || undefined, precioUsd: i.regalo ? 0 : i.precioUsd }));
  const r = aplicarAjusteVenta(
    base.map((i) => ({ cantidad: i.cantidad, precioUsd: i.precioUsd, regalo: !!i.regalo })),
    ajusteUsd,
  );
  return {
    items: base.map((it, k) => ({
      ...it,
      precioUsd: r.items[k].precioUsd,
      precioListaUsd: r.items[k].precioListaUsd,
    })),
    totalUsd: r.totalUsd,
    ajusteUsd: r.ajusteUsd,
  };
}

/** Cómo se cobró una venta nueva (30/12): los pagos de cada producto por
 * separado, o todos juntos repartidos según el precio de lista. */
export type ModoCobro = "separado" | "junto";

/** Desde cuánto (U$) se considera que un valor es distinto a la lista: menos
 * que esto es el redondeo de cobrar en pesos. */
export const TOLERANCIA_LISTA_USD = 0.5;

/** Redondea a enteros sin perder la suma: el resto va a las partes con la
 * fracción más grande. */
export function redondearSuma(partes: number[]): number[] {
  const base = partes.map(Math.floor);
  let resto = Math.round(partes.reduce((a, n) => a + n, 0)) - base.reduce((a, n) => a + n, 0);
  const orden = partes.map((n, k) => ({ k, f: n - base[k] })).sort((a, b) => b.f - a.f || a.k - b.k);
  for (const { k } of orden) {
    if (resto <= 0) break;
    base[k] += 1;
    resto -= 1;
  }
  return base;
}

/** Parte de cada ítem en un cobro general: según su precio de lista ×
 * cantidad (regalos, 0). Si ninguno tiene precio, partes iguales. Suma 1. */
export function partesSegunLista(items: Pick<VentaItem, "cantidad" | "precioUsd" | "regalo">[]): number[] {
  let pesos = items.map((i) => (i.regalo ? 0 : Math.max(0, i.precioUsd) * i.cantidad));
  if (!pesos.some((p) => p > 0)) pesos = items.map((i) => (i.regalo ? 0 : 1));
  const base = pesos.reduce((a, p) => a + p, 0);
  return pesos.map((p) => (base > 0 ? p / base : 0));
}

/**
 * Valor de venta de cada producto a partir de lo que se cobró. `precioUsd` de
 * entrada = precio de lista. En «separado» el valor es la suma de los pagos
 * del ítem (`item`), más su parte de lo general (seña, canje o vuelto sin
 * producto); en «junto» todo se reparte según la lista. El vuelto va como un
 * cobro negativo. La usan `createVenta`, la demo y Nueva venta.
 *
 * El total es exactamente lo cobrado. Lo cobrado de menos queda como descuento
 * (`ajusteUsd` > 0) y lo de más como `diferenciaUsd` (< 0), como siempre.
 */
export function preciosPorCobro<T extends Pick<VentaItem, "cantidad" | "precioUsd" | "regalo">>(
  items: T[],
  cobros: { montoUsd: number; item?: number }[],
  modo: ModoCobro,
): {
  items: (T & { precioListaUsd?: number })[];
  /** Valor de la línea completa (cantidad incluida), mismo orden. */
  valores: number[];
  totalUsd: number;
  ajusteUsd: number;
  diferenciaUsd: number;
} {
  const partes = partesSegunLista(items);
  const propios = items.map(() => 0);
  let general = 0;
  for (const c of cobros) {
    const k = modo === "separado" ? c.item : undefined;
    if (k !== undefined && items[k] && !items[k].regalo) propios[k] += c.montoUsd;
    else general += c.montoUsd;
  }
  const valores = redondearSuma(propios.map((n, k) => (n + general * partes[k]) * 100)).map((c) => c / 100);
  const totalUsd = Math.round(valores.reduce((a, v) => a + v, 0) * 100) / 100;
  const listas = items.map((i) => (i.regalo ? 0 : Math.max(0, i.precioUsd) * i.cantidad));
  const dif = Math.round((listas.reduce((a, n) => a + n, 0) - totalUsd) * 100) / 100;
  const ajusteUsd = Math.abs(dif) < TOLERANCIA_LISTA_USD ? 0 : dif;
  return {
    items: items.map((it, k) =>
      it.regalo
        ? { ...it, precioUsd: 0, precioListaUsd: undefined }
        : {
            ...it,
            // Con cantidad > 1 el unitario puede no dar exacto en centavos.
            precioUsd: Math.round((valores[k] / it.cantidad) * 1e6) / 1e6,
            precioListaUsd:
              Math.abs(valores[k] - listas[k]) >= TOLERANCIA_LISTA_USD ? it.precioUsd : undefined,
          },
    ),
    valores,
    totalUsd,
    ajusteUsd,
    diferenciaUsd: Math.min(0, ajusteUsd),
  };
}

/** Todo producto que no es regalo tiene que quedar con un valor de venta. */
export function errorCobro(
  items: Pick<VentaItem, "detalle" | "regalo" | "precioUsd">[],
  valores: number[],
  modo: ModoCobro,
): string | null {
  const k = items.findIndex((i, idx) => !i.regalo && !(valores[idx] > 0));
  if (k < 0) return null;
  return modo === "junto" && !(items[k].precioUsd > 0)
    ? `«${items[k].detalle}» no tiene precio de lista: cobralo por separado`
    : `Falta cobrar «${items[k].detalle}»`;
}

/** Reglas de los ítems de una venta nueva que el server no delega a la UI:
 * solo se vende stock (celular, notebook, producto de «Otros») o servicios
 * del catálogo -- no hay ítems libres --, y los regalos son repuestos o
 * productos de «Otros».
 * Una venta toda de regalo es válida (total 0, sin pagos: «Regalo»). */
export function errorItemsVenta(
  items: Pick<VentaItem, "regalo" | "celularId" | "notebookId" | "otroId" | "categoria" | "repuestos">[],
  ajusteUsd: number,
): string | null {
  if (items.length === 0) return "La venta necesita al menos un ítem.";
  for (const i of items) {
    // Regalo de un repuesto: ítem «otro» con el repuesto vinculado (descuenta
    // su stock por `venta_item_repuestos`).
    const repuestoRegalado = !!i.regalo && i.categoria === "otro" && (i.repuestos?.length ?? 0) > 0;
    const delStock =
      (i.categoria === "celular" && !!i.celularId) ||
      (i.categoria === "notebook" && !!i.notebookId) ||
      (i.categoria === "otro" && !!i.otroId) ||
      repuestoRegalado ||
      i.categoria === "servicio";
    if (!delStock) return "Solo se pueden vender ítems del stock o servicios del catálogo.";
    if (i.regalo && i.categoria !== "otro") {
      return "Los regalos son repuestos o productos de «Otros».";
    }
  }
  if (!Number.isFinite(ajusteUsd) || ajusteUsd < 0) return "El descuento no puede ser negativo.";
  return null;
}

/** Una venta es «Regalo» (total 0, sin pagos) cuando todos sus ítems lo son. */
export function esVentaRegalo(items: Pick<VentaItem, "regalo">[]): boolean {
  return items.length > 0 && items.every((i) => i.regalo);
}

/**
 * Precios finales de una venta nueva **con la diferencia de cobro aceptada**
 * (cartel «¿Seguro…?»), firmada: un faltante (>0) se reparte en los ítems
 * igual que el descuento y un sobrante (<0) igual que un recargo
 * (`preciosDeVenta` con `ajuste + diferencia`), así la ganancia, el margen,
 * Analíticas, el dashboard y el resumen mensual la restan o la suman sin
 * tratarla aparte. El total queda = lo cobrado; `ajusteUsd` incluye la
 * diferencia y `diferenciaUsd` la guarda por separado para mostrarla.
 * La usan `createVenta`, la demo y Nueva venta.
 */
export function preciosConDiferencia<T extends Pick<VentaItem, "cantidad" | "precioUsd" | "regalo">>(
  items: T[],
  ajusteUsd: number,
  cobradoUsd: number,
): {
  items: (T & { precioListaUsd?: number })[];
  totalUsd: number;
  ajusteUsd: number;
  diferenciaUsd: number;
} {
  const base = preciosDeVenta(items, ajusteUsd);
  const diferenciaUsd = diferenciaDeVenta(base.totalUsd, cobradoUsd);
  if (diferenciaUsd === 0) return { ...base, diferenciaUsd: 0 };
  const conDif = preciosDeVenta(items, base.ajusteUsd + diferenciaUsd);
  return { ...conDif, diferenciaUsd };
}

/** Descuento «propio» de una venta (sin la diferencia sin cobrar, que vive
 * dentro de `ajusteUsd` desde el 25/11): lo que se muestra como «Descuento». */
export function descuentoSinDiferencia(v: Pick<Venta, "ajusteUsd" | "diferenciaUsd">): number {
  const ajuste = v.ajusteUsd ?? 0;
  // Con diferencia (faltante o sobrante, 21/12) el ajuste la incluye: el
  // descuento propio es el resto, nunca negativo.
  if (v.diferenciaUsd) return Math.max(0, Math.round((ajuste - v.diferenciaUsd) * 100) / 100);
  // Ya no hay recargos sobre el total: un ajuste negativo es de una venta
  // vieja y se muestra tal cual.
  if (ajuste < 0) return ajuste;
  return Math.max(0, Math.round((ajuste - (v.diferenciaUsd ?? 0)) * 100) / 100);
}

/** % de batería a mostrar de una unidad vendida: solo si es usada (un
 * equipo NUEVO no la lleva) y la tiene cargada. */
export function bateriaUsado(
  u: { bateria: number | null; condicion: string | null } | null | undefined,
): number | undefined {
  if (!u || u.bateria == null) return undefined;
  if ((u.condicion ?? "").trim().toUpperCase() === "NUEVO") return undefined;
  return u.bateria;
}

/** Condición (A+, A, B…) a mostrar de un celular vendido: solo si es usado. */
export function condicionUsado(
  u: { condicion: string | null } | null | undefined,
): string | undefined {
  const c = (u?.condicion ?? "").trim().toUpperCase();
  return c && c !== "NUEVO" ? c : undefined;
}

/** Nombre de un ítem vendido con la condición y la batería pegadas si es un
 * equipo usado: «IPHONE 15 128GB AZUL A 🔋88%». Lo usan la tabla de Ventas,
 * «Ítems vendidos», el detalle y los recibos (venta y garantía). */
export function detalleItemVenta(i: { detalle: string; condicion?: string; bateria?: number }): string {
  return [i.detalle, i.condicion, i.bateria != null ? `🔋${i.bateria}%` : undefined]
    .filter(Boolean)
    .join(" ");
}
