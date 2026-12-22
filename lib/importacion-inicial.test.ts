import { describe, expect, it } from "vitest";
import { importacionesDisponibles } from "./importacion-inicial";

const vacia = { celulares: false, notebooks: false, clientes: false, opero: false };

describe("importacionesDisponibles", () => {
  it("organización sin datos: todo", () => {
    expect(importacionesDisponibles(vacia)).toEqual(["celulares", "notebooks", "clientes"]);
  });
  it("cada tipo se cierra cuando ya tiene datos", () => {
    expect(importacionesDisponibles({ ...vacia, celulares: true })).toEqual(["notebooks", "clientes"]);
  });
  it("con una venta, compra o reparación no queda nada", () => {
    expect(importacionesDisponibles({ ...vacia, opero: true })).toEqual([]);
  });
});
