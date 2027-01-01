/** Cuántos datos necesita cada gráfico de Analíticas para que se lea bien.
 *
 * Por debajo del mínimo el gráfico queda borroso detrás de un cartel
 * («Todavía hay pocos datos») con «Ver igual»; sin ningún dato, solo el aviso de vacío. La cuenta
 * se hace en el server (`muestras` de cada `resumen*`); acá viven las reglas y
 * los textos. Un gráfico nuevo suma su línea en `REGLAS`. */

type Regla = {
  /** Desde cuántos datos se dibuja directo. */
  minimo: number;
  /** Qué se cuenta, en singular y plural («venta» / «ventas»). */
  uno: string;
  varios: string;
  /** El gráfico respeta el período elegido: conviene sugerir uno más largo. */
  porPeriodo: boolean;
};

const regla = (minimo: number, uno: string, varios: string, porPeriodo = true): Regla => ({
  minimo, uno, varios, porPeriodo,
});

export const REGLAS = {
  // Ventas
  acumulada: regla(5, "día con ventas", "días con ventas"),
  productos: regla(10, "producto vendido", "productos vendidos"),
  rubros: regla(10, "venta", "ventas"),
  vendedores: regla(10, "venta", "ventas"),
  canales: regla(10, "venta con canal cargado", "ventas con canal cargado"),
  modalidad: regla(10, "venta", "ventas"),
  diaSemana: regla(20, "venta", "ventas"),
  tendencia: regla(3, "mes con ventas", "meses con ventas", false),
  tiendas: regla(10, "venta", "ventas"),
  // Reparaciones
  embudo: regla(8, "reparación", "reparaciones"),
  antiguedad: regla(5, "reparación abierta", "reparaciones abiertas", false),
  fallas: regla(10, "reparación", "reparaciones"),
  tiempos: regla(8, "reparación entregada", "reparaciones entregadas"),
  tecnicos: regla(8, "reparación", "reparaciones"),
  actividad: regla(15, "reparación", "reparaciones"),
  // Finanzas
  rentabilidad: regla(3, "mes con ventas", "meses con ventas", false),
  puente: regla(5, "venta con costo cargado", "ventas con costo cargado"),
  flujo: regla(3, "mes con movimientos", "meses con movimientos", false),
  comprasVentas: regla(3, "mes con ventas o compras", "meses con ventas o compras", false),
  medios: regla(10, "pago", "pagos"),
  gastos: regla(5, "egreso", "egresos"),
  // Inventario
  stock: regla(5, "unidad en stock", "unidades en stock", false),
  antiguedadStock: regla(5, "producto con fecha de ingreso", "productos con fecha de ingreso", false),
  flujoStock: regla(8, "unidad movida", "unidades movidas"),
  // Clientes
  valorClientes: regla(10, "cliente con compras", "clientes con compras", false),
  segmentos: regla(10, "cliente con operaciones", "clientes con operaciones", false),
  recorrido: regla(10, "cliente con operaciones", "clientes con operaciones", false),
  cohortes: regla(3, "mes con clientes nuevos", "meses con clientes nuevos", false),
  ingresosClientes: regla(3, "mes con ingresos", "meses con ingresos", false),
  canalClientes: regla(10, "cliente con canal cargado", "clientes con canal cargado", false),
  // Agenda
  estadoTurnos: regla(10, "turno", "turnos"),
  motivoTurnos: regla(10, "turno", "turnos"),
  horaTurnos: regla(15, "turno", "turnos"),
  diaTurnos: regla(15, "turno", "turnos"),
} satisfies Record<string, Regla>;

export type GraficoId = keyof typeof REGLAS;

export type Muestra = { id: GraficoId; tiene: number };
export type Muestras = Partial<Record<GraficoId, Muestra>>;

export type NivelMuestra = "vacio" | "pocos" | "ok";

/** `{ productos: 3, … }` → muestras listas para mandar al cliente. */
export function muestras(conteos: Partial<Record<GraficoId, number>>): Muestras {
  return Object.fromEntries(
    Object.entries(conteos).map(([id, tiene]) => [id, { id, tiene }]),
  ) as Muestras;
}

export function nivelMuestra(m: Muestra): NivelMuestra {
  if (m.tiene <= 0) return "vacio";
  return m.tiene < REGLAS[m.id].minimo ? "pocos" : "ok";
}

export function textoMuestra(m: Muestra): string {
  const r = REGLAS[m.id];
  const periodo = r.porPeriodo ? " en este período" : "";
  if (m.tiene <= 0) return `Sin ${r.varios}${periodo}.`;
  const hay = `Hay ${m.tiene} ${m.tiene === 1 ? r.uno : r.varios}${periodo}`;
  return `${hay}. Con ${r.minimo} o más se lee bien.`;
}

/** Cuántos gráficos de la pestaña tienen datos, pero no los suficientes. */
export function contarPocos(ms: Muestras): number {
  return Object.values(ms).filter((m) => nivelMuestra(m) === "pocos").length;
}
