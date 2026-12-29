import { describe, expect, it } from "vitest";
import { errorNombreLista, normalizarNombreTienda, resolverTienda } from "./tiendas";

const tiendas = [{ id: "t1", nombre: "Heavenstore" }];

describe("resolverTienda", () => {
  it("sin elección o principal → null", () => {
    expect(resolverTienda(undefined, tiendas)).toEqual({ ok: true, id: null });
    expect(resolverTienda({ tipo: "principal" }, tiendas)).toEqual({ ok: true, id: null });
  });

  it("existente: usa la de la lista y rechaza un id ajeno", () => {
    expect(resolverTienda({ tipo: "existente", id: "t1" }, tiendas)).toEqual({ ok: true, id: "t1" });
    expect(resolverTienda({ tipo: "existente", id: "x" }, tiendas).ok).toBe(false);
  });
});

describe("errorNombreLista", () => {
  it("vacío, muy largo o repetido (otro formato) es error", () => {
    expect(errorNombreLista("  ", tiendas, null)).toBeTruthy();
    expect(errorNombreLista("x".repeat(61), tiendas, null)).toBeTruthy();
    expect(errorNombreLista(" heavenSTORE ", tiendas, null)).toBe("Ya existe «heavenSTORE».");
    expect(errorNombreLista("hellstore", tiendas, null, "Hellstore")).toBeTruthy();
  });

  it("editar el propio nombre o uno nuevo es válido", () => {
    expect(errorNombreLista("HEAVENSTORE", tiendas, "t1")).toBeNull();
    expect(errorNombreLista("Purgatory", tiendas, null, "Hellstore")).toBeNull();
  });
});

describe("normalizarNombreTienda", () => {
  it("colapsa espacios", () => expect(normalizarNombreTienda("  a   b ")).toBe("a b"));
});
