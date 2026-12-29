import { describe, expect, it } from "vitest";
import { MEDIOS_CAJA, MEDIOS_VENTA } from "@/lib/status";
import {
  bateriaUsado,
  condicionUsado,
  detalleItemVenta,
  cobradoNeto,
  errorVuelto,
  montosPorMedio,
  resolverVendedor,
  calcularMargenPct,
  calcularRestante,
  saldarUltimoPago,
  montoConRecargo,
  montoPagoLabel,
  montoCobradoLabel,
  montoDoblePago,
  montosRecibo,
  montoDobleVuelto,
  montoDobleLabel,
  montoVueltoLabel,
  cotizacionDePago,
  ventaTienePesos,
  margenVenta,
  costoUnitarioItem,
  margenPonderado,
  resumenPorModalidad,
  motivoNoConfirmable,
  preciosConDiferencia,
  descuentoSinDiferencia,
  resumenDeVentas,
  graficosDeVentas,
  pagoGeneraMovimientoCaja,
  celularCanjeBorrable,
  pagosPorItem,
  recargoDePagos,
  conRecargoEnItems,
} from "@/lib/ventas";
import type { Pago, VentaItem } from "@/lib/types";

describe("calcularMargenPct", () => {
  it("0 si no hay precio (evita división por 0)", () => {
    expect(calcularMargenPct(0, 0)).toBe(0);
  });
  it("calcula el % de margen sobre precio", () => {
    expect(calcularMargenPct(100, 60)).toBe(40);
  });
});

describe("calcularRestante", () => {
  it("positivo cuando falta cobrar", () => {
    expect(calcularRestante(100, [{ montoUsd: 60 }])).toBe(40);
  });
  it("negativo cuando se pasaron de monto", () => {
    expect(calcularRestante(100, [{ montoUsd: 120 }])).toBe(-20);
  });
  it("0 cuando está saldado", () => {
    expect(calcularRestante(100, [{ montoUsd: 40 }, { montoUsd: 60 }])).toBe(0);
  });
});

describe("saldarUltimoPago", () => {
  it("ajusta el último pago para cerrar el restante", () => {
    const pagos = [{ montoUsd: 40 }, { montoUsd: 30 }];
    const result = saldarUltimoPago(pagos, 30); // faltaban 30
    expect(result).toEqual([{ montoUsd: 40 }, { montoUsd: 60 }]);
  });
  it("nunca deja el monto negativo", () => {
    const pagos = [{ montoUsd: 10 }];
    const result = saldarUltimoPago(pagos, -50); // sobraban 50
    expect(result[0].montoUsd).toBe(0);
  });
  it("con lista vacía no rompe", () => {
    expect(saldarUltimoPago([], 10)).toEqual([]);
  });
});

describe("montoConRecargo", () => {
  it("sin recargo devuelve el mismo monto", () => {
    expect(montoConRecargo(100, undefined)).toBe(100);
    expect(montoConRecargo(100, 0)).toBe(100);
  });
  it("aplica el % de recargo sobre el monto", () => {
    expect(montoConRecargo(100, 10)).toBe(110);
  });
  it("redondea a centavos", () => {
    expect(montoConRecargo(33.33, 15)).toBe(38.33);
  });
});

describe("montoPagoLabel", () => {
  it("pago a una caja ARS con snapshot: U$ (recargo incluido) y los pesos guardados", () => {
    expect(
      montoPagoLabel({ medio: "pesos", montoUsd: 100, recargoPct: 10, caja: "ars", montoArs: 161150, cotizacion: 1465 }),
    ).toBe("U$ 110 ($\u00a0161.150)");
  });
  it("pago ARS sin snapshot (venta vieja): cae a USD, nunca recalcula", () => {
    expect(montoPagoLabel({ medio: "pesos", montoUsd: 100, caja: "ars" })).toBe("U$ 100");
  });
  it("pago USD: siempre USD", () => {
    expect(montoPagoLabel({ medio: "dolares", montoUsd: 250, caja: "usd" })).toBe("U$ 250");
  });
});

describe("montoDoble", () => {
  it("pago en pesos: U$ arriba y los pesos reales", () => {
    expect(montoDoblePago({ montoUsd: 50, montoArs: 73250 })).toEqual({ usd: 50, ars: 73250 });
  });
  it("pago en dólares con recargo: solo U$, con el recargo", () => {
    expect(montoDoblePago({ montoUsd: 100, recargoPct: 10 })).toEqual({ usd: 110 });
  });
  it("vuelto en pesos", () => {
    expect(montoDobleVuelto({ montoUsd: 20, montoArs: 29300 })).toEqual({ usd: 20, ars: 29300 });
    expect(montoVueltoLabel({ medio: "pesos", cajaId: "c", caja: "ars", montoUsd: 20, montoArs: 29300 })).toBe(
      "U$ 20 ($\u00a029.300)",
    );
  });
  it("texto de una línea", () => {
    expect(montoDobleLabel({ usd: 50 })).toBe("U$ 50");
  });
});

describe("cotizacionDePago", () => {
  it("usa la de la venta (se guarda una sola vez)", () => {
    expect(cotizacionDePago({}, 1465)).toBe(1465);
    expect(cotizacionDePago({ cotizacion: 1400 }, 1465)).toBe(1465);
  });
  it("venta vieja sin cotización propia: la del pago", () => {
    expect(cotizacionDePago({ cotizacion: 1400 }, undefined)).toBe(1400);
  });
  it("seña de un turno: conserva la suya (se cobró otro día)", () => {
    expect(cotizacionDePago({ cotizacion: 1400, senaTurnoId: "t1" }, 1465)).toBe(1400);
  });
});

describe("ventaTienePesos", () => {
  it("detecta pagos o vuelto en pesos", () => {
    expect(ventaTienePesos({ pagos: [{ medio: "dolares", montoUsd: 1, caja: "usd" }] })).toBe(false);
    expect(ventaTienePesos({ pagos: [{ medio: "pesos", montoUsd: 1, caja: "ars", montoArs: 1465 }] })).toBe(true);
    expect(
      ventaTienePesos({
        pagos: [{ medio: "dolares", montoUsd: 30, caja: "usd" }],
        vuelto: { medio: "pesos", cajaId: "c", caja: "ars", montoUsd: 5, montoArs: 7325 },
      }),
    ).toBe(true);
  });
});

describe("margenVenta", () => {
  it("calcula costo/ganancia/margen solo sobre los ítems con costo cargado", () => {
    const out = margenVenta([
      { detalle: "A", cantidad: 1, precioUsd: 100, costoUsd: 60 },
      { detalle: "B", cantidad: 2, precioUsd: 50 }, // sin costo: no entra
    ]);
    expect(out.costoUsd).toBe(60);
    expect(out.gananciaUsd).toBe(40);
    expect(out.margenPct).toBe(40);
  });
  it("venta sin ningún costo cargado: null (sin dato), no 100%", () => {
    const out = margenVenta([{ detalle: "A", cantidad: 1, precioUsd: 100 }]);
    expect(out.margenPct).toBeNull();
  });
  it("mezcla: solo los que tienen costo entran al cálculo", () => {
    const out = margenVenta([
      { detalle: "A", cantidad: 1, precioUsd: 200, costoUsd: 100 },
      { detalle: "B", cantidad: 1, precioUsd: 100, costoUsd: 50 },
      { detalle: "C", cantidad: 1, precioUsd: 300 },
    ]);
    expect(out.costoUsd).toBe(150);
    expect(out.gananciaUsd).toBe(150);
    expect(out.margenPct).toBe(50);
  });
  it("pesa por monto (cantidad), no por fila", () => {
    const out = margenVenta([{ detalle: "A", cantidad: 3, precioUsd: 100, costoUsd: 50 }]);
    expect(out.costoUsd).toBe(150);
    expect(out.margenPct).toBe(50);
  });
});

describe("margenPonderado", () => {
  function venta(items: { precioUsd: number; costoUsd?: number }[]) {
    return {
      id: "V-1", fecha: "", fechaISO: "2026-10-01", clienteId: "", cliente: "",
      vendedorId: "", vendedor: "",
      items: items.map((i) => ({ detalle: "x", cantidad: 1, ...i })),
      totalUsd: items.reduce((a, i) => a + i.precioUsd, 0), pagos: [],
      margenPct: 0, tipo: "venta" as const, modalidad: "minorista" as const,
    };
  }
  it("pondera por facturación: la venta grande pesa más que la chica", () => {
    // 2000 con 10% + 20 con 50% -> ponderado (200 + 10) / 2020 = 10.4%, no 30%
    const out = margenPonderado([
      venta([{ precioUsd: 2000, costoUsd: 1800 }]),
      venta([{ precioUsd: 20, costoUsd: 10 }]),
    ]);
    expect(out).not.toBeNull();
    expect(out!).toBeCloseTo(10.4, 1);
  });
  it("ignora ítems sin costo (no inflan el margen)", () => {
    const out = margenPonderado([
      venta([{ precioUsd: 100, costoUsd: 50 }, { precioUsd: 900 }]),
    ]);
    expect(out).toBe(50);
  });
  it("sin ningún costo cargado: null", () => {
    expect(margenPonderado([venta([{ precioUsd: 100 }])])).toBeNull();
    expect(margenPonderado([])).toBeNull();
  });
});

describe("resumenDeVentas", () => {
  const venta = (
    totalUsd: number,
    items: { cantidad: number; precioUsd: number; costoUsd?: number }[],
  ) => ({ totalUsd, items });

  it("calcula operaciones, facturado, ticket promedio e ítems vendidos", () => {
    const r = resumenDeVentas([
      venta(1000, [{ cantidad: 1, precioUsd: 1000, costoUsd: 600 }]),
      venta(500, [{ cantidad: 2, precioUsd: 250, costoUsd: 100 }]),
    ]);
    expect(r.operaciones).toBe(2);
    expect(r.facturado).toBe(1500);
    expect(r.ticketPromedio).toBe(750);
    expect(r.itemsVendidos).toBe(3);
    // (400 + 300) / 1500 = 46.67%
    expect(r.margenPct).toBeCloseTo(46.67, 1);
    expect(r.gananciaUsd).toBe(700);
  });

  it("sin ventas no divide por cero", () => {
    const r = resumenDeVentas([]);
    expect(r).toEqual({
      operaciones: 0,
      facturado: 0,
      ticketPromedio: 0,
      itemsVendidos: 0,
      margenPct: null,
      gananciaUsd: null,
    });
  });

  it("sin costos cargados el margen es null (sin dato)", () => {
    expect(resumenDeVentas([venta(100, [{ cantidad: 1, precioUsd: 100 }])]).margenPct).toBeNull();
  });
});

describe("motivoNoConfirmable", () => {
  const base = {
    clienteNombre: "Caro",
    items: [{ detalle: "iPhone 13", precioUsd: 500 }],
    pagos: [{ montoUsd: 500, medio: "pesos" as const }],
    totalPrecio: 500,
  };

  it("null cuando está todo listo", () => {
    expect(motivoNoConfirmable(base)).toBeNull();
  });

  it("sigue el orden de prioridad de los motivos", () => {
    expect(motivoNoConfirmable({ ...base, clienteNombre: "" })).toBe("Elegí un cliente");
    expect(motivoNoConfirmable({ ...base, items: [] })).toBe("Agregá al menos un ítem");
    expect(
      motivoNoConfirmable({ ...base, items: [{ detalle: "x", precioUsd: 0 }] }),
    ).toBe("Hay un ítem sin precio");
  });

  it("dice cuánto falta o sobra", () => {
    expect(motivoNoConfirmable({ ...base, pagos: [{ montoUsd: 380, medio: "pesos" }] })).toBe(
      "Faltan U$ 120 por cobrar",
    );
    expect(motivoNoConfirmable({ ...base, pagos: [{ montoUsd: 530, medio: "pesos" }] })).toBe(
      "Sobran U$ 30",
    );
  });

  it("con permitirSobrante, lo que sobra no bloquea pero lo que falta sí", () => {
    expect(
      motivoNoConfirmable({ ...base, permitirSobrante: true, pagos: [{ montoUsd: 380, medio: "pesos" }] }),
    ).toBe("Faltan U$ 120 por cobrar");
    expect(
      motivoNoConfirmable({ ...base, permitirSobrante: true, pagos: [{ montoUsd: 499.65, medio: "pesos" }] }),
    ).toBe("Faltan U$ 0,35 por cobrar");
    expect(
      motivoNoConfirmable({ ...base, permitirSobrante: true, pagos: [{ montoUsd: 530, medio: "pesos" }] }),
    ).toBeNull();
    // Un pago en 0 sigue sin ser válido, y hace falta al menos un pago.
    expect(
      motivoNoConfirmable({ ...base, permitirSobrante: true, pagos: [{ montoUsd: 0, medio: "pesos" }] }),
    ).toBe("Completá el monto de cada pago");
    expect(motivoNoConfirmable({ ...base, permitirSobrante: true, pagos: [] })).toBe(
      "Cargá al menos un pago",
    );
  });

  it("exige cargar el equipo del canje", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        pagos: [{ montoUsd: 500, medio: "canje" }],
      }),
    ).toBe("Falta cargar el equipo del canje");
  });

  it("una venta de regalo no se cobra y no lleva pagos", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        regalo: true,
        items: [{ detalle: "Funda", precioUsd: 0 }],
        pagos: [],
        totalPrecio: 0,
      }),
    ).toBeNull();
    expect(
      motivoNoConfirmable({
        ...base,
        regalo: true,
        items: [{ detalle: "Funda", precioUsd: 0 }],
      }),
    ).toBe("Un regalo no lleva pagos");
  });

  it("valida el descuento contra el subtotal", () => {
    expect(
      motivoNoConfirmable({ ...base, subtotalUsd: 500, ajusteUsd: 10 }),
    ).toBeNull();
    expect(
      motivoNoConfirmable({ ...base, subtotalUsd: 500, ajusteUsd: 500 }),
    ).toBe("El descuento no puede cubrir todo el subtotal");
    expect(
      motivoNoConfirmable({ ...base, subtotalUsd: 500, ajusteUsd: -10 }),
    ).toBe("El descuento no puede ser negativo");
  });

  it("los regalos van en 0; una venta toda de regalo no lleva pagos", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        items: [...base.items, { detalle: "Funda", precioUsd: 0, regalo: true }],
      }),
    ).toBeNull();
    expect(
      motivoNoConfirmable({
        ...base,
        items: [{ detalle: "Funda", precioUsd: 0, regalo: true }],
        pagos: [],
        totalPrecio: 0,
      }),
    ).toBeNull(); // toda de regalo: no se cobra, sin pagos
    expect(
      motivoNoConfirmable({
        ...base,
        items: [{ detalle: "Funda", precioUsd: 0, regalo: true }],
        pagos: [{ montoUsd: 10, medio: "pesos" }],
      }),
    ).toBe("Un regalo no lleva pagos");
  });

  it("no deja ningún pago con monto 0 aunque la suma cierre", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        pagos: [
          { montoUsd: 500, medio: "pesos" },
          { montoUsd: 0, medio: "dolares" },
        ],
      }),
    ).toBe("Completá el monto de cada pago");
  });
});

describe("graficosDeVentas", () => {
  it("agrupa la facturación por día en hora argentina", () => {
    const { porDia } = graficosDeVentas([
      { fechaISO: "2026-09-07T12:00:00-03:00", totalUsd: 100, rubros: [] },
      { fechaISO: "2026-09-07T18:00:00-03:00", totalUsd: 50, rubros: [] },
      // 02:00 UTC del 8 = 23:00 ART del 7
      { fechaISO: "2026-09-08T02:00:00Z", totalUsd: 25, rubros: [] },
    ]);
    expect(porDia).toEqual([{ label: "07/09", value: 175 }]);
  });

  it("ordena los días cronológicamente y arma dd/mm", () => {
    const { porDia } = graficosDeVentas([
      { fechaISO: "2026-09-10T12:00:00-03:00", totalUsd: 10, rubros: [] },
      { fechaISO: "2026-09-08T12:00:00-03:00", totalUsd: 20, rubros: [] },
    ]);
    expect(porDia.map((d) => d.label)).toEqual(["08/09", "10/09"]);
  });

  it("suma el mix por rubro en orden fijo y omite los vacíos", () => {
    const { porRubro } = graficosDeVentas([
      {
        fechaISO: "2026-09-07T12:00:00-03:00",
        totalUsd: 100,
        rubros: [
          { rubro: "servicio", monto: 30 },
          { rubro: "celular", monto: 70 },
        ],
      },
      {
        fechaISO: "2026-09-07T13:00:00-03:00",
        totalUsd: 40,
        rubros: [{ rubro: "celular", monto: 40 }],
      },
    ]);
    expect(porRubro).toEqual([
      { label: "Celulares", value: 110 },
      { label: "Reparaciones", value: 30 },
    ]);
  });

  it("sin ventas devuelve listas vacías", () => {
    expect(graficosDeVentas([])).toEqual({ porDia: [], porRubro: [] });
  });
});


describe("plan 020 — canje sin caja", () => {
  it("un pago en canje o a cuenta corriente no genera movimiento de caja", () => {
    expect(pagoGeneraMovimientoCaja({ medio: "canje" })).toBe(false);
    expect(pagoGeneraMovimientoCaja({ medio: "cuenta_corriente" })).toBe(false);
    expect(pagoGeneraMovimientoCaja({ medio: "pesos" })).toBe(true);
    expect(pagoGeneraMovimientoCaja({ medio: "dolares" })).toBe(true);
  });

  it("el celular del canje solo se borra si sigue en revisión o disponible", () => {
    expect(celularCanjeBorrable("en_revision")).toBe(true);
    expect(celularCanjeBorrable("disponible")).toBe(true);
    expect(celularCanjeBorrable("reservado")).toBe(false);
    expect(celularCanjeBorrable("vendido")).toBe(false);
    expect(celularCanjeBorrable("extraviado")).toBe(false);
  });

  it("el canje ya no es un medio de caja", () => {
    expect(MEDIOS_CAJA).not.toContain("canje");
    expect(MEDIOS_VENTA).toContain("canje");
  });
});

describe("resumenPorModalidad", () => {
  const v = (modalidad: "minorista" | "mayorista", precioUsd: number, costoUsd?: number) => ({
    modalidad,
    totalUsd: precioUsd,
    items: [{ cantidad: 1, precioUsd, costoUsd }],
  });

  it("devuelve siempre las dos modalidades, minorista primero", () => {
    const out = resumenPorModalidad([]);
    expect(out.map((r) => r.modalidad)).toEqual(["minorista", "mayorista"]);
    expect(out.every((r) => r.facturacion === 0 && r.pct === 0 && r.margenPct === null)).toBe(true);
  });

  it("separa facturación, operaciones, ticket y % por modalidad", () => {
    const [min, may] = resumenPorModalidad([
      v("minorista", 100, 60),
      v("minorista", 300, 200),
      v("mayorista", 1600, 1400),
    ]);
    expect(min).toMatchObject({ facturacion: 400, operaciones: 2, ticketPromedio: 200, pct: 20 });
    expect(may).toMatchObject({ facturacion: 1600, operaciones: 1, ticketPromedio: 1600, pct: 80 });
    expect(min.margenPct).toBeCloseTo(35, 5); // (40 + 100) / 400
    expect(may.margenPct).toBeCloseTo(12.5, 5);
  });

  it("margen null si la modalidad no tiene costos cargados", () => {
    const [, may] = resumenPorModalidad([v("minorista", 100, 50), v("mayorista", 500)]);
    expect(may.margenPct).toBeNull();
  });
});

describe("resolverVendedor", () => {
  const lista = [
    { id: "v1", nombre: "Ana", profileId: "u1", activo: true },
    { id: "v2", nombre: "Beto", profileId: null, activo: false },
  ];

  it("toma el vendedor de la lista", () => {
    expect(resolverVendedor("v1", lista)).toEqual({ ok: true, vendedor: lista[0] });
  });

  it("rechaza uno desactivado, ajeno o vacío", () => {
    for (const id of ["v2", "x", ""]) expect(resolverVendedor(id, lista).ok).toBe(false);
  });
});

describe("motivoNoConfirmable · vendedor", () => {
  it("pide el vendedor si no hay ninguno elegido", () => {
    expect(
      motivoNoConfirmable({
        clienteNombre: "Ana",
        vendedorNombre: "  ",
        items: [{ detalle: "x", precioUsd: 10 }],
        pagos: [{ montoUsd: 10, medio: "pesos" }],
        totalPrecio: 10,
      }),
    ).toBe("Elegí un vendedor");
  });
});

describe("costoUnitarioItem", () => {
  const costos: Record<string, number> = { pantalla: 40, bateria: 15 };
  const costoDe = (id: string) => costos[id];

  it("sin costo ni repuestos es sin dato", () => {
    expect(costoUnitarioItem({ cantidad: 1 }, costoDe)).toBeUndefined();
  });
  it("sin repuestos devuelve el costo propio", () => {
    expect(costoUnitarioItem({ cantidad: 1, costoUsd: 300 }, costoDe)).toBe(300);
  });
  it("suma los repuestos usados al costo propio", () => {
    expect(
      costoUnitarioItem(
        { cantidad: 1, costoUsd: 5, repuestos: [{ repuestoId: "pantalla", nombre: "P", cantidad: 1 }, { repuestoId: "bateria", nombre: "B", cantidad: 2 }] },
        costoDe,
      ),
    ).toBe(75);
  });
  it("un servicio sin costo propio toma solo los repuestos", () => {
    expect(
      costoUnitarioItem({ cantidad: 1, repuestos: [{ repuestoId: "pantalla", nombre: "P", cantidad: 1 }] }, costoDe),
    ).toBe(40);
  });
  it("reparte los repuestos por la cantidad del ítem", () => {
    expect(
      costoUnitarioItem({ cantidad: 2, repuestos: [{ repuestoId: "pantalla", nombre: "P", cantidad: 1 }] }, costoDe),
    ).toBe(20);
  });
  it("ignora repuestos de costo desconocido", () => {
    expect(
      costoUnitarioItem({ cantidad: 1, repuestos: [{ repuestoId: "x", nombre: "X", cantidad: 1 }] }, costoDe),
    ).toBeUndefined();
  });
});

describe("preciosConDiferencia (diferencia de cobro aceptada)", () => {
  const items = [
    { cantidad: 1, precioUsd: 600, costoUsd: 400 },
    { cantidad: 1, precioUsd: 400, costoUsd: 300 },
  ];

  it("sin faltante: igual que preciosDeVenta, diferencia 0", () => {
    const r = preciosConDiferencia(items, 0, 1000);
    expect(r.totalUsd).toBe(1000);
    expect(r.ajusteUsd).toBe(0);
    expect(r.diferenciaUsd).toBe(0);
  });

  it("el faltante se reparte en los ítems: total = cobrado y la ganancia baja en ese monto", () => {
    const r = preciosConDiferencia(items, 0, 900);
    expect(r.diferenciaUsd).toBe(100);
    expect(r.totalUsd).toBe(900);
    expect(r.ajusteUsd).toBe(100);
    const sumaItems = r.items.reduce((a, i) => a + i.precioUsd * i.cantidad, 0);
    expect(sumaItems).toBeCloseTo(900, 2);
    // Ganancia: 1000 − 700 = 300 sin diferencia → 200 con los 100 sin cobrar.
    expect(margenVenta(r.items).gananciaUsd).toBeCloseTo(200, 2);
  });

  it("se suma al descuento propio; descuentoSinDiferencia lo separa", () => {
    const r = preciosConDiferencia(items, 50, 850);
    expect(r.diferenciaUsd).toBe(100); // 950 con descuento − 850 cobrado
    expect(r.ajusteUsd).toBe(150);
    expect(r.totalUsd).toBe(850);
    expect(descuentoSinDiferencia({ ajusteUsd: r.ajusteUsd, diferenciaUsd: r.diferenciaUsd })).toBe(50);
  });

  it("el sobrante se reparte como recargo: total = cobrado y la ganancia sube", () => {
    const r = preciosConDiferencia(items, 0, 1200);
    expect(r.diferenciaUsd).toBe(-200);
    expect(r.totalUsd).toBe(1200);
    expect(r.items.reduce((a, i) => a + i.precioUsd * i.cantidad, 0)).toBeCloseTo(1200, 2);
    // Ganancia: 300 sin diferencia → 500 con los 200 cobrados de más.
    expect(margenVenta(r.items).gananciaUsd).toBeCloseTo(500, 2);
  });

  it("sobrante con descuento propio: descuentoSinDiferencia lo separa", () => {
    // 1000 − 50 de descuento = 950; se cobraron 1000 → sobran 50.
    const r = preciosConDiferencia(items, 50, 1000);
    expect(r.diferenciaUsd).toBe(-50);
    expect(r.totalUsd).toBe(1000);
    expect(descuentoSinDiferencia({ ajusteUsd: r.ajusteUsd, diferenciaUsd: r.diferenciaUsd })).toBe(50);
  });
});

describe("seña y vuelto (reportes Mundo Phone)", () => {
  const base = {
    clienteNombre: "Ana",
    items: [{ detalle: "iPhone 13", precioUsd: 850 }],
    totalPrecio: 850,
  };

  it("el vuelto se resta de lo cobrado", () => {
    expect(cobradoNeto([{ montoUsd: 1000 }], 150)).toBe(850);
    expect(calcularRestante(850, [{ montoUsd: 1000 }], 150)).toBe(0);
    expect(calcularRestante(850, [{ montoUsd: 1000 }])).toBe(-150);
  });

  it("pagar de más con vuelto que cierra es confirmable", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        pagos: [{ montoUsd: 1000, medio: "dolares" }],
        vuelto: { montoUsd: 150, cajaId: "c1" },
      }),
    ).toBeNull();
  });

  it("vuelto sin monto, sin caja o mayor a lo pagado bloquea", () => {
    const pagos = [{ montoUsd: 850, medio: "dolares" as const }];
    expect(motivoNoConfirmable({ ...base, pagos, vuelto: { montoUsd: 0, cajaId: "c1" } })).toBe(
      "Completá el monto del vuelto",
    );
    expect(motivoNoConfirmable({ ...base, pagos, vuelto: { montoUsd: 10 } })).toBe(
      "Elegí de qué caja sale el vuelto",
    );
    expect(errorVuelto({ montoUsd: 900, cajaId: "c1" }, pagos)).toBe(
      "El vuelto no puede superar lo que pagó el cliente",
    );
  });

  it("la seña suma como un pago y pide monto", () => {
    expect(
      motivoNoConfirmable({
        ...base,
        pagos: [
          { montoUsd: 100, medio: "dolares", sena: true },
          { montoUsd: 750, medio: "transferencia" },
        ],
      }),
    ).toBeNull();
    expect(
      motivoNoConfirmable({
        ...base,
        pagos: [
          { montoUsd: 0, medio: "dolares", sena: true },
          { montoUsd: 850, medio: "transferencia" },
        ],
      }),
    ).toBe("Completá el monto de la seña");
  });

  it("montosPorMedio resta el vuelto de su medio", () => {
    const r = montosPorMedio({
      pagos: [{ medio: "dolares", montoUsd: 1000, caja: "usd" }],
      vuelto: { medio: "pesos", cajaId: "c1", caja: "ars", montoUsd: 150, montoArs: 219750 },
    });
    expect(r).toEqual([
      { medio: "dolares", montoUsd: 1000 },
      { medio: "pesos", montoUsd: -150 },
    ]);
  });
});

describe("batería de equipos usados en ventas", () => {
  it("solo se muestra en usados con batería cargada", () => {
    expect(bateriaUsado({ bateria: 87, condicion: "A+" })).toBe(87);
    expect(bateriaUsado({ bateria: 100, condicion: "NUEVO" })).toBeUndefined();
    expect(bateriaUsado({ bateria: null, condicion: "B" })).toBeUndefined();
    expect(bateriaUsado(null)).toBeUndefined();
  });

  it("la condición solo en celulares usados", () => {
    expect(condicionUsado({ condicion: "a+" })).toBe("A+");
    expect(condicionUsado({ condicion: "NUEVO" })).toBeUndefined();
    expect(condicionUsado(null)).toBeUndefined();
  });

  it("pega condición y batería al nombre del ítem", () => {
    const detalle = "IPHONE 18 PRO 256GB BLACK";
    expect(detalleItemVenta({ detalle, condicion: "A", bateria: 84 })).toBe("IPHONE 18 PRO 256GB BLACK A 🔋84%");
    expect(detalleItemVenta({ detalle, bateria: 84 })).toBe("IPHONE 18 PRO 256GB BLACK 🔋84%");
    expect(detalleItemVenta({ detalle })).toBe(detalle);
  });
});

describe("montosRecibo", () => {
  const item = (x: Partial<import("@/lib/types").VentaItem>) => ({
    detalle: "iPhone", cantidad: 1, precioUsd: 1470, celularId: "c1", ...x,
  });
  const venta = { modalidad: "minorista" as const };

  it("cobrado de más: muestra el precio de lista, sin recargo", () => {
    const r = montosRecibo({
      ...venta, totalUsd: 1477, items: [item({ precioUsd: 1477, precioStockUsd: 1470 })],
    });
    expect(r).toEqual({ unitarios: [1470], descuentoUsd: 0, totalUsd: 1470 });
  });

  it("cobrado de menos: precio de lista y descuento", () => {
    const r = montosRecibo({
      ...venta, totalUsd: 1400, items: [item({ precioUsd: 1400, precioStockUsd: 1470 })],
    });
    expect(r).toEqual({ unitarios: [1470], descuentoUsd: 70, totalUsd: 1400 });
  });

  it("mayorista usa su precio; sin stock, el guardado en la venta", () => {
    const items = [item({ precioUsd: 1300, precioStockUsd: 1470, precioStockMayoristaUsd: 1300 })];
    expect(montosRecibo({ modalidad: "mayorista", totalUsd: 1300, items }).unitarios).toEqual([1300]);
    const sinStock = [item({ celularId: undefined, precioUsd: 90, precioListaUsd: 100 })];
    expect(montosRecibo({ ...venta, totalUsd: 90, items: sinStock })).toEqual({
      unitarios: [100], descuentoUsd: 10, totalUsd: 90,
    });
  });

  it("un producto por cantidad que aumentó después no infla el recibo", () => {
    const items = [item({ celularId: undefined, otroId: "o1", precioUsd: 20, precioStockUsd: 30 })];
    expect(montosRecibo({ ...venta, totalUsd: 20, items }).totalUsd).toBe(20);
  });

  it("un regalo va en 0", () => {
    const items = [item({}), item({ regalo: true, precioUsd: 0, precioStockUsd: 25 })];
    expect(montosRecibo({ ...venta, totalUsd: 1470, items }).unitarios).toEqual([1470, 0]);
  });
});

describe("montoCobradoLabel", () => {
  it("muestra solo la moneda en la que se cobró", () => {
    expect(montoCobradoLabel({ usd: 1477 })).toBe("U$ 1.477");
    expect(montoCobradoLabel({ usd: 1477, ars: 2166759 })).toContain("2.166.759");
    expect(montoCobradoLabel({ usd: 1477, ars: 2166759 })).not.toContain("U$");
  });
});

describe("cobrado por ítem", () => {
  const pagos = [
    { medio: "dolares", caja: "usd", montoUsd: 1170, item: 0 },
    { medio: "tarjeta", caja: "ars", montoUsd: 500, recargoPct: 10, item: 1 },
  ] as Pago[];
  const items = [{ detalle: "A" }, { detalle: "B" }, { detalle: "C" }] as VentaItem[];

  it("suma solo el recargo de los medios que lo tienen", () => {
    expect(recargoDePagos(pagos)).toBe(50);
    expect(recargoDePagos([pagos[0]])).toBe(0);
  });
  it("asigna cada pago a su ítem y deja vacío el que no tiene", () => {
    expect(pagosPorItem({ items, pagos })).toEqual([[pagos[0]], [pagos[1]], []]);
  });
  it("null si ningún pago dice de qué ítem es", () => {
    expect(pagosPorItem({ items, pagos: [{ ...pagos[0], item: undefined }] })).toBeNull();
  });
});

describe("el recargo suma a la ganancia", () => {
  const items: VentaItem[] = [
    { detalle: "A", cantidad: 1, precioUsd: 300, costoUsd: 200 },
    { detalle: "B", cantidad: 1, precioUsd: 100, costoUsd: 80 },
    { detalle: "R", cantidad: 1, precioUsd: 0, costoUsd: 5, regalo: true },
  ];

  it("el de un pago cargado en un ítem va a ese ítem", () => {
    const r = conRecargoEnItems(items, [
      { montoUsd: 300, item: 0 },
      { montoUsd: 100, recargoPct: 10, item: 1 },
    ]);
    expect(r.map((i) => i.recargoUsd)).toEqual([undefined, 10, undefined]);
    expect(r[1].precioUsd).toBe(100);
    expect(margenVenta(r).gananciaUsd).toBe(400 + 10 - 285);
    expect(margenPonderado([{ items: r }])).toBeCloseTo((125 / 410) * 100, 5);
  });

  it("el de un pago general se prorratea y no toca los regalos", () => {
    const r = conRecargoEnItems(items, [{ montoUsd: 400, recargoPct: 10 }]);
    expect(r.map((i) => i.recargoUsd)).toEqual([30, 10, undefined]);
  });

  it("sin recargo devuelve los mismos ítems", () => {
    expect(conRecargoEnItems(items, [{ montoUsd: 400 }])).toBe(items);
  });
});
