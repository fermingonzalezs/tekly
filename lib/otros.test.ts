import { describe, expect, it } from "vitest";
import {
  ESTADOS_UNIDAD_OTRO,
  cambiarCondicionOtro,
  cambiarEstadoUnidad,
  coincideEstadoOtro,
  conservarEstados,
  otroCantidad,
  otroCostoPromedio,
  otroValorStock,
  seriesOcupadasOtros,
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

const ipad = (unidades: { serial: string; estado?: string; costoUsd?: number }[]): OtroItem =>
  ({
    id: "o9", nombre: "iPad", categoriaId: "ipad", precioUsd: 500, serializado: true,
    unidades: unidades.map((u) => ({ costoUsd: 300, ...u })),
  }) as OtroItem;

describe("estado de una unidad", () => {
  it("«Vendido» no está entre los que se eligen", () => {
    expect(ESTADOS_UNIDAD_OTRO).not.toContain("vendido");
    expect(cambiarEstadoUnidad(ipad([{ serial: "A" }]), "A", "vendido").ok).toBe(false);
  });
  it("cambia solo esa unidad y dice cómo estaba", () => {
    const r = cambiarEstadoUnidad(ipad([{ serial: "A" }, { serial: "B" }]), "B", "extraviado");
    expect(r.ok && r.anterior).toBe("disponible");
    expect(r.ok && r.unidades.map((u) => u.estado)).toEqual([undefined, "extraviado"]);
  });
  it("una vendida no se toca, y la misma serie reingresada sí", () => {
    expect(cambiarEstadoUnidad(ipad([{ serial: "A", estado: "vendido" }]), "A", "disponible").ok).toBe(false);
    const r = cambiarEstadoUnidad(ipad([{ serial: "A", estado: "vendido" }, { serial: "A" }]), "A", "deposito");
    expect(r.ok && r.unidades.map((u) => u.estado)).toEqual(["vendido", "deposito"]);
  });
  it("serie inexistente, estado inventado o producto por cantidad: error", () => {
    expect(cambiarEstadoUnidad(ipad([]), "A", "disponible").ok).toBe(false);
    expect(cambiarEstadoUnidad(ipad([{ serial: "A" }]), "A", "x" as never).ok).toBe(false);
    expect(cambiarEstadoUnidad(funda, "A", "disponible").ok).toBe(false);
  });
  it("se vende disponible, en depósito o reservado; el resto no", () => {
    const vende = (estado: string) =>
      movimientoStockOtro(ipad([{ serial: "A", estado }]), { cantidad: 1, serial: "A" }, "egreso").ok;
    expect(["disponible", "deposito", "reservado"].every(vende)).toBe(true);
    expect(["en_revision", "extraviado", "fallado", "vendido"].some(vende)).toBe(false);
  });
  it("con la serie repetida, vender y devolver miran la unidad correcta", () => {
    const o = ipad([{ serial: "A", estado: "vendido" }, { serial: "A" }]);
    const r = movimientoStockOtro(o, { cantidad: 1, serial: "A" }, "egreso");
    expect(r.ok && "unidades" in r.patch && r.patch.unidades[1].estado).toBe("vendido");
  });
  it("guardar el formulario no pisa el estado que tiene la base", () => {
    const base = [{ serial: "A", costoUsd: 1, estado: "vendido" as const }, { serial: "B", costoUsd: 1 }];
    const pantalla = [
      { serial: "A", costoUsd: 2 },
      { serial: "B", costoUsd: 1, estado: "reservado" as const },
      { serial: "C", costoUsd: 3 },
    ];
    expect(conservarEstados(base, pantalla)).toEqual([
      { serial: "A", costoUsd: 2, estado: "vendido" },
      { serial: "B", costoUsd: 1 },
      { serial: "C", costoUsd: 3 },
    ]);
  });
  it("lo vendido y lo extraviado no cuentan como stock", () => {
    const o = ipad([
      { serial: "A", costoUsd: 100 },
      { serial: "B", costoUsd: 200, estado: "fallado" },
      { serial: "C", costoUsd: 900, estado: "vendido" },
      { serial: "D", costoUsd: 900, estado: "extraviado" },
    ]);
    expect(otroCantidad(o)).toBe(2);
    expect(otroValorStock(o)).toBe(300);
    expect(otroCostoPromedio(o)).toBe(150);
  });
  it("filtro por estado", () => {
    expect(coincideEstadoOtro(ipad([{ serial: "A" }]), "disponible")).toBe(true);
    expect(coincideEstadoOtro(ipad([{ serial: "A" }]), "fallado")).toBe(false);
    expect(coincideEstadoOtro(funda, "disponible")).toBe(true);
    expect(coincideEstadoOtro(funda, "reservado")).toBe(false);
  });
  it("series ocupadas: todas menos las vendidas", () => {
    expect(seriesOcupadasOtros([funda, ipad([{ serial: "A" }, { serial: "B", estado: "vendido" }])])).toEqual(["A"]);
  });
});

describe("cambiarCondicionOtro", () => {
  const conBateria = {
    ...airpods,
    unidades: [
      { serial: "A1", costoUsd: 120, condicion: "B", bateria: 80 },
      { serial: "A2", costoUsd: 120, estado: "vendido" },
    ],
  } as OtroItem;

  it("por cantidad cambia la del producto, aunque no tenga stock", () => {
    expect(cambiarCondicionOtro({ ...funda, cantidad: 0 } as OtroItem, "A")).toEqual({
      ok: true,
      anterior: "",
      patch: { condicion: "A" },
    });
  });
  it("serializado cambia solo esa unidad; NUEVO borra la batería", () => {
    const r = cambiarCondicionOtro(conBateria, "NUEVO", "A1");
    expect(r.ok && "unidades" in r.patch && r.patch.unidades[0]).toMatchObject({ condicion: "NUEVO", bateria: undefined });
    expect(r.ok && r.anterior).toBe("B");
  });
  it("rechaza vendidas, series que no existen y condiciones inventadas", () => {
    expect(cambiarCondicionOtro(conBateria, "A", "A2").ok).toBe(false);
    expect(cambiarCondicionOtro(conBateria, "A", "ZZ").ok).toBe(false);
    expect(cambiarCondicionOtro(funda, "ROTO").ok).toBe(false);
  });
});
