import { describe, expect, it } from "vitest";
import {
  costoTrasCambio,
  destinoDevuelto,
  diferenciaSugerida,
  errorCambio,
  itemCambiable,
  unidadesConFallada,
} from "./cambios";
import type { OtroItem, VentaItem } from "./types";

const cel: VentaItem = { itemId: "i1", detalle: "IPHONE 13", cantidad: 1, precioUsd: 500, celularId: "c1", categoria: "celular" };
const funda: VentaItem = { itemId: "i2", detalle: "FUNDA", cantidad: 3, precioUsd: 5, otroId: "o1", categoria: "otro" };
const ok = { tipo: "ninguna" as const, usd: 0 };

describe("cambios", () => {
  it("serializado vuelve como fallado; por cantidad se descarta", () => {
    expect(destinoDevuelto(cel)).toBe("fallado");
    expect(destinoDevuelto({ otroSerial: "S1" })).toBe("fallado");
    expect(destinoDevuelto(funda)).toBe("descartado");
  });
  it("solo se cambian ítems del stock", () => {
    expect(itemCambiable(cel)).toBe(true);
    expect(itemCambiable({ ...cel, celularId: undefined, categoria: "servicio" })).toBe(false);
    expect(itemCambiable({ ...cel, itemId: undefined })).toBe(false);
  });
  it("diferencia sugerida por la cantidad cambiada", () => {
    expect(diferenciaSugerida(500, 550, 1)).toEqual({ tipo: "cobra", usd: 50 });
    expect(diferenciaSugerida(5, 4, 2)).toEqual({ tipo: "devuelve", usd: 2 });
    expect(diferenciaSugerida(5, 5, 3)).toEqual({ tipo: "ninguna", usd: 0 });
  });
  it("el costo del descartado se suma al del reemplazo", () => {
    expect(costoTrasCambio({ costoUsd: 2 }, { costoUsd: 1.5 }, "descartado")).toBe(3.5);
    expect(costoTrasCambio({ costoUsd: 400 }, { costoUsd: 380 }, "fallado")).toBe(400);
    expect(costoTrasCambio({}, { costoUsd: 1 }, "descartado")).toBeUndefined();
  });
  it("valida el cambio", () => {
    const base = { item: cel, nuevo: { celularId: "c2" }, cantidad: 1, motivo: "No carga", diferencia: ok };
    expect(errorCambio(base)).toBeNull();
    expect(errorCambio({ ...base, nuevo: null })).toMatch(/reemplazo/);
    expect(errorCambio({ ...base, nuevo: { celularId: "c1" } })).toMatch(/misma unidad/);
    expect(errorCambio({ ...base, motivo: " " })).toMatch(/falla/);
    expect(errorCambio({ ...base, diferencia: { tipo: "cobra", usd: 10 } })).toMatch(/caja/);
    expect(errorCambio({ ...base, item: funda, nuevo: { otroId: "o1" }, cantidad: 4 })).toMatch(/1 a 3/);
    expect(errorCambio({ ...base, item: funda, nuevo: { otroId: "o2", otroSerial: "X" }, cantidad: 2 })).toMatch(/de a una/);
    expect(errorCambio({ ...base, item: funda, nuevo: { otroId: "o1" }, cantidad: 2 })).toBeNull();
  });
  it("marca la unidad fallada", () => {
    const o = {
      id: "o", nombre: "AIRPODS", categoriaId: "k", precioUsd: 100, serializado: true,
      unidades: [{ serial: "A", costoUsd: 50, estado: "vendido" }, { serial: "B", costoUsd: 50 }],
    } as unknown as OtroItem;
    expect(unidadesConFallada(o, "A")?.[0].estado).toBe("fallado");
    expect(unidadesConFallada(o, "Z")).toBeNull();
  });
});
