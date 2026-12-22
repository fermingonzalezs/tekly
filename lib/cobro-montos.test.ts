import { describe, expect, it } from "vitest";
import { montoDeTexto, textoDeMonto } from "./precios";
import { descuentoEnUsd } from "./ventas";

describe("montos escritos a mano", () => {
  it("lee miles y decimales", () => {
    expect(montoDeTexto("1150")).toBe(1150);
    expect(montoDeTexto("1.150")).toBe(1150);
    expect(montoDeTexto("100.000")).toBe(100000);
    expect(montoDeTexto("58,65")).toBe(58.65);
    expect(montoDeTexto("58.5")).toBe(58.5);
    expect(montoDeTexto("1.150,5")).toBe(1150.5);
    expect(montoDeTexto("")).toBe(0);
    expect(montoDeTexto("12,")).toBe(12);
  });
  it("ida y vuelta", () => {
    for (const n of [5, 850, 1150, 58.65, 1234567.5]) expect(montoDeTexto(textoDeMonto(n))).toBe(n);
    expect(textoDeMonto(1150)).toBe("1.150");
    expect(textoDeMonto(58.5)).toBe("58,50");
    expect(textoDeMonto(0)).toBe("");
  });
});

describe("descuentoEnUsd", () => {
  it("dólares, pesos (con la cotización) y porcentaje", () => {
    expect(descuentoEnUsd("usd", 50, 2000, 1705)).toBe(50);
    expect(descuentoEnUsd("ars", 100000, 2000, 1705)).toBe(58.65);
    expect(descuentoEnUsd("pct", 10, 2000, 1705)).toBe(200);
  });
  it("pesos sin cotización no descuenta", () => {
    expect(descuentoEnUsd("ars", 100000, 2000, 0)).toBe(0);
  });
});
