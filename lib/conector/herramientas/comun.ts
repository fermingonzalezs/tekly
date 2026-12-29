import "server-only";
import { z } from "zod";
import type { Rol, SessionUser } from "@/lib/auth/types";
import { listCajas } from "@/lib/db/cajas";
import { listClientesOpciones } from "@/lib/db/clientes";
import { getDolarServer } from "@/lib/dolar-server";
import type { Caja, ClienteSeleccion, Pago, TiendaSeleccion } from "@/lib/types";

/** Una herramienta del conector. Las que escriben llaman a las **mismas server
 *  actions** que la app: ahí viven los permisos, el plan y las validaciones. */
export type Herramienta = {
  nombre: string;
  titulo: string;
  descripcion: string;
  /** Omitido = cualquier rol. Espejo del rol que exige la action. */
  roles?: Rol[];
  /** Escribe: sin `confirmar: true` solo devuelve la vista previa. */
  escribe?: boolean;
  /** Borra o deshace algo. */
  destructiva?: boolean;
  esquema: z.ZodObject;
  /** Vista previa propia (ej. el total de una venta). Por defecto, los datos. */
  previa?: (args: never, user: SessionUser) => Promise<unknown>;
  ejecutar: (args: never, user: SessionUser) => Promise<unknown>;
};

/** Ata el tipo de los argumentos al esquema. */
export function herramienta<S extends z.ZodObject>(
  h: Omit<Herramienta, "esquema" | "ejecutar" | "previa"> & {
    esquema: S;
    previa?: (args: z.infer<S>, user: SessionUser) => Promise<unknown>;
    ejecutar: (args: z.infer<S>, user: SessionUser) => Promise<unknown>;
  },
): Herramienta {
  return h as unknown as Herramienta;
}

export const id = z.guid();
export const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha en formato AAAA-MM-DD");
export const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora en formato HH:MM");
export const texto = (max = 500) => z.string().trim().max(max);
export const monto = z.number().positive().finite();
export const limite = z.number().int().min(1).max(200).default(50);

export const clienteNuevo = z.object({
  nombre: texto(120).min(1),
  telefono: texto(40).min(6).describe("Obligatorio en un cliente nuevo"),
  email: z.email().optional(),
  instagram: texto(60).optional(),
  fechaNacimiento: fecha.optional(),
  modalidad: z.enum(["minorista", "mayorista"]).optional().describe("Tipo de cliente. Omitido = minorista"),
});

export const clienteDe = {
  clienteId: id.optional().describe("Cliente existente (ver listar_clientes)"),
  clienteNuevo: clienteNuevo.optional().describe("Solo si no existe: buscalo antes para no duplicarlo"),
};

export async function resolverClienteDe(a: {
  clienteId?: string;
  clienteNuevo?: z.infer<typeof clienteNuevo>;
}): Promise<Exclude<ClienteSeleccion, { tipo: "libre" }>> {
  if (a.clienteId) {
    const c = (await listClientesOpciones()).find((x) => x.id === a.clienteId);
    if (!c) throw new Error("Ese cliente no existe.");
    return { tipo: "existente", id: c.id, nombre: c.nombre };
  }
  if (a.clienteNuevo) return { tipo: "nuevo", ...a.clienteNuevo };
  throw new Error("Falta el cliente: clienteId o clienteNuevo.");
}

export const tiendaId = id.optional().describe("Omitido = la tienda principal");
export const tiendaDe = (t?: string): TiendaSeleccion =>
  t ? { tipo: "existente", id: t } : { tipo: "principal" };

export const cotizacion = z
  .number()
  .positive()
  .optional()
  .describe("Pesos por dólar. Omitida = dólar blue venta de hoy");

export async function cotizacionDe(pedida?: number): Promise<number> {
  if (pedida) return pedida;
  const d = await getDolarServer();
  if (d.fuente === "fallback") {
    throw new Error("No se pudo obtener la cotización del dólar: indicala en «cotizacion».");
  }
  return d.venta;
}

export async function cajaActiva(cajaId: string, cajas?: Caja[]): Promise<Caja> {
  const caja = (cajas ?? (await listCajas())).find((c) => c.id === cajaId && c.activa);
  if (!caja) throw new Error("Esa caja no existe o no está activa.");
  return caja;
}

export const sena = z
  .object({ cajaId: id, monto: monto.describe("En la moneda de la caja") })
  .optional()
  .describe("Seña que se cobra ahora: entra a esa caja");

export async function senaDe(s: { cajaId: string; monto: number } | undefined, cot?: number) {
  return s ? { ...s, cotizacion: await cotizacionDe(cot) } : null;
}

export const pago = z.object({
  cajaId: id.optional().describe("Caja donde entra la plata (define el medio y la moneda)"),
  cuentaCorriente: z.boolean().optional().describe("true = queda como deuda del cliente (sin caja)"),
  monto: monto.describe("En la moneda de la caja (pesos o dólares); en cuenta corriente, dólares. Sin el recargo de la caja"),
});

export async function pagosDe(pagos: z.infer<typeof pago>[], dolar: number): Promise<Pago[]> {
  const cajas = await listCajas();
  return Promise.all(
    pagos.map(async (p): Promise<Pago> => {
      if (p.cuentaCorriente) return { medio: "cuenta_corriente", montoUsd: p.monto, caja: "usd" };
      if (!p.cajaId) throw new Error("Cada pago necesita una caja o cuentaCorriente: true.");
      const c = await cajaActiva(p.cajaId, cajas);
      return {
        medio: c.medioPago,
        cajaId: c.id,
        caja: c.moneda,
        montoUsd: c.moneda === "ars" ? p.monto / dolar : p.monto,
      };
    }),
  );
}

/** Las actions que devuelven `{ ok, error }` en vez de tirar. */
export function oError<T extends { ok: true } | { ok: false; error: string }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error((r as { error: string }).error);
  return r as Extract<T, { ok: true }>;
}

const plano = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Todas las palabras buscadas aparecen en alguno de los campos. */
export function coincide(q: string | undefined, ...campos: (string | null | undefined)[]): boolean {
  if (!q?.trim()) return true;
  const donde = plano(campos.filter(Boolean).join(" "));
  return plano(q).split(/\s+/).filter(Boolean).every((p) => donde.includes(p));
}

export function pagina<T>(filas: T[], max: number) {
  return { total: filas.length, mostradas: Math.min(filas.length, max), filas: filas.slice(0, max) };
}

export function enRango(iso: string, desde?: string, hasta?: string): boolean {
  const dia = iso.slice(0, 10);
  return (!desde || dia >= desde) && (!hasta || dia <= hasta);
}
