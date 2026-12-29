import "server-only";
import { z } from "zod";
import {
  crearConciliacionAction,
  createMovimientoAction,
  deleteMovimientoAction,
  saveCajaAction,
} from "@/app/(app)/cajas/actions";
import {
  createCompraAction,
  deleteCompraAction,
  marcarRecibidaAction,
  pasarCanjeAlStockAction,
} from "@/app/(app)/compras/actions";
import { guardarTiendaAction, guardarVendedorAction } from "@/app/(app)/configuracion/actions";
import { createMovimientoCCAction, deleteMovimientoCCAction } from "@/app/(app)/cuentas-corrientes/actions";
import { listCajas, listConciliaciones, listMovimientos } from "@/lib/db/cajas";
import { listCategorias } from "@/lib/db/categorias";
import { listClientesOpciones } from "@/lib/db/clientes";
import { listCompras } from "@/lib/db/compras";
import { listMovimientosCC } from "@/lib/db/cuentas-corrientes";
import { listOtros, listRepuestos } from "@/lib/db/inventario";
import { listTecnicos } from "@/lib/db/reparaciones";
import { listTiendasTodas } from "@/lib/db/tiendas";
import { listVariantes } from "@/lib/db/variantes";
import { listVendedores } from "@/lib/db/vendedores";
import { resumenCompraStock, type ItemCompraStock } from "@/lib/compras";
import { saldoDe } from "@/lib/cuentas-corrientes";
import { getDolarServer } from "@/lib/dolar-server";
import { netoMovimientos } from "@/lib/cajas";
import {
  cajaActiva,
  clienteDe,
  coincide,
  cotizacion,
  cotizacionDe,
  enRango,
  fecha,
  herramienta,
  id,
  limite,
  monto,
  oError,
  pagina,
  resolverClienteDe,
  texto,
} from "./comun";

const FINANZAS = ["admin", "tecnico"] as const;
const costo = z.number().min(0);
const estadoIngreso = z.enum(["en_revision", "disponible", "deposito", "reservado"]).default("disponible");

const itemCompra = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("celular"),
    varianteId: id,
    imei: texto(40).min(1),
    color: texto(40).default(""),
    bateria: z.number().int().min(0).max(100).default(100),
    costoUsd: costo,
    precioUsd: z.number().min(0).optional().describe("Omitido = el de la variante"),
    estado: estadoIngreso,
  }),
  z.object({
    tipo: z.literal("notebook"),
    varianteId: id,
    numeroSerie: texto(80).min(1),
    cpu: texto(80).default(""),
    gpu: texto(80).default(""),
    color: texto(40).default(""),
    idioma: texto(40).default(""),
    bateria: z.number().int().min(0).max(100).optional().describe("Obligatoria si es usada"),
    ciclosBateria: z.number().int().min(0).optional(),
    garantia: texto(200).default(""),
    notas: texto(1000).default(""),
    costoUsd: costo,
    precioUsd: z.number().min(0).optional().describe("Omitido = el de la variante"),
    estado: estadoIngreso,
  }),
  z.object({
    tipo: z.literal("repuesto"),
    repuestoId: id.optional(),
    nombreNuevo: texto(120).optional().describe("Solo si el repuesto no existe"),
    cantidad: z.number().int().positive(),
    costoUsd: costo.describe("Por unidad"),
  }),
  z.object({
    tipo: z.literal("otro"),
    otroId: id.optional(),
    nuevo: z
      .object({
        nombre: texto(120).min(1),
        categoriaId: id.describe("De listar_opciones → categorias"),
        condicion: texto(20).optional(),
        precioVenta: z.number().min(0).describe("En la moneda de la categoría"),
        garantia: texto(200).optional(),
      })
      .optional()
      .describe("Solo si el producto no existe"),
    cantidad: z.number().int().positive().optional().describe("Productos por cantidad"),
    unidades: z
      .array(z.object({ serie: texto(80).min(1), color: texto(40).optional(), condicion: texto(20).optional() }))
      .max(100)
      .optional()
      .describe("Productos con serie: una por unidad"),
    costoUsd: costo.describe("Por unidad"),
  }),
]);

async function armarStock(items: z.infer<typeof itemCompra>[]): Promise<ItemCompraStock[]> {
  const [variantes, otros, repuestos] = await Promise.all([
    listVariantes({ categoria: "todas" }),
    listOtros(),
    listRepuestos(),
  ]);
  return items.map((i): ItemCompraStock => {
    if (i.tipo === "celular" || i.tipo === "notebook") {
      const v = variantes.find((x) => x.id === i.varianteId && x.categoria === i.tipo);
      if (!v) throw new Error("Una de las variantes no existe o está desactivada.");
      const comun = {
        varianteId: v.id,
        modelo: v.modelo,
        almacenamiento: v.almacenamiento,
        color: v.color || i.color,
        costoUsd: i.costoUsd,
        precioUsd: i.precioUsd ?? v.precioUsd,
        precioPropio: i.precioUsd !== undefined,
        estado: i.estado,
      };
      if (i.tipo === "celular") {
        return {
          tipo: "celular",
          detalle: [v.modelo, v.almacenamiento, comun.color].filter(Boolean).join(" "),
          cantidad: 1,
          costoUsd: i.costoUsd,
          celular: { ...comun, imei: i.imei, bateria: i.bateria, condicion: v.condicion },
        };
      }
      const usada = v.condicion.toLowerCase() !== "nuevo";
      if (usada && i.bateria === undefined) throw new Error("Falta la batería de una notebook usada.");
      return {
        tipo: "notebook",
        detalle: [v.modelo, i.cpu, v.memoria, v.almacenamiento].filter(Boolean).join(" "),
        cantidad: 1,
        costoUsd: i.costoUsd,
        notebook: {
          ...comun,
          cpu: i.cpu,
          gpu: i.gpu,
          memoria: v.memoria,
          pantalla: v.pantalla,
          resolucion: "",
          idioma: i.idioma,
          numeroSerie: i.numeroSerie,
          garantia: i.garantia,
          notas: i.notas,
          condicion: usada ? "usado" : "nuevo",
          bateria: i.bateria ?? null,
          ciclosBateria: i.ciclosBateria ?? null,
        },
      };
    }
    if (i.tipo === "repuesto") {
      const r = repuestos.find((x) => x.id === i.repuestoId);
      const nombre = r?.nombre ?? i.nombreNuevo;
      if ((i.repuestoId && !r) || !nombre) throw new Error("Falta el repuesto: repuestoId o nombreNuevo.");
      return {
        tipo: "repuesto",
        detalle: nombre,
        cantidad: i.cantidad,
        costoUsd: i.costoUsd,
        ...(r ? { repuestoId: r.id } : { nombre }),
      };
    }
    const o = otros.find((x) => x.id === i.otroId);
    if ((i.otroId && !o) || (!o && !i.nuevo)) throw new Error("Falta el producto: otroId o nuevo.");
    if (o?.serializado && !i.unidades?.length) throw new Error(`«${o.nombre}» lleva serie: mandá las unidades.`);
    const cantidad = i.unidades?.length || i.cantidad;
    if (!cantidad) throw new Error("Falta la cantidad.");
    return {
      tipo: "otro",
      detalle: o?.nombre ?? i.nuevo!.nombre,
      cantidad,
      costoUsd: i.costoUsd,
      ...(o ? { otroId: o.id } : { nuevo: i.nuevo }),
      ...(i.unidades?.length
        ? {
            unidades: i.unidades.map((u) => ({
              serial: u.serie,
              color: u.color,
              condicion: u.condicion,
              costoUsd: i.costoUsd,
            })),
          }
        : {}),
    };
  });
}

const esquemaCompra = z.object({
  proveedor: texto(120).min(1),
  mercaderia: z.array(itemCompra).max(100).optional().describe("Productos que entran al stock"),
  gasto: z
    .array(z.object({ detalle: texto(200).min(1), cantidad: z.number().int().positive().default(1), costoUsd: costo }))
    .max(50)
    .optional()
    .describe("En vez de mercadería: un gasto que no entra al stock"),
  costosAdicionalesUsd: z.number().min(0).default(0).describe("Envío, aduana: se reparte entre los productos"),
  cajaId: id.optional().describe("Caja de la que sale la plata. Omitida = no se descuenta de ninguna"),
  cotizacion,
  notas: texto(1000).optional(),
});

async function armarCompra(a: z.infer<typeof esquemaCompra>) {
  if (!!a.mercaderia?.length === !!a.gasto?.length) throw new Error("Mandá mercadería o gasto, uno de los dos.");
  const stock = a.mercaderia?.length ? await armarStock(a.mercaderia) : undefined;
  const totalUsd = stock
    ? resumenCompraStock(stock, a.costosAdicionalesUsd).totalUsd
    : a.gasto!.reduce((s, g) => s + g.cantidad * g.costoUsd, 0);
  const caja = a.cajaId ? await cajaActiva(a.cajaId) : undefined;
  const dolar = caja?.moneda === "ars" ? await cotizacionDe(a.cotizacion) : undefined;
  return { stock, totalUsd, caja, dolar };
}

const datosCaja = {
  nombre: texto(60).min(1),
  moneda: z.enum(["usd", "ars"]),
  medioPago: z.enum(["pesos", "dolares", "transferencia", "cripto", "tarjeta", "otro"]),
  descripcion: texto(200),
  recargoPct: z.number().min(0).max(100),
  activa: z.boolean(),
};

export const herramientasFinanzas = [
  herramienta({
    nombre: "listar_opciones",
    titulo: "Opciones del negocio",
    descripcion:
      "Vendedores, tiendas, usuarios, cajas activas, categorías y dólar de hoy, con sus ids. Llamala antes de cargar una venta, reparación, turno o compra.",
    esquema: z.object({}),
    ejecutar: async (_a, user) => {
      const [vendedores, tiendas, usuarios, cajas, categorias, dolar] = await Promise.all([
        listVendedores(),
        listTiendasTodas(),
        listTecnicos(),
        listCajas(),
        listCategorias(),
        getDolarServer(),
      ]);
      return {
        yo: { id: user.id, nombre: user.nombre },
        vendedores: vendedores.filter((v) => v.activo).map((v) => ({ id: v.id, nombre: v.nombre, soyYo: v.profileId === user.id })),
        tiendas: tiendas.filter((t) => t.activa !== false).map((t) => ({ id: t.id, nombre: t.nombre })),
        usuarios,
        cajas: cajas
          .filter((c) => c.activa)
          .map(({ id: cajaId, nombre, moneda, medioPago, recargoPct }) => ({ id: cajaId, nombre, moneda, medioPago, recargoPct })),
        categorias: categorias
          .filter((c) => c.activa)
          .map((c) => ({ id: c.id, nombre: c.nombre, tipo: c.tipo, llevaSerie: c.vendePor === "unidad", moneda: c.monedaPrecio ?? "usd" })),
        dolarBlueVenta: dolar.fuente === "api" ? dolar.venta : null,
      };
    },
  }),
  herramienta({
    nombre: "listar_movimientos_de_caja",
    titulo: "Movimientos de caja",
    descripcion:
      "Ingresos y egresos de las cajas con el neto por caja (en su moneda). Por defecto, los que no se conciliaron.",
    roles: [...FINANZAS],
    esquema: z.object({
      cajaId: id.optional(),
      desde: fecha.optional(),
      hasta: fecha.optional(),
      busqueda: texto(80).optional(),
      incluirConciliados: z.boolean().default(false),
      limite,
    }),
    ejecutar: async (a) => {
      const [cajas, movs] = await Promise.all([
        listCajas(),
        listMovimientos({ soloSinConciliar: !a.incluirConciliados }),
      ]);
      const filas = movs.filter(
        (m) =>
          (!a.cajaId || m.cajaId === a.cajaId) &&
          enRango(m.fechaISO, a.desde, a.hasta) &&
          coincide(a.busqueda, m.concepto, m.usuario),
      );
      return {
        netoPorCaja: cajas
          .map((c) => ({
            caja: c.nombre,
            moneda: c.moneda,
            neto: netoMovimientos(filas.filter((m) => m.cajaId === c.id)),
          }))
          .filter((c) => c.neto !== 0),
        ...pagina(filas, a.limite),
      };
    },
  }),
  herramienta({
    nombre: "registrar_movimiento_de_caja",
    titulo: "Registrar un movimiento de caja",
    descripcion: "Ingreso o egreso suelto. Las ventas, compras y reparaciones ya generan los suyos.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: z.object({
      tipo: z.enum(["ingreso", "egreso"]),
      cajaId: id,
      concepto: texto(200).min(1),
      monto: monto.describe("En la moneda de la caja"),
      categoria: z
        .enum(["alquiler", "sueldos", "servicios", "insumos_repuestos", "impuestos", "mantenimiento", "otros"])
        .optional()
        .describe("Solo egresos"),
      cotizacion,
    }),
    ejecutar: async (a) => {
      const caja = await cajaActiva(a.cajaId);
      return createMovimientoAction({
        tipo: a.tipo,
        cajaId: caja.id,
        concepto: a.concepto,
        medioPago: caja.medioPago,
        categoria: a.categoria ?? null,
        monto: a.monto,
        cotizacion: caja.moneda === "ars" ? await cotizacionDe(a.cotizacion) : null,
      });
    },
  }),
  herramienta({
    nombre: "eliminar_movimiento_de_caja",
    titulo: "Eliminar un movimiento de caja",
    descripcion: "Borra un movimiento sin conciliar. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ movimientoId: id }),
    previa: async (a) => {
      const m = (await listMovimientos({ soloSinConciliar: true })).find((x) => x.id === a.movimientoId);
      if (!m) throw new Error("Ese movimiento no existe o ya se concilió.");
      return { seBorra: m };
    },
    ejecutar: (a) => deleteMovimientoAction(a.movimientoId),
  }),
  herramienta({
    nombre: "guardar_caja",
    titulo: "Crear o editar una caja",
    descripcion: "Sin id crea una caja; con id la edita.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: z.object({ id: id.optional(), ...z.object(datosCaja).partial().shape }),
    ejecutar: async ({ id: refId, ...c }) => {
      const actual = refId ? (await listCajas()).find((x) => x.id === refId) : undefined;
      if (refId && !actual) throw new Error("Esa caja no existe.");
      const nombre = c.nombre ?? actual?.nombre;
      const moneda = c.moneda ?? actual?.moneda;
      const medioPago = c.medioPago ?? actual?.medioPago;
      if (!nombre || !moneda || !medioPago) throw new Error("Faltan el nombre, la moneda o el medio de pago.");
      return saveCajaAction(refId ?? null, {
        nombre,
        moneda,
        medioPago,
        descripcion: c.descripcion ?? actual?.descripcion ?? "",
        recargoPct: c.recargoPct ?? actual?.recargoPct ?? 0,
        activa: c.activa ?? actual?.activa ?? true,
      });
    },
  }),
  herramienta({
    nombre: "listar_conciliaciones",
    titulo: "Conciliaciones",
    descripcion: "Conciliaciones de caja anteriores.",
    roles: [...FINANZAS],
    esquema: z.object({ limite }),
    ejecutar: async (a) => pagina(await listConciliaciones(), a.limite),
  }),
  herramienta({
    nombre: "conciliar_cajas",
    titulo: "Conciliar las cajas",
    descripcion:
      "Cierra lo que hay desde la última conciliación. Hace falta el monto contado de TODAS las cajas activas, en su moneda. No se puede deshacer.",
    roles: [...FINANZAS],
    escribe: true,
    destructiva: true,
    esquema: z.object({
      contado: z.array(z.object({ cajaId: id, monto: z.number(), comentario: texto(300).default("") })).min(1),
      comentario: texto(500).optional(),
    }),
    previa: async (a) => ({ lineas: await lineasConciliacion(a.contado) }),
    ejecutar: async (a) =>
      crearConciliacionAction(
        (await lineasConciliacion(a.contado)).map(({ caja: _c, diferencia: _d, ...l }) => l),
        a.comentario,
      ),
  }),
  herramienta({
    nombre: "listar_compras",
    titulo: "Compras",
    descripcion: "Compras a proveedores, gastos y equipos recibidos en canje.",
    roles: [...FINANZAS],
    esquema: z.object({ desde: fecha.optional(), hasta: fecha.optional(), busqueda: texto(80).optional(), limite }),
    ejecutar: async (a) =>
      pagina(
        (await listCompras()).filter(
          (c) =>
            enRango(c.fechaISO, a.desde, a.hasta) &&
            coincide(a.busqueda, c.id, c.proveedor, c.cliente, c.imei, c.canjeModelo, ...c.items.map((i) => i.detalle)),
        ),
        a.limite,
      ),
  }),
  herramienta({
    nombre: "crear_compra",
    titulo: "Registrar una compra",
    descripcion:
      "Ingresa mercadería al stock (o registra un gasto) y, si se indica la caja, descuenta el pago. Es la única forma de sumar stock.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: esquemaCompra,
    previa: async (a) => {
      const c = await armarCompra(a);
      return {
        proveedor: a.proveedor,
        items: c.stock?.map(({ tipo, detalle, cantidad, costoUsd }) => ({ tipo, detalle, cantidad, costoUsd })) ?? a.gasto,
        totalUsd: c.totalUsd,
        saleDe: c.caja?.nombre ?? "ninguna caja",
        ...(c.dolar ? { totalArs: Math.round(c.totalUsd * c.dolar), cotizacion: c.dolar } : {}),
      };
    },
    ejecutar: async (a) => {
      const c = await armarCompra(a);
      return oError(
        await createCompraAction({
          proveedor: a.proveedor,
          items: c.stock ? [] : a.gasto!,
          totalUsd: c.totalUsd,
          medioPago: c.caja?.medioPago ?? "otro",
          cajaId: c.caja?.id,
          ...(c.dolar ? { montoArs: Math.round(c.totalUsd * c.dolar), cotizacion: c.dolar } : {}),
          ...(c.stock ? { stock: c.stock, costosAdicionalesUsd: a.costosAdicionalesUsd } : {}),
          notas: a.notas,
        }),
      ).compra;
    },
  }),
  herramienta({
    nombre: "marcar_compra_recibida",
    titulo: "Marcar una compra como recibida",
    descripcion: "Pasa una compra pendiente a recibida.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: z.object({ compraId: texto(40).min(1).describe("Id de listar_compras") }),
    ejecutar: (a) => marcarRecibidaAction(a.compraId),
  }),
  herramienta({
    nombre: "pasar_canje_al_stock",
    titulo: "Pasar un canje al stock",
    descripcion: "Ingresa al inventario el equipo recibido como parte de pago. Se elige su variante; el costo es el valor del canje.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: z.object({
      compraId: texto(40).min(1).describe("Id de la compra de canje (listar_compras)"),
      varianteId: id,
      precioUsd: z.number().min(0).optional().describe("Omitido = el de la variante"),
      bateria: z.number().int().min(0).max(100).optional().describe("Omitida = la cargada en el canje"),
      estado: estadoIngreso,
    }),
    ejecutar: async (a) => {
      const [compras, variantes] = await Promise.all([listCompras(), listVariantes({ categoria: "celular" })]);
      const c = compras.find((x) => x.id === a.compraId && x.origen === "canje");
      if (!c) throw new Error("Ese canje no existe.");
      if (c.celularId) throw new Error("Ese equipo ya está en el stock.");
      const v = variantes.find((x) => x.id === a.varianteId);
      if (!v) throw new Error("Esa variante no existe o está desactivada.");
      return oError(
        await pasarCanjeAlStockAction(a.compraId, {
          varianteId: v.id,
          modelo: v.modelo,
          almacenamiento: v.almacenamiento,
          condicion: v.condicion,
          color: v.color || c.canjeColor || "",
          imei: c.imei ?? "",
          bateria: a.bateria ?? c.canjeBateria ?? 100,
          costoUsd: c.totalUsd,
          precioUsd: a.precioUsd ?? v.precioUsd,
          precioPropio: a.precioUsd !== undefined,
          estado: a.estado,
        }),
      );
    },
  }),
  herramienta({
    nombre: "eliminar_compra",
    titulo: "Eliminar una compra",
    descripcion: "Borra una compra y, según las opciones, su egreso de caja y los productos que siguen en stock.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({
      compraId: texto(40).min(1).describe("Id de listar_compras"),
      borrarMovimientoDeCaja: z.boolean(),
      sacarProductosDelStock: z.boolean(),
    }),
    previa: async (a) => {
      const c = (await listCompras()).find((x) => x.id === a.compraId);
      if (!c) throw new Error("Esa compra no existe.");
      return { seBorra: c, opciones: a };
    },
    ejecutar: (a) =>
      deleteCompraAction(a.compraId, {
        eliminarMovimientoCaja: a.borrarMovimientoDeCaja,
        quitarDelStock: a.sacarProductosDelStock,
      }),
  }),
  herramienta({
    nombre: "listar_cuentas_corrientes",
    titulo: "Cuentas corrientes",
    descripcion: "Saldo de cada cliente que debe (o tiene a favor). Con clienteId, también sus movimientos.",
    roles: [...FINANZAS],
    esquema: z.object({ clienteId: id.optional() }),
    ejecutar: async (a) => {
      const [movs, clientes] = await Promise.all([listMovimientosCC(), listClientesOpciones()]);
      const ids = [...new Set(movs.map((m) => m.clienteId))].filter((x) => !a.clienteId || x === a.clienteId);
      const saldos = ids.map((clienteId) => ({
        clienteId,
        cliente: clientes.find((c) => c.id === clienteId)?.nombre ?? "—",
        saldoUsd: Math.round(saldoDe(movs, clienteId) * 100) / 100,
      }));
      return a.clienteId
        ? { saldos, movimientos: movs.filter((m) => m.clienteId === a.clienteId) }
        : { saldos: saldos.filter((s) => s.saldoUsd !== 0) };
    },
  }),
  herramienta({
    nombre: "registrar_movimiento_de_cuenta_corriente",
    titulo: "Cargo o pago en cuenta corriente",
    descripcion: "Cargo (suma deuda) o pago (la baja), en dólares. No mueve ninguna caja.",
    roles: [...FINANZAS],
    escribe: true,
    esquema: z.object({
      ...clienteDe,
      tipo: z.enum(["cargo", "pago"]),
      concepto: texto(200).min(1),
      montoUsd: monto,
    }),
    ejecutar: async (a) =>
      createMovimientoCCAction({
        cliente: await resolverClienteDe(a),
        tipo: a.tipo,
        concepto: a.concepto,
        montoUsd: a.montoUsd,
      }),
  }),
  herramienta({
    nombre: "eliminar_movimiento_de_cuenta_corriente",
    titulo: "Eliminar un movimiento de cuenta corriente",
    descripcion: "Borra un cargo o un pago. No se puede deshacer.",
    roles: ["admin"],
    escribe: true,
    destructiva: true,
    esquema: z.object({ movimientoId: id }),
    previa: async (a) => {
      const m = (await listMovimientosCC()).find((x) => x.id === a.movimientoId);
      if (!m) throw new Error("Ese movimiento no existe.");
      return { seBorra: m };
    },
    ejecutar: (a) => deleteMovimientoCCAction(a.movimientoId),
  }),
  herramienta({
    nombre: "guardar_vendedor",
    titulo: "Crear o editar un vendedor",
    descripcion: "Vendedores que se eligen al vender. Sin id crea uno.",
    roles: ["admin"],
    escribe: true,
    esquema: z.object({ id: id.optional(), nombre: texto(60).min(1), activo: z.boolean().default(true) }),
    ejecutar: (a) => guardarVendedorAction(a.id ?? null, a.nombre, a.activo),
  }),
  herramienta({
    nombre: "guardar_tienda",
    titulo: "Crear o editar una tienda",
    descripcion: "Tiendas que se eligen al vender. Sin id crea una.",
    roles: ["admin"],
    escribe: true,
    esquema: z.object({ id: id.optional(), nombre: texto(60).min(1), activa: z.boolean().default(true) }),
    ejecutar: (a) => guardarTiendaAction(a.id ?? null, a.nombre, a.activa),
  }),
];

async function lineasConciliacion(contado: { cajaId: string; monto: number; comentario: string }[]) {
  const [cajas, movs] = await Promise.all([listCajas(), listMovimientos({ soloSinConciliar: true })]);
  return cajas
    .filter((c) => c.activa)
    .map((c) => {
      const real = contado.find((x) => x.cajaId === c.id);
      if (!real) throw new Error(`Falta el monto contado de «${c.nombre}».`);
      const montoSistema = netoMovimientos(movs.filter((m) => m.cajaId === c.id));
      return {
        cajaId: c.id,
        caja: c.nombre,
        montoSistema,
        montoReal: real.monto,
        diferencia: real.monto - montoSistema,
        comentario: real.comentario,
      };
    });
}
