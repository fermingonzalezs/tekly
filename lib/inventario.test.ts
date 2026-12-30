import { CATEGORIAS_DEFAULT } from "./categorias";
import { describe, expect, it } from "vitest";
import {
  coincideCondicion,
  opcionesCondicionCelular,
  agingCelulares,
  celularesPorEstado,
  resumenCelulares,
  resumenOtros,
  resumenRepuestos,
  stockVsMinimo,
  unidadesPorCategoria,
  valorInventario,
  valorPorCategoria,
  valorPorProveedor,
  diasEnStock,
  porPrecioDesc,
  vendidosAlFinal,
  resumenStockUnidades,
  resumenStockOtros,
} from "@/lib/inventario";
import type { Celular, CelularStatus, Notebook, OtroItem, Repuesto } from "@/lib/types";

function celular(id: string, estado: CelularStatus, costoUsd = 100, precioUsd = 150): Celular {
  return {
    id,
    modelo: `iPhone ${id}`,
    almacenamiento: "128GB",
    color: "Negro",
    imei: id,
    bateria: 100,
    condicion: "A",
    costoUsd,
    precioUsd,
    estado,
    varianteId: "v1",
    precioPropio: false,
  };
}

function repuesto(
  id: string,
  { stock, stockMin = 2, costoUsd = 10, proveedor = "Proveedor A" }: Partial<Repuesto> = {},
): Repuesto {
  return {
    id,
    sku: `SKU-${id}`,
    nombre: `Repuesto ${id}`,
    modelo: "iPhone 13",
    stock: stock ?? 5,
    stockMin,
    costoUsd,
    proveedor,
  };
}

function otro(
  id: string,
  categoria: string,
  cantidad: number,
  costoUsd = 10,
): OtroItem {
  return {
    id,
    nombre: `Otro ${id}`,
    categoriaId: categoria,
    precioUsd: 20,
    serializado: false,
    cantidad,
    costoUsd,
  };
}

describe("celularesPorEstado", () => {
  it("cuenta por estado y descarta los estados sin unidades", () => {
    const celulares = [
      celular("1", "disponible"),
      celular("2", "disponible"),
      celular("3", "vendido"),
      celular("4", "reservado"),
    ];
    expect(celularesPorEstado(celulares)).toEqual([
      { label: "Disponible", value: 2 },
      { label: "Reservado", value: 1 },
      { label: "Vendido", value: 1 },
    ]);
  });

  it("sin celulares devuelve una lista vacía", () => {
    expect(celularesPorEstado([])).toEqual([]);
  });
});

describe("agingCelulares", () => {
  const hoy = "2026-10-04";

  it("ubica cada equipo en su rango desde el primer ingreso", () => {
    const celulares = [celular("1", "disponible"), celular("2", "disponible"), celular("3", "disponible")];
    const movimientos = [
      { itemTipo: "celular" as const, itemId: "1", tipo: "ingreso", fechaISO: "2026-09-20" }, // 14 d
      { itemTipo: "celular" as const, itemId: "2", tipo: "ingreso", fechaISO: "2026-08-01" }, // 64 d
      { itemTipo: "celular" as const, itemId: "3", tipo: "ingreso", fechaISO: "2025-01-01" }, // 180+
    ];
    expect(agingCelulares(celulares, movimientos, hoy)).toEqual([
      { label: "0-30", value: 1 },
      { label: "61-90", value: 1 },
      { label: "180+", value: 1 },
    ]);
  });

  it("usa el primer ingreso cuando hay varios", () => {
    const celulares = [celular("1", "disponible")];
    const movimientos = [
      { itemTipo: "celular" as const, itemId: "1", tipo: "ingreso", fechaISO: "2025-01-01" },
      { itemTipo: "celular" as const, itemId: "1", tipo: "ingreso", fechaISO: "2026-10-01" },
    ];
    expect(agingCelulares(celulares, movimientos, hoy)).toEqual([{ label: "180+", value: 1 }]);
  });

  it("excluye vendidos y los que no tienen ingreso registrado", () => {
    const celulares = [celular("1", "vendido"), celular("2", "disponible")];
    const movimientos = [
      { itemTipo: "celular" as const, itemId: "1", tipo: "ingreso", fechaISO: "2026-09-20" },
    ];
    expect(agingCelulares(celulares, movimientos, hoy)).toEqual([]);
  });
});

describe("stockVsMinimo", () => {
  it("ordena por urgencia (stock/mínimo) y acota el resultado", () => {
    const repuestos = [
      repuesto("a", { stock: 10, stockMin: 2 }), // ratio 5
      repuesto("b", { stock: 1, stockMin: 4 }), // ratio 0.25
      repuesto("c", { stock: 0, stockMin: 2 }), // ratio 0
    ];
    expect(stockVsMinimo(repuestos, 2)).toEqual([
      { label: "Repuesto c · mín 2", value: 0 },
      { label: "Repuesto b · mín 4", value: 1 },
    ]);
  });

  it("descarta los que no tienen mínimo definido", () => {
    expect(stockVsMinimo([repuesto("a", { stock: 5, stockMin: 0 })])).toEqual([]);
  });
});

describe("valorPorProveedor", () => {
  it("suma el valor a costo por proveedor y ordena descendente", () => {
    const repuestos = [
      repuesto("a", { stock: 2, costoUsd: 10, proveedor: "A" }), // 20
      repuesto("b", { stock: 3, costoUsd: 10, proveedor: "A" }), // 30
      repuesto("c", { stock: 1, costoUsd: 100, proveedor: "B" }), // 100
      repuesto("d", { stock: 5, costoUsd: 10, proveedor: "—" }), // 50 sin proveedor
    ];
    expect(valorPorProveedor(repuestos)).toEqual([
      { label: "B", value: 100 },
      { label: "A", value: 50 },
      { label: "Sin proveedor", value: 50 },
    ]);
  });
});

describe("unidadesPorCategoria / valorPorCategoria", () => {
  const otros = [
    otro("1", "ipad", 2, 100),
    otro("2", "ipad", 1, 100),
    otro("3", "airpods", 4, 25),
  ];

  it("agrupa unidades por categoría en orden fijo", () => {
    expect(unidadesPorCategoria(otros, CATEGORIAS_DEFAULT)).toEqual([
      { label: "iPad", value: 3 },
      { label: "AirPods", value: 4 },
    ]);
  });

  it("agrupa valor por categoría y ordena descendente", () => {
    expect(valorPorCategoria(otros, CATEGORIAS_DEFAULT)).toEqual([
      { label: "iPad", value: 300 },
      { label: "AirPods", value: 100 },
    ]);
  });
});

describe("resumenCelulares", () => {
  it("calcula totales, disponibles y capital inmovilizado", () => {
    const celulares = [
      celular("1", "disponible", 100, 150),
      celular("2", "vendido", 200, 300),
      celular("3", "reservado", 50, 80),
    ];
    expect(resumenCelulares(celulares)).toEqual({
      total: 3,
      disponibles: 1,
      reservados: 1,
      valorCosto: 350,
      valorVenta: 530,
      capitalInmovilizado: 150,
    });
  });
});

describe("resumenRepuestos", () => {
  it("cuenta bajo mínimo (stock > 0) y sin stock por separado", () => {
    const repuestos = [
      repuesto("a", { stock: 3, stockMin: 2 }),
      repuesto("b", { stock: 2, stockMin: 2 }),
      repuesto("c", { stock: 0, stockMin: 2 }),
    ];
    expect(resumenRepuestos(repuestos)).toEqual({
      total: 3,
      unidades: 5,
      valor: 50,
      bajoMinimo: 1,
      sinStock: 1,
    });
  });
});

describe("resumenOtros", () => {
  it("suma unidades/valor y cuenta serializados", () => {
    const otros: OtroItem[] = [
      otro("1", "ipad", 2, 100),
      {
        id: "2",
        nombre: "AirPods",
        categoriaId: "airpods",
        precioUsd: 50,
        serializado: true,
        unidades: [
          { serial: "S1", costoUsd: 30 },
          { serial: "S2", costoUsd: 40 },
        ],
      },
    ];
    expect(resumenOtros(otros)).toEqual({
      total: 2,
      unidades: 4,
      valor: 270,
      valorVenta: 140,
      serializados: 1,
    });
  });
});

function notebook(id: string, estado: CelularStatus, costoUsd = 500, precioUsd = 700): Notebook {
  return {
    id,
    modelo: `MacBook ${id}`,
    cpu: "M2",
    memoria: "8GB",
    almacenamiento: "256GB",
    pantalla: '13"',
    resolucion: "",
    gpu: "",
    color: "Gris",
    idioma: "ES",
    numeroSerie: id,
    garantia: "6 meses",
    notas: "",
    costoUsd,
    precioUsd,
    estado,
    condicion: "nuevo",
    bateria: null,
    ciclosBateria: null,
    varianteId: "",
    precioPropio: false,
  };
}

describe("valorInventario", () => {
  it("excluye vendidos y extraviados y calcula el valor a venta/margen", () => {
    const r = valorInventario({
      celulares: [
        celular("1", "disponible", 100, 150),
        celular("2", "vendido", 200, 300),
        celular("3", "extraviado", 50, 80),
      ],
      notebooks: [notebook("n1", "disponible", 500, 700)],
      repuestos: [repuesto("a", { stock: 2, costoUsd: 10 })], // 20
      otros: [otro("o1", "ipad", 2, 100)], // 200 costo, 40 venta
    });
    // costo: 100 + 500 + 20 + 200 = 820
    expect(r.total).toBe(820);
    // venta: celulares 150 + notebooks 700 + repuestos (sin precio) + otros 2*20=40
    expect(r.valorVenta).toBe(890);
    expect(r.margenPotencial).toBe(70);
    expect(r.extraviadoACosto).toBe(50);
    const repuestos = r.porCategoria.find((c) => c.key === "repuestos")!;
    expect(repuestos.valorVenta).toBeNull();
    expect(repuestos.margen).toBeNull();
    expect(r.porCategoria).toHaveLength(4);
  });

  it("cuenta unidades sin costo cargado (serializado y no serializado)", () => {
    const r = valorInventario({
      celulares: [celular("1", "disponible", 0, 100)],
      repuestos: [repuesto("a", { stock: 3, costoUsd: 0 })],
      otros: [
        otro("o1", "ipad", 4, 0), // 4 unidades sin costo
        {
          id: "o2",
          nombre: "AirPods",
          categoriaId: "airpods",
          precioUsd: 50,
          serializado: true,
          unidades: [
            { serial: "S1", costoUsd: 0 },
            { serial: "S2", costoUsd: 40 },
          ],
        },
      ],
    });
    const cel = r.porCategoria.find((c) => c.key === "celulares")!;
    const rep = r.porCategoria.find((c) => c.key === "repuestos")!;
    const otr = r.porCategoria.find((c) => c.key === "otros")!;
    expect(cel.sinCosto).toBe(1);
    expect(rep.sinCosto).toBe(3);
    expect(otr.sinCosto).toBe(5); // 4 (cantidad) + 1 (unidad sin costo)
  });

  it("sin notebooks (param opcional) no rompe", () => {
    const r = valorInventario({ celulares: [], repuestos: [], otros: [] });
    expect(r.total).toBe(0);
    expect(r.porCategoria.find((c) => c.key === "notebooks")!.unidades).toBe(0);
  });
});

describe("coincideCondicion / opcionesCondicionCelular", () => {
  it("todas, nuevo, usado y un grado puntual", () => {
    expect(coincideCondicion("A+", "todas")).toBe(true);
    expect(coincideCondicion("NUEVO", "NUEVO")).toBe(true);
    expect(coincideCondicion("nuevo", "NUEVO")).toBe(true);
    expect(coincideCondicion("A+", "usado")).toBe(true);
    expect(coincideCondicion("NUEVO", "usado")).toBe(false);
    expect(coincideCondicion("", "usado")).toBe(false);
    expect(coincideCondicion("usado", "usado")).toBe(true);
    expect(coincideCondicion("A", "A+")).toBe(false);
    expect(coincideCondicion("b+", "B+")).toBe(true);
  });

  it("opciones: fijas + las cargadas que no están en la lista", () => {
    const op = opcionesCondicionCelular(["NUEVO", "A+", "A"], ["A", "Sellado", "", "sellado", "nuevo"]);
    expect(op.map((o) => o.value)).toEqual(["NUEVO", "usado", "A+", "A", "Sellado"]);
  });
});

describe("diasEnStock", () => {
  it("cuenta días calendario en hora argentina", () => {
    // 2026-12-01 02:00 UTC = 30/11 23:00 en Argentina.
    expect(diasEnStock({ ingresoEl: "2026-12-01T02:00:00Z", estado: "disponible" }, "2026-12-10")).toBe(10);
    expect(diasEnStock({ ingresoEl: "2026-12-10T15:00:00Z", estado: "reservado" }, "2026-12-10")).toBe(0);
  });
  it("vendido o sin fecha → null", () => {
    expect(diasEnStock({ ingresoEl: "2026-12-01T15:00:00Z", estado: "vendido" }, "2026-12-10")).toBeNull();
    expect(diasEnStock({ estado: "disponible" }, "2026-12-10")).toBeNull();
  });
});

describe("porPrecioDesc", () => {
  it("el más caro primero, sin mutar", () => {
    const xs = [{ precioUsd: 300 }, { precioUsd: 900 }, { precioUsd: 500 }];
    expect(porPrecioDesc(xs).map((x) => x.precioUsd)).toEqual([900, 500, 300]);
    expect(xs[0].precioUsd).toBe(300);
  });
});

describe("vendidosAlFinal", () => {
  const xs = [celular("1", "vendido"), celular("2", "disponible"), celular("3", "en_revision")];
  it("por defecto no muestra los vendidos", () => {
    expect(vendidosAlFinal(xs, false).map((x) => x.id)).toEqual(["2", "3"]);
  });
  it("si se piden, van al final", () => {
    expect(vendidosAlFinal(xs, true).map((x) => x.id)).toEqual(["2", "3", "1"]);
  });
});

describe("resumenStockUnidades", () => {
  it("solo lo que está en stock: sin vendidos ni extraviados", () => {
    const r = resumenStockUnidades([
      celular("1", "disponible", 100, 150),
      celular("2", "vendido", 200, 300),
      celular("3", "reservado", 50, 80),
      celular("4", "extraviado", 70, 90),
    ]);
    expect(r).toEqual({
      unidades: 2, disponibles: 1, reservados: 1,
      costo: 150, venta: 230, ganancia: 80, margenPct: (80 / 230) * 100, sinCosto: 0,
    });
  });
  it("sin stock: margen null", () => {
    expect(resumenStockUnidades([]).margenPct).toBeNull();
  });
});

describe("resumenStockOtros", () => {
  it("serializados sin vendidas + cantidad", () => {
    const r = resumenStockOtros([
      otro("1", "ipad", 2, 100),
      {
        id: "2", nombre: "AirPods", categoriaId: "airpods", precioUsd: 50, serializado: true,
        unidades: [
          { serial: "S1", costoUsd: 30 },
          { serial: "S2", costoUsd: 40, estado: "vendido" },
          { serial: "S3", costoUsd: 0, estado: "reservado" },
        ],
      },
    ]);
    expect(r.unidades).toBe(4);
    expect(r.reservados).toBe(1);
    expect(r.costo).toBe(2 * 100 + 30);
    expect(r.sinCosto).toBe(1);
  });
});
