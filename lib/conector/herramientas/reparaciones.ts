import "server-only";
import { z } from "zod";
import {
  addTicketItemAction,
  createTicketAction,
  deleteTicketAction,
  entregarTicketAction,
  registrarSenaTicketAction,
  removeTicketItemAction,
  saveServicioAction,
  setTicketContabilizadoAction,
  setTicketEstadoAction,
  updateTicketItemPrecioAction,
} from "@/app/(app)/reparaciones/actions";
import { listRepuestos } from "@/lib/db/inventario";
import { getTicket, listServicios, listTickets } from "@/lib/db/reparaciones";
import { fmtUsd } from "@/lib/format";
import { aCobrarAlEntregar } from "@/lib/reparaciones";
import {
  clienteDe,
  coincide,
  cotizacion,
  cotizacionDe,
  enRango,
  fecha,
  herramienta,
  hora,
  id,
  limite,
  monto,
  pagina,
  pago,
  pagosDe,
  resolverClienteDe,
  sena,
  senaDe,
  texto,
  tiendaDe,
  tiendaId,
} from "./comun";

const ticketId = z.number().int().positive().describe("Número de ticket");
const ESTADOS = [
  "recibido",
  "diagnosticado",
  "presupuestado",
  "aprobado",
  "en_reparacion",
  "esperando_repuesto",
  "listo",
  "entregado",
] as const;

async function cuentaDeEntrega(a: { ticketId: number; pagos: z.infer<typeof pago>[]; cotizacion?: number }) {
  const [ticket, dolar] = await Promise.all([getTicket(a.ticketId), cotizacionDe(a.cotizacion)]);
  if (ticket.estado === "entregado") throw new Error("Ese equipo ya se entregó.");
  const pagos = await pagosDe(a.pagos, dolar);
  const aCobrarUsd = aCobrarAlEntregar(ticket.presupuestoUsd, ticket.sena);
  const cobradoUsd = Math.round(pagos.reduce((s, p) => s + p.montoUsd, 0) * 100) / 100;
  return { ticket, dolar, pagos, aCobrarUsd, cobradoUsd };
}

export const herramientasReparaciones = [
  herramienta({
    nombre: "listar_reparaciones",
    titulo: "Reparaciones",
    descripcion: "Tickets de reparación con filtros, del más nuevo al más viejo.",
    esquema: z.object({
      estados: z.array(z.enum(ESTADOS)).optional().describe("Omitido = todos"),
      busqueda: texto(80).optional().describe("Cliente, equipo, IMEI, falla o número"),
      desde: fecha.optional(),
      hasta: fecha.optional(),
      limite,
    }),
    ejecutar: async (a) =>
      pagina(
        (await listTickets()).filter(
          (t) =>
            (!a.estados || a.estados.includes(t.estado)) &&
            enRango(t.fechaISO, a.desde, a.hasta) &&
            coincide(a.busqueda, String(t.id), t.cliente, t.marca, t.equipo, t.imei, t.falla),
        ),
        a.limite,
      ),
  }),
  herramienta({
    nombre: "ver_reparacion",
    titulo: "Detalle de una reparación",
    descripcion: "Un ticket completo: servicios, seña, pagos y lo que falta cobrar.",
    esquema: z.object({ ticketId }),
    ejecutar: async (a) => {
      const t = await getTicket(a.ticketId);
      return { ...t, faltaCobrarUsd: t.estado === "entregado" ? 0 : aCobrarAlEntregar(t.presupuestoUsd, t.sena) };
    },
  }),
  herramienta({
    nombre: "crear_reparacion",
    titulo: "Ingresar una reparación",
    descripcion:
      "Crea un ticket. No pidas ni cargues la clave del equipo por acá: se anota en la app.",
    escribe: true,
    esquema: z.object({
      ...clienteDe,
      marca: texto(60).optional(),
      equipo: texto(120).min(1).describe("Modelo"),
      imei: texto(40).optional(),
      falla: texto(500).min(1),
      reparacionSolicitada: texto(500).optional(),
      descripcionEquipo: texto(500).optional(),
      tecnicoId: id.optional().describe("De listar_opciones → usuarios"),
      tiendaId,
      sena,
      cotizacion,
      turnoId: id.optional().describe("Turno de la agenda que se convierte en este ticket (con su seña)"),
    }),
    ejecutar: async (a) =>
      createTicketAction({
        cliente: await resolverClienteDe(a),
        marca: a.marca,
        equipo: a.equipo,
        imei: a.imei,
        falla: a.falla,
        reparacionSolicitada: a.reparacionSolicitada,
        descripcionEquipo: a.descripcionEquipo,
        tecnicoId: a.tecnicoId ?? null,
        tienda: tiendaDe(a.tiendaId),
        sena: await senaDe(a.sena, a.cotizacion),
        turnoId: a.turnoId,
      }),
  }),
  herramienta({
    nombre: "cambiar_estado_reparacion",
    titulo: "Cambiar el estado de una reparación",
    descripcion: "Avanza o retrocede el estado de un ticket. Para entregarlo y cobrarlo usá entregar_reparacion.",
    escribe: true,
    esquema: z.object({
      ticketId,
      estado: z.enum(ESTADOS.filter((e) => e !== "entregado") as [string, ...string[]]),
    }),
    ejecutar: async (a) => {
      if ((await getTicket(a.ticketId)).estado === "entregado") throw new Error("Ese equipo ya se entregó.");
      return setTicketEstadoAction(a.ticketId, a.estado as (typeof ESTADOS)[number]);
    },
  }),
  herramienta({
    nombre: "agregar_a_reparacion",
    titulo: "Agregar un servicio o repuesto",
    descripcion: "Suma un servicio del catálogo, un repuesto (descuenta stock) o un ítem libre al presupuesto.",
    escribe: true,
    esquema: z.object({
      ticketId,
      origen: z.enum(["servicio", "repuesto", "libre"]),
      id: id.optional().describe("Id del servicio o del repuesto"),
      nombre: texto(120).optional().describe("Solo ítem libre"),
      precioUsd: z.number().min(0).optional().describe("Por unidad. Obligatorio salvo en un servicio"),
      cantidad: z.number().int().positive().default(1),
    }),
    ejecutar: async (a) => {
      if ((await getTicket(a.ticketId)).estado === "entregado") throw new Error("Ese equipo ya se entregó.");
      if (a.origen === "servicio") {
        const s = (await listServicios()).find((x) => x.id === a.id && x.activo);
        if (!s) throw new Error("Ese servicio no existe.");
        return addTicketItemAction(a.ticketId, {
          origen: "servicio",
          servicioId: s.id,
          nombre: s.nombre,
          precioUsd: a.precioUsd ?? s.precioUsd,
          garantiaDias: s.garantiaDias,
          cantidad: a.cantidad,
        });
      }
      if (a.precioUsd === undefined) throw new Error("Falta el precio.");
      if (a.origen === "repuesto") {
        const r = (await listRepuestos()).find((x) => x.id === a.id);
        if (!r) throw new Error("Ese repuesto no existe.");
        if (r.stock < a.cantidad) throw new Error(`De «${r.nombre}» quedan ${r.stock} en stock.`);
        return addTicketItemAction(a.ticketId, {
          origen: "repuesto",
          repuestoId: r.id,
          nombre: r.nombre,
          precioUsd: a.precioUsd,
          cantidad: a.cantidad,
        });
      }
      if (!a.nombre) throw new Error("Falta el nombre del ítem.");
      return addTicketItemAction(a.ticketId, {
        origen: "libre",
        nombre: a.nombre,
        precioUsd: a.precioUsd,
        cantidad: a.cantidad,
      });
    },
  }),
  herramienta({
    nombre: "modificar_item_de_reparacion",
    titulo: "Cambiar o quitar un ítem del presupuesto",
    descripcion: "Cambia el precio de un ítem, o lo quita (un repuesto vuelve al stock). La posición sale de ver_reparacion → servicios, desde 0.",
    escribe: true,
    esquema: z.object({
      ticketId,
      posicion: z.number().int().min(0),
      nombre: texto(120).min(1).describe("Nombre del ítem, para controlar que sea el correcto"),
      precioUsd: z.number().min(0).optional(),
      quitar: z.boolean().optional(),
    }),
    ejecutar: async (a) => {
      const t = await getTicket(a.ticketId);
      if (t.estado === "entregado") throw new Error("Ese equipo ya se entregó.");
      const item = t.servicios[a.posicion];
      if (!item || !coincide(a.nombre, item.nombre)) throw new Error("Ese ítem no está en esa posición.");
      if (a.quitar) return removeTicketItemAction(a.ticketId, a.posicion);
      if (a.precioUsd === undefined) throw new Error("Indicá el precio nuevo o quitar: true.");
      return updateTicketItemPrecioAction(a.ticketId, a.posicion, a.precioUsd);
    },
  }),
  herramienta({
    nombre: "registrar_sena_de_reparacion",
    titulo: "Cobrar una seña",
    descripcion: "Registra la seña de un ticket sin entregar: entra a la caja.",
    escribe: true,
    esquema: z.object({ ticketId, cajaId: id, monto: monto.describe("En la moneda de la caja"), cotizacion }),
    ejecutar: async (a) =>
      registrarSenaTicketAction(a.ticketId, {
        cajaId: a.cajaId,
        monto: a.monto,
        cotizacion: await cotizacionDe(a.cotizacion),
      }),
  }),
  herramienta({
    nombre: "entregar_reparacion",
    titulo: "Entregar y cobrar una reparación",
    descripcion: "Marca el equipo como entregado y registra los pagos. La seña ya cobrada se descuenta sola.",
    escribe: true,
    esquema: z.object({
      ticketId,
      pagos: z.array(pago).max(10).default([]),
      cotizacion,
      retiroFecha: fecha.optional().describe("Omitida = ahora"),
      retiroHora: hora.optional(),
    }),
    previa: async (a) => {
      const c = await cuentaDeEntrega(a);
      return { ticket: c.ticket, aCobrarUsd: c.aCobrarUsd, cobradoUsd: c.cobradoUsd, cotizacion: c.dolar };
    },
    ejecutar: async (a) => {
      const c = await cuentaDeEntrega(a);
      if (Math.abs(c.aCobrarUsd - c.cobradoUsd) > 0.02) {
        throw new Error(`Hay que cobrar ${fmtUsd(c.aCobrarUsd)} y los pagos suman ${fmtUsd(c.cobradoUsd)}.`);
      }
      return entregarTicketAction(a.ticketId, {
        checklist: c.ticket.checklistEgreso ?? { items: {}, color: c.ticket.checklistIngreso?.color ?? "" },
        pagos: c.pagos,
        dolarVenta: c.dolar,
        retiroFecha: a.retiroFecha,
        retiroHora: a.retiroHora,
      });
    },
  }),
  herramienta({
    nombre: "marcar_reparacion_contabilizada",
    titulo: "Marcar reparación contabilizada",
    descripcion: "Pone o saca el tilde «CONTAB» de un ticket.",
    roles: ["admin"],
    escribe: true,
    esquema: z.object({ ticketId, contabilizado: z.boolean() }),
    ejecutar: (a) => setTicketContabilizadoAction(a.ticketId, a.contabilizado),
  }),
  herramienta({
    nombre: "eliminar_reparacion",
    titulo: "Eliminar una reparación",
    descripcion: "Borra un ticket. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ ticketId }),
    previa: async (a) => ({ seBorra: await getTicket(a.ticketId) }),
    ejecutar: (a) => deleteTicketAction(a.ticketId),
  }),
  herramienta({
    nombre: "listar_servicios",
    titulo: "Catálogo de servicios",
    descripcion: "Servicios de reparación con precio y días de garantía.",
    esquema: z.object({ busqueda: texto(80).optional() }),
    ejecutar: async (a) => (await listServicios()).filter((s) => coincide(a.busqueda, s.nombre, s.descripcion)),
  }),
  herramienta({
    nombre: "guardar_servicio",
    titulo: "Crear o editar un servicio",
    descripcion: "Sin id crea un servicio del catálogo; con id lo edita.",
    escribe: true,
    esquema: z.object({
      id: id.optional(),
      nombre: texto(120).min(1).optional(),
      descripcion: texto(500).optional(),
      precioUsd: z.number().min(0).optional(),
      garantiaDias: z.number().int().min(0).optional(),
      activo: z.boolean().optional(),
    }),
    ejecutar: async ({ id: refId, ...c }) => {
      const actual = refId ? (await listServicios()).find((s) => s.id === refId) : undefined;
      if (refId && !actual) throw new Error("Ese servicio no existe.");
      const nombre = c.nombre ?? actual?.nombre;
      const precioUsd = c.precioUsd ?? actual?.precioUsd;
      if (!nombre || precioUsd === undefined) throw new Error("Faltan el nombre y el precio.");
      return saveServicioAction({
        id: refId ?? "",
        nombre,
        precioUsd,
        descripcion: c.descripcion ?? actual?.descripcion,
        garantiaDias: c.garantiaDias ?? actual?.garantiaDias ?? 0,
        activo: c.activo ?? actual?.activo ?? true,
      });
    },
  }),
];
