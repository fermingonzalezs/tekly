import { describe, expect, it } from "vitest";
import {
  coincideCelular,
  coincideNotebook,
  coincideRepuesto,
  pestanaConResultados,
  resultadosPorPestana,
  type PestanaInventario,
} from "./inventario-busqueda";
import type { OtroItem } from "./types";

const celulares = [
  { modelo: "IPHONE 13", color: "AZUL", imei: "356789012345678" },
  { modelo: "IPHONE 15 PRO", color: "NEGRO", imei: "351111111111111" },
];
const notebooks = [{ modelo: "MACBOOK AIR M2", numeroSerie: "C02XY12345", cpu: "M2" }];
const repuestos = [
  { nombre: "Pantalla", sku: "PAN-13", modelo: "IPHONE 13", proveedor: "Proveedor A" },
];
const otros = [
  {
    id: "o1",
    nombre: "IPAD 10",
    categoriaId: "ipad",
    precioUsd: 400,
    serializado: true,
    unidades: [{ serial: "DMP-123", costoUsd: 300 }],
  },
  {
    id: "o2",
    nombre: "FUNDA IPHONE 13",
    categoriaId: "accesorio",
    precioUsd: 15,
    serializado: false,
    cantidad: 5,
    costoUsd: 3,
  },
] as OtroItem[];
const datos = { celulares, notebooks, repuestos, otros };

describe("coincide*", () => {
  it("sin búsqueda, todo coincide", () => {
    expect(coincideCelular(celulares[0], "  ")).toBe(true);
    expect(coincideNotebook(notebooks[0], "")).toBe(true);
    expect(coincideRepuesto(repuestos[0], "")).toBe(true);
  });
  it("sin distinguir mayúsculas y por serie con espacios/guiones", () => {
    expect(coincideCelular(celulares[0], "iphone 13")).toBe(true);
    expect(coincideCelular(celulares[0], "3567 8901")).toBe(true);
    expect(coincideNotebook(notebooks[0], "c02-xy")).toBe(true);
    expect(coincideRepuesto(repuestos[0], "pan-13")).toBe(true);
    expect(coincideCelular(celulares[1], "azul")).toBe(false);
  });
});

describe("resultadosPorPestana", () => {
  it("cuenta por pestaña, separando las categorías con pestaña propia del resto", () => {
    const r = resultadosPorPestana(datos, "iphone 13", ["ipad"]);
    expect(Object.fromEntries(r)).toEqual({
      celulares: 1,
      notebooks: 0,
      "cat-ipad": 0,
      repuestos: 1,
      otros: 1,
    });
  });
  it("una categoría sin pestaña propia cae en «otros»", () => {
    const r = resultadosPorPestana(datos, "ipad", []);
    expect(r.get("otros")).toBe(1);
    expect(r.has("cat-ipad")).toBe(false);
  });
  it("encuentra unidades de Otros por serie", () => {
    expect(resultadosPorPestana(datos, "dmp123", ["ipad"]).get("cat-ipad")).toBe(1);
  });
});

describe("pestanaConResultados", () => {
  const r = (o: Record<string, number>) => new Map(Object.entries(o)) as Map<PestanaInventario, number>;
  it("salta si hay una sola pestaña con resultados y la activa no tiene", () => {
    expect(pestanaConResultados(r({ celulares: 0, notebooks: 2, repuestos: 0 }), "celulares")).toBe("notebooks");
  });
  it("no salta si la activa tiene resultados", () => {
    expect(pestanaConResultados(r({ celulares: 1, notebooks: 2 }), "celulares")).toBeNull();
  });
  it("no salta si los resultados están repartidos o no hay ninguno", () => {
    expect(pestanaConResultados(r({ celulares: 0, notebooks: 2, otros: 1 }), "celulares")).toBeNull();
    expect(pestanaConResultados(r({ celulares: 0, notebooks: 0 }), "celulares")).toBeNull();
  });
});
