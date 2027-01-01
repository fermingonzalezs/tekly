/** Resúmenes por pestaña de Analíticas: funciones puras (sin Supabase) que
 * reciben los datos crudos que `page.tsx` ya trae y devuelven el objeto
 * serializable que dibuja cada pestaña. Todo el cálculo que antes vivía
 * inline en `analiticas-client.tsx` se movió acá para que el server lo haga
 * una sola vez y el cliente quede como presentación (plan 008). */

import { rentabilidadTicket } from "@/lib/reparaciones";
import type {
  Caja,
  Cliente,
  Compra,
  Celular,
  MovimientoCaja,
  MovimientoCC,
  Notebook,
  OtroItem,
  Repuesto,
  Ticket,
  Turno,
  Venta,
} from "@/lib/types";
import type { MovimientoStockBulk } from "@/lib/db/inventario";
import {
  AGING_RANGOS,
  STOCK_CATS,
  actividadTickets,
  agingBuckets,
  cobradoReparaciones,
  diasInventarioCelulares,
  funnelTickets,
  margenPorTipo,
  movimientoEnUsd,
  productosMasVendidos,
  rentabilidadPorMes,
  sinCotizacion,
  stockItems,
  tasaAceptacion,
  tiemposDeEntrega,
  unidadesDeMovimiento,
  ventasBrutasPorFalla,
  ventasPorDiaSemana,
  ventasPorRubroMes,
  type AntiguedadTickets,
  type CobradoReparaciones,
  type FunnelEtapa,
  type MargenPorTipo,
  type ProductoVendido,
  type RentabilidadMes,
  type RubroMes,
  type SinCotizacion,
  type StockCategoria,
  type StockItem,
  type TasaAceptacion,
  type TiempoEntrega,
  type VentaDia,
} from "@/lib/analiticas";
import { muestras, type Muestras } from "@/lib/analiticas-muestra";
import { enRango, hoyISO, sumarDias, type Rango } from "@/lib/date-presets";
import {
  RUBRO_LABEL,
  type RubroLabels,
  RUBRO_ORDEN,
  categoriaDe,
  margenPonderado,
  resumenPorModalidad,
  montosPorMedio,
  type ResumenModalidad,
  type Rubro,
} from "@/lib/ventas";
import { chartColor } from "@/lib/chart";
import { fmtNum } from "@/lib/format";
import { medioPago as medioPagoCfg, categoriaGasto as categoriaGastoCfg } from "@/lib/status";
import {
  SIN_PROCEDENCIA,
  clientesIntel,
  cohortesClientes,
  flujoClientes,
  ingresosPorMesClientes,
  kpisClientes,
  procedenciaRanking,
  segmentosClientes,
  sumaMeses,
  type ClienteIntel,
  type CohorteFila,
  type FlujoClientes,
  type IngresoMes,
  type KpisClientes,
  type ProcedenciaRow,
  type SegmentoClientes,
} from "@/lib/clientes-inteligencia";

export type ContextoAnaliticas = {
  rango: Rango;
  rangoAnterior: Rango | null;
  preset: string;
  hoy: Date;
  /** Nombres de los rubros con los de Celulares/Notebooks de la tienda
   * (`rubroLabels`). Sin él, los de siempre. */
  rubros?: RubroLabels;
  /** Nombre de la tienda principal (el del negocio). */
  tiendaPrincipal?: string;
};

export type Row = { label: string; value: number };

/** Meses de los gráficos «por mes». Con un período corto (un mes, 15 días) un
 * gráfico mensual sería una sola barra: ahí se muestran los últimos 6 meses
 * hasta el final del período y `chip` lo aclara. Tope: 12 meses. */
export function serieDeMeses(rango: Rango, hoy: Date): { meses: string[]; chip: string | null } {
  const hoyIso = hoyISO(hoy);
  const fin = (rango.hasta && rango.hasta < hoyIso ? rango.hasta : hoyIso).slice(0, 7);
  let n = 12;
  let chip: string | null = "Últimos 12 meses";
  if (rango.desde) {
    const [yd, md] = rango.desde.split("-").map(Number);
    const [yh, mh] = fin.split("-").map(Number);
    n = (yh - yd) * 12 + (mh - md) + 1;
    chip = null;
    if (n < 3) [n, chip] = [6, "Últimos 6 meses"];
    else if (n > 12) [n, chip] = [12, "Últimos 12 meses"];
  }
  return { meses: Array.from({ length: n }, (_, i) => sumaMeses(fin, i - n + 1)), chip };
}

/** Último día posible de esa serie, para las funciones que cuentan hacia atrás. */
function finDeSerie(meses: string[]): Date {
  const [y, m] = meses[meses.length - 1].split("-").map(Number);
  return new Date(y, m - 1, 1);
}

/** Saca los meses vacíos del principio: antes de empezar a usar el sistema no
 * hay nada que contar. Los vacíos del medio quedan. */
function sinMesesPrevios<T>(filas: T[], vacia: (f: T) => boolean): T[] {
  const i = filas.findIndex((f) => !vacia(f));
  return i < 0 ? [] : filas.slice(i);
}

function agrupar(pares: [string, number][]): Row[] {
  return pares
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value);
}

/** Deltas % de un período contra el anterior. `undefined` cuando no hay
 * contra qué comparar (sin rango anterior, o base 0). */
export type Deltas = {
  facturacion?: number;
  operaciones?: number;
  ticketPromedio?: number;
  margen?: number;
};

function deltaDe(actual: number, anterior: number | undefined): number | undefined {
  if (anterior === undefined || anterior === 0) return undefined;
  return ((actual - anterior) / anterior) * 100;
}

// ───────────────────────────── Ventas ─────────────────────────────

export type ResumenVentasAnaliticas = {
  facturacion: number;
  operaciones: number;
  ticketPromedio: number;
  margenPct: number | null;
  deltas: Deltas;
  porCanal: Row[];
  /** Minorista vs mayorista del período (siempre las dos). */
  porModalidad: ResumenModalidad[];
  porVendedor: { label: string; value: number; operaciones: number; pct: number }[];
  rubroTreemap: { label: string; value: number; color: string }[];
  margenPorTipo: MargenPorTipo[];
  porDiaSemana: VentaDia[];
  facturacionAcumulada: {
    valores: number[];
    total: number;
    /** Día (`YYYY-MM-DD`) o mes (`YYYY-MM`) de cada punto. */
    etiquetas: string[];
    /** Mismo tramo del período anterior, punto a punto (vacío si no hay). */
    anterior: number[];
  };
  rubroMes: RubroMes[];
  rubroMesChip: string | null;
  productos: ProductoVendido[];
  /** Facturación de cada rubro con su ganancia (`null` = sin costos cargados). */
  rentabilidadRubros: {
    label: string;
    facturacion: number;
    ganancia: number | null;
    margenPct: number | null;
    pct: number;
  }[];
  /** Vacío si el negocio maneja una sola tienda. */
  porTienda: { label: string; value: number; operaciones: number; pct: number }[];
  muestras: Muestras;
};

function acumuladoDelRango(ventas: Venta[], rango: Rango, hoy: Date): {
  valores: number[];
  total: number;
  etiquetas: string[];
} {
  const hoyIso = hoyISO(hoy);
  const desde = rango.desde || (ventas.length ? [...ventas].sort((a, b) => a.fechaISO.localeCompare(b.fechaISO))[0].fechaISO.slice(0, 10) : "");
  const hastaReal = rango.hasta && rango.hasta < hoyIso ? rango.hasta : hoyIso;
  if (!desde || desde > hastaReal) return { valores: [], total: 0, etiquetas: [] };

  const porDia = new Map<string, number>();
  for (const v of ventas) {
    const dia = v.fechaISO.slice(0, 10);
    porDia.set(dia, (porDia.get(dia) ?? 0) + v.totalUsd);
  }
  // Con "Todas las fechas" (sin rango) se agrupa por mes para no dibujar
  // cientos de puntos.
  if (!rango.desde) {
    const porMes = new Map<string, number>();
    for (const v of ventas) {
      const key = v.fechaISO.slice(0, 7);
      porMes.set(key, (porMes.get(key) ?? 0) + v.totalUsd);
    }
    const claves = [...porMes.keys()].sort();
    let acc = 0;
    const valores = claves.map((k) => (acc += porMes.get(k) ?? 0));
    return { valores, total: Math.round(acc), etiquetas: claves };
  }

  const valores: number[] = [];
  const etiquetas: string[] = [];
  let acc = 0;
  const n = Math.max(1, Math.round((Date.parse(hastaReal) - Date.parse(desde)) / 86_400_000) + 1);
  for (let i = 0; i < n; i++) {
    const dia = sumarDias(desde, i);
    acc += porDia.get(dia) ?? 0;
    valores.push(Math.round(acc));
    etiquetas.push(dia);
  }
  return { valores, total: Math.round(acc), etiquetas };
}

export function resumenVentas(
  ventas: Venta[],
  ctx: ContextoAnaliticas,
): ResumenVentasAnaliticas {
  const filtradas = ventas.filter((v) => enRango(v.fechaISO, ctx.rango));
  const facturacion = filtradas.reduce((a, v) => a + v.totalUsd, 0);
  const operaciones = filtradas.length;
  const ticketPromedio = operaciones > 0 ? facturacion / operaciones : 0;
  const margenPct = margenPonderado(filtradas);

  const anterior = ctx.rangoAnterior
    ? ventas.filter((v) => enRango(v.fechaISO, ctx.rangoAnterior as Rango))
    : [];
  const factAnt = anterior.reduce((a, v) => a + v.totalUsd, 0);
  const opAnt = anterior.length;
  const margenAnt = ctx.rangoAnterior ? margenPonderado(anterior) : null;
  const deltas: Deltas = {
    facturacion: deltaDe(facturacion, factAnt),
    operaciones: deltaDe(operaciones, opAnt),
    ticketPromedio: deltaDe(ticketPromedio, opAnt > 0 ? factAnt / opAnt : 0),
    margen:
      margenPct !== null && margenAnt !== null ? margenPct - margenAnt : undefined,
  };

  const porCanal = agrupar(
    Object.entries(
      filtradas.reduce<Record<string, number>>((a, v) => {
        const c = v.procedencia ?? "Sin dato";
        a[c] = (a[c] ?? 0) + v.totalUsd;
        return a;
      }, {}),
    ),
  );

  const porVendedorMap = new Map<string, { value: number; operaciones: number }>();
  for (const v of filtradas) {
    const f = porVendedorMap.get(v.vendedor) ?? { value: 0, operaciones: 0 };
    f.value += v.totalUsd;
    f.operaciones += 1;
    porVendedorMap.set(v.vendedor, f);
  }
  const totalVendedor = [...porVendedorMap.values()].reduce((a, f) => a + f.value, 0) || 1;
  const porVendedor = [...porVendedorMap.entries()]
    .map(([label, f]) => ({
      label,
      value: Math.round(f.value),
      operaciones: f.operaciones,
      pct: (f.value / totalVendedor) * 100,
    }))
    .sort((a, b) => b.value - a.value);

  const rubroTotales = new Map<Rubro, number>();
  for (const v of filtradas) {
    for (const item of v.items) {
      const cat = categoriaDe(item);
      rubroTotales.set(cat, (rubroTotales.get(cat) ?? 0) + item.precioUsd * item.cantidad);
    }
  }
  const rubroTreemap = RUBRO_ORDEN.map((cat, i) => ({
    label: (ctx.rubros ?? RUBRO_LABEL)[cat],
    value: Math.round(rubroTotales.get(cat) ?? 0),
    color: chartColor(i),
  }));

  const margenTipo = margenPorTipo(filtradas, ctx.rubros);
  const porDiaSemana = ventasPorDiaSemana(filtradas, ctx.rango, ctx.hoy);
  const acumulada = acumuladoDelRango(filtradas, ctx.rango, ctx.hoy);

  const anteriorAcum = ctx.rangoAnterior
    ? acumuladoDelRango(anterior, ctx.rangoAnterior, ctx.hoy).valores
    : [];

  const serie = serieDeMeses(ctx.rango, ctx.hoy);
  const rubroMesData = sinMesesPrevios(
    ventasPorRubroMes(ventas, serie.meses.length, finDeSerie(serie.meses)),
    (m) => RUBRO_ORDEN.every((k) => m[k] === 0),
  );

  const totalRubros = rubroTreemap.reduce((a, x) => a + x.value, 0) || 1;
  const rentabilidadRubros = rubroTreemap
    .map((x, i) => {
      const m = margenTipo[i]; // los dos siguen `RUBRO_ORDEN`
      const conCosto = m.facturacionUsd > 0 || m.gananciaUsd !== 0;
      return {
        label: x.label,
        facturacion: x.value,
        ganancia: conCosto ? m.gananciaUsd : null,
        margenPct: m.facturacionUsd > 0 ? m.margenPct : null,
        pct: (x.value / totalRubros) * 100,
      };
    })
    .filter((x) => x.facturacion > 0 || x.ganancia !== null)
    .sort((a, b) => b.facturacion - a.facturacion);

  const tiendasMap = new Map<string, { value: number; operaciones: number }>();
  for (const v of filtradas) {
    const label = v.tienda ?? ctx.tiendaPrincipal ?? "Tienda principal";
    const f = tiendasMap.get(label) ?? { value: 0, operaciones: 0 };
    f.value += v.totalUsd;
    f.operaciones += 1;
    tiendasMap.set(label, f);
  }
  const porTienda = ventas.some((v) => v.tiendaId)
    ? [...tiendasMap]
        .map(([label, f]) => ({
          label,
          value: Math.round(f.value),
          operaciones: f.operaciones,
          pct: facturacion > 0 ? (f.value / facturacion) * 100 : 0,
        }))
        .sort((a, b) => b.value - a.value)
    : [];
  const productos = productosMasVendidos(filtradas);

  return {
    facturacion,
    operaciones,
    ticketPromedio,
    margenPct,
    deltas,
    porCanal,
    porModalidad: resumenPorModalidad(filtradas),
    porVendedor,
    rubroTreemap,
    margenPorTipo: margenTipo,
    porDiaSemana,
    facturacionAcumulada: { ...acumulada, anterior: anteriorAcum },
    rubroMes: rubroMesData,
    rubroMesChip: serie.chip,
    productos: productos.slice(0, 8),
    rentabilidadRubros,
    porTienda,
    muestras: muestras({
      acumulada: new Set(filtradas.map((v) => v.fechaISO.slice(0, 10))).size,
      productos: productos.reduce((a, p) => a + p.unidades, 0),
      rubros: operaciones,
      vendedores: operaciones,
      canales: filtradas.filter((v) => v.procedencia).length,
      modalidad: operaciones,
      diaSemana: operaciones,
      tendencia: rubroMesData.filter((m) => RUBRO_ORDEN.some((k) => m[k] !== 0)).length,
      ...(porTienda.length ? { tiendas: operaciones } : {}),
    }),
  };
}

// ─────────────────────────── Reparaciones ───────────────────────────

export type ResumenReparaciones = {
  cantidad: number;
  cobrado: CobradoReparaciones;
  /** Delta % de lo cobrado vs período anterior (undefined sin comparación). */
  cobradoDelta?: number;
  gastoRepuestos: number;
  gananciaFinal: number;
  sinCotizacionReparaciones: { cantidad: number; ars: number };
  antiguedad: AntiguedadTickets[];
  aceptacion: TasaAceptacion;
  funnel: FunnelEtapa[];
  porFalla: { falla: string; totalUsd: number; tickets: number }[];
  actividadGrid: number[][];
  tiempos: TiempoEntrega;
  porTecnico: { label: string; tickets: number; entregados: number; diasPromedio: number | null }[];
  muestras: Muestras;
};

export function resumenReparaciones(
  tickets: Ticket[],
  movsCaja: MovimientoCaja[],
  movsCC: MovimientoCC[],
  cajas: Caja[],
  repuestos: Repuesto[],
  ctx: ContextoAnaliticas,
  antiguedad: AntiguedadTickets[],
): ResumenReparaciones {
  const filtrados = tickets.filter((t) => enRango(t.fechaISO, ctx.rango));
  const cobrado = cobradoReparaciones(movsCaja, movsCC, cajas, ctx.rango);
  const cobradoAnt = ctx.rangoAnterior
    ? cobradoReparaciones(movsCaja, movsCC, cajas, ctx.rangoAnterior)
    : null;

  const repuestosPorId = new Map(repuestos.map((r) => [r.id, r]));
  const ticketsCobrados = tickets.filter((t) => cobrado.ticketIds.has(t.id));
  // Costo congelado al agregar el repuesto al ticket; tickets viejos sin
  // snapshot caen al costo actual (`rentabilidadTicket`).
  const costoActual = (id: string) => repuestosPorId.get(id)?.costoUsd;
  const gastoRepuestos = ticketsCobrados.reduce(
    (a, t) => a + rentabilidadTicket(t.servicios, costoActual).costoUsd,
    0,
  );

  const tecnicos = new Map<string, Ticket[]>();
  for (const t of filtrados) {
    const k = t.tecnico ?? "Sin asignar";
    tecnicos.set(k, [...(tecnicos.get(k) ?? []), t]);
  }
  const porTecnico = [...tecnicos]
    .map(([label, ts]) => {
      const t = tiemposDeEntrega(ts, { desde: "", hasta: "" });
      return {
        label,
        tickets: ts.length,
        entregados: ts.filter((x) => x.estado === "entregado").length,
        diasPromedio: t.promedioDias,
      };
    })
    .sort((a, b) => b.tickets - a.tickets);
  const tiempos = tiemposDeEntrega(tickets, ctx.rango);

  return {
    cantidad: filtrados.length,
    cobrado,
    cobradoDelta: cobradoAnt
      ? deltaDe(cobrado.totalUsd, cobradoAnt.totalUsd)
      : undefined,
    gastoRepuestos,
    gananciaFinal: cobrado.totalUsd - gastoRepuestos,
    sinCotizacionReparaciones: cobrado.sinCotizacion,
    antiguedad,
    aceptacion: tasaAceptacion(filtrados),
    funnel: funnelTickets(filtrados),
    porFalla: ventasBrutasPorFalla(filtrados).slice(0, 8),
    actividadGrid: actividadTickets(filtrados),
    tiempos,
    porTecnico,
    muestras: muestras({
      embudo: filtrados.length,
      antiguedad: tickets.filter((t) => t.estado !== "entregado").length,
      fallas: filtrados.length,
      tiempos: tiempos.entregadas,
      tecnicos: filtrados.length,
      actividad: filtrados.length,
    }),
  };
}

// ─────────────────────────── Finanzas ───────────────────────────

export type GastoCategoria = { categoria: string; monto: number; pct: number };
export type FlujoMes = {
  key: string;
  label: string;
  ingresos: number;
  egresos: number;
  neto: number;
};
export type ComprasVentaMes = { key: string; label: string; ventas: number; compras: number };

const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (key: string) => {
  const [y, m] = key.split("-");
  return `${MESES_CORTOS[Number(m) - 1]} ${y.slice(2)}`;
};

export type ResumenFinanzas = {
  ingresosUsd: number;
  egresosUsd: number;
  netoUsd: number;
  gananciaVentas: number;
  deltas: { ingresos?: number; egresos?: number; neto?: number; ganancia?: number };
  sinCotizacion: SinCotizacion;
  porMedio: { label: string; pct: number; color: string; valueLabel: string }[];
  rentabilidadMes: RentabilidadMes[];
  margenPorTipo: MargenPorTipo[];
  flujoMes: FlujoMes[];
  gastosPorCategoria: { total: number; filas: GastoCategoria[] };
  comprasVentasMes: ComprasVentaMes[];
  cobertura: number | null;
  /** Aclara la ventana de los gráficos por mes cuando no es la del período. */
  mesesChip: string | null;
  muestras: Muestras;
};

function finanzasDe(
  movs: MovimientoCaja[],
  cajas: Caja[],
  rango: Rango,
): { ingresos: number; egresos: number; movs: MovimientoCaja[] } {
  const porId = new Map(cajas.map((c) => [c.id, c]));
  let ingresos = 0;
  let egresos = 0;
  const enRangoMovs = movs.filter((m) => enRango(m.fechaISO, rango));
  for (const m of enRangoMovs) {
    const caja = porId.get(m.cajaId);
    if (!caja) continue;
    const usd = movimientoEnUsd(m, caja);
    if (usd === null) continue;
    if (m.tipo === "ingreso") ingresos += usd;
    else egresos += usd;
  }
  return { ingresos, egresos, movs: enRangoMovs };
}

export function resumenFinanzas(
  ventas: Venta[],
  movs: MovimientoCaja[],
  cajas: Caja[],
  compras: Compra[],
  ctx: ContextoAnaliticas,
): ResumenFinanzas {
  const actual = finanzasDe(movs, cajas, ctx.rango);
  const anterior = ctx.rangoAnterior ? finanzasDe(movs, cajas, ctx.rangoAnterior) : null;
  const ingresosUsd = actual.ingresos;
  const egresosUsd = actual.egresos;
  const netoUsd = ingresosUsd - egresosUsd;

  const ventasFiltradas = ventas.filter((v) => enRango(v.fechaISO, ctx.rango));
  const margenTipo = margenPorTipo(ventasFiltradas, ctx.rubros);
  const gananciaVentas = margenTipo.reduce((a, r) => a + r.gananciaUsd, 0);

  const ventasAnt = ctx.rangoAnterior
    ? ventas.filter((v) => enRango(v.fechaISO, ctx.rangoAnterior as Rango))
    : [];
  const gananciaAnt = ctx.rangoAnterior
    ? margenPorTipo(ventasAnt).reduce((a, r) => a + r.gananciaUsd, 0)
    : undefined;

  const porMedio = agrupar(
    Object.entries(
      ventasFiltradas
        .flatMap((v) => montosPorMedio(v))
        .reduce<Record<string, number>>((a, p) => {
          a[p.medio] = (a[p.medio] ?? 0) + p.montoUsd;
          return a;
        }, {}),
    ),
  ).map((r) => ({
    label: medioPagoCfg[r.label as keyof typeof medioPagoCfg].label,
    value: r.value,
  }));
  const totalMedio = porMedio.reduce((a, r) => a + r.value, 0) || 1;
  const porMedioSlices = porMedio.map((r, i) => ({
    label: r.label,
    pct: Math.round((r.value / totalMedio) * 100),
    color: chartColor(i),
    valueLabel: `U$ ${fmtNum(Math.round(r.value))}`,
  }));

  const porId = new Map(cajas.map((c) => [c.id, c]));
  const serie = serieDeMeses(ctx.rango, ctx.hoy);
  const flujoMes = (() => {
    const filas = new Map(serie.meses.map((k) => [k, { ingresos: 0, egresos: 0 }]));
    for (const m of movs) {
      const fila = filas.get(m.fechaISO.slice(0, 7));
      const caja = porId.get(m.cajaId);
      if (!fila || !caja) continue;
      const usd = movimientoEnUsd(m, caja);
      if (usd === null) continue;
      if (m.tipo === "ingreso") fila.ingresos += usd;
      else fila.egresos += usd;
    }
    return sinMesesPrevios(
      [...filas].map(([key, v]) => ({
        key, label: mesCorto(key), ...v, neto: v.ingresos - v.egresos,
      })),
      (f) => f.ingresos === 0 && f.egresos === 0,
    );
  })();

  const gastosPorCategoria = (() => {
    const totales = new Map<string, number>();
    for (const m of actual.movs) {
      if (m.tipo !== "egreso") continue;
      const caja = porId.get(m.cajaId);
      if (!caja) continue;
      const usd = movimientoEnUsd(m, caja);
      if (usd === null) continue;
      const categoria = m.categoria ? categoriaGastoCfg[m.categoria].label : "Sin categoría";
      totales.set(categoria, (totales.get(categoria) ?? 0) + usd);
    }
    const total = [...totales.values()].reduce((a, b) => a + b, 0);
    const filas = [...totales.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([categoria, monto]) => ({
        categoria,
        monto,
        pct: total > 0 ? (monto / total) * 100 : 0,
      }));
    return { total, filas };
  })();

  const comprasVentasMes = (() => {
    const filas = new Map(serie.meses.map((k) => [k, { ventas: 0, compras: 0 }]));
    for (const v of ventas) {
      const f = filas.get(v.fechaISO.slice(0, 7));
      if (f) f.ventas += v.totalUsd;
    }
    for (const c of compras) {
      const f = filas.get(c.fechaISO.slice(0, 7));
      if (f) f.compras += c.totalUsd;
    }
    return sinMesesPrevios(
      [...filas].map(([key, v]) => ({ key, label: mesCorto(key), ...v })),
      (f) => f.ventas === 0 && f.compras === 0,
    );
  })();
  // La cobertura sí es la del período elegido, no la de los meses dibujados.
  const totalCompras = compras
    .filter((c) => enRango(c.fechaISO, ctx.rango))
    .reduce((a, c) => a + c.totalUsd, 0);
  const totalVentas = ventasFiltradas.reduce((a, v) => a + v.totalUsd, 0);
  const cobertura = totalCompras > 0 ? totalVentas / totalCompras : null;
  const rentabilidadMes = sinMesesPrevios(
    rentabilidadPorMes(ventas, serie.meses.length, finDeSerie(serie.meses)),
    (m) => m.facturacion === 0 && m.ganancia === 0,
  );

  return {
    ingresosUsd,
    egresosUsd,
    netoUsd,
    gananciaVentas,
    deltas: {
      ingresos: deltaDe(ingresosUsd, anterior?.ingresos),
      egresos: deltaDe(egresosUsd, anterior?.egresos),
      neto: deltaDe(netoUsd, anterior ? anterior.ingresos - anterior.egresos : undefined),
      ganancia: deltaDe(gananciaVentas, gananciaAnt),
    },
    sinCotizacion: sinCotizacion(actual.movs, cajas),
    porMedio: porMedioSlices,
    rentabilidadMes,
    margenPorTipo: margenTipo,
    flujoMes,
    gastosPorCategoria,
    comprasVentasMes,
    cobertura,
    mesesChip: serie.chip,
    muestras: muestras({
      rentabilidad: rentabilidadMes.filter((m) => m.facturacion !== 0).length,
      puente: ventasFiltradas.filter((v) => v.items.some((i) => i.costoUsd !== undefined)).length,
      flujo: flujoMes.filter((m) => m.ingresos !== 0 || m.egresos !== 0).length,
      comprasVentas: comprasVentasMes.filter((m) => m.ventas !== 0 || m.compras !== 0).length,
      medios: ventasFiltradas.reduce((a, v) => a + v.pagos.length, 0),
      gastos: actual.movs.filter((m) => m.tipo === "egreso").length,
    }),
  };
}

// ─────────────────────────── Inventario ───────────────────────────

export type ResumenInventario = {
  stockTodos: StockItem[];
  valorInventario: number;
  unidadesStock: number;
  diasInventario: number | null;
  inmovilizado: number;
  pctInmovilizado: number;
  aging: ReturnType<typeof agingBuckets>;
  stockPorCat: Record<StockCategoria, { unidades: number; valor: number }>;
  entradas: Record<StockCategoria, number>;
  salidas: Record<StockCategoria, number>;
  bajas: number;
  muestras: Muestras;
};

export function resumenInventario(
  celulares: Celular[],
  repuestos: Repuesto[],
  otros: OtroItem[],
  movs: MovimientoStockBulk[],
  ventas: Venta[],
  tickets: Ticket[],
  ctx: ContextoAnaliticas,
  /** Sin pasarlas (resumen mensual) no cuentan ni en el stock ni en el flujo. */
  notebooks?: Notebook[],
): ResumenInventario {
  const stockTodos = stockItems(celulares, repuestos, otros, movs, ctx.hoy, notebooks);
  const aging = agingBuckets(stockTodos);
  const valorInventario = stockTodos.reduce((a, i) => a + i.valorUsd, 0);
  const unidadesStock = stockTodos.reduce((a, i) => a + i.unidades, 0);
  const diasInventario = diasInventarioCelulares(movs, ventas);
  const inmovilizado = stockTodos
    .filter((i) => i.dias != null && i.dias > 90)
    .reduce((a, i) => a + i.valorUsd, 0);
  const pctInmovilizado = valorInventario > 0 ? (inmovilizado / valorInventario) * 100 : 0;

  const movsRango = movs.filter((m) => enRango(m.fechaISO, ctx.rango));
  const entradas: Record<StockCategoria, number> = { celular: 0, notebook: 0, repuesto: 0, otro: 0 };
  for (const m of movsRango) {
    if (m.tipo !== "ingreso") continue;
    if (m.itemTipo === "notebook" && !notebooks) continue;
    if (m.itemTipo === "celular" || m.itemTipo === "notebook") entradas[m.itemTipo] += 1;
    else entradas[m.itemTipo] += unidadesDeMovimiento(m.detalle) ?? 0;
  }
  const ventasFiltradas = ventas.filter((v) => enRango(v.fechaISO, ctx.rango));
  const ticketsFiltrados = tickets.filter((t) => enRango(t.fechaISO, ctx.rango));
  const salidas: Record<StockCategoria, number> = { celular: 0, notebook: 0, repuesto: 0, otro: 0 };
  for (const v of ventasFiltradas) {
    for (const i of v.items) {
      if (i.categoria === "celular") salidas.celular += i.cantidad;
      if (i.categoria === "notebook" && notebooks) salidas.notebook += i.cantidad;
      if (i.categoria === "otro") salidas.otro += i.cantidad;
      for (const r of i.repuestos ?? []) salidas.repuesto += r.cantidad;
    }
  }
  for (const t of ticketsFiltrados) {
    for (const s of t.servicios) {
      if (s.origen === "repuesto" && s.repuestoId) salidas.repuesto += s.cantidad ?? 1;
    }
  }
  const bajas = movsRango.filter((m) => m.tipo === "baja").length;

  const stockPorCat = Object.fromEntries(
    STOCK_CATS.map((c) => [
      c,
      {
        unidades: stockTodos.filter((i) => i.categoria === c).reduce((a, i) => a + i.unidades, 0),
        valor: stockTodos.filter((i) => i.categoria === c).reduce((a, i) => a + i.valorUsd, 0),
      },
    ]),
  ) as Record<StockCategoria, { unidades: number; valor: number }>;

  const conFecha = stockTodos.filter((i) => i.dias != null);
  const movidas = STOCK_CATS.reduce((a, c) => a + entradas[c] + salidas[c], 0) + bajas;

  return {
    stockTodos,
    valorInventario,
    unidadesStock,
    diasInventario,
    inmovilizado,
    pctInmovilizado,
    aging,
    stockPorCat,
    entradas,
    salidas,
    bajas,
    muestras: muestras({
      stock: unidadesStock,
      antiguedadStock: conFecha.length,
      flujoStock: movidas,
    }),
  };
}

/** Lo que lleva más de 90 días en stock, de mayor a menor valor. */
export function atencionInventario(stockTodos: StockItem[]): StockItem[] {
  return stockTodos
    .filter((i) => i.dias != null && i.dias > 90)
    .sort((a, b) => b.valorUsd - a.valorUsd)
    .slice(0, 6);
}

// ─────────────────────────── Clientes ───────────────────────────

export type ResumenClientes = {
  intel: ClienteIntel[];
  kpis: KpisClientes;
  cohortes: CohorteFila[];
  flujo: FlujoClientes;
  ranking: ProcedenciaRow[];
  ingresos: IngresoMes[];
  segmentos: SegmentoClientes[];
  muestras: Muestras;
};

export function resumenClientes(
  clientes: Cliente[],
  ventas: Venta[],
  tickets: Ticket[],
  ctx: ContextoAnaliticas,
): ResumenClientes {
  const intel = clientesIntel(clientes, ventas, tickets, ctx.hoy);
  const ranking = procedenciaRanking(intel);
  const cohortes = cohortesClientes(intel, ctx.hoy);
  const ingresos = ingresosPorMesClientes(ventas, tickets, intel, ctx.hoy);
  const conOps = intel.filter((c) => c.operaciones > 0).length;
  return {
    intel,
    kpis: kpisClientes(intel, ctx.hoy),
    cohortes,
    flujo: flujoClientes(intel),
    ranking,
    ingresos,
    segmentos: segmentosClientes(intel),
    muestras: muestras({
      valorClientes: intel.filter((c) => c.gastadoUsd > 0).length,
      segmentos: conOps,
      recorrido: conOps,
      cohortes: cohortes.filter((c) => c.iniciales > 0).length,
      ingresosClientes: ingresos.filter((m) => m.total > 0).length,
      canalClientes: intel.filter((c) => c.procedencia).length,
    }),
  };
}

// ─────────────────────────── Turnos ───────────────────────────

export type ResumenTurnos = {
  total: number;
  confirmados: number;
  cancelados: number;
  pendientes: number;
  atendidos: number;
  noVino: number;
  /** Atendidos sobre (atendidos + no vino); `null` si todavía no se marcó ninguno. */
  tasaAsistencia: number | null;
  /** Pasados que siguen pendientes/confirmados (nadie los marcó). */
  sinConfirmarPasados: number;
  porTipo: Row[];
  porEstado: Row[];
  porHora: Row[];
  porDia: Row[];
  muestras: Muestras;
};

export function resumenTurnos(turnos: Turno[]): ResumenTurnos {
  const confirmados = turnos.filter((t) => t.estado === "confirmado").length;
  const cancelados = turnos.filter((t) => t.estado === "cancelado").length;
  const pendientes = turnos.filter((t) => t.estado === "pendiente").length;
  const atendidos = turnos.filter((t) => t.estado === "atendido").length;
  const noVino = turnos.filter((t) => t.estado === "no_vino").length;
  // `dayOffset` negativo = turno pasado (ver `listTurnosRango`). Los vencidos
  // son los que nadie marcó como atendido / no vino / cancelado.
  const sinConfirmarPasados = turnos.filter(
    (t) => (t.estado === "pendiente" || t.estado === "confirmado") && t.dayOffset < 0,
  ).length;

  const tipos = ["compra", "deja", "retira", "cotizar", "otro"] as const;
  const estados = ["pendiente", "confirmado", "atendido", "no_vino", "cancelado"] as const;
  const TIPO_LABEL: Record<(typeof tipos)[number], string> = {
    compra: "Compra equipo",
    deja: "Deja reparación",
    retira: "Retira reparación",
    cotizar: "Cotizar",
    otro: "Otro",
  };
  const ESTADO_LABEL: Record<(typeof estados)[number], string> = {
    pendiente: "Sin confirmar",
    confirmado: "Confirmado",
    atendido: "Atendido",
    no_vino: "No vino",
    cancelado: "Cancelado",
  };

  const porHora: Row[] = Array.from({ length: 12 }, (_, i) => {
    const h = i + 9;
    return { label: String(h), value: turnos.filter((t) => Number(t.hora.slice(0, 2)) === h).length };
  });
  const porDia: Row[] = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((label, i) => ({
    label,
    value: turnos.filter((t) => {
      const [y, m, d] = t.fecha.split("-").map(Number);
      return (new Date(y, m - 1, d).getDay() + 6) % 7 === i;
    }).length,
  }));

  return {
    total: turnos.length,
    confirmados,
    cancelados,
    pendientes,
    atendidos,
    noVino,
    tasaAsistencia: atendidos + noVino > 0 ? (atendidos / (atendidos + noVino)) * 100 : null,
    sinConfirmarPasados,
    porTipo: tipos.map((t) => ({
      label: TIPO_LABEL[t],
      value: turnos.filter((x) => x.tipo === t).length,
    })),
    porEstado: estados.map((e) => ({
      label: ESTADO_LABEL[e],
      value: turnos.filter((x) => x.estado === e).length,
    })),
    porHora,
    porDia,
    muestras: muestras({
      estadoTurnos: turnos.length,
      motivoTurnos: turnos.length,
      horaTurnos: turnos.length,
      diaTurnos: turnos.length,
    }),
  };
}
