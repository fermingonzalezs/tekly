import { describe, expect, it } from "vitest";
import {
  agruparOtrosPorCategoria,
  agruparRepuestosPorModelo,
  chipsProductoOtro,
  chipsRepuesto,
  chipsUnidadCelular,
  chipsUnidadNotebook,
  chipsUnidadOtro,
  chipsVarianteCelular,
  chipsVarianteNotebook,
  diasDeLaMasVieja,
  filasUnidadesOtros,
  margenPct,
  resumenGrupoVariantes,
  resumenProductosOtros,
  resumenRepuestosGrupo,
  resumenVariante,
  stockDeOtro,
  tonoStock,
  unidadesEnStockOtro,
  variantesDeOtro,
} from "./inventario-agrupado";
import type { CategoriaInventario, Celular, Notebook, OtroItem, Repuesto, Variante } from "@/lib/types";

const HOY = "2026-12-10";

function variante(partial: Partial<Variante> & { id: string }): Variante {
  return {
    categoria: "celular",
    grupo: "IPHONE 15",
    sku: "IPHONE-15-128GB-A",
    modelo: "iPhone 15",
    almacenamiento: "128GB",
    condicion: "A",
    color: "",
    memoria: "",
    pantalla: "",
    precioUsd: 700,
    stockMinimo: 0,
    activa: true,
    ...partial,
  };
}

function celular(partial: Partial<Celular> & { id: string }): Celular {
  return {
    modelo: "iPhone 15",
    almacenamiento: "128GB",
    color: "Negro",
    imei: "350000000000001",
    bateria: 90,
    condicion: "A",
    costoUsd: 500,
    precioUsd: 700,
    estado: "disponible",
    varianteId: "v1",
    precioPropio: false,
    ingresoEl: `${HOY}T12:00:00Z`,
    ...partial,
  };
}

function notebook(partial: Partial<Notebook> & { id: string }): Notebook {
  return {
    modelo: "MacBook Air M2",
    cpu: "M2 8C",
    memoria: "16GB",
    almacenamiento: "512GB",
    pantalla: '13,6"',
    resolucion: "2560 × 1664",
    gpu: "",
    color: "Medianoche",
    idioma: "",
    numeroSerie: "C02XK1ABCD",
    garantia: "",
    notas: "",
    costoUsd: 900,
    precioUsd: 1150,
    estado: "disponible",
    condicion: "usado",
    bateria: 94,
    ciclosBateria: 112,
    varianteId: "n1",
    precioPropio: false,
    ingresoEl: `${HOY}T12:00:00Z`,
    ...partial,
  };
}

describe("diasDeLaMasVieja", () => {
  it("toma los días del ingreso más viejo", () => {
    expect(
      diasDeLaMasVieja(
        [
          celular({ id: "a", ingresoEl: "2026-11-10T12:00:00Z" }),
          celular({ id: "b", ingresoEl: "2026-12-01T12:00:00Z" }),
        ],
        HOY,
      ),
    ).toBe(30);
  });

  it("null sin unidades o sin fecha de ingreso", () => {
    expect(diasDeLaMasVieja([], HOY)).toBeNull();
    expect(diasDeLaMasVieja([celular({ id: "a", ingresoEl: undefined })], HOY)).toBeNull();
  });

  it("ignora las vendidas", () => {
    expect(
      diasDeLaMasVieja(
        [celular({ id: "a", ingresoEl: "2026-01-01T12:00:00Z", estado: "vendido" })],
        HOY,
      ),
    ).toBeNull();
  });
});

describe("resumenVariante", () => {
  it("suma stock por estado y toma el rango de precio de sus unidades", () => {
    const v = variante({ id: "v1" });
    const resumen = resumenVariante(
      v,
      [
        celular({ id: "a", varianteId: "v1", precioUsd: 700 }),
        celular({ id: "b", varianteId: "v1", precioUsd: 650, estado: "reservado" }),
        celular({ id: "c", varianteId: "v1", precioUsd: 800, estado: "en_revision" }),
      ],
      HOY,
    );
    expect(resumen).toEqual({
      disponibles: 1,
      reservadas: 1,
      enRevision: 1,
      precioMin: 650,
      precioMax: 800,
      dias: 0,
    });
  });

  it("sin unidades usa el precio de la variante y días null", () => {
    const resumen = resumenVariante(variante({ id: "v1", precioUsd: 580 }), [], HOY);
    expect(resumen.disponibles).toBe(0);
    expect(resumen.precioMin).toBe(580);
    expect(resumen.precioMax).toBe(580);
    expect(resumen.dias).toBeNull();
  });
});

describe("resumenGrupoVariantes", () => {
  it("suma disponibilidad, cuenta las sin stock y arma el rango del grupo", () => {
    const v1 = variante({ id: "v1", precioUsd: 580 });
    const v2 = variante({ id: "v2", precioUsd: 750 });
    const v3 = variante({ id: "v3", precioUsd: 900 });
    const resumen = resumenGrupoVariantes(
      [v1, v2, v3],
      [
        celular({ id: "a", varianteId: "v1", precioUsd: 580, ingresoEl: "2026-12-01T12:00:00Z" }),
        celular({ id: "b", varianteId: "v2", precioUsd: 730, ingresoEl: "2026-11-10T12:00:00Z" }),
        celular({ id: "c", varianteId: "v2", precioUsd: 760 }),
      ],
      HOY,
    );
    expect(resumen).toEqual({
      variantes: 3,
      sinStock: 1,
      disponibles: 3,
      precioMin: 580,
      precioMax: 900,
      dias: 30,
    });
  });

  it("sin variantes no rompe", () => {
    expect(resumenGrupoVariantes([], [], HOY)).toEqual({
      variantes: 0,
      sinStock: 0,
      disponibles: 0,
      precioMin: 0,
      precioMax: 0,
      dias: null,
    });
  });
});

describe("margenPct", () => {
  it("redondea el margen y devuelve null sin precio o sin costo", () => {
    expect(margenPct(500, 700)).toBe(29);
    expect(margenPct(0, 700)).toBeNull();
    expect(margenPct(500, 0)).toBeNull();
  });
});

describe("chips", () => {
  it("variante de celular: almacenamiento, condición y color", () => {
    expect(chipsVarianteCelular(variante({ id: "v1" }))).toEqual([
      { clave: "Almac.", valor: "128GB" },
      { clave: "Cond.", valor: "A" },
      { clave: "Color", valor: "Cualquiera" },
    ]);
  });

  it("variante de notebook: agrega memoria y pantalla", () => {
    expect(
      chipsVarianteNotebook(
        variante({
          id: "n1",
          categoria: "notebook",
          memoria: "16GB",
          pantalla: '13,6"',
          condicion: "usado",
        }),
      ),
    ).toEqual([
      { clave: "Mem.", valor: "16GB" },
      { clave: "Almac.", valor: "128GB" },
      { clave: "Pantalla", valor: '13,6"' },
      { clave: "Cond.", valor: "Usado" },
    ]);
  });

  it("unidad de celular: color, IMEI mono, batería, almacenamiento y condición", () => {
    expect(chipsUnidadCelular(celular({ id: "a" }))).toEqual([
      { clave: "Color", valor: "Negro" },
      { clave: "IMEI", valor: "350000000000001", mono: true },
      { clave: "Bat.", valor: "90%" },
      { clave: "Almac.", valor: "128GB" },
      { clave: "Cond.", valor: "A" },
    ]);
  });

  it("unidad de notebook: serie, cpu, color, resolución, ciclos y batería", () => {
    expect(chipsUnidadNotebook(notebook({ id: "n" }))).toEqual([
      { clave: "Serie", valor: "C02XK1ABCD", mono: true },
      { clave: "CPU", valor: "M2 8C" },
      { clave: "Color", valor: "Medianoche" },
      { clave: "Res.", valor: "2560 × 1664" },
      { clave: "Ciclos", valor: "112" },
      { clave: "Bat.", valor: "94%" },
      { clave: "Cond.", valor: "Usado" },
    ]);
  });

  it("unidad de notebook nueva: sin batería ni ciclos", () => {
    const chips = chipsUnidadNotebook(
      notebook({ id: "n", condicion: "nuevo", bateria: null, ciclosBateria: null }),
    );
    expect(chips.map((c) => c.clave)).toEqual(["Serie", "CPU", "Color", "Res.", "Cond."]);
  });
});

function categoria(partial: Partial<CategoriaInventario> & Pick<CategoriaInventario, "id" | "nombre">): CategoriaInventario {
  return {
    tipo: "otro",
    orden: 0,
    enPestana: false,
    activa: true,
    vendePor: "cantidad",
    pideBateria: false,
    garantia: "",
    ...partial,
  };
}

function otro(partial: Partial<OtroItem> & Pick<OtroItem, "id" | "nombre" | "categoriaId">): OtroItem {
  return {
    precioUsd: 100,
    serializado: false,
    cantidad: 3,
    costoUsd: 50,
    ...partial,
  } as OtroItem;
}

function repuesto(partial: Partial<Repuesto> & Pick<Repuesto, "id" | "nombre">): Repuesto {
  return {
    sku: "PANT-13",
    modelo: "IPHONE 13",
    stock: 3,
    stockMin: 2,
    costoUsd: 95,
    proveedor: "TECNOPARTS",
    ...partial,
  };
}

describe("Otros agrupado", () => {
  const serializado = otro({
    id: "o1",
    nombre: "IPAD AIR",
    categoriaId: "cat-ipad",
    serializado: true,
    precioUsd: 690,
    unidades: [
      { serial: "DMPXK11", costoUsd: 560, estado: "disponible", condicion: "NUEVO" },
      { serial: "DMPXK22", costoUsd: 470, estado: "vendido" },
      { serial: "DMPXK33", costoUsd: 480, estado: "reservado", color: "Azul", bateria: 92 },
    ],
  });

  it("stock = unidades no vendidas", () => {
    expect(unidadesEnStockOtro(serializado).map((u) => u.serial)).toEqual(["DMPXK11", "DMPXK33"]);
    expect(stockDeOtro(serializado)).toBe(2);
    expect(stockDeOtro(otro({ id: "o2", nombre: "CABLE", categoriaId: "c", cantidad: 0 }))).toBe(0);
  });

  it("chips del producto: condición solo por cantidad, garantía siempre", () => {
    expect(
      chipsProductoOtro(
        otro({
          id: "o3",
          nombre: "CARGADOR",
          categoriaId: "c",
          condicion: "NUEVO",
          garantia: "3 meses",
        }),
      ),
    ).toEqual([
      { clave: "Cond.", valor: "NUEVO" },
      { clave: "Garantía", valor: "3 meses" },
    ]);
    expect(chipsProductoOtro(serializado)).toEqual([]);
  });

  it("chips de una unidad serializada", () => {
    expect(chipsUnidadOtro(serializado.serializado ? serializado.unidades[2] : undefined!)).toEqual([
      { clave: "Serie", valor: "DMPXK33", mono: true },
      { clave: "Bat.", valor: "92%" },
      { clave: "Color", valor: "Azul" },
    ]);
  });

  it("agrupa por categoría en el orden de la tienda", () => {
    const categorias = [
      categoria({ id: "cat-fundas", nombre: "FUNDAS", orden: 2 }),
      categoria({ id: "cat-carg", nombre: "CARGADORES", orden: 1 }),
    ];
    const grupos = agruparOtrosPorCategoria(
      [
        otro({ id: "a", nombre: "FUNDA", categoriaId: "cat-fundas" }),
        otro({ id: "b", nombre: "CARGADOR", categoriaId: "cat-carg" }),
        otro({ id: "c", nombre: "CABLE", categoriaId: "cat-carg" }),
      ],
      categorias,
    );
    expect(grupos.map((g) => [g.nombre, g.productos.length])).toEqual([
      ["CARGADORES", 2],
      ["FUNDAS", 1],
    ]);
  });

  it("resumen del grupo: stock, sin stock, reservadas y rango de precio", () => {
    expect(resumenProductosOtros([serializado, otro({ id: "o4", nombre: "CABLE", categoriaId: "c", precioUsd: 15, cantidad: 0 })])).toEqual({
      productos: 2,
      stock: 2,
      sinStock: 1,
      reservadas: 1,
      precioMin: 15,
      precioMax: 690,
    });
  });
});

describe("Repuestos agrupado", () => {
  it("chips: SKU mono y proveedor", () => {
    expect(chipsRepuesto(repuesto({ id: "r1", nombre: "PANTALLA" }))).toEqual([
      { clave: "SKU", valor: "PANT-13", mono: true },
      { clave: "Proveedor", valor: "TECNOPARTS" },
    ]);
    expect(chipsRepuesto(repuesto({ id: "r2", nombre: "BATERÍA", sku: "", proveedor: "—" }))).toEqual([]);
  });

  it("tono del stock", () => {
    expect(tonoStock(0, 2)).toBe("red");
    expect(tonoStock(2, 2)).toBe("amber");
    expect(tonoStock(3, 2)).toBeUndefined();
    expect(tonoStock(1)).toBeUndefined();
  });

  it("agrupa por modelo sin distinguir mayúsculas y ordena", () => {
    const grupos = agruparRepuestosPorModelo([
      repuesto({ id: "r1", nombre: "PANTALLA", modelo: "IPHONE 15" }),
      repuesto({ id: "r2", nombre: "BATERÍA", modelo: "iphone 15" }),
      repuesto({ id: "r3", nombre: "CÁMARA", modelo: "IPHONE 13" }),
    ]);
    expect(grupos.map((g) => [g.modelo, g.repuestos.length])).toEqual([
      ["IPHONE 13", 1],
      ["IPHONE 15", 2],
    ]);
  });

  it("resumen del grupo", () => {
    expect(
      resumenRepuestosGrupo([
        repuesto({ id: "r1", nombre: "PANTALLA", stock: 3 }),
        repuesto({ id: "r2", nombre: "BATERÍA", stock: 0 }),
        repuesto({ id: "r3", nombre: "CÁMARA", stock: 1, stockMin: 2 }),
      ]),
    ).toEqual({ repuestos: 3, stock: 4, sinStock: 1, bajoMinimo: 1 });
  });
});

describe("Otros: variantes y unidades", () => {
  const ipad = {
    id: "p1", nombre: "IPAD 9", categoriaId: "ipad", precioUsd: 400, serializado: true,
    unidades: [
      { serial: "S1", costoUsd: 300, condicion: "A", color: "GRIS" },
      { serial: "S2", costoUsd: 310, condicion: "NUEVO", color: "GRIS", estado: "reservado" },
      { serial: "S3", costoUsd: 320, condicion: "A", color: "gris" },
      { serial: "S4", costoUsd: 320, condicion: "A", color: "GRIS", estado: "vendido" },
    ],
  } as OtroItem;
  const funda = { id: "p2", nombre: "FUNDA", categoriaId: "acc", precioUsd: 10, serializado: false, cantidad: 0, costoUsd: 3, condicion: "NUEVO" } as OtroItem;

  it("junta por condición y color, con las nuevas primero", () => {
    const v = variantesDeOtro(unidadesEnStockOtro(ipad));
    expect(v.map((x) => [x.condicion, x.stock, x.reservadas])).toEqual([["NUEVO", 1, 1], ["A", 2, 0]]);
  });
  it("una fila por unidad en stock; el producto por cantidad va en una", () => {
    const f = filasUnidadesOtros([ipad, funda]);
    expect(f.map((x) => x.serial ?? x.producto.nombre)).toEqual(["S1", "S2", "S3", "FUNDA"]);
    expect(f[3]).toMatchObject({ stock: 0, estado: undefined });
  });
  it("lo vendido aparece al buscar su serie o filtrar por estado", () => {
    expect(filasUnidadesOtros([ipad], { busqueda: "s4" }).map((x) => x.serial)).toEqual(["S4"]);
    expect(filasUnidadesOtros([ipad], { estado: "vendido" }).map((x) => x.serial)).toEqual(["S4"]);
  });
});
