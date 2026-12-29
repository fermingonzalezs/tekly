import "server-only";
import { z } from "zod";
import {
  createPedidoAction,
  createTurnoAction,
  deletePedidoAction,
  deleteTurnoAction,
  setPedidoEstadoAction,
  setTurnoEstadoAction,
  updatePedidoAction,
  updateTurnoAction,
} from "@/app/(app)/agenda/actions";
import {
  createClienteAction,
  deleteClienteAction,
  getClienteHistorialAction,
  updateClienteAction,
} from "@/app/(app)/clientes/actions";
import { listClientes } from "@/lib/db/clientes";
import { listCelulares, listOtros } from "@/lib/db/inventario";
import { listPedidosAbiertos, listPedidosRango } from "@/lib/db/pedidos";
import { getTurno, listTurnosRango } from "@/lib/db/turnos";
import type { ClienteSeleccion, Pedido, PedidoSena } from "@/lib/types";
import {
  clienteDe,
  clienteNuevo,
  coincide,
  cotizacion,
  cotizacionDe,
  fecha,
  herramienta,
  hora,
  id,
  limite,
  pagina,
  resolverClienteDe,
  sena,
  senaDe,
  texto,
  tiendaDe,
  tiendaId,
} from "./comun";

const sinDato = (s: string) => (s && s !== "—" ? s : undefined);

const clienteAgenda = {
  ...clienteDe,
  clienteNombre: texto(120).optional().describe("Solo el nombre, sin registrarlo como cliente"),
};

async function clienteDeAgenda(a: {
  clienteId?: string;
  clienteNuevo?: z.infer<typeof clienteNuevo>;
  clienteNombre?: string;
}): Promise<ClienteSeleccion> {
  if (!a.clienteId && !a.clienteNuevo && a.clienteNombre) return { tipo: "libre", nombre: a.clienteNombre };
  return resolverClienteDe(a);
}

const clienteActual = (x: { clienteId: string | null; cliente: string }): ClienteSeleccion =>
  x.clienteId ? { tipo: "existente", id: x.clienteId, nombre: x.cliente } : { tipo: "libre", nombre: x.cliente };

/** La seña ya cobrada, tal cual (si no cambia, no se toca su movimiento). */
const senaActual = async (s: PedidoSena | undefined) =>
  s ? { cajaId: s.cajaId, monto: s.monto, cotizacion: s.cotizacion ?? (await cotizacionDe()) } : null;

const datosTurno = {
  fecha,
  hora,
  duracionMin: z.number().int().min(15).max(480),
  tipo: z
    .enum(["compra", "deja", "retira", "cotizar", "otro"])
    .describe("compra = viene a comprar, deja = deja un equipo a reparar, retira = retira un equipo"),
  atiendeId: id.nullable().describe("De listar_opciones → usuarios"),
  ticketId: z.number().int().positive().nullable().describe("Solo «retira»: ticket que se retira"),
  nota: texto(1000),
};

const itemsPedido = z
  .array(z.object({ detalle: texto(200).min(1), cantidad: z.number().int().positive(), precioUsd: z.number().min(0) }))
  .min(1)
  .max(50);

async function pedidoPorId(refId: string): Promise<Pedido> {
  const abierto = (await listPedidosAbiertos()).find((p) => p.id === refId);
  const pedido = abierto ?? (await listPedidosRango("2000-01-01", "2100-01-01")).find((p) => p.id === refId);
  if (!pedido) throw new Error("Ese pedido no existe.");
  return pedido;
}

export const herramientasAgenda = [
  herramienta({
    nombre: "listar_clientes",
    titulo: "Clientes",
    descripcion: "Clientes con sus datos de contacto, compras y reparaciones.",
    esquema: z.object({ busqueda: texto(80).optional().describe("Nombre, teléfono, email o Instagram"), limite }),
    ejecutar: async (a) =>
      pagina(
        (await listClientes()).filter((c) => coincide(a.busqueda, c.nombre, c.telefono, c.email, c.instagram)),
        a.limite,
      ),
  }),
  herramienta({
    nombre: "ver_historial_de_cliente",
    titulo: "Historial de un cliente",
    descripcion: "Compras, reparaciones y turnos de un cliente.",
    esquema: z.object({ clienteId: id }),
    ejecutar: (a) => getClienteHistorialAction(a.clienteId),
  }),
  herramienta({
    nombre: "crear_cliente",
    titulo: "Crear un cliente",
    descripcion: "Registra un cliente. Buscalo antes para no duplicarlo.",
    escribe: true,
    esquema: clienteNuevo,
    ejecutar: ({ modalidad, ...a }) => createClienteAction({ ...a, tipo: modalidad }),
  }),
  herramienta({
    nombre: "editar_cliente",
    titulo: "Editar un cliente",
    descripcion: "Cambia los datos de un cliente. Solo se toca lo que se manda.",
    escribe: true,
    esquema: z.object({ clienteId: id, ...clienteNuevo.partial().shape }),
    ejecutar: async (a) => {
      const c = (await listClientes()).find((x) => x.id === a.clienteId);
      if (!c) throw new Error("Ese cliente no existe.");
      return updateClienteAction(a.clienteId, {
        nombre: a.nombre ?? c.nombre,
        telefono: a.telefono ?? sinDato(c.telefono),
        email: a.email ?? sinDato(c.email),
        instagram: a.instagram ?? c.instagram,
        fechaNacimiento: a.fechaNacimiento ?? c.fechaNacimiento,
        tipo: a.modalidad,
      });
    },
  }),
  herramienta({
    nombre: "eliminar_cliente",
    titulo: "Eliminar un cliente",
    descripcion: "Saca un cliente de la lista. Sus ventas y reparaciones quedan.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ clienteId: id }),
    previa: async (a) => {
      const c = (await listClientes()).find((x) => x.id === a.clienteId);
      if (!c) throw new Error("Ese cliente no existe.");
      return { seElimina: c };
    },
    ejecutar: (a) => deleteClienteAction(a.clienteId),
  }),
  herramienta({
    nombre: "listar_agenda",
    titulo: "Agenda",
    descripcion: "Turnos y pedidos entre dos fechas.",
    esquema: z.object({ desde: fecha, hasta: fecha }),
    ejecutar: async (a) => {
      const [turnos, pedidos] = await Promise.all([
        listTurnosRango(a.desde, a.hasta),
        listPedidosRango(a.desde, a.hasta),
      ]);
      return { turnos: turnos.slice(0, 200), pedidos: pedidos.slice(0, 200) };
    },
  }),
  herramienta({
    nombre: "crear_turno",
    titulo: "Agendar un turno",
    descripcion: "Agenda un turno. Se pueden vincular productos del stock y reservarlos.",
    escribe: true,
    esquema: z.object({
      ...clienteAgenda,
      ...datosTurno,
      duracionMin: datosTurno.duracionMin.default(30),
      atiendeId: datosTurno.atiendeId.default(null),
      ticketId: datosTurno.ticketId.default(null),
      nota: datosTurno.nota.default(""),
      tiendaId,
      celularIds: z.array(id).max(20).default([]),
      otros: z
        .array(z.object({ otroId: id, serie: texto(80).optional(), cantidad: z.number().int().positive().default(1) }))
        .max(20)
        .default([]),
      reservarStock: z.boolean().default(false),
      sena,
      cotizacion,
    }),
    ejecutar: async (a) => {
      const [celulares, otros] = await Promise.all([
        a.celularIds.length ? listCelulares() : [],
        a.otros.length ? listOtros() : [],
      ]);
      for (const c of a.celularIds) {
        if (celulares.find((x) => x.id === c)?.estado !== "disponible") {
          throw new Error("Uno de los celulares no está disponible.");
        }
      }
      const itemsOtros = a.otros.map((i) => {
        const o = otros.find((x) => x.id === i.otroId);
        if (!o) throw new Error("Uno de los productos no existe.");
        if (o.serializado) {
          const libre = o.unidades.some((u) => u.serial === i.serie && (u.estado ?? "disponible") === "disponible");
          if (!libre) throw new Error(`Indicá la serie de una unidad disponible de «${o.nombre}».`);
          return { otroId: o.id, nombre: o.nombre, precioUsd: o.precioUsd, serial: i.serie };
        }
        if (o.cantidad < i.cantidad) throw new Error(`De «${o.nombre}» quedan ${o.cantidad} en stock.`);
        return { otroId: o.id, nombre: o.nombre, precioUsd: o.precioUsd, cantidad: i.cantidad };
      });
      return createTurnoAction({
        fecha: a.fecha,
        hora: a.hora,
        duracionMin: a.duracionMin,
        atiendeId: a.atiendeId,
        tienda: tiendaDe(a.tiendaId),
        cliente: await clienteDeAgenda(a),
        tipo: a.tipo,
        ticketId: a.tipo === "retira" ? a.ticketId : null,
        celularIds: a.celularIds,
        itemsOtros,
        pagos: [],
        reservarStock: a.reservarStock,
        sena: await senaDe(a.sena, a.cotizacion),
        nota: a.nota,
      });
    },
  }),
  herramienta({
    nombre: "editar_turno",
    titulo: "Editar un turno",
    descripcion: "Cambia fecha, hora, motivo, quién atiende o la nota. Solo se toca lo que se manda.",
    escribe: true,
    esquema: z.object({ turnoId: id, ...z.object(datosTurno).partial().shape, tiendaId }),
    ejecutar: async (a) => {
      const t = await getTurno(a.turnoId);
      return updateTurnoAction(a.turnoId, {
        fecha: a.fecha ?? t.fecha,
        hora: a.hora ?? t.hora.slice(0, 5),
        duracionMin: a.duracionMin ?? t.duracionMin,
        atiendeId: a.atiendeId === undefined ? t.atiendeId : a.atiendeId,
        tienda: tiendaDe(a.tiendaId ?? t.tiendaId),
        cliente: clienteActual(t),
        tipo: a.tipo ?? t.tipo,
        ticketId: a.ticketId === undefined ? t.ticketId : a.ticketId,
        celularIds: t.celularIds ?? [],
        itemsOtros: t.itemsOtros ?? [],
        pagos: t.pagos ?? [],
        reservarStock: !!t.stockReservado,
        sena: await senaActual(t.sena),
        nota: a.nota ?? t.nota ?? "",
      });
    },
  }),
  herramienta({
    nombre: "cambiar_estado_turno",
    titulo: "Cambiar el estado de un turno",
    descripcion: "Confirmado, atendido, no vino, cancelado o sin confirmar.",
    escribe: true,
    esquema: z.object({
      turnoId: id,
      estado: z.enum(["pendiente", "confirmado", "atendido", "no_vino", "cancelado"]),
    }),
    ejecutar: (a) => setTurnoEstadoAction(a.turnoId, a.estado),
  }),
  herramienta({
    nombre: "eliminar_turno",
    titulo: "Eliminar un turno",
    descripcion: "Borra un turno y su seña si no se concilió. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ turnoId: id }),
    previa: async (a) => ({ seBorra: await getTurno(a.turnoId) }),
    ejecutar: (a) => deleteTurnoAction(a.turnoId),
  }),
  herramienta({
    nombre: "crear_pedido",
    titulo: "Cargar un pedido",
    descripcion: "Encargo de un cliente con fecha de entrega. No mueve stock.",
    escribe: true,
    esquema: z.object({
      ...clienteAgenda,
      items: itemsPedido,
      fechaEntrega: fecha,
      nota: texto(1000).default(""),
      sena,
      cotizacion,
    }),
    ejecutar: async (a) =>
      createPedidoAction({
        cliente: await clienteDeAgenda(a),
        items: a.items,
        fechaEntrega: a.fechaEntrega,
        nota: a.nota,
        sena: await senaDe(a.sena, a.cotizacion),
      }),
  }),
  herramienta({
    nombre: "editar_pedido",
    titulo: "Editar un pedido",
    descripcion: "Cambia productos, fecha, nota o estado de un pedido. Solo se toca lo que se manda.",
    escribe: true,
    esquema: z.object({
      pedidoId: id,
      items: itemsPedido.optional(),
      fechaEntrega: fecha.optional(),
      nota: texto(1000).optional(),
      estado: z.enum(["pedido", "llego", "entregado", "cancelado"]).optional(),
    }),
    ejecutar: async (a) => {
      const p = await pedidoPorId(a.pedidoId);
      if (a.items || a.fechaEntrega || a.nota !== undefined) {
        await updatePedidoAction(a.pedidoId, {
          cliente: clienteActual(p),
          items: a.items ?? p.items,
          fechaEntrega: a.fechaEntrega ?? p.fechaEntrega,
          nota: a.nota ?? p.nota ?? "",
          sena: await senaActual(p.sena),
        });
      }
      if (a.estado) await setPedidoEstadoAction(a.pedidoId, a.estado);
      return pedidoPorId(a.pedidoId);
    },
  }),
  herramienta({
    nombre: "eliminar_pedido",
    titulo: "Eliminar un pedido",
    descripcion: "Borra un pedido y su seña si no se concilió. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ pedidoId: id }),
    previa: async (a) => ({ seBorra: await pedidoPorId(a.pedidoId) }),
    ejecutar: (a) => deletePedidoAction(a.pedidoId),
  }),
];
