/** Datos de ejemplo para la galería de QA (`/qa/app/<seccion>`, solo dev).
 *
 * Parte del seed de la demo y le suma lo que la demo no cubre (caja, compras,
 * cuentas corrientes, recuentos, pedidos, variantes…). Los textos van en
 * MAYÚSCULA y con algunos casos largos a propósito: así llegan de la base y
 * así se ven los desbordes. Puro: sin Supabase. */
import type {
  Caja, CategoriaGasto, Celular, Cliente, Compra, Conciliacion, IngresoStock, ListaDifusion,
  MovimientoCaja, MovimientoCC, MovimientoItem, Pago, Pedido, Recuento, Tienda, Turno, Variante, Venta,
  Vendedor,
} from "@/lib/types";
import type { Miembro, Negocio } from "@/lib/db/configuracion";
import type { MovimientoStockBulk } from "@/lib/db/inventario";
import { sumarDias } from "@/lib/date-presets";
import { fmtDayMonth } from "@/lib/format";
import { crearSeedDemo, fechaISOLocal } from "@/lib/demo/seed";
import { listasDifusion } from "@/lib/mock-data";
import { conRecargoEnItems } from "@/lib/ventas";

const DOLAR = 1465;
const may = (s: string) => s.toUpperCase();
const CLIENTE_LARGO = "MARIA DE LOS ANGELES FERNANDEZ ETCHEVERRY";

const PAGOS_MIXTOS: Pago[] = [
  { medio: "dolares", caja: "usd", montoUsd: 200, sena: true },
  { medio: "pesos", caja: "ars", montoUsd: 540, montoArs: 928800, item: 0 },
  { medio: "tarjeta", caja: "ars", montoUsd: 200, recargoPct: 15, montoArs: 395600, item: 1 },
  { medio: "dolares", caja: "usd", montoUsd: 155, item: 2 },
];

export function crearDatosQa(hoy: Date) {
  const s = crearSeedDemo(hoy);
  const iso = fechaISOLocal(hoy);
  const dia = (atras: number) => {
    const fechaISO = sumarDias(iso, -atras);
    return { fechaISO, fecha: fmtDayMonth(`${fechaISO}T12:00:00`) };
  };

  const nombre = (id: string, n: string) => (id === "demo-cliente-1" ? CLIENTE_LARGO : may(n));
  const clientesOpciones = s.clientes.map((c, i) => ({
    ...c,
    nombre: nombre(c.id, c.nombre),
    tipo: i % 3 === 0 ? ("mayorista" as const) : ("minorista" as const),
  }));

  // ── Stock ──
  const variantes: Variante[] = [];
  const varianteDe = (v: Omit<Variante, "id" | "activa" | "sku">) => {
    const id = `var-${variantes.length + 1}`;
    variantes.push({
      ...v,
      id,
      activa: true,
      sku: [v.modelo, v.memoria, v.almacenamiento, v.color, v.condicion].filter(Boolean).join("-").replace(/\s+/g, "-").toUpperCase(),
    });
    return id;
  };
  const estados: Celular["estado"][] = ["disponible", "disponible", "en_revision", "deposito", "fallado", "extraviado"];
  const celulares: Celular[] = s.celulares.map((c, i) => ({
    ...c,
    modelo: may(c.modelo),
    color: may(c.color),
    condicion: i % 4 === 1 ? "NUEVO" : c.condicion,
    bateria: i % 4 === 1 ? 100 : c.bateria,
    estado: c.estado === "disponible" ? estados[i % estados.length] : c.estado,
    precioPropio: i % 3 === 0,
    precioMayoristaUsd: i % 2 ? c.precioUsd - 40 : null,
    ingresoEl: dia(i * 9).fechaISO,
    varianteId: varianteDe({
      categoria: "celular", grupo: may(c.modelo), modelo: may(c.modelo), almacenamiento: c.almacenamiento,
      condicion: i % 4 === 1 ? "NUEVO" : c.condicion, color: may(c.color), memoria: "", pantalla: "",
      precioUsd: c.precioUsd, stockMinimo: i % 3,
    }),
  }));
  const notebooks = s.notebooks.map((n, i) => ({
    ...n,
    modelo: may(n.modelo),
    color: may(n.color),
    ingresoEl: dia(i * 20).fechaISO,
    varianteId: varianteDe({
      categoria: "notebook", grupo: may(n.modelo), modelo: may(n.modelo), almacenamiento: n.almacenamiento,
      condicion: n.condicion, color: "", memoria: n.memoria, pantalla: n.pantalla, precioUsd: n.precioUsd, stockMinimo: 1,
    }),
  }));
  const otros = s.otros.map((o) => ({ ...o, nombre: may(o.nombre) }));
  const repuestos = s.repuestos.map((r) => ({ ...r, nombre: may(r.nombre), proveedor: may(r.proveedor) }));

  // ── Ventas ──
  const tiendas: Tienda[] = [{ id: "tienda-2", nombre: "TEKLY MAYORISTA" }];
  const ventas: Venta[] = s.ventas.map((v, i) => ({
    ...v,
    cliente: nombre(v.clienteId, v.cliente),
    contabilizada: i % 3 === 0,
    ...(i % 4 === 0 ? { tiendaId: "tienda-2", tienda: "TEKLY MAYORISTA" } : {}),
    ...(i === 1 ? { diferenciaUsd: -5, observaciones: "Retira el hermano con DNI. Pidió factura a nombre de la empresa." } : {}),
    ...(i === 4 ? { ajusteUsd: 30 } : {}),
    items: v.items.map((it, j) => ({
      ...it,
      itemId: `${v.id}-${j}`,
      detalle: may(it.detalle),
      serial: celulares.find((c) => c.id === it.celularId)?.imei,
    })),
  }));

  // ── Reparaciones / agenda ──
  const tickets = s.tickets.map((t, i) => ({
    ...t,
    // El primero trae todos los datos; el segundo suma la clave (7 tarjetas).
    ...(i < 2 ? { reparacionSolicitada: "CAMBIO DE MÓDULO", descripcionEquipo: "NO DABA IMAGEN" } : {}),
    ...(i === 1 ? { claveCodigo: "1234" } : {}),
    cliente: i === 1 ? CLIENTE_LARGO : may(t.cliente),
    equipo: may(t.equipo),
    marca: "APPLE",
    contabilizado: i === 5,
    ...(i % 2 ? { tiendaId: "tienda-2", tienda: "TEKLY MAYORISTA" } : {}),
    ...(t.estado === "entregado" && i !== 5 ? { entregadoISO: t.fechaISO.slice(0, 10) } : {}),
    ...(i === 5
      ? { entregado: `${dia(2).fechaISO}T18:00:00-03:00`, entregadoISO: dia(2).fechaISO, pagos: [{ medio: "pesos" as const, montoUsd: t.presupuestoUsd, caja: "ars" as const, cajaId: "demo-caja-1", montoArs: t.presupuestoUsd * DOLAR, cotizacion: DOLAR }] }
      : {}),
    servicios: [
      ...t.servicios,
      ...(i === 1 ? [{ origen: "repuesto" as const, repuestoId: "demo-repuesto-3", nombre: "BATERIA IPHONE 13", precioUsd: 80, cantidad: 1, costoUsd: 45 }] : []),
    ],
    presupuestoUsd: t.presupuestoUsd + (i === 1 ? 80 : 0),
  }));
  const turnos: Turno[] = s.turnos.map((t, i) => ({
    ...t,
    cliente: i === 0 ? CLIENTE_LARGO : may(t.cliente),
    atiende: "Ana Pérez",
    atiendeId: "demo-vendedor-1",
  }));
  turnos.push(
    { ...turnos[0], id: "turno-solapado", cliente: "JUAN PEREZ", tipo: "compra", hora: "09:00", duracionMin: 60 },
    { ...turnos[1], id: "turno-vencido", ...dia(2), fecha: dia(2).fechaISO, dayOffset: -2, hora: "10:30", estado: "confirmado" },
  );
  const pedidos: Pedido[] = [
    { id: "ped-1", cliente: "CAMILA SOSA", clienteId: "demo-cliente-5", descripcion: "1x IPHONE 16 PRO 256GB", items: [{ detalle: "IPHONE 16 PRO 256GB", cantidad: 1, precioUsd: 1350 }], senaUsd: 200, fechaEntrega: iso, estado: "pedido" },
    { id: "ped-2", cliente: CLIENTE_LARGO, clienteId: "demo-cliente-1", descripcion: "2x FUNDA MAGSAFE", items: [{ detalle: "FUNDA MAGSAFE", cantidad: 2, precioUsd: 30 }], senaUsd: 0, fechaEntrega: dia(3).fechaISO, estado: "llego" },
  ];

  // ── Caja ──
  const cajas: Caja[] = [
    ...s.cajas,
    { id: "caja-tarjeta", nombre: "Posnet", moneda: "ars", activa: true, descripcion: "Tarjetas", creadaEl: "ene 2026", medioPago: "tarjeta", recargoPct: 15 },
  ];
  const gastos: [string, CategoriaGasto, number][] = [
    ["ALQUILER DEL LOCAL", "alquiler", 900000],
    ["SUELDOS", "sueldos", 1850000],
    ["INSUMOS DE TALLER", "insumos_repuestos", 240000],
  ];
  const movimientos: MovimientoCaja[] = [
    ...ventas.flatMap((v, i) =>
      v.pagos.map((p, j): MovimientoCaja => ({
        id: `mov-${i}-${j}`, fecha: v.fecha, fechaISO: v.fechaISO, hora: "15:30",
        concepto: `Venta ${v.id} · ${v.cliente}`, medioPago: p.medio as MovimientoCaja["medioPago"], tipo: "ingreso", categoria: null,
        cajaId: p.cajaId!, monto: p.montoArs ?? p.montoUsd, cotizacion: p.montoArs ? DOLAR : null, ticketId: null,
        usuario: v.vendedor, conciliacionId: i > 8 ? "conc-1" : null, ...(i === 2 ? { etiqueta: "sena" as const } : {}),
      })),
    ),
    ...gastos.map(([concepto, categoria, monto], i): MovimientoCaja => ({
      id: `gasto-${i}`, ...dia(i * 3), hora: "11:00", concepto, medioPago: "transferencia", tipo: "egreso", categoria,
      cajaId: "demo-caja-2", monto, cotizacion: DOLAR, ticketId: null, usuario: "Ana Pérez", conciliacionId: null,
    })),
  ].sort((a, b) => b.fechaISO.localeCompare(a.fechaISO));
  const conciliaciones: Conciliacion[] = [
    { id: "conc-1", fecha: dia(9).fecha, hora: "20:10", responsable: "Ana Pérez", comentario: "Cierre de la semana", lineas: cajas.map((c, i) => ({ cajaId: c.id, montoSistema: 100000 * (i + 1), montoReal: 100000 * (i + 1) - (i === 1 ? 4500 : 0), comentario: i === 1 ? "Faltó un vuelto" : "" })) },
  ];
  const movimientosCC: MovimientoCC[] = [
    { id: "cc-1", clienteId: "demo-cliente-1", ...dia(20), hora: "11:20", concepto: "IPHONE 12 128GB a cuenta", tipo: "cargo", montoUsd: 560, ticketId: null, usuario: "Ana Pérez" },
    { id: "cc-2", clienteId: "demo-cliente-1", ...dia(12), hora: "17:10", concepto: "Pago parcial", tipo: "pago", montoUsd: 200, ticketId: null, usuario: "Ana Pérez" },
    { id: "cc-3", clienteId: "demo-cliente-3", ...dia(8), hora: "10:05", concepto: "Reparación de placa a cuenta", tipo: "cargo", montoUsd: 160, ticketId: 2002, usuario: "Diego Luna" },
    { id: "cc-4", clienteId: "demo-cliente-7", ...dia(4), hora: "09:30", concepto: "Pago adelantado", tipo: "pago", montoUsd: 90, ticketId: null, usuario: "Diego Luna" },
  ];

  // ── Compras ──
  // El pago con el equipo entregado (canje C-1010).
  ventas[3] = {
    ...ventas[3],
    pagos: [...ventas[3].pagos, { medio: "canje", montoUsd: 250, caja: "usd", compraId: "C-1010" }],
  };
  // Pesos y dólares juntos: seña en U$, el resto en pesos, una tarjeta con
  // recargo y otro producto en U$.
  ventas[0] = {
    ...ventas[0],
    items: conRecargoEnItems(
      [
        { detalle: "WATCH ULTRA 3 49MM", cantidad: 1, precioUsd: 740, costoUsd: 592, categoria: "otro", serial: "PRUEBA0901" },
        { detalle: "AIRPODS 4 ANC", cantidad: 1, precioUsd: 200, costoUsd: 160, categoria: "otro", serial: "PRUEBA0501" },
        { detalle: "PENCIL PRO", cantidad: 1, precioUsd: 155, costoUsd: 124, categoria: "otro", serial: "PRUEBA0401" },
      ],
      PAGOS_MIXTOS,
    ),
    pagos: PAGOS_MIXTOS,
    totalUsd: 1095, ajusteUsd: 0, diferenciaUsd: 0, vuelto: undefined, cotizacion: 1720,
  };
  const compras: Compra[] = [
    { id: "C-1012", ...dia(1), origen: "proveedor", proveedor: "IMPORT CELL MAYORISTA", items: celulares.slice(6, 9).map((c) => ({ detalle: `${c.modelo} ${c.almacenamiento} ${c.color}`, cantidad: 1, costoUsd: c.costoUsd })), totalUsd: 2220, medioPago: "dolares", cajaId: "demo-caja-3", estado: "recibida", subeStock: true, costosAdicionalesUsd: 45 },
    { id: "C-1011", ...dia(5), origen: "proveedor", proveedor: "FERRETERIA CENTRO", items: [{ detalle: "HERRAMIENTAS DE TALLER", cantidad: 1, costoUsd: 120 }], totalUsd: 120, medioPago: "pesos", cajaId: "demo-caja-1", estado: "pendiente", montoArs: 120 * DOLAR, cotizacion: DOLAR },
    { id: "C-1010", ...dia(9), origen: "canje", proveedor: "MARTÍN GÓMEZ", cliente: "MARTÍN GÓMEZ", clienteId: "demo-cliente-2", ventaId: ventas[3].id, items: [{ detalle: "IPHONE 11 128GB", cantidad: 1, costoUsd: 250 }], totalUsd: 250, medioPago: "canje", estado: "recibida", marca: "APPLE", imei: "351200000000999", canjeModelo: "IPHONE 11", canjeAlmacenamiento: "128GB", canjeColor: "NEGRO", canjeCondicion: "A", canjeBateria: 84, canjeTesteado: true, aclaraciones: "Marca leve en el marco." },
  ];
  const ingresos: IngresoStock[] = celulares.slice(6, 9).map((c, i) => ({
    id: `ing-${i}`, compraId: "C-1012", ...dia(1), tipo: "celular", detalle: `${c.modelo} ${c.almacenamiento} ${c.color}`,
    cantidad: 1, costoUsd: c.costoUsd + 15, serie: c.imei, proveedor: "IMPORT CELL MAYORISTA", usuario: "Ana Pérez", celularId: c.id,
  }));

  // ── Clientes, historial y equipo ──
  const clientes: Cliente[] = clientesOpciones.map((c, i) => ({
    ...c, instagram: i % 2 ? `cliente${i}` : undefined, desde: "ene 2026", fechaNacimiento: `${1965 + i * 3}-05-12`,
    compras: ventas.filter((v) => v.clienteId === c.id).length,
    reparaciones: tickets.filter((t) => t.clienteId === c.id).length,
    gastadoUsd: ventas.filter((v) => v.clienteId === c.id).reduce((a, v) => a + v.totalUsd, 0),
  }));
  const movimientosStock: MovimientoStockBulk[] = celulares.map((c, i) => ({
    itemTipo: "celular", itemId: c.id, tipo: c.estado === "vendido" ? "egreso" : "ingreso", fechaISO: dia(i * 4).fechaISO, detalle: "Movimiento de ejemplo",
  }));
  const movimientosItem: MovimientoItem[] = celulares.map((c, i) => ({
    ...dia(i * 2), hora: "12:00", detalle: i % 2 ? "Ingreso a inventario por compra C-1012" : "Precio de venta U$ 720 → U$ 690",
    usuario: "Ana Pérez", tipo: i % 2 ? "ingreso" : "edicion", itemTipo: "celular", itemNombre: `${c.modelo} ${c.almacenamiento} ${c.color}`,
  }));
  const recuentos: Recuento[] = [
    { id: "rec-1", tipo: "celulares", ...dia(1), hora: "18:00", responsable: "Diego Luna", estado: "pendiente", lineas: celulares.slice(6, 11).map((c, i) => ({ itemId: c.id, detalle: `${c.modelo} ${c.almacenamiento} · ${c.imei}`, eraExtraviado: false, encontrado: i !== 2, resolucion: "pendiente" })) },
    { id: "rec-2", tipo: "repuestos", ...dia(15), hora: "18:30", responsable: "Ana Pérez", estado: "revisado", revisadoPor: "Ana Pérez", revisadoEn: dia(14).fecha, lineas: repuestos.slice(0, 4).map((r, i) => ({ itemId: r.id, detalle: r.nombre, cantidadSistema: r.stock, cantidadContada: r.stock - (i === 0 ? 1 : 0), resolucion: "ajustado" })) },
  ];
  const miembros: Miembro[] = [
    { id: "demo-user", nombre: "Visitante demo", email: "demo@tekly.tech", instagram: "tekly.demo", roles: ["admin"], rol: "admin", activo: true, pendiente: false },
    { id: "demo-vendedor-1", nombre: "Ana Pérez", email: "ana.perez.administracion@ejemplo.com", instagram: null, roles: ["vendedor", "tecnico"], rol: "tecnico", activo: true, pendiente: false },
    { id: "demo-vendedor-2", nombre: "Diego Luna", email: "diego@ejemplo.com", instagram: null, roles: ["vendedor"], rol: "vendedor", activo: true, pendiente: true },
    { id: "demo-tecnico-1", nombre: "Ramiro Díaz", email: "ramiro@ejemplo.com", instagram: null, roles: ["tecnico"], rol: "tecnico", activo: false, pendiente: false },
  ];
  const vendedores: Vendedor[] = [
    ...miembros.map((m) => ({ id: m.id, nombre: m.nombre.toUpperCase(), profileId: m.id, activo: m.activo })),
    { id: "vendedor-externo", nombre: "LAURA (EXTERNA)", profileId: null, activo: true },
  ];
  const usuarios = miembros.filter((m) => m.activo).map(({ id, nombre }) => ({ id, nombre }));
  const negocio: Negocio = s.negocio;
  const listas: ListaDifusion[] = listasDifusion;

  return {
    ...s, clientesOpciones, clientes, variantes, celulares, notebooks, otros, repuestos, tiendas, ventas, tickets, turnos, pedidos,
    cajas, movimientos, conciliaciones, movimientosCC, compras, ingresos, movimientosStock, movimientosItem, recuentos, miembros, usuarios, vendedores, negocio, listas,
  };
}

export type DatosQa = ReturnType<typeof crearDatosQa>;
