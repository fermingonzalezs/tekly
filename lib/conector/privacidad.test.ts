import { describe, expect, it } from "vitest";
import { limpiarRespuesta, pideCostos } from "./privacidad";

const venta = {
  cliente: "ANA",
  totalUsd: 100,
  margenPct: 20,
  items: [{ detalle: "IPHONE 15", costoUsd: 80, precioUsd: 100 }],
};

describe("limpiarRespuesta", () => {
  it("a un vendedor le saca costos, margen y ganancia, a cualquier nivel", () => {
    expect(limpiarRespuesta(venta, false)).toEqual({
      cliente: "ANA",
      totalUsd: 100,
      items: [{ detalle: "IPHONE 15", precioUsd: 100 }],
    });
  });
  it("saca el costo escrito en el texto del historial", () => {
    expect(limpiarRespuesta([{ detalle: "Costo: U$ 80 → U$ 90" }], false)).toEqual([{ detalle: "Edición" }]);
  });
  it("con permiso para ver costos deja todo", () => {
    expect(limpiarRespuesta(venta, true)).toEqual(venta);
  });
  it("la clave del equipo de un cliente no sale para nadie", () => {
    expect(limpiarRespuesta({ id: 1, claveCodigo: "1234" }, true)).toEqual({ id: 1 });
  });
});

describe("pideCostos", () => {
  it("detecta un costo en cualquier nivel e ignora los vacíos", () => {
    expect(pideCostos({ items: [{ costoUsd: 0 }] })).toBe(true);
    expect(pideCostos({ precioUsd: 10, costoUsd: undefined })).toBe(false);
  });
});
