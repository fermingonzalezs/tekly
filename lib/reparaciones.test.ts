import { describe, expect, it } from "vitest";
import { precioUsdDesde, rentabilidadTicket, usdAArs } from "./reparaciones";
import type { TicketServicio } from "./types";

const actual = (id: string) => ({ pantalla: 50, bateria: 20 } as Record<string, number>)[id];

describe("rentabilidadTicket", () => {
  it("resta el costo de los repuestos al precio total", () => {
    const servicios: TicketServicio[] = [
      { origen: "servicio", nombre: "Cambio de pantalla", precioUsd: 60 },
      { origen: "repuesto", repuestoId: "pantalla", nombre: "Pantalla", precioUsd: 80, cantidad: 1, costoUsd: 45 },
    ];
    const r = rentabilidadTicket(servicios, actual);
    expect(r.precioUsd).toBe(140);
    expect(r.costoUsd).toBe(45);
    expect(r.gananciaUsd).toBe(95);
    expect(r.margenPct).toBeCloseTo((95 / 140) * 100);
  });
  it("usa el costo congelado aunque el repuesto haya cambiado", () => {
    const r = rentabilidadTicket(
      [{ origen: "repuesto", repuestoId: "pantalla", nombre: "P", precioUsd: 80, costoUsd: 30 }],
      actual,
    );
    expect(r.costoUsd).toBe(30);
  });
  it("sin snapshot (ticket viejo) usa el costo actual, por cantidad", () => {
    const r = rentabilidadTicket(
      [{ origen: "repuesto", repuestoId: "bateria", nombre: "B", precioUsd: 30, cantidad: 2 }],
      actual,
    );
    expect(r.costoUsd).toBe(40);
  });
  it("cuenta los repuestos de costo desconocido", () => {
    const r = rentabilidadTicket(
      [{ origen: "repuesto", repuestoId: "x", nombre: "X", precioUsd: 10 }],
      actual,
    );
    expect(r.costoUsd).toBe(0);
    expect(r.sinCosto).toBe(1);
  });
  it("sin ítems no hay margen", () => {
    expect(rentabilidadTicket([]).margenPct).toBeNull();
  });
});

describe("precioUsdDesde / usdAArs", () => {
  it("en U$ guarda lo tipeado", () => {
    expect(precioUsdDesde(80, "usd", 1465)).toBe(80);
  });
  it("en pesos convierte a la cotización con 4 decimales", () => {
    expect(precioUsdDesde(85000, "ars", 1465)).toBe(58.0205);
  });
  it("vuelve a dar los pesos tipeados", () => {
    expect(usdAArs(precioUsdDesde(85000, "ars", 1465), 1465)).toBe(85000);
    expect(usdAArs(precioUsdDesde(12345, "ars", 1480), 1480)).toBe(12345);
  });
  it("rechaza montos o cotizaciones inválidos", () => {
    expect(precioUsdDesde(-1, "usd", 1465)).toBeNaN();
    expect(precioUsdDesde(1000, "ars", 0)).toBeNaN();
  });
});
