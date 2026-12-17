import type {
  CategoriaGasto,
  ChecklistItemId,
  CompraEstado,
  CelularStatus,
  EstadoChecklistItem,
  MedioPago,
  MedioPagoVenta,
  MovimientoTipo,
  PedidoEstado,
  Role,
  TicketStatus,
  TurnoEstado,
  TurnoTipo,
} from "@/lib/types";

export type Tone = "blue" | "amber" | "green" | "gray" | "red" | "violet";

export const toneClass: Record<Tone, string> = {
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  gray: "bg-neutral-100 text-neutral-600 ring-neutral-500/20",
  red: "bg-red-50 text-red-700 ring-red-600/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
};

/** Banda de color lleno con texto blanco (encabezado de las tarjetas de
 * "Agenda del local" del dashboard). */
export const bandClass: Record<Tone, string> = {
  blue: "bg-blue-600",
  amber: "bg-amber-600",
  green: "bg-emerald-700",
  gray: "bg-neutral-500",
  red: "bg-red-700",
  violet: "bg-violet-600",
};

/** Chip con fondo del color del tono (estados de Reparaciones, 10/12: se
 * pidió que cada estado se distinga a simple vista, no solo por el punto). */
export const chipTonoClass: Record<Tone, string> = {
  blue: "bg-blue-50 text-blue-700",
  amber: "bg-amber-50 text-amber-700",
  green: "bg-emerald-50 text-emerald-700",
  gray: "bg-neutral-100 text-neutral-600",
  red: "bg-red-50 text-red-700",
  violet: "bg-violet-50 text-violet-700",
};

export const dotClass: Record<Tone, string> = {
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  green: "bg-emerald-500",
  gray: "bg-neutral-400",
  red: "bg-red-500",
  violet: "bg-violet-500",
};

// ── Usuarios y roles ───────────────────────────────────────────

export const rolTone: Record<Role, Tone> = {
  admin: "violet",
  vendedor: "blue",
  tecnico: "green",
};

export const rolLabel: Record<Role, string> = {
  admin: "Admin / Dueño",
  vendedor: "Vendedor",
  tecnico: "Técnico",
};

// ── Tickets de reparación ──────────────────────────────────────

export const TICKET_FLOW: TicketStatus[] = [
  "recibido",
  "diagnosticado",
  "presupuestado",
  "aprobado",
  "en_reparacion",
  "esperando_repuesto",
  "listo",
  "entregado",
];

export const ticketStatus: Record<
  TicketStatus,
  { label: string; tone: Tone }
> = {
  recibido: { label: "Recibido", tone: "violet" },
  diagnosticado: { label: "Diagnosticado", tone: "blue" },
  presupuestado: { label: "Presupuestado", tone: "blue" },
  aprobado: { label: "Aprobado", tone: "violet" },
  en_reparacion: { label: "En reparación", tone: "blue" },
  esperando_repuesto: { label: "Esperando repuesto", tone: "amber" },
  listo: { label: "Listo", tone: "green" },
  entregado: { label: "Entregado", tone: "gray" },
};

export function nextTicketStatus(s: TicketStatus): TicketStatus | null {
  const i = TICKET_FLOW.indexOf(s);
  return i >= 0 && i < TICKET_FLOW.length - 1 ? TICKET_FLOW[i + 1] : null;
}

/** Orden del checklist de ingreso/egreso -- mismo orden en el form de
 * carga y en el ticket impreso. */
export const CHECKLIST_ITEMS: ChecklistItemId[] = [
  "enciende",
  "modulo",
  "tactil",
  "faceId",
  "camaraFrontal",
  "camaraTrasera",
  "flash",
  "altavoz",
  "microfono",
  "wifi",
  "redSenal",
  "pinCarga",
  "botonPower",
  "botonVolumen",
  "botonSilencioAccion",
  "sensorProximidad",
  "trueTone",
  "vidrioCamaraTrasera",
  "vidrioTrasero",
  "tornillos",
  "bandejaSim",
  "bateria",
];

export const checklistItemLabel: Record<ChecklistItemId, string> = {
  enciende: "Enciende",
  modulo: "Módulo (pantalla)",
  tactil: "Táctil",
  faceId: "Face ID",
  camaraFrontal: "Cámara frontal",
  camaraTrasera: "Cámara trasera",
  flash: "Flash",
  altavoz: "Altavoz",
  microfono: "Micrófono",
  wifi: "Wi-Fi",
  redSenal: "Red / Señal",
  pinCarga: "Pin de carga",
  botonPower: "Botón power",
  botonVolumen: "Botón volumen",
  botonSilencioAccion: "Botón silencio/acción",
  sensorProximidad: "Sensor de proximidad",
  trueTone: "True Tone",
  vidrioCamaraTrasera: "Vidrio cámara trasera",
  vidrioTrasero: "Vidrio trasero",
  tornillos: "Tornillos",
  bandejaSim: "Bandeja SIM",
  bateria: "Batería",
};

export const estadoChecklistItem: Record<EstadoChecklistItem, { label: string; tone: Tone }> = {
  bien: { label: "Bien", tone: "green" },
  mal: { label: "Mal", tone: "red" },
  na: { label: "No aplica", tone: "gray" },
};

// ── Celulares de inventario ──────────────────────────────────────

export const celularStatus: Record<
  CelularStatus,
  { label: string; tone: Tone }
> = {
  en_revision: { label: "En revisión", tone: "amber" },
  disponible: { label: "Disponible", tone: "green" },
  deposito: { label: "Depósito", tone: "violet" },
  reservado: { label: "Reservado", tone: "blue" },
  vendido: { label: "Vendido", tone: "gray" },
  extraviado: { label: "Extraviado", tone: "red" },
  fallado: { label: "Fallado", tone: "red" },
};

/** Grados de condición de un celular (alta manual e importación). Fuente
 * única: el `Select` de `CelularFormDialog` y el desplegable de la tabla
 * editable de Importar datos leen de acá. */
export const CONDICIONES_CELULAR = ["NUEVO", "A+", "A", "B+", "B", "C"] as const;

/** Un celular NUEVO no lleva batería cargada (no aplica): se guarda 100,
 * mismo criterio que la importación (`lib/importacion.ts`). */
export const BATERIA_CELULAR_NUEVO = 100;

export function esCelularNuevo(condicion: string | null | undefined): boolean {
  return (condicion ?? "").trim().toUpperCase() === "NUEVO";
}

/** Batería que se guarda: la cargada, salvo en un celular NUEVO. */
export function bateriaCelular(condicion: string | null | undefined, bateria: number): number {
  return esCelularNuevo(condicion) ? BATERIA_CELULAR_NUEVO : bateria;
}

// ── Turnos ─────────────────────────────────────────────────────

export const turnoStatus: Record<
  TurnoEstado,
  { label: string; tone: Tone }
> = {
  pendiente: { label: "Sin confirmar", tone: "gray" },
  confirmado: { label: "Confirmado", tone: "blue" },
  atendido: { label: "Atendido", tone: "green" },
  no_vino: { label: "No vino", tone: "amber" },
  cancelado: { label: "Cancelado", tone: "red" },
};

// ── Pedidos (Agenda) ───────────────────────────────────────────

export const pedidoEstado: Record<PedidoEstado, { label: string; tone: Tone }> = {
  pedido: { label: "Pedido", tone: "amber" },
  llego: { label: "Llegó", tone: "blue" },
  entregado: { label: "Entregado", tone: "green" },
  cancelado: { label: "Cancelado", tone: "red" },
};

/** Clases por tipo de turno, todas con los tonos de la paleta índigo
 * (`--chart-*`, siguen el tema activo; mismo mapeo que `TURNO_TIPO_COLOR` de
 * `lib/chart.ts`). El tipo se distingue por tono + ícono (`TURNO_ICONO`); el
 * estado cambia la forma (ver `components/agenda/evento-bloque.tsx`).
 * Literales completos a propósito: Tailwind no ve clases armadas en runtime. */
export const turnoBlockClass: Record<
  TurnoTipo,
  { solid: string; soft: string; icono: string; fondo: string; texto: string; banda: string }
> = {
  compra: {
    solid: "border-[color:color-mix(in_srgb,var(--chart-3)_35%,white)] bg-[color:color-mix(in_srgb,var(--chart-3)_12%,white)] text-neutral-900",
    soft: "border-dashed border-[color:var(--chart-3)] bg-white text-neutral-900",
    icono: "text-[color:var(--chart-3)]",
    fondo: "text-[color:color-mix(in_srgb,var(--chart-3)_22%,white)]",
    texto: "text-[color:var(--chart-3)]",
    banda: "bg-[color:var(--chart-3)]",
  },
  deja: {
    solid: "border-[color:color-mix(in_srgb,var(--chart-0)_35%,white)] bg-[color:color-mix(in_srgb,var(--chart-0)_12%,white)] text-neutral-900",
    soft: "border-dashed border-[color:var(--chart-0)] bg-white text-neutral-900",
    icono: "text-[color:var(--chart-0)]",
    fondo: "text-[color:color-mix(in_srgb,var(--chart-0)_22%,white)]",
    texto: "text-[color:var(--chart-0)]",
    banda: "bg-[color:var(--chart-0)]",
  },
  retira: {
    solid: "border-[color:color-mix(in_srgb,var(--chart-1)_35%,white)] bg-[color:color-mix(in_srgb,var(--chart-1)_12%,white)] text-neutral-900",
    soft: "border-dashed border-[color:var(--chart-1)] bg-white text-neutral-900",
    icono: "text-[color:var(--chart-1)]",
    fondo: "text-[color:color-mix(in_srgb,var(--chart-1)_22%,white)]",
    texto: "text-[color:var(--chart-1)]",
    banda: "bg-[color:var(--chart-1)]",
  },
  cotizar: {
    solid: "border-[color:color-mix(in_srgb,var(--chart-2)_35%,white)] bg-[color:color-mix(in_srgb,var(--chart-2)_12%,white)] text-neutral-900",
    soft: "border-dashed border-[color:var(--chart-2)] bg-white text-neutral-900",
    icono: "text-[color:var(--chart-2)]",
    fondo: "text-[color:color-mix(in_srgb,var(--chart-2)_22%,white)]",
    texto: "text-[color:var(--chart-2)]",
    banda: "bg-[color:var(--chart-2)]",
  },
  otro: {
    solid: "border-[color:color-mix(in_srgb,var(--chart-4)_45%,white)] bg-[color:color-mix(in_srgb,var(--chart-4)_14%,white)] text-neutral-900",
    soft: "border-dashed border-[color:var(--chart-4)] bg-white text-neutral-900",
    icono: "text-[color:var(--chart-4)]",
    fondo: "text-[color:color-mix(in_srgb,var(--chart-4)_28%,white)]",
    texto: "text-[color:var(--chart-4)]",
    banda: "bg-[color:var(--chart-4)]",
  },
};

/** Motivo del turno → color en el calendario. */
export const turnoTipo: Record<TurnoTipo, { label: string; tone: Tone }> = {
  compra: { label: "Compra equipo", tone: "green" },
  deja: { label: "Deja reparación", tone: "blue" },
  retira: { label: "Retira reparación", tone: "violet" },
  cotizar: { label: "Cotizar", tone: "amber" },
  otro: { label: "Otro", tone: "gray" },
};

/** Categoría de un `movimientos_stock` (ingreso/edición/baja/recuento) --
 * usado en la tabla "Movimientos" de /recuentos, que mezcla celulares,
 * repuestos y otros en una sola vista. */
export const movimientoTipo: Record<MovimientoTipo, { label: string; tone: Tone }> = {
  ingreso: { label: "Ingreso", tone: "green" },
  egreso: { label: "Egreso", tone: "amber" },
  edicion: { label: "Edición", tone: "blue" },
  baja: { label: "Baja", tone: "red" },
  recuento: { label: "Recuento", tone: "violet" },
  ajuste: { label: "Ajuste", tone: "gray" },
};

// ── Inventario · Repuestos ─────────────────────────────────────

export function repuestoEstado(
  stock: number,
  min: number,
): { label: string; tone: Tone } {
  if (stock <= 0) return { label: "Sin stock", tone: "red" };
  if (stock <= min) return { label: "Stock bajo", tone: "amber" };
  return { label: "OK", tone: "green" };
}

// ── Compras ────────────────────────────────────────────────────

export const compraEstado: Record<
  CompraEstado,
  { label: string; tone: Tone }
> = {
  pendiente: { label: "Pendiente", tone: "amber" },
  recibida: { label: "Recibida", tone: "green" },
};

// ── Medios de pago ─────────────────────────────────────────────

/** Superset de `MedioPago` -- `cuenta_corriente` solo tiene sentido como
 * `Pago.medio` (ver `lib/types.ts`), nunca como medio de una `Caja`/
 * `MovimientoCaja`/`Compra`, pero el mapa vive acá único para que Ventas
 * y el resto (Cajas/Compras/Turnos, que siguen indexando con `MedioPago`)
 * comparta label/tone/emoji. */
export const medioPago: Record<MedioPagoVenta, { label: string; tone: Tone; emoji: string }> = {
  pesos: { label: "Efectivo (pesos)", tone: "green", emoji: "💵" },
  dolares: { label: "Efectivo (dólares)", tone: "green", emoji: "💲" },
  transferencia: { label: "Transferencia", tone: "blue", emoji: "🏦" },
  cripto: { label: "Cripto", tone: "violet", emoji: "🪙" },
  tarjeta: { label: "Tarjeta de crédito", tone: "amber", emoji: "💳" },
  otro: { label: "Otro", tone: "gray", emoji: "🧾" },
  canje: { label: "Mercadería", tone: "gray", emoji: "📦" },
  cuenta_corriente: { label: "Cuenta corriente", tone: "gray", emoji: "📒" },
};

/** Medios válidos para una `Caja`/`MovimientoCaja`/`Compra` -- fuente
 * única para los selectores de esas tres secciones + Turnos (antes cada
 * uno tenía su propio array `MEDIOS` duplicado). "Cuenta corriente" queda
 * afuera a propósito: nunca es el medio de una caja real. Y "Mercadería"
 * (`canje`) tampoco: es un medio de venta (plan 020), no una caja -- no
 * entra plata, entra un equipo al inventario. */
export const MEDIOS_CAJA: MedioPago[] = [
  "pesos",
  "dolares",
  "transferencia",
  "cripto",
  "tarjeta",
  "otro",
];

/** `MEDIOS_CAJA` + "cuenta corriente" + "canje" -- para los lugares que
 * necesitan todos los medios de una venta (ej. el form de recargo por
 * medio en Configuración). `canje` («Mercadería») se suma explícito porque
 * ya no vive en `MEDIOS_CAJA`. */
export const MEDIOS_VENTA: MedioPagoVenta[] = [
  ...MEDIOS_CAJA,
  "cuenta_corriente",
  "canje",
];

/** Categorías de gasto de un `MovimientoCaja` egreso -- selector de "Nuevo
 * movimiento" en Cajas y agrupación de "Gastos por categoría" en
 * Analíticas. */
export const categoriaGasto: Record<CategoriaGasto, { label: string; tone: Tone }> = {
  alquiler: { label: "Alquiler", tone: "blue" },
  sueldos: { label: "Sueldos", tone: "violet" },
  servicios: { label: "Servicios", tone: "amber" },
  insumos_repuestos: { label: "Insumos y repuestos", tone: "green" },
  impuestos: { label: "Impuestos", tone: "red" },
  mantenimiento: { label: "Mantenimiento", tone: "gray" },
  otros: { label: "Otros", tone: "gray" },
};

export const CATEGORIAS_GASTO: CategoriaGasto[] = [
  "alquiler",
  "sueldos",
  "servicios",
  "insumos_repuestos",
  "impuestos",
  "mantenimiento",
  "otros",
];

/** Almacenamientos que se ofrecen al cargar un celular (alta en Inventario,
 * canje de Nueva venta). */
export const ALMACENAMIENTOS_CELULAR = ["64GB", "128GB", "256GB", "512GB", "1TB"] as const;
