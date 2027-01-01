import type {
  Caja,
  Celular,
  MovimientoCaja,
  MovimientoCC,
  Notebook,
  OtroItem,
  Repuesto,
  Venta,
  Ticket,
  TicketStatus,
} from "@/lib/types";
import { RUBRO_LABEL, RUBRO_ORDEN, categoriaDe, ingresoItem, recargoDePagos, type Rubro, type RubroLabels } from "@/lib/ventas";
import { diasEntre, enRango, hoyISO, sumarDias, type Rango } from "@/lib/date-presets";
import { diasEnStock } from "@/lib/inventario";
import { otroCantidad, otroValorStock } from "@/lib/otros";
import type { MovimientoStockBulk } from "@/lib/db/inventario";

const MESES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]; // orden de Date#getDay()

function claveDia(y: number, m0: number, d: number): string {
  return `${y}-${String(m0 + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Facturación real por mes, últimos `meses` meses (incluye el actual).
 * Meses sin ventas salen en 0 -- no se saltean, para que el gráfico de
 * barras siempre tenga el mismo ancho.
 *
 * `fechaISO` es siempre "YYYY-MM-DD": lo leemos con slice, nunca con
 * `new Date(iso)` -- ese constructor parsea como UTC medianoche, y leerlo
 * después con `.getMonth()` (hora local) corre la fecha un día para atrás
 * en cualquier huso horario negativo (Argentina incluida). */
export function ventasPorMes(
  ventas: Venta[],
  meses = 6,
  hoy = new Date(),
): { mes: string; usd: number }[] {
  const totales = new Map<string, number>();
  for (const v of ventas) {
    const clave = v.fechaISO.slice(0, 7); // "YYYY-MM"
    totales.set(clave, (totales.get(clave) ?? 0) + v.totalUsd);
  }
  const out: { mes: string; usd: number }[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({ mes: MESES[d.getMonth()], usd: totales.get(clave) ?? 0 });
  }
  return out;
}

/** Facturación real por día, últimos `dias` días (incluye hoy) -- para el
 * gráfico de "facturación acumulada". Mismo cuidado que `ventasPorMes`:
 * las claves de día se arman con aritmética local, nunca `.toISOString()`
 * (esa sí vuelve a UTC y puede correr un día en husos positivos). */
export function facturacionDiaria(ventas: Venta[], dias = 14, hoy = new Date()): number[] {
  const totales = new Map<string, number>();
  for (const v of ventas) {
    totales.set(v.fechaISO.slice(0, 10), (totales.get(v.fechaISO.slice(0, 10)) ?? 0) + v.totalUsd);
  }
  const out: number[] = [];
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i);
    out.push(totales.get(claveDia(d.getFullYear(), d.getMonth(), d.getDate())) ?? 0);
  }
  return out;
}

export type RubroMes = { mes: string } & Record<Rubro, number>;

/** Facturación real por mes y por rubro, últimos `meses` meses (incluye el
 * actual) -- mismo `categoriaDe` que `margenPorTipo`/`ventasPorRubro`
 * (dashboard), una sola fuente de verdad para qué es cada rubro. Alimenta
 * `TendenciaRubros`. Mismo cuidado de husos horarios que `ventasPorMes`
 * (`fechaISO` se lee con `.slice()`, nunca con `new Date(iso)`). */
export function ventasPorRubroMes(
  ventas: Venta[],
  meses = 6,
  hoy = new Date(),
): RubroMes[] {
  const vacio = (): Record<Rubro, number> => ({ celular: 0, notebook: 0, servicio: 0, otro: 0, libre: 0 });
  const totales = new Map<string, Record<Rubro, number>>();
  for (const v of ventas) {
    const clave = v.fechaISO.slice(0, 7); // "YYYY-MM"
    const acc = totales.get(clave) ?? vacio();
    for (const item of v.items) {
      const cat = categoriaDe(item);
      acc[cat] += item.precioUsd * item.cantidad;
    }
    totales.set(clave, acc);
  }
  const out: RubroMes[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    out.push({ mes: MESES[d.getMonth()], ...(totales.get(clave) ?? vacio()) });
  }
  return out;
}

export type VentaDia = {
  dia: string;
  /** Total facturado ese día de la semana en todo el período. */
  usd: number;
  operaciones: number;
  /** Promedio por ocurrencia de ese día en el calendario del período
   * (`usd / cantidad de lunes, martes, …`). Es lo que se grafica: sumar
   * totales favorece al día que cae más veces en el rango (5 sábados vs 4
   * lunes). Cuenta también los días sin ventas. */
  promedioUsd: number;
};

/** Facturación por día de la semana (Lun a Dom), sobre el conjunto de
 * ventas que se le pase (respeta el filtro de fecha de la pestaña Ventas
 * si se lo llama con `ventasFiltradas`). `fechaISO` se arma en `Date(y, m-1,
 * d)` -- construcción local a propósito, nunca `new Date(iso).getDay()`
 * (ese constructor parsea la fecha como UTC medianoche, y `getDay()` la lee
 * en hora local -- mismo bug de huso horario que ya nos mordió en
 * `ventasPorMes`/`facturacionDiaria`).
 *
 * `rango` define cuántas veces cae cada día de la semana. Un lado vacío es
 * abierto: sin `desde` arranca en la primera venta; sin `hasta` (o con un
 * `hasta` futuro) termina hoy -- los días que todavía no pasaron no tienen
 * ventas y diluirían el promedio. */
export function ventasPorDiaSemana(
  ventas: Venta[],
  rango: Rango = { desde: "", hasta: "" },
  hoy = new Date(),
): VentaDia[] {
  const totales = Array.from({ length: 7 }, () => ({ usd: 0, operaciones: 0 }));
  let primera = "";
  for (const v of ventas) {
    const dia = v.fechaISO.slice(0, 10);
    if (!primera || dia < primera) primera = dia;
    const [y, m, d] = dia.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    totales[dow].usd += v.totalUsd;
    totales[dow].operaciones += 1;
  }

  const hoyIso = hoyISO(hoy);
  const desde = rango.desde || primera;
  const hasta = rango.hasta && rango.hasta < hoyIso ? rango.hasta : hoyIso;
  // Cuántas veces cae cada día de la semana en [desde, hasta].
  const ocurrencias = Array.from({ length: 7 }, () => 0);
  if (desde && desde <= hasta) {
    const n = diasEntre(desde, hasta) + 1;
    for (let i = 0; i < n; i++) {
      const [y, m, d] = sumarDias(desde, i).split("-").map(Number);
      ocurrencias[new Date(y, m - 1, d).getDay()] += 1;
    }
  }

  const orden = [1, 2, 3, 4, 5, 6, 0]; // Lun..Dom
  return orden.map((i) => ({
    dia: DIAS_SEMANA[i],
    usd: Math.round(totales[i].usd),
    operaciones: totales[i].operaciones,
    promedioUsd: ocurrencias[i] > 0 ? Math.round(totales[i].usd / ocurrencias[i]) : 0,
  }));
}

export type MargenPorTipo = {
  tipo: string;
  operaciones: number;
  margenPct: number;
  gananciaUsd: number;
  /** Facturación con costo cargado (la base del margen) -- para el scatter
   * de "Margen vs facturación" y el waterfall de resultado. */
  facturacionUsd: number;
};

/** Margen real por rubro (mismo `categoriaDe` que `ventasPorRubro` del
 * dashboard -- una sola fuente de verdad), todo el historial de ventas.
 * `VentaItem.costoUsd` es opcional: un ítem sin costo cargado no entra en
 * el cálculo de margen (ni en ingreso ni en ganancia), pero sí cuenta como
 * operación -- así un rubro con costos sin cargar no queda con margen 0
 * artificial, muestra el margen real de lo que sí tiene costo. */
export function margenPorTipo(
  ventas: Venta[],
  labels: RubroLabels = RUBRO_LABEL,
): MargenPorTipo[] {
  const operaciones = new Map<string, number>();
  const ingreso = new Map<string, number>();
  const ganancia = new Map<string, number>();

  for (const v of ventas) {
    for (const item of v.items) {
      const cat = categoriaDe(item);
      operaciones.set(cat, (operaciones.get(cat) ?? 0) + 1);
      if (item.costoUsd === undefined) continue;
      ingreso.set(cat, (ingreso.get(cat) ?? 0) + ingresoItem(item));
      ganancia.set(
        cat,
        (ganancia.get(cat) ?? 0) + ingresoItem(item) - item.costoUsd * item.cantidad,
      );
    }
  }

  return RUBRO_ORDEN.map((cat) => {
    const ing = ingreso.get(cat) ?? 0;
    const gan = ganancia.get(cat) ?? 0;
    return {
      tipo: labels[cat],
      operaciones: operaciones.get(cat) ?? 0,
      margenPct: ing > 0 ? Math.round((gan / ing) * 1000) / 10 : 0,
      gananciaUsd: Math.round(gan),
      facturacionUsd: Math.round(ing),
    };
  });
}

export type RentabilidadMes = {
  mes: string;
  facturacion: number;
  ganancia: number;
  margenPct: number;
};

/** Evolución mensual de la rentabilidad: facturación total (`totalUsd`,
 * misma base que el KPI) contra ganancia real (mismo criterio de costo que
 * `margenPorTipo`: ítems sin costo no generan ganancia). El margen % del
 * mes es ganancia sobre facturación total -- conservador si hay ítems sin
 * costo cargado, nunca mayor a 100. Meses sin ventas van en 0 para que la
 * línea no saltee períodos. Mismo cuidado de huso horario que
 * `ventasPorMes`. */
export function rentabilidadPorMes(
  ventas: Venta[],
  meses = 6,
  hoy = new Date(),
): RentabilidadMes[] {
  const totales = new Map<string, { facturacion: number; ganancia: number; recargo: number }>();
  for (const v of ventas) {
    const clave = v.fechaISO.slice(0, 7); // "YYYY-MM"
    const acc = totales.get(clave) ?? { facturacion: 0, ganancia: 0, recargo: 0 };
    acc.facturacion += v.totalUsd;
    acc.recargo += recargoDePagos(v.pagos);
    for (const item of v.items) {
      if (item.costoUsd === undefined) continue;
      acc.ganancia += ingresoItem(item) - item.costoUsd * item.cantidad;
    }
    totales.set(clave, acc);
  }
  const out: RentabilidadMes[] = [];
  for (let i = meses - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    const clave = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const t = totales.get(clave) ?? { facturacion: 0, ganancia: 0, recargo: 0 };
    out.push({
      mes: MESES[d.getMonth()],
      facturacion: Math.round(t.facturacion),
      ganancia: Math.round(t.ganancia),
      margenPct:
        t.facturacion > 0
          ? Math.round((t.ganancia / (t.facturacion + t.recargo)) * 1000) / 10
          : 0,
    });
  }
  return out;
}

export type VentasPorFalla = { falla: string; totalUsd: number; tickets: number };

/** Presupuestado (`presupuestoUsd`) por tipo de falla, ranking de mayor a
 * menor. A diferencia de un conteo simple, pesa cada falla por lo que
 * factura de verdad -- una falla poco frecuente pero cara puede pesar más
 * que una habitual y barata. Incluye tickets en cualquier estado:
 * `presupuestoUsd` ya es la suma de los ítems cargados, no depende de haberse
 * entregado. */
export function ventasBrutasPorFalla(tickets: Ticket[]): VentasPorFalla[] {
  const totales = new Map<string, { falla: string; totalUsd: number; tickets: number }>();
  for (const t of tickets) {
    const falla = t.falla.trim().replace(/\s+/g, " ") || "Sin especificar";
    // Es texto libre: «No carga» y «NO CARGA» son la misma falla.
    const clave = falla.toLocaleLowerCase("es-AR");
    const cur = totales.get(clave) ?? { falla, totalUsd: 0, tickets: 0 };
    cur.totalUsd += t.presupuestoUsd;
    cur.tickets += 1;
    totales.set(clave, cur);
  }
  return Array.from(totales.values())
    .map((v) => ({ falla: v.falla, totalUsd: Math.round(v.totalUsd), tickets: v.tickets }))
    .sort((a, b) => b.totalUsd - a.totalUsd);
}

const ANTIGUEDAD_RANGOS: { rango: string; maxDias: number }[] = [
  { rango: "0-3 días", maxDias: 3 },
  { rango: "4-7 días", maxDias: 7 },
  { rango: "8-15 días", maxDias: 15 },
  { rango: "16-30 días", maxDias: 30 },
  { rango: "+30 días", maxDias: Infinity },
];

export type AntiguedadTickets = { rango: string; tickets: number };

/** Distribución de antigüedad (días desde el ingreso) de los tickets que
 * todavía no se entregaron -- proxy real de "cuánto está tardando" sin
 * necesitar un timestamp de cierre (`tickets` no lo tiene, ver "Estado de la
 * migración" en CLAUDE.md). Mismo cuidado de huso horario que el resto del
 * archivo: `fechaISO` se arma con `Date(y, m-1, d)` local, nunca
 * `new Date(iso)`. */
export function antiguedadTicketsAbiertos(
  tickets: Ticket[],
  hoy = new Date(),
): AntiguedadTickets[] {
  const hoyLocal = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
  const counts = ANTIGUEDAD_RANGOS.map(() => 0);
  for (const t of tickets) {
    if (t.estado === "entregado") continue;
    const [y, m, d] = t.fechaISO.split("-").map(Number);
    const dias = Math.floor((hoyLocal - new Date(y, m - 1, d).getTime()) / 86_400_000);
    const idx = ANTIGUEDAD_RANGOS.findIndex((r) => dias <= r.maxDias);
    counts[idx]++;
  }
  return ANTIGUEDAD_RANGOS.map((r, i) => ({ rango: r.rango, tickets: counts[i] }));
}

export type TiempoEntrega = {
  /** Días promedio entre el ingreso y la entrega; `null` sin entregas. */
  promedioDias: number | null;
  entregadas: number;
  rangos: { rango: string; tickets: number }[];
};

const TIEMPO_RANGOS = [
  { rango: "En el día", max: 0 },
  { rango: "1 a 2 días", max: 2 },
  { rango: "3 a 7 días", max: 7 },
  { rango: "8 a 15 días", max: 15 },
  { rango: "Más de 15 días", max: Infinity },
];

/** Cuánto tardó cada reparación **entregada en el rango** (ingreso →
 * entrega). Los tickets sin fecha de entrega registrada quedan afuera. */
export function tiemposDeEntrega(tickets: Ticket[], rango: Rango): TiempoEntrega {
  const dias = tickets.flatMap((t) =>
    t.estado === "entregado" && t.entregadoISO && enRango(t.entregadoISO, rango)
      ? [Math.max(0, diasEntre(t.fechaISO.slice(0, 10), t.entregadoISO))]
      : [],
  );
  const cuentas = TIEMPO_RANGOS.map(() => 0);
  for (const d of dias) cuentas[TIEMPO_RANGOS.findIndex((r) => d <= r.max)] += 1;
  return {
    promedioDias: dias.length ? dias.reduce((a, d) => a + d, 0) / dias.length : null,
    entregadas: dias.length,
    rangos: TIEMPO_RANGOS.map((r, i) => ({ rango: r.rango, tickets: cuentas[i] })),
  };
}

export type ProductoVendido = { detalle: string; unidades: number; facturacionUsd: number };

/** Productos más vendidos por unidades (a igualdad, el que más facturó).
 * Quedan afuera los regalos y los servicios: no son productos vendidos. */
export function productosMasVendidos(ventas: Venta[]): ProductoVendido[] {
  const por = new Map<string, ProductoVendido>();
  for (const v of ventas) {
    for (const i of v.items) {
      if (i.regalo || categoriaDe(i) === "servicio") continue;
      const detalle = i.detalle.trim().replace(/\s+/g, " ");
      const clave = detalle.toLocaleUpperCase("es-AR");
      const cur = por.get(clave) ?? { detalle, unidades: 0, facturacionUsd: 0 };
      cur.unidades += i.cantidad;
      cur.facturacionUsd += i.precioUsd * i.cantidad;
      por.set(clave, cur);
    }
  }
  return [...por.values()].sort(
    (a, b) => b.unidades - a.unidades || b.facturacionUsd - a.facturacionUsd,
  );
}

export type TicketsDia = { dia: string; tickets: number };

/** Tickets ingresados por día de la semana (Lun a Dom) -- mismo patrón que
 * `ventasPorDiaSemana`, mismo cuidado de huso horario. */
export function ticketsPorDiaSemana(tickets: Ticket[]): TicketsDia[] {
  const totales = Array.from({ length: 7 }, () => 0);
  for (const t of tickets) {
    const [y, m, d] = t.fechaISO.split("-").map(Number);
    const dow = new Date(y, m - 1, d).getDay();
    totales[dow] += 1;
  }
  const orden = [1, 2, 3, 4, 5, 6, 0]; // Lun..Dom
  return orden.map((i) => ({ dia: DIAS_SEMANA[i], tickets: totales[i] }));
}

/** Franjas horarias del heatmap de actividad (label + test sobre la hora). */
export const ACTIVIDAD_FRANJAS = [
  { label: "Mañana", test: (h: number) => h < 13 },
  { label: "Tarde", test: (h: number) => h >= 13 && h < 17 },
  { label: "Noche", test: (h: number) => h >= 17 },
] as const;

/** Grilla de actividad de tickets: filas = franja horaria (mañana/tarde/
 * noche), columnas = día de la semana (Lun..Dom). La hora sale del display
 * `ingreso` ("07 sep 14:32" -> últimos 5 chars) para no tocar el modelo de
 * Ticket con un campo más; el día con parseo local-safe. Se calcula en el
 * server (`HeatmapActividad` recibe la grilla ya lista). */
export function actividadTickets(tickets: Ticket[]): number[][] {
  const grid = ACTIVIDAD_FRANJAS.map(() => Array.from({ length: 7 }, () => 0));
  for (const t of tickets) {
    const [y, m, d] = t.fechaISO.split("-").map(Number);
    const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; // Lun=0..Dom=6
    const hora = parseInt(t.ingreso.slice(-5), 10);
    const fi = ACTIVIDAD_FRANJAS.findIndex((f) => f.test(hora));
    if (fi >= 0) grid[fi][dow]++;
  }
  return grid;
}

// ── Reparaciones: embudo de estados y aceptación ───────

/** Línea principal del flujo (`TICKET_FLOW` de lib/status.ts sin la rama
 * `esperando_repuesto`: esperar el repuesto es parte de la fase de
 * reparación, no un paso propio del embudo). */
const FUNNEL_ETAPAS: TicketStatus[] = [
  "recibido",
  "diagnosticado",
  "presupuestado",
  "aprobado",
  "en_reparacion",
  "listo",
  "entregado",
];

export type FunnelEtapa = {
  estado: TicketStatus;
  /** Tickets parados exactamente en esta etapa ahora. */
  ahora: number;
  /** Tickets que alcanzaron esta etapa o más allá. */
  alcanzados: number;
};

/** Embudo de reparaciones sobre los estados reales del flujo: la caída
 * entre etapas consecutivas marca dónde se acumula el trabajo. La rama
 * `esperando_repuesto` se computa dentro de "en_reparacion". */
export function funnelTickets(tickets: Ticket[]): FunnelEtapa[] {
  const exactos = new Map<TicketStatus, number>(FUNNEL_ETAPAS.map((e) => [e, 0]));
  for (const t of tickets) {
    const etapa = t.estado === "esperando_repuesto" ? "en_reparacion" : t.estado;
    exactos.set(etapa, (exactos.get(etapa) ?? 0) + 1);
  }
  const etapas = FUNNEL_ETAPAS.map((estado) => ({
    estado,
    ahora: exactos.get(estado) ?? 0,
    alcanzados: 0,
  }));
  let acum = 0;
  for (let i = etapas.length - 1; i >= 0; i--) {
    acum += etapas[i].ahora;
    etapas[i].alcanzados = acum;
  }
  return etapas;
}

export type TasaAceptacion = {
  presupuestadas: number;
  aceptadas: number;
  /** 0..100; 0 sin datos (evita NaN). */
  pct: number;
};

/** Tasa de aceptación de presupuestos: de los tickets cotizados (llegaron a
 * "Presupuestado"), cuántos avanzaron a "Aprobado". No existe estado
 * "rechazado" -- los que siguen en `presupuestado` están pendientes de
 * decisión y entran al denominador. */
export function tasaAceptacion(tickets: Ticket[]): TasaAceptacion {
  const f = funnelTickets(tickets);
  const de = (e: TicketStatus) => f.find((x) => x.estado === e)?.alcanzados ?? 0;
  const presupuestadas = de("presupuestado");
  const aceptadas = de("aprobado");
  return {
     presupuestadas,
     aceptadas,
     pct: presupuestadas > 0 ? (aceptadas / presupuestadas) * 100 : 0,
   };
}

// ── Inventario: stock vivo, antigüedad y rotación ───────
//
// Los ítems no tienen fecha de ingreso propia (Celular/Repuesto/OtroItem no
// la guardan): la antigüedad se reconstruye de los movimientos de stock,
// que registran cada ingreso/egreso/baja por ítem. El egreso real de un
// equipo es su venta (los movimientos "egreso" son de repuestos usados en
// ventas), así que la rotación de celulares se mide ingreso → fecha de venta.

export type StockCategoria = "celular" | "notebook" | "repuesto" | "otro";

/** Orden fijo de las categorías de inventario -- mismo rol que
 * `RUBRO_ORDEN` para ventas: mismo orden ⇒ mismo tono (`chartColor`) y
 * mismo label en toda la sección. */
export const STOCK_CATS: StockCategoria[] = ["celular", "notebook", "repuesto", "otro"];

export const CAT_STOCK_LABEL: Record<StockCategoria, string> = {
  celular: "Celulares",
  notebook: "Notebooks",
  repuesto: "Repuestos",
  otro: "Otros productos",
};

/** Un ítem de stock "vivo" (equipo no vendido, repuesto/otro con stock)
 * con todo lo que necesitan los charts de la pestaña: unidades, valor a
 * costo (misma base que `InventarioValor`), margen de venta potencial y
 * días en stock según los movimientos. */
export type StockItem = {
  categoria: StockCategoria;
  id: string;
  nombre: string;
  unidades: number;
  valorUsd: number;
  /** Margen de venta potencial. Repuestos: null -- no tienen precio de
   * venta propio (se carga a mano en cada ticket/venta). */
  margenPct: number | null;
  /** Días desde el ingreso (celulares y notebooks: su fecha de alta, o el
   * primer movimiento de ingreso si no la traen;
   * repuestos/otros: último ingreso, aproxima la antigüedad de la tanda
   * actual). Null si el ítem no tiene ningún registro de ingreso
   * (anteriores a los movimientos de stock). */
  dias: number | null;
};

/** Días entre una fechaISO y hoy. Parseo local seguro (ver nota de
 * `ventasPorMes`: nunca `new Date(iso)`, que corre un día en UTC−3). */
function diasDesdeISO(iso: string, hoy: Date): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.floor((hoy.getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000);
}

/** Días entre dos fechasISO (b − a), mismo parseo local. */
function diasEntreISO(a: string, b: string): number {
  const [ay, am, ad] = a.split("-").map(Number);
  const [by, bm, bd] = b.split("-").map(Number);
  return Math.round(
    (new Date(by, bm - 1, bd).getTime() - new Date(ay, am - 1, ad).getTime()) / 86_400_000,
  );
}

export function stockItems(
  celulares: Celular[],
  repuestos: Repuesto[],
  otros: OtroItem[],
  movs: MovimientoStockBulk[],
  hoy = new Date(),
  notebooks: Notebook[] = [],
): StockItem[] {
  // primer/último ingreso por ítem -- llegan ordenados por fecha, pero no
  // depender de eso: el último siempre gana
  const primerIngreso = new Map<string, string>();
  const ultimoIngreso = new Map<string, string>();
  for (const m of movs) {
    if (m.tipo !== "ingreso") continue;
    const clave = `${m.itemTipo}:${m.itemId}`;
    if (!primerIngreso.has(clave)) primerIngreso.set(clave, m.fechaISO);
    ultimoIngreso.set(clave, m.fechaISO);
  }
  const items: StockItem[] = [];
  const agregarUnidad = (categoria: "celular" | "notebook", e: Celular | Notebook) => {
    // mismo criterio "en stock" que Inventario y Patrimonio: ni vendido ni extraviado
    if (e.estado === "vendido" || e.estado === "extraviado") return;
    const fecha = primerIngreso.get(`${categoria}:${e.id}`);
    items.push({
      categoria,
      id: e.id,
      nombre: `${e.modelo} ${e.almacenamiento}`.trim(),
      unidades: 1,
      valorUsd: e.costoUsd,
      margenPct: e.precioUsd > 0 ? ((e.precioUsd - e.costoUsd) / e.precioUsd) * 100 : null,
      // Los mismos «Días» que muestra Inventario.
      dias: diasEnStock(e, hoyISO(hoy)) ?? (fecha ? diasDesdeISO(fecha, hoy) : null),
    });
  };
  for (const e of celulares) agregarUnidad("celular", e);
  for (const n of notebooks) agregarUnidad("notebook", n);
  for (const r of repuestos) {
    if (r.stock <= 0) continue;
    const fecha = ultimoIngreso.get(`repuesto:${r.id}`);
    items.push({
      categoria: "repuesto",
      id: r.id,
      nombre: r.modelo ? `${r.nombre} · ${r.modelo}` : r.nombre,
      unidades: r.stock,
      valorUsd: r.stock * r.costoUsd,
      margenPct: null,
      dias: fecha ? diasDesdeISO(fecha, hoy) : null,
    });
  }
  for (const o of otros) {
    const unidades = otroCantidad(o);
    if (unidades <= 0) continue;
    // costo unitario: serializado promedia las unidades (pueden entrar en
    // tandas de distinto costo), el resto ya es por unidad
    const costoUnitario = o.serializado ? otroValorStock(o) / unidades : o.costoUsd;
    const fecha = ultimoIngreso.get(`otro:${o.id}`);
    items.push({
      categoria: "otro",
      id: o.id,
      nombre: o.nombre,
      unidades,
      valorUsd: costoUnitario * unidades,
      margenPct: o.precioUsd > 0 ? ((o.precioUsd - costoUnitario) / o.precioUsd) * 100 : null,
      dias: fecha ? diasDesdeISO(fecha, hoy) : null,
    });
  }
  return items;
}

export const AGING_RANGOS = [
  { rango: "0-30", max: 30 },
  { rango: "31-60", max: 60 },
  { rango: "61-90", max: 90 },
  { rango: "91-180", max: 180 },
  { rango: "180+", max: Number.POSITIVE_INFINITY },
] as const;

export type AgingCelda = { unidades: number; valor: number; productos: number };

/** Antigüedad del stock en rangos: unidades, valor a costo y cantidad de
 * productos, total y por categoría -- alimenta el anillo y el heatmap.
 * Ítems sin registro de ingreso quedan afuera: no hay forma honesta de
 * ubicarlos en un rango. */
export function agingBuckets(items: StockItem[]): {
  rango: string;
  total: AgingCelda;
  porCategoria: Record<StockCategoria, AgingCelda>;
}[] {
  const vacia = (): AgingCelda => ({ unidades: 0, valor: 0, productos: 0 });
  const buckets = AGING_RANGOS.map((r) => ({
    rango: r.rango as string,
    total: vacia(),
    porCategoria: { celular: vacia(), notebook: vacia(), repuesto: vacia(), otro: vacia() },
  }));
  for (const it of items) {
    if (it.dias == null) continue;
    const i = AGING_RANGOS.findIndex((r) => it.dias! <= r.max);
    if (i < 0) continue; // "180+" atrapa todo, defensivo
    const b = buckets[i];
    b.total.unidades += it.unidades;
    b.total.valor += it.valorUsd;
    b.total.productos += 1;
    const c = b.porCategoria[it.categoria];
    c.unidades += it.unidades;
    c.valor += it.valorUsd;
    c.productos += 1;
  }
  return buckets;
}

/** Promedio de días que tardó un equipo en salir del inventario, del
 * recorrido real (primer ingreso → fecha de venta). Solo celulares: son
 * unidades únicas rastreables de punta a punta; el stock de
 * repuestos/otros mezcla tandas. Null sin ningún recorrido completo. */
export function diasInventarioCelulares(
  movs: MovimientoStockBulk[],
  ventas: Venta[],
): number | null {
  const primerIngreso = new Map<string, string>();
  for (const m of movs) {
    if (m.itemTipo === "celular" && m.tipo === "ingreso" && !primerIngreso.has(m.itemId)) {
      primerIngreso.set(m.itemId, m.fechaISO);
    }
  }
  const ventaDeCelular = new Map<string, string>();
  for (const v of ventas) {
    for (const i of v.items) {
      if (i.celularId && !ventaDeCelular.has(i.celularId)) ventaDeCelular.set(i.celularId, v.fechaISO);
    }
  }
  const dias: number[] = [];
  for (const [id, ingreso] of primerIngreso) {
    const venta = ventaDeCelular.get(id);
    if (!venta) continue;
    const d = diasEntreISO(ingreso, venta);
    if (d >= 0) dias.push(d);
  }
  return dias.length ? Math.round(dias.reduce((a, b) => a + b, 0) / dias.length) : null;
}

/** Unidades que registra el detalle de un movimiento de repuesto/otro
 * ("Ingreso: +3 unidades", "Usado en venta V-12: -2 unidades"). Celulares no
 * lo necesitan (unidad única). Null si el detalle no trae cantidad. */
export function unidadesDeMovimiento(detalle: string): number | null {
  const m = /[+-]\s?(\d+)\s?unidades/.exec(detalle);
  return m ? Number(m[1]) : null;
}



// ─────────────────────── Movimientos de caja en USD ───────────────────────

/** USD de un movimiento de caja: caja en dólares → el monto tal cual; caja en
 * pesos → monto ÷ la cotización GUARDADA en el movimiento. `null` si es en
 * pesos y no tiene cotización (todos los anteriores a la columna
 * `cotizacion`): no se adivina con el blue de hoy -- eso hacía que los
 * totales de Finanzas cambiaran solos cada día. */
export function movimientoEnUsd(m: MovimientoCaja, caja: Caja): number | null {
  if (caja.moneda === "usd") return m.monto;
  if (m.cotizacion == null || m.cotizacion <= 0) return null;
  return m.monto / m.cotizacion;
}

export type SinCotizacion = {
  cantidad: number;
  ingresosArs: number;
  egresosArs: number;
};

/** Movimientos en pesos que no se pueden pasar a USD (sin cotización
 * guardada), para informarlos aparte en vez de sumarlos en silencio. */
export function sinCotizacion(movs: MovimientoCaja[], cajas: Caja[]): SinCotizacion {
  const porId = new Map(cajas.map((c) => [c.id, c]));
  const out: SinCotizacion = { cantidad: 0, ingresosArs: 0, egresosArs: 0 };
  for (const m of movs) {
    const caja = porId.get(m.cajaId);
    if (!caja || movimientoEnUsd(m, caja) !== null) continue;
    out.cantidad += 1;
    if (m.tipo === "ingreso") out.ingresosArs += m.monto;
    else out.egresosArs += m.monto;
  }
  return out;
}

export type CobradoReparaciones = {
  /** Cobrado en cajas (ingresos con `ticketId`), pasado a USD con la
   * cotización guardada. */
  cajaUsd: number;
  /** Entregado a cuenta corriente (cargos con `ticketId`): se factura pero
   * todavía no es plata en mano. */
  ccUsd: number;
  totalUsd: number;
  /** Tickets que aportaron algún cobro contado en `totalUsd`. */
  ticketIds: Set<number>;
  /** Cobros en pesos del rango que quedaron afuera por no tener cotización. */
  sinCotizacion: { cantidad: number; ars: number };
};

/** Lo cobrado por reparaciones en el rango: los pagos registrados al
 * entregar el equipo (`entregarTicket`), fechados por cuándo se cobraron --
 * no por cuándo se creó el ticket ni por su presupuesto, que incluye
 * tickets sin aprobar o todavía en el taller. Suma los ingresos de caja con
 * `ticketId` (pasados a USD con la cotización guardada) y los cargos de
 * cuenta corriente con `ticketId` (ya en USD). */
export function cobradoReparaciones(
  movsCaja: MovimientoCaja[],
  movsCC: MovimientoCC[],
  cajas: Caja[],
  rango: Rango,
): CobradoReparaciones {
  const porId = new Map(cajas.map((c) => [c.id, c]));
  const out: CobradoReparaciones = {
    cajaUsd: 0,
    ccUsd: 0,
    totalUsd: 0,
    ticketIds: new Set(),
    sinCotizacion: { cantidad: 0, ars: 0 },
  };

  for (const m of movsCaja) {
    if (m.tipo !== "ingreso" || m.ticketId == null || !enRango(m.fechaISO, rango)) continue;
    const caja = porId.get(m.cajaId);
    if (!caja) continue;
    const usd = movimientoEnUsd(m, caja);
    if (usd === null) {
      out.sinCotizacion.cantidad += 1;
      out.sinCotizacion.ars += m.monto;
      continue;
    }
    out.cajaUsd += usd;
    out.ticketIds.add(m.ticketId);
  }
  for (const m of movsCC) {
    if (m.tipo !== "cargo" || m.ticketId == null || !enRango(m.fechaISO, rango)) continue;
    out.ccUsd += m.montoUsd;
    out.ticketIds.add(m.ticketId);
  }
  out.totalUsd = out.cajaUsd + out.ccUsd;
  return out;
}
