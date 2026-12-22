import { describe, expect, it } from "vitest";
import { leerSeries, revisarSeries } from "./series-lote";

const libres = { enStock: [], enCompra: [] };

describe("leerSeries", () => {
  it("una por renglón, coma o tabulación; saca vacíos y espacios", () => {
    expect(leerSeries(" 111\r\n222,333\t444;555\n\n")).toEqual(["111", "222", "333", "444", "555"]);
  });
  it("un espacio en el medio no parte la serie", () => {
    expect(leerSeries("35 123456 789")).toEqual(["35 123456 789"]);
  });
});

describe("revisarSeries", () => {
  it("todas libres", () => {
    expect(revisarSeries("A1\nA2", libres)).toEqual({ series: ["A1", "A2"], problemas: [] });
  });
  it("marca repetidas, las de la compra y las del inventario", () => {
    const r = revisarSeries("A1\na1\nB1\nC1", { enStock: ["c1"], enCompra: ["B1 "] });
    expect(r.series).toEqual(["A1"]);
    expect(r.problemas.map((p) => p.serie)).toEqual(["a1", "B1", "C1"]);
    expect(r.problemas[0].motivo).toMatch(/repetido/);
    expect(r.problemas[1].motivo).toMatch(/compra/);
    expect(r.problemas[2].motivo).toMatch(/inventario/);
  });
});
