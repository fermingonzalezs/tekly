import { describe, expect, it } from "vitest";
import {
  aCobrarAlEntregar,
  fechaRetiroISO,
  pagoDeSena,
  precioUsdDesde,
  rentabilidadTicket,
  senaDeTicket,
  usdAArs,
  type MovTicketRow,
} from "./reparaciones";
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

describe("fechaRetiroISO", () => {
  const ahora = new Date("2026-12-10T21:00:00Z"); // 18:00 AR
  it("convierte fecha y hora argentinas a UTC", () => {
    expect(fechaRetiroISO("2026-12-10", "15:30", ahora)).toBe("2026-12-10T18:30:00.000Z");
  });
  it("rechaza formatos inválidos y fechas futuras", () => {
    expect(fechaRetiroISO("10/12/2026", "15:30", ahora)).toBeNull();
    expect(fechaRetiroISO("2026-12-10", "", ahora)).toBeNull();
    expect(fechaRetiroISO("2026-12-11", "10:00", ahora)).toBeNull();
  });
});

describe("seña de un ticket", () => {
  const base: MovTicketRow = {
    id: "m1",
    caja_id: "c1",
    monto: 50000,
    cotizacion: 1250,
    conciliacion_id: null,
    etiqueta: "sena",
    medio_pago: "transferencia",
    cajas: { moneda: "ars" },
  };
  it("toma solo el movimiento con etiqueta seña y lo pasa a U$ con su cotización", () => {
    const s = senaDeTicket([{ ...base, id: "m0", etiqueta: null }, base]);
    expect(s?.movimientoId).toBe("m1");
    expect(s?.montoUsd).toBe(40);
    expect(senaDeTicket([{ ...base, etiqueta: null }])).toBeUndefined();
  });
  it("en dólares vale lo que entró; en pesos sin cotización, 0", () => {
    expect(senaDeTicket([{ ...base, monto: 30, cajas: { moneda: "usd" } }])?.montoUsd).toBe(30);
    expect(senaDeTicket([{ ...base, cotizacion: null }])?.montoUsd).toBe(0);
  });
  it("como pago no pierde los pesos y se descuenta al entregar", () => {
    const s = senaDeTicket([base])!;
    expect(pagoDeSena(s)).toMatchObject({ sena: true, montoUsd: 40, montoArs: 50000, caja: "ars" });
    expect(aCobrarAlEntregar(120, s)).toBe(80);
    expect(aCobrarAlEntregar(30, s)).toBe(0);
    expect(aCobrarAlEntregar(120, undefined)).toBe(120);
  });
});
