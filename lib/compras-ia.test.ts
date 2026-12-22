import { describe, expect, it } from "vitest";
import { filaAItemCompra, seriesRepetidas } from "./compras-ia";
import type { Variante } from "./types";

const variante = (extra: Partial<Variante> = {}) =>
  ({ id: "v1", categoria: "celular", modelo: "iPhone 13", condicion: "NUEVO", precioUsd: 500, ...extra }) as Variante;
const raw = {
  varianteId: "v1", modelo: "iPhone 13", almacenamiento: "128GB", color: "Negro", imei: "111",
  bateria: "", condicion: "NUEVO", costoUsd: "400", precioUsd: "500", estado: "disponible",
};
const item = (r: Partial<typeof raw>, v = variante()) => filaAItemCompra("celulares", { ...raw, ...r }, 1, [v]);

describe("filaAItemCompra", () => {
  it("arma el ítem de la compra con su costo", () => {
    const r = item({});
    expect(r.ok && r.data).toMatchObject({
      tipo: "celular", detalle: "iPhone 13 128GB Negro", cantidad: 1, costoUsd: 400,
      celular: { imei: "111", precioUsd: 500, precioPropio: false },
    });
  });
  it("precio propio si difiere de la variante o si es usado", () => {
    const distinto = item({ precioUsd: "520" });
    expect(distinto.ok && distinto.data.tipo === "celular" && distinto.data.celular.precioPropio).toBe(true);
    const usado = item({ condicion: "A", bateria: "90" }, variante({ condicion: "A" }));
    expect(usado.ok && usado.data.tipo === "celular" && usado.data.celular.precioPropio).toBe(true);
  });
  it("sin costo es error; un 0 escrito vale", () => {
    expect(item({ costoUsd: "" })).toMatchObject({ ok: false, error: "Falta el costo" });
    expect(item({ costoUsd: "0" }).ok).toBe(true);
  });
  it("sin variante es error", () => {
    expect(item({ varianteId: "" })).toMatchObject({ ok: false, error: "Elegí la variante" });
  });
});

describe("seriesRepetidas", () => {
  it("detecta repetidos en la lista, en la compra y en el stock", () => {
    const fila = (rowNum: number, imei: string) => {
      const r = item({ imei });
      if (!r.ok) throw new Error(r.error);
      return { rowNum, data: r.data };
    };
    const dup = seriesRepetidas([fila(1, "aa1"), fila(2, "AA1"), fila(3, "b"), fila(4, "c"), fila(5, "d")], ["B"], ["C"]);
    expect([...dup.keys()]).toEqual([2, 3, 4]);
    expect(dup.get(2)).toBe("IMEI/serie repetido (fila 1)");
  });
});
