import { describe, expect, it } from "vitest";
import {
  coincideBusquedaOtro,
  coincideSerie,
  movimientoStockOtro,
  otroDisponibles,
  otroTieneStock,
  serialesQueCoinciden,
  seriesEnStock,
} from "./otros";
import type { OtroItem } from "./types";

const funda: OtroItem = {
  id: "o1",
  nombre: "Funda",
  categoriaId: "accesorio",
  precioUsd: 15,
  serializado: false,
  cantidad: 2,
  costoUsd: 3,
} as OtroItem;

const airpods: OtroItem = {
  id: "o2",
  nombre: "AirPods",
  categoriaId: "accesorio",
  precioUsd: 200,
  serializado: true,
  unidades: [
    { serial: "A1", costoUsd: 120 },
    { serial: "A2", costoUsd: 120, estado: "vendido" },
  ],
} as OtroItem;

describe("movimientoStockOtro", () => {
  it("por cantidad: resta al vender y suma al devolver", () => {
    expect(movimientoStockOtro(funda, { cantidad: 1 }, "egreso")).toEqual({ ok: true, patch: { cantidad: 1 } });
    expect(movimientoStockOtro(funda, { cantidad: 1 }, "ingreso")).toEqual({ ok: true, patch: { cantidad: 3 } });
  });
  it("no deja stock negativo", () => {
    expect(movimientoStockOtro(funda, { cantidad: 3 }, "egreso").ok).toBe(false);
  });
  it("serializado: marca la unidad vendida / disponible", () => {
    const r = movimientoStockOtro(airpods, { cantidad: 1, serial: "A1" }, "egreso");
    expect(r.ok && "unidades" in r.patch && r.patch.unidades[0].estado).toBe("vendido");
    expect(movimientoStockOtro(airpods, { cantidad: 1, serial: "A2" }, "egreso").ok).toBe(false);
    const d = movimientoStockOtro(airpods, { cantidad: 1, serial: "A2" }, "ingreso");
    expect(d.ok && "unidades" in d.patch && d.patch.unidades[1].estado).toBe("disponible");
    expect(movimientoStockOtro(airpods, { cantidad: 1 }, "egreso").ok).toBe(false);
  });
  it("serializado: una unidad reservada se puede vender igual", () => {
    const reservados = {
      ...airpods,
      unidades: [{ serial: "R1", costoUsd: 120, estado: "reservado" as const }],
    } as OtroItem;
    const r = movimientoStockOtro(reservados, { cantidad: 1, serial: "R1" }, "egreso");
    expect(r.ok && "unidades" in r.patch && r.patch.unidades[0].estado).toBe("vendido");
  });
  it("disponibles", () => {
    expect(otroDisponibles(funda)).toBe(2);
    expect(otroDisponibles(airpods)).toBe(1);
  });
});

describe("búsqueda por número de serie", () => {
  it("coincideSerie ignora espacios, guiones y mayúsculas", () => {
    expect(coincideSerie("DC6VPYJH74", "pyj-h7")).toBe(true);
    expect(coincideSerie("DC6V PYJH74", "6vpy")).toBe(true);
    expect(coincideSerie("DC6VPYJH74", "zz")).toBe(false);
    expect(coincideSerie("DC6VPYJH74", "  ")).toBe(false);
    expect(coincideSerie(null, "dc")).toBe(false);
  });

  it("serialesQueCoinciden devuelve solo las unidades buscadas", () => {
    expect(serialesQueCoinciden(airpods, "a2")).toEqual(["A2"]);
    expect(serialesQueCoinciden(airpods, "a")).toEqual(["A1", "A2"]);
    expect(serialesQueCoinciden(funda, "a1")).toEqual([]);
  });

  it("coincideBusquedaOtro: nombre, descripción o serie", () => {
    expect(coincideBusquedaOtro(airpods, "airp")).toBe(true);
    expect(coincideBusquedaOtro(airpods, "A1")).toBe(true);
    expect(coincideBusquedaOtro(airpods, "funda")).toBe(false);
    expect(coincideBusquedaOtro({ ...funda, descripcion: "Silicona" } as OtroItem, "silic")).toBe(true);
    expect(coincideBusquedaOtro(funda, "")).toBe(true);
  });
});

describe("otroTieneStock", () => {
  it("serializado: alguna unidad no vendida", () => {
    expect(otroTieneStock(airpods)).toBe(true);
    expect(
      otroTieneStock({ ...airpods, unidades: [{ serial: "X", costoUsd: 1, estado: "vendido" }] } as OtroItem),
    ).toBe(false);
  });
  it("por cantidad: cantidad > 0", () => {
    expect(otroTieneStock(funda)).toBe(true);
    expect(otroTieneStock({ ...funda, cantidad: 0 } as OtroItem)).toBe(false);
  });
});

describe("seriesEnStock", () => {
  const ipad = {
    ...airpods,
    unidades: [
      { serial: "S1", costoUsd: 1 },
      { serial: "S2", costoUsd: 1, estado: "vendido" },
      { serial: "S3", costoUsd: 1, estado: "reservado" },
    ],
  } as OtroItem;
  it("sin vendidas, la buscada primero", () => {
    expect(seriesEnStock(ipad)).toEqual({ principal: "S1", mas: 1, todas: ["S1", "S3"] });
    expect(seriesEnStock(ipad, "s3")).toEqual({ principal: "S3", mas: 1, todas: ["S3", "S1"] });
  });
  it("por cantidad no tiene series", () => {
    expect(seriesEnStock(funda)).toEqual({ mas: 0, todas: [] });
  });
});
