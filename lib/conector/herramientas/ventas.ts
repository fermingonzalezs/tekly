import "server-only";
import { z } from "zod";
import {
  createVentaAction,
  deleteVentaAction,
  registrarCambioAction,
  setVentaContabilizadaAction,
} from "@/app/(app)/ventas/actions";
import { listCelulares, listOtros, listRepuestos } from "@/lib/db/inventario";
import { listNotebooks } from "@/lib/db/notebooks";
import { listServicios } from "@/lib/db/reparaciones";
import { getTurno, pagoSenaTurno } from "@/lib/db/turnos";
import { listVariantes } from "@/lib/db/variantes";
import { getVenta, listVentasPagina, resumenVentas } from "@/lib/db/ventas";
import { vendible } from "@/lib/carrito-venta";
import { otroCostoPromedio } from "@/lib/otros";
import { diferenciaDeVenta, precioMayoristaDe, precioOtroUsd, precioSegunModalidad } from "@/lib/precios";
import { tieneRol } from "@/lib/roles";
import type { CanjeEquipo, Celular, ModalidadVenta, Notebook, Pago, VentaItem } from "@/lib/types";
import { cobradoNeto, preciosDeVenta } from "@/lib/ventas";
import { parseFiltrosVentas } from "@/lib/ventas-filtros";
import {
  cajaActiva,
  clienteDe,
  cotizacion,
  cotizacionDe,
  fecha,
  herramienta,
  id,
  monto,
  pago,
  pagosDe,
  resolverClienteDe,
  texto,
  tiendaDe,
  tiendaId,
} from "./comun";

const ventaId = z.string().regex(/^V-\d+$/, "Número de venta, ej. V-1042");

const itemVenta = z.object({
  tipo: z.enum(["celular", "notebook", "otro", "servicio", "repuesto"]).describe("«repuesto» solo como regalo"),
  id: id.describe("Id del producto (listar_stock) o del servicio (listar_servicios)"),
  serie: texto(80).optional().describe("Obligatoria en un producto de «otro» serializado"),
  cantidad: z.number().int().positive().default(1),
  precioUsd: z.number().min(0).optional().describe("Precio final por unidad. Omitido = el del stock según la modalidad"),
  precioArs: monto.optional().describe("Precio final por unidad en pesos, en vez de precioUsd"),
  regalo: z.boolean().optional().describe("No se cobra (solo «otro» o «repuesto»)"),
});

const esquemaVenta = z.object({
  ...clienteDe,
  vendedorId: id.describe("De listar_opciones → vendedores"),
  tiendaId,
  modalidad: z.enum(["minorista", "mayorista"]).default("minorista"),
  procedencia: texto(80).optional(),
  items: z.array(itemVenta).min(1).max(50),
  descuentoUsd: z.number().min(0).default(0),
  pagos: z.array(pago).max(20).default([]),
  canjes: z
    .array(
      z.object({
        montoUsd: monto.describe("Valor al que se toma el equipo"),
        modelo: texto(120).min(1),
        almacenamiento: texto(20).optional(),
        imei: texto(40).min(1),
        color: texto(40).min(1),
        condicion: z.enum(["NUEVO", "A+", "A", "B+", "B", "C"]),
        bateria: z.number().int().min(0).max(100).optional(),
        detalles: texto(500).optional(),
      }),
    )
    .max(5)
    .default([])
    .describe("Equipos que entrega el cliente como parte de pago"),
  vuelto: z.object({ cajaId: id, monto: monto.describe("En la moneda de la caja") }).optional(),
  cotizacion,
  turnoId: id.optional().describe("Turno de la agenda que se convierte en esta venta (su seña cuenta como pagada)"),
  aceptarSobrante: z.boolean().default(false).describe("true = el usuario confirmó que se cobró de más"),
  observaciones: texto(1000).optional(),
});

const nombreCelular = (c: Celular) => `${c.modelo} ${c.almacenamiento} ${c.color}`.trim();
const nombreNotebook = (n: Notebook) => [n.modelo, n.cpu, n.memoria].filter(Boolean).join(" ");

/** Nombre con el que un producto del stock queda en la venta. */
async function nombreDeStock(tipo: "celular" | "notebook" | "otro", refId: string): Promise<string> {
  const nombre =
    tipo === "celular"
      ? (await listCelulares()).filter((c) => c.id === refId).map(nombreCelular)[0]
      : tipo === "notebook"
        ? (await listNotebooks()).filter((n) => n.id === refId).map(nombreNotebook)[0]
        : (await listOtros()).find((o) => o.id === refId)?.nombre;
  if (!nombre) throw new Error("El producto de reemplazo no está en el stock.");
  return nombre;
}

/** Arma la venta desde el stock real: nombres, costos y precios de referencia
 *  salen de la base, nunca de lo que mandó la IA. */
async function armarVenta(a: z.infer<typeof esquemaVenta>) {
  const dolar = await cotizacionDe(a.cotizacion);
  const hay = (t: string) => a.items.some((i) => i.tipo === t);
  const [celulares, notebooks, otros, servicios, repuestos, variantes] = await Promise.all([
    hay("celular") ? listCelulares() : [],
    hay("notebook") ? listNotebooks() : [],
    hay("otro") ? listOtros() : [],
    hay("servicio") ? listServicios() : [],
    hay("repuesto") ? listRepuestos() : [],
    listVariantes({ incluirInactivas: true, categoria: "todas" }),
  ]);
  const vistos = new Set<string>();
  const modalidad: ModalidadVenta = a.modalidad;

  const items = a.items.map((i): VentaItem => {
    const clave = `${i.tipo}-${i.id}-${i.serie ?? ""}`;
    if (vistos.has(clave)) throw new Error("Hay un producto repetido: usá «cantidad».");
    vistos.add(clave);
    if (i.regalo && i.tipo !== "otro" && i.tipo !== "repuesto") {
      throw new Error("Solo se puede regalar un producto de «otro» o un repuesto.");
    }
    const final = (stockUsd: number, stockArs?: number) => {
      if (i.regalo) return { precioUsd: 0, regalo: true };
      if (i.precioArs) return { precioUsd: i.precioArs / dolar, precioArs: i.precioArs };
      if (i.precioUsd !== undefined) return { precioUsd: i.precioUsd };
      return stockArs ? { precioUsd: stockUsd, precioArs: stockArs } : { precioUsd: stockUsd };
    };
    const unico = () => {
      if (i.cantidad !== 1) throw new Error("Cada equipo con serie va en su propio ítem, con cantidad 1.");
    };
    if (i.tipo === "celular") {
      unico();
      const c = celulares.find((x) => x.id === i.id);
      if (!c || !vendible(c.estado)) throw new Error("Uno de los celulares ya no está en stock.");
      const variante = variantes.find((v) => v.id === c.varianteId);
      return {
        categoria: "celular",
        celularId: c.id,
        detalle: nombreCelular(c),
        cantidad: 1,
        costoUsd: c.costoUsd,
        ...final(precioSegunModalidad(c.precioUsd, precioMayoristaDe(c, variante), modalidad)),
      };
    }
    if (i.tipo === "notebook") {
      unico();
      const n = notebooks.find((x) => x.id === i.id);
      if (!n || !vendible(n.estado)) throw new Error("Una de las notebooks ya no está en stock.");
      const variante = variantes.find((v) => v.id === n.varianteId);
      return {
        categoria: "notebook",
        notebookId: n.id,
        detalle: nombreNotebook(n),
        cantidad: 1,
        costoUsd: n.costoUsd,
        ...final(precioSegunModalidad(n.precioUsd, precioMayoristaDe(n, variante), modalidad)),
      };
    }
    if (i.tipo === "otro") {
      const o = otros.find((x) => x.id === i.id);
      if (!o) throw new Error("Uno de los productos no existe.");
      const precio = final(precioOtroUsd(o, dolar), o.precioArs);
      if (o.serializado) {
        unico();
        const u = o.unidades.find((x) => x.serial === i.serie && vendible(x.estado ?? "disponible"));
        if (!u) throw new Error(`Indicá la serie de una unidad en stock de «${o.nombre}».`);
        return {
          categoria: "otro",
          otroId: o.id,
          otroSerial: u.serial,
          detalle: [o.nombre, u.color].filter(Boolean).join(" "),
          cantidad: 1,
          costoUsd: u.costoUsd,
          ...precio,
        };
      }
      if (i.cantidad > o.cantidad) throw new Error(`De «${o.nombre}» quedan ${o.cantidad} en stock.`);
      return {
        categoria: "otro",
        otroId: o.id,
        detalle: o.nombre,
        cantidad: i.cantidad,
        costoUsd: otroCostoPromedio(o),
        ...precio,
      };
    }
    if (i.tipo === "repuesto") {
      const r = repuestos.find((x) => x.id === i.id);
      if (!r || !i.regalo) throw new Error("Un repuesto solo entra a una venta como regalo.");
      if (i.cantidad > r.stock) throw new Error(`De «${r.nombre}» quedan ${r.stock} en stock.`);
      return {
        categoria: "otro",
        detalle: r.nombre,
        cantidad: 1,
        precioUsd: 0,
        regalo: true,
        repuestos: [{ repuestoId: r.id, nombre: r.nombre, cantidad: i.cantidad }],
      };
    }
    const s = servicios.find((x) => x.id === i.id && x.activo);
    if (!s) throw new Error("Uno de los servicios no existe.");
    return { categoria: "servicio", detalle: s.nombre, cantidad: i.cantidad, ...final(s.precioUsd) };
  });

  const pagos: (Pago & { canje?: CanjeEquipo })[] = [
    ...(await pagosDe(a.pagos, dolar)),
    ...a.canjes.map(({ montoUsd, ...canje }) => ({
      medio: "canje" as const,
      caja: "usd" as const,
      montoUsd,
      canje: { ...canje, testeo: false },
    })),
  ];
  const cajaVuelto = a.vuelto ? await cajaActiva(a.vuelto.cajaId) : undefined;
  const vuelto =
    a.vuelto && cajaVuelto
      ? {
          cajaId: cajaVuelto.id,
          medio: cajaVuelto.medioPago,
          montoUsd: cajaVuelto.moneda === "ars" ? a.vuelto.monto / dolar : a.vuelto.monto,
        }
      : undefined;
  const senaTurno = a.turnoId ? await pagoSenaTurno(await getTurno(a.turnoId), dolar) : undefined;

  const redondeados = items.map((i) => ({ ...i, precioUsd: Math.round(i.precioUsd * 100) / 100 }));
  let ajusteUsd = a.descuentoUsd;
  let { totalUsd } = preciosDeVenta(redondeados, ajusteUsd);
  const cobradoUsd = cobradoNeto(senaTurno ? [...pagos, senaTurno] : pagos, vuelto?.montoUsd ?? 0);
  // Pasar pesos a dólares deja centavos sueltos (a lo sumo uno por ítem): si
  // «faltan», van al descuento en vez de trabar la venta.
  let diferencia = diferenciaDeVenta(totalUsd, cobradoUsd);
  const centavos = Math.abs(diferencia) <= 0.01 * items.length + 0.001;
  if (centavos && diferencia > 0) {
    ajusteUsd = Math.round((ajusteUsd + diferencia) * 100) / 100;
    ({ totalUsd } = preciosDeVenta(redondeados, ajusteUsd));
    diferencia = diferenciaDeVenta(totalUsd, cobradoUsd);
  }
  return { dolar, items: redondeados, pagos, vuelto, ajusteUsd, totalUsd, cobradoUsd, diferencia, centavos };
}

export const herramientasVentas = [
  herramienta({
    nombre: "listar_ventas",
    titulo: "Ventas",
    descripcion:
      "Ventas de un período con filtros, más el resumen de todo el período (cantidad y total facturado). 50 por página.",
    esquema: z.object({
      desde: fecha,
      hasta: fecha,
      busqueda: texto(80).optional().describe("Cliente, número, producto, IMEI o serie"),
      vendedorId: id.optional(),
      tiendaId: z.union([id, z.literal("principal")]).optional(),
      rubro: z.enum(["celular", "notebook", "servicio", "otro", "libre"]).optional(),
      pagina: z.number().int().min(1).default(1),
    }),
    ejecutar: async (a, user) => {
      const f = parseFiltrosVentas(
        {
          preset: "personalizado",
          desde: a.desde,
          hasta: a.hasta,
          q: a.busqueda,
          vendedor: a.vendedorId,
          tienda: a.tiendaId,
          tipo: a.rubro,
          page: String(a.pagina),
        },
        { puedeVerCosto: tieneRol(user, "admin", "tecnico") },
      );
      const [{ ventas, total }, resumen] = await Promise.all([listVentasPagina(f), resumenVentas(f)]);
      return { total, pagina: a.pagina, resumenDelPeriodo: resumen, ventas };
    },
  }),
  herramienta({
    nombre: "ver_venta",
    titulo: "Detalle de una venta",
    descripcion: "Una venta completa: ítems, pagos, vuelto y cambios.",
    esquema: z.object({ ventaId }),
    ejecutar: async (a) => {
      const venta = await getVenta(a.ventaId);
      if (!venta) throw new Error("Esa venta no existe.");
      return venta;
    },
  }),
  herramienta({
    nombre: "crear_venta",
    titulo: "Registrar una venta",
    descripcion:
      "Registra una venta: descuenta el stock y mueve las cajas. Lo cobrado tiene que cubrir el total; si falta, cobralo o cargalo como descuento. La vista previa muestra el total y la diferencia.",
    escribe: true,
    esquema: esquemaVenta,
    previa: async (a) => {
      const v = await armarVenta(a);
      return {
        items: v.items,
        descuentoUsd: v.ajusteUsd,
        totalUsd: v.totalUsd,
        cobradoUsd: v.cobradoUsd,
        faltaCobrarUsd: Math.max(0, v.diferencia),
        sobraUsd: Math.max(0, -v.diferencia),
        cotizacion: v.dolar,
      };
    },
    ejecutar: async (a) => {
      const v = await armarVenta(a);
      if (v.diferencia < 0 && !v.centavos && !a.aceptarSobrante) {
        throw new Error(`Se cobró U$ ${-v.diferencia} de más. Corregí los pagos, o confirmá con aceptarSobrante.`);
      }
      return createVentaAction({
        cliente: await resolverClienteDe(a),
        vendedorId: a.vendedorId,
        tienda: tiendaDe(a.tiendaId),
        procedencia: a.procedencia,
        modalidad: a.modalidad,
        items: v.items,
        ajusteUsd: v.ajusteUsd,
        pagos: v.pagos,
        vuelto: v.vuelto,
        observaciones: a.observaciones,
        diferenciaAceptadaUsd: v.diferencia < 0 ? v.diferencia : 0,
        tipo: "venta",
        dolarVenta: v.dolar,
        turnoId: a.turnoId,
      });
    },
  }),
  herramienta({
    nombre: "registrar_cambio",
    titulo: "Cambiar un producto fallado",
    descripcion:
      "Cambia un ítem de una venta por otro del stock. El que vuelve queda fallado (con serie) o descartado (por cantidad). El itemId sale de ver_venta.",
    escribe: true,
    esquema: z.object({
      ventaId,
      itemId: id,
      cantidad: z.number().int().positive().default(1),
      motivo: texto(300).min(1).describe("La falla"),
      reemplazo: z.object({
        tipo: z.enum(["celular", "notebook", "otro"]),
        id,
        serie: texto(80).optional(),
      }),
      diferencia: z
        .object({ tipo: z.enum(["cobra", "devuelve"]), usd: monto, cajaId: id })
        .optional()
        .describe("Plata que se cobra o se devuelve por el cambio"),
      cotizacion,
    }),
    ejecutar: async (a) =>
      registrarCambioAction({
        ventaId: a.ventaId,
        itemId: a.itemId,
        cantidad: a.cantidad,
        motivo: a.motivo,
        nuevo: {
          detalle: await nombreDeStock(a.reemplazo.tipo, a.reemplazo.id),
          ...(a.reemplazo.tipo === "celular"
            ? { celularId: a.reemplazo.id }
            : a.reemplazo.tipo === "notebook"
              ? { notebookId: a.reemplazo.id }
              : { otroId: a.reemplazo.id, otroSerial: a.reemplazo.serie }),
        },
        diferencia: a.diferencia ?? { tipo: "ninguna", usd: 0 },
        dolarVenta: await cotizacionDe(a.cotizacion),
      }),
  }),
  herramienta({
    nombre: "marcar_venta_contabilizada",
    titulo: "Marcar venta contabilizada",
    descripcion: "Pone o saca el tilde «CONTAB» de una venta.",
    roles: ["admin"],
    escribe: true,
    esquema: z.object({ ventaId, contabilizada: z.boolean() }),
    ejecutar: (a) => setVentaContabilizadaAction(a.ventaId, a.contabilizada),
  }),
  herramienta({
    nombre: "eliminar_venta",
    titulo: "Eliminar una venta",
    descripcion: "Borra una venta y, según las opciones, deshace lo que generó. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({
      ventaId,
      devolverProductosAlStock: z.boolean(),
      devolverRepuestosAlStock: z.boolean(),
      borrarMovimientosDeCaja: z.boolean(),
      borrarMovimientoDeCuentaCorriente: z.boolean(),
      borrarCompraDeCanje: z.boolean(),
    }),
    previa: async (a) => {
      const venta = await getVenta(a.ventaId);
      if (!venta) throw new Error("Esa venta no existe.");
      return { seBorra: venta, opciones: a };
    },
    ejecutar: (a) =>
      deleteVentaAction(a.ventaId, {
        restituirCelulares: a.devolverProductosAlStock,
        restituirRepuestos: a.devolverRepuestosAlStock,
        eliminarMovimientosCaja: a.borrarMovimientosDeCaja,
        eliminarMovimientoCC: a.borrarMovimientoDeCuentaCorriente,
        eliminarCompraCanje: a.borrarCompraDeCanje,
      }),
  }),
];
