import { describe, expect, it } from "vitest";
import { fechaISOAR, fmtDayMonth, fmtFechaHora, fmtMonthYear, fmtTime, fmtUsd1, nombrePropio } from "./format";

// Timestamps como los devuelve Supabase (UTC). Argentina = UTC-3.
describe("fechas en hora argentina", () => {
  it("la hora sale en Argentina, no en UTC", () => {
    expect(fmtTime("2026-12-02T21:09:55.99+00:00")).toBe("18:09");
  });

  it("después de las 21 h sigue siendo el mismo día en Argentina", () => {
    const ts = "2026-12-03T01:30:00+00:00"; // 02/12 22:30 en Argentina
    expect(fechaISOAR(ts)).toBe("2026-12-02");
    expect(fmtDayMonth(ts)).toBe("02 dic");
    expect(fmtFechaHora(ts)).toBe("02/12/2026 22:30");
  });

  it("el cambio de mes también", () => {
    expect(fmtMonthYear("2027-01-01T02:00:00Z")).toBe("dic 2026");
  });

  it("una fecha sola (columna date) se toma tal cual", () => {
    expect(fechaISOAR("2026-12-02")).toBe("2026-12-02");
    expect(fmtDayMonth("2026-12-02")).toBe("02 dic");
  });
});

describe("nombrePropio", () => {
  it("pasa de MAYÚSCULA a nombre propio", () => {
    expect(nombrePropio("MARIA PAZ LOPEZ")).toBe("Maria Paz Lopez");
    expect(nombrePropio("JUAN DE LA TORRE")).toBe("Juan de la Torre");
    expect(nombrePropio("ÑANDÚ GARCÍA-RUIZ")).toBe("Ñandú García-Ruiz");
    expect(nombrePropio("DEL VALLE")).toBe("Del Valle");
  });
});

describe("fmtUsd1", () => {
  it("siempre un decimal, coma decimal y punto de miles", () => {
    expect(fmtUsd1(590)).toBe("U$ 590,0");
    expect(fmtUsd1(1590.46)).toBe("U$ 1.590,5");
    expect(fmtUsd1(72.04)).toBe("U$ 72,0");
  });
});
