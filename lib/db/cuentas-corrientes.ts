import "server-only";
import { createServerClient } from "@/lib/auth/supabase";
import { requireUser } from "@/lib/auth";
import { fechaISOAR, fmtDayMonth, fmtTime } from "@/lib/format";
import type { MovimientoCC } from "@/lib/types";

type MovimientoCCRow = {
  id: string;
  cliente_id: string;
  fecha: string;
  concepto: string;
  tipo: "cargo" | "pago";
  monto_usd: number;
  ticket_id: number | null;
  usuario_nombre: string;
};

const COLS = "id, cliente_id, fecha, concepto, tipo, monto_usd, ticket_id, usuario_nombre";

function toMovimiento(row: MovimientoCCRow): MovimientoCC {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    fecha: fmtDayMonth(row.fecha),
    fechaISO: fechaISOAR(row.fecha),
    hora: fmtTime(row.fecha),
    concepto: row.concepto,
    tipo: row.tipo,
    montoUsd: row.monto_usd,
    ticketId: row.ticket_id ?? null,
    usuario: row.usuario_nombre,
  };
}

export async function listMovimientosCC(): Promise<MovimientoCC[]> {
  const supabase = createServerClient();
  const { data, error } = await supabase
    .from("movimientos_cc")
    .select(COLS)
    .order("fecha", { ascending: false });
  if (error) throw error;
  return (data as unknown as MovimientoCCRow[]).map(toMovimiento);
}

export async function createMovimientoCC(data: {
  clienteId: string;
  tipo: "cargo" | "pago";
  concepto: string;
  montoUsd: number;
  /** Venta que generó este movimiento (pago a "cuenta corriente" en
   * "Nueva venta") -- permite ofrecer borrarlo junto con la venta, ver
   * `lib/db/ventas.ts`. `undefined` para los movimientos manuales de
   * siempre ("Registrar pago" en Cuentas corrientes). */
  ventaId?: string;
  /** Ticket que generó este movimiento (pago a "cuenta corriente" al
   * entregar el equipo, ver `lib/db/reparaciones.ts` → `entregarTicket`). */
  ticketId?: number;
}): Promise<MovimientoCC> {
  const user = await requireUser();
  const supabase = createServerClient();
  const { data: row, error } = await supabase
    .from("movimientos_cc")
    .insert({
      cliente_id: data.clienteId,
      concepto: data.concepto,
      tipo: data.tipo,
      monto_usd: data.montoUsd,
      usuario_id: user.id,
      usuario_nombre: user.nombre,
      venta_id: data.ventaId ?? null,
      ticket_id: data.ticketId ?? null,
    })
    .select(COLS)
    .single();
  if (error) throw error;
  return toMovimiento(row as unknown as MovimientoCCRow);
}

export async function deleteMovimientoCC(id: string): Promise<void> {
  const supabase = createServerClient();
  const { error } = await supabase.from("movimientos_cc").delete().eq("id", id);
  if (error) throw error;
}
