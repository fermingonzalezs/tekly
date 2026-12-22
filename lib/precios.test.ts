import { describe, expect, it } from "vitest";
import {
  diferenciaDeVenta,
  precioOtroUsd,
  errorDiferencia,
  textoDiferencia,
  errorPrecioFinal,
  precioMayoristaDe,
  precioSegunModalidad,
} from "./precios";

describe("precioMayoristaDe", () => {
  it("el de la unidad gana al de la variante", () => {
    expect(precioMayoristaDe({ precioMayoristaUsd: 700 }, { precioMayoristaUsd: 750 })).toBe(700);
  });
  it("sin propio usa el de la variante; sin ninguno, null", () => {
    expect(precioMayoristaDe({ precioMayoristaUsd: null }, { precioMayoristaUsd: 750 })).toBe(750);
    expect(precioMayoristaDe({}, undefined)).toBeNull();
    expect(precioMayoristaDe({ precioMayoristaUsd: null }, { precioMayoristaUsd: null })).toBeNull();
  });
  it("0 es un precio válido, no «sin dato»", () => {
    expect(precioMayoristaDe({ precioMayoristaUsd: 0 }, { precioMayoristaUsd: 750 })).toBe(0);
  });
});

describe("precioSegunModalidad", () => {
  it("minorista siempre el de lista", () => {
    expect(precioSegunModalidad(900, 750, "minorista")).toBe(900);
  });
  it("mayorista usa el mayorista si hay, si no el de lista", () => {
    expect(precioSegunModalidad(900, 750, "mayorista")).toBe(750);
    expect(precioSegunModalidad(900, null, "mayorista")).toBe(900);
  });
});

describe("errorPrecioFinal", () => {
  it("cualquier precio ≥ 0 (lo elige cualquier rol)", () => {
    expect(errorPrecioFinal("iPhone 15", 640)).toBeNull();
    expect(errorPrecioFinal("iPhone 15", 0)).toBeNull();
    expect(errorPrecioFinal("iPhone 15", -1)).toMatch(/no es válido/);
    expect(errorPrecioFinal("iPhone 15", Number.NaN)).toMatch(/no es válido/);
  });
});

describe("diferencia de la venta (firmada)", () => {
  it("faltante positivo, sobrante negativo, centavos", () => {
    expect(diferenciaDeVenta(1000, 950.004)).toBe(50);
    expect(diferenciaDeVenta(1000, 1200)).toBe(-200);
    expect(diferenciaDeVenta(1000, 1000.001)).toBe(0);
  });
  it("cobro completo: sin error aunque no se acepte nada", () => {
    expect(errorDiferencia({ totalUsd: 1000, cobradoUsd: 1000, aceptadaUsd: 0 })).toBeNull();
  });
  it("faltante o sobrante: solo pasa si se aceptó exactamente ese monto", () => {
    expect(errorDiferencia({ totalUsd: 1000, cobradoUsd: 950, aceptadaUsd: 50 })).toMatch(/Faltan U\$ 50 por cobrar/);
    expect(errorDiferencia({ totalUsd: 1000, cobradoUsd: 950, aceptadaUsd: 0 })).toMatch(/pasalo a descuento/);
    expect(errorDiferencia({ totalUsd: 1000, cobradoUsd: 1100, aceptadaUsd: -100 })).toBeNull();
    expect(errorDiferencia({ totalUsd: 1000, cobradoUsd: 1100, aceptadaUsd: 0 })).toMatch(/no coinciden/);
  });
  it("texto para el aviso", () => {
    expect(textoDiferencia(50)).toBe("Faltan U$ 50");
    expect(textoDiferencia(-20)).toBe("Sobran U$ 20");
  });
});

describe("precioOtroUsd", () => {
  it("convierte el precio fijo en pesos con la cotización", () => {
    expect(precioOtroUsd({ precioUsd: 4, precioArs: 5000 }, 1465)).toBe(3.41);
  });
  it("sin precio en pesos (o sin cotización) usa el de dólares", () => {
    expect(precioOtroUsd({ precioUsd: 4 }, 1465)).toBe(4);
    expect(precioOtroUsd({ precioUsd: 4, precioArs: null }, 1465)).toBe(4);
    expect(precioOtroUsd({ precioUsd: 4, precioArs: 5000 }, 0)).toBe(4);
  });
});
