import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import type { Cliente, ClienteOpcion, ClienteSeleccion, ModalidadVenta } from "@/lib/types";
import { fmtMonthYear } from "@/lib/format";
import { normalizarInstagram } from "@/lib/instagram";
import {
  demografiaClientes as demografiaClientesPura,
  errorTelefonoCliente,
  type Periodo,
  type RangoEdad,
} from "@/lib/clientes";

type ClienteRow = {
  id: string;
  nombre: string;
  telefono: string | null;
  email: string | null;
  instagram: string | null;
  desde: string;
  fecha_nacimiento: string | null;
  tipo?: string | null;
};

// `*` a propósito: si `clientes.tipo` todavía no existe (migración sin
// aplicar), la columna no viene y el cliente queda minorista.
const CLIENTE_COLS = "*";

const tipoDe = (tipo: unknown): ModalidadVenta => (tipo === "mayorista" ? "mayorista" : "minorista");

/** Normaliza el Instagram o tira con el mensaje para el usuario. */
function instagramDe(valor: string | undefined): string | null {
  const r = normalizarInstagram(valor);
  if (!r.ok) throw new Error(r.error);
  return r.usuario;
}

/** compras/reparaciones/gastadoUsd no se guardan en la tabla -- se derivan
 * acá mismo, contra ventas/tickets, para que nunca puedan desincronizarse
 * del dato real (ver comentario en la migración de schema). */
function toCliente(
  row: ClienteRow,
  stats: { compras: number; reparaciones: number; gastadoUsd: number },
): Cliente {
  return {
    id: row.id,
    nombre: row.nombre,
    telefono: row.telefono ?? "—",
    email: row.email ?? "—",
    instagram: row.instagram ?? undefined,
    tipo: tipoDe(row.tipo),
    desde: fmtMonthYear(row.desde),
    fechaNacimiento: row.fecha_nacimiento ?? undefined,
    compras: stats.compras,
    reparaciones: stats.reparaciones,
    gastadoUsd: stats.gastadoUsd,
  };
}

export async function listClientes(): Promise<Cliente[]> {
  const supabase = createServerClient();
  // Las tres a la vez: la RLS ya acota ventas y tickets a la organización.
  const [{ data: rows, error }, { data: ventasPorCliente }, { data: ticketsPorCliente }] =
    await Promise.all([
      supabase
        .from("clientes")
        .select(CLIENTE_COLS)
        .eq("activo", true)
        .order("desde", { ascending: false }),
      supabase.from("ventas").select("cliente_id, total_usd").not("cliente_id", "is", null),
      supabase.from("tickets").select("cliente_id").not("cliente_id", "is", null),
    ]);
  if (error) throw error;

  const ids = rows.map((r) => r.id);
  const statsPorId = new Map<string, { compras: number; reparaciones: number; gastadoUsd: number }>();
  for (const id of ids) statsPorId.set(id, { compras: 0, reparaciones: 0, gastadoUsd: 0 });
  for (const v of ventasPorCliente ?? []) {
    const s = statsPorId.get(v.cliente_id);
    if (!s) continue; // cliente dado de baja
    s.compras += 1;
    s.gastadoUsd += v.total_usd;
  }
  for (const t of ticketsPorCliente ?? []) {
    const s = statsPorId.get(t.cliente_id);
    if (s) s.reparaciones += 1;
  }

  return rows.map((r) => toCliente(r, statsPorId.get(r.id)!));
}

/** Lista liviana para selectores (Nuevo ticket, Nueva venta, …) -- sin las
 * queries de stats que hace `listClientes`. `telefono`/`email` son para
 * quien los necesite (ej. el buscador de "Nueva venta", o los recibos de
 * Ventas para completar los datos de contacto del cliente). */
export async function listClientesOpciones(): Promise<ClienteOpcion[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("clientes")
    .select(CLIENTE_COLS)
    .eq("activo", true)
    .order("nombre");
  if (error) throw error;
  return data.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    telefono: c.telefono ?? "—",
    email: c.email ?? "—",
    tipo: tipoDe(c.tipo),
  }));
}

export async function createCliente(data: {
  nombre: string;
  telefono?: string;
  email?: string;
  instagram?: string;
  fechaNacimiento?: string;
  /** Omitido = minorista (default de la columna). */
  tipo?: ModalidadVenta;
}): Promise<Cliente> {
  // Teléfono obligatorio en todo cliente nuevo (Clientes, «Crear cliente
  // nuevo» del picker vía `resolveCliente`). La importación masiva va por
  // `createClientesBulk`, que no lo exige.
  const errorTel = errorTelefonoCliente(data.telefono);
  if (errorTel) throw new Error(errorTel);
  const instagram = instagramDe(data.instagram);
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("clientes")
    .insert({
      nombre: data.nombre,
      telefono: data.telefono || null,
      email: data.email || null,
      instagram,
      fecha_nacimiento: data.fechaNacimiento || null,
      ...(data.tipo === "mayorista" ? { tipo: "mayorista" } : {}),
    })
    .select(CLIENTE_COLS)
    .single();
  if (error) throw error;
  return toCliente(row, { compras: 0, reparaciones: 0, gastadoUsd: 0 });
}

export async function updateCliente(
  id: string,
  data: {
    nombre: string;
    telefono?: string;
    email?: string;
    instagram?: string;
    fechaNacimiento?: string;
    /** Omitido = no se cambia. */
    tipo?: ModalidadVenta;
  },
): Promise<Cliente> {
  const instagram = instagramDe(data.instagram);
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("clientes")
    .update({
      nombre: data.nombre,
      telefono: data.telefono || null,
      email: data.email || null,
      instagram,
      fecha_nacimiento: data.fechaNacimiento || null,
      ...(data.tipo ? { tipo: tipoDe(data.tipo) } : {}),
    })
    .eq("id", id)
    .select(CLIENTE_COLS)
    .single();
  if (error) throw error;

  const [{ data: ventasPorCliente }, { data: ticketsPorCliente }] = await Promise.all([
    supabase.from("ventas").select("total_usd").eq("cliente_id", id),
    supabase.from("tickets").select("id").eq("cliente_id", id),
  ]);
  return toCliente(row, {
    compras: ventasPorCliente?.length ?? 0,
    reparaciones: ticketsPorCliente?.length ?? 0,
    gastadoUsd: (ventasPorCliente ?? []).reduce((a, v) => a + v.total_usd, 0),
  });
}

/** Baja lógica -- nunca `DELETE` real: `ventas.cliente_id`,
 * `tickets.cliente_id`, `turnos.cliente_id` y `movimientos_cc.cliente_id`
 * referencian `clientes.id` con `NO ACTION`, así que un cliente con
 * cualquier historial rompería el borrado en duro. */
export async function deleteCliente(id: string): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase.from("clientes").update({ activo: false }).eq("id", id);
  if (error) throw error;
}

/** Resuelve una `ClienteSeleccion` de `ClientePicker` a un cliente real
 * (id + nombre) -- crea el cliente recién ahora si vino como "nuevo" (nunca
 * antes, para no dejar un cliente fantasma si el formulario que lo usa se
 * cancela). No acepta "libre": ese caso es solo para donde el picker se usa
 * con `allowLibre` (hoy, Turnos), que lo maneja aparte porque no requiere
 * un cliente real. */
export async function resolveCliente(
  sel: Exclude<ClienteSeleccion, { tipo: "libre" }>,
): Promise<{ id: string; nombre: string }> {
  if (sel.tipo === "existente") return { id: sel.id, nombre: sel.nombre };
  const nuevo = await createCliente({
    nombre: sel.nombre,
    telefono: sel.telefono,
    email: sel.email,
    instagram: sel.instagram,
    fechaNacimiento: sel.fechaNacimiento,
    tipo: sel.modalidad,
  });
  return { id: nuevo.id, nombre: nuevo.nombre };
}

/** Teléfono/email de todos los clientes de la organización -- usado por el
 * importador de clientes para descartar filas duplicadas antes de insertar
 * (no hay constraint de unicidad en la tabla, el dedupe es a mano). A
 * propósito sin filtrar por `activo`: un cliente desactivado que se
 * reimporta tiene que seguir contando como duplicado. */
export async function listClientesContacto(): Promise<{ telefono: string; email: string }[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase.from("clientes").select("telefono, email");
  if (error) throw error;
  return data.map((r) => ({ telefono: r.telefono ?? "", email: r.email ?? "" }));
}

/** Alta masiva (importación de clientes existentes): un solo insert. */
export async function createClientesBulk(
  rows: { nombre: string; telefono?: string; email?: string; fechaNacimiento?: string }[],
): Promise<{ inserted: number; clientes: Cliente[] }> {
  if (rows.length === 0) return { inserted: 0, clientes: [] };
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("clientes")
    .insert(
      rows.map((r) => ({
        nombre: r.nombre,
        telefono: r.telefono || null,
        email: r.email || null,
        fecha_nacimiento: r.fechaNacimiento || null,
      })),
    )
    .select(CLIENTE_COLS);
  if (error) throw error;
  return {
    inserted: data.length,
    clientes: data.map((row) => toCliente(row, { compras: 0, reparaciones: 0, gastadoUsd: 0 })),
  };
}

/** Demografía por edad real, para el widget de Clientes. Clientes sin
 * `fecha_nacimiento` cargada quedan afuera del cálculo. */
export async function demografiaClientes(): Promise<Record<Periodo, RangoEdad[]>> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("clientes")
    .select("fecha_nacimiento, desde")
    .not("fecha_nacimiento", "is", null);
  if (error) throw error;
  return demografiaClientesPura(
    data.map((c) => ({
      fechaNacimiento: c.fecha_nacimiento ?? undefined,
      desdeISO: c.desde,
    })),
  );
}

export type HistorialEntry =
  | { tipo: "venta"; id: string; fechaISO: string; detalle: string; montoUsd: number }
  | { tipo: "reparacion"; id: number; fechaISO: string; detalle: string; estado: string; montoUsd: number | null }
  | { tipo: "turno"; id: string; fechaISO: string; detalle: string; estado: string };

/** Historial cruzado de un cliente -- ventas, tickets y turnos reales.
 * Los ítems de una venta viven en `venta_items` (ya no hay `ventas.items`):
 * una consulta con una columna vieja fallaba y el historial salía vacío sin
 * avisar, por eso ahora los errores se tiran. */
export async function clienteHistorial(clienteId: string): Promise<HistorialEntry[]> {
  const supabase = createServerClient();
  const [
    { data: ventas, error: ventasError },
    { data: tickets, error: ticketsError },
    { data: turnos, error: turnosError },
  ] = await Promise.all([
    supabase
      .from("ventas")
      .select("id, numero, fecha, total_usd, regalo, venta_items(detalle)")
      .eq("cliente_id", clienteId),
    supabase
      .from("tickets")
      .select("id, ingreso, equipo, falla, estado, presupuesto_usd")
      .eq("cliente_id", clienteId),
    supabase
      .from("turnos")
      .select("id, fecha, hora, tipo, estado")
      .eq("cliente_id", clienteId),
  ]);

  if (ventasError) throw ventasError;
  if (ticketsError) throw ticketsError;
  if (turnosError) throw turnosError;

  const entries: HistorialEntry[] = [
    ...(ventas ?? []).map((v): HistorialEntry => ({
      tipo: "venta",
      id: "V-" + v.numero,
      fechaISO: v.fecha,
      detalle:
        ((v.venta_items ?? []) as { detalle: string }[]).map((i) => i.detalle).join(" · ") +
        (v.regalo ? " (regalo)" : ""),
      montoUsd: Number(v.total_usd),
    })),
    ...(tickets ?? []).map((t): HistorialEntry => ({
      tipo: "reparacion",
      id: t.id,
      fechaISO: t.ingreso,
      detalle: `${t.equipo} · ${t.falla ?? ""}`,
      estado: t.estado,
      montoUsd: t.presupuesto_usd || null,
    })),
    ...(turnos ?? []).map((t): HistorialEntry => ({
      tipo: "turno",
      id: t.id,
      fechaISO: `${t.fecha}T${t.hora}-03:00`, // hora argentina
      detalle: t.tipo,
      estado: t.estado,
    })),
  ];

  return entries.sort(
    (a, b) => new Date(b.fechaISO).getTime() - new Date(a.fechaISO).getTime(),
  );
}
