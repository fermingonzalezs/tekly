import { describe, expect, it } from "vitest";
import {
  alternarEnCarrito,
  enCarrito,
  vendible,
  filtrarDisponibles,
  parseCarrito,
  totalCarrito,
  type ItemCarrito,
} from "./carrito-venta";

const cel: ItemCarrito = { tipo: "celular", id: "c1", nombre: "iPhone 15", precioUsd: 700 };
const nb: ItemCarrito = { tipo: "notebook", id: "n1", nombre: "MacBook Air", precioUsd: 1000 };

describe("carrito de venta", () => {
  it("alterna: agrega una vez y saca si ya estaba", () => {
    const uno = alternarEnCarrito([], cel);
    expect(uno).toEqual([cel]);
    expect(enCarrito(uno, cel)).toBe(true);
    expect(alternarEnCarrito(uno, cel)).toEqual([]);
  });

  it("mismo id en otro tipo es otra unidad", () => {
    const c = alternarEnCarrito([cel], { ...nb, id: "c1" });
    expect(c).toHaveLength(2);
  });

  it("total", () => {
    expect(totalCarrito([cel, nb])).toBe(1700);
  });

  it("parse tolera basura", () => {
    expect(parseCarrito(null)).toEqual([]);
    expect(parseCarrito("no es json")).toEqual([]);
    expect(parseCarrito(JSON.stringify({ a: 1 }))).toEqual([]);
    expect(parseCarrito(JSON.stringify([cel, { tipo: "repuesto", id: "x", nombre: "x", precioUsd: 1 }]))).toEqual([cel]);
  });

  it("al pasar a la venta deja afuera lo que ya no está disponible", () => {
    const r = filtrarDisponibles([cel, nb], {
      celulares: new Set(["c1"]),
      notebooks: new Set(),
      otros: [],
    });
    expect(r.entran).toEqual([cel]);
    expect(r.afuera).toEqual([nb]);
  });
});

describe("carrito con productos de Otros", () => {
  const base = { categoriaId: "ipad", precioUsd: 500 };
  const ipad = {
    ...base,
    id: "o1",
    nombre: "iPad",
    serializado: true as const,
    unidades: [
      { serial: "S1", costoUsd: 400 },
      { serial: "S2", costoUsd: 400, estado: "vendido" as const },
    ],
  };
  const funda = { ...base, id: "o2", nombre: "Funda", serializado: false as const, cantidad: 0, costoUsd: 2 };
  const u = (serial: string): ItemCarrito => ({ tipo: "otro", id: "o1", serial, nombre: "iPad", precioUsd: 500 });

  it("dos unidades del mismo producto son dos líneas y sobreviven al guardado", () => {
    const c = alternarEnCarrito([u("S1")], u("S2"));
    expect(c).toHaveLength(2);
    expect(parseCarrito(JSON.stringify(c))).toEqual(c);
    expect(alternarEnCarrito(c, u("S1"))).toEqual([u("S2")]);
  });

  it("deja afuera la unidad vendida y el producto sin stock", () => {
    const f: ItemCarrito = { tipo: "otro", id: "o2", nombre: "Funda", precioUsd: 5 };
    const r = filtrarDisponibles([u("S1"), u("S2"), f], {
      celulares: new Set(),
      notebooks: new Set(),
      otros: [ipad, funda],
    });
    expect(r.entran).toEqual([u("S1")]);
    expect(r.afuera).toEqual([u("S2"), f]);
  });
});

describe("vendible", () => {
  it("se vende lo disponible, lo del depósito y lo reservado", () => {
    expect(vendible("disponible")).toBe(true);
    expect(vendible("deposito")).toBe(true);
    expect(vendible("reservado")).toBe(true);
  });
  it("no se vende lo vendido, extraviado, fallado ni en revisión", () => {
    for (const e of ["vendido", "extraviado", "fallado", "en_revision"]) expect(vendible(e)).toBe(false);
  });
});
