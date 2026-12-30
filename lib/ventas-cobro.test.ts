import { describe, expect, it } from "vitest";
import { errorCobro, partesSegunLista, preciosPorCobro, redondearSuma } from "@/lib/ventas";

const iphone = { detalle: "iPhone", cantidad: 1, precioUsd: 850 };
const mac = { detalle: "MacBook", cantidad: 1, precioUsd: 1150 };
const fundas = { detalle: "Funda", cantidad: 3, precioUsd: 20 };
const regalo = { detalle: "Templado", cantidad: 1, precioUsd: 0, regalo: true };

describe("redondearSuma", () => {
  it("conserva la suma", () => {
    expect(redondearSuma([33.33, 33.33, 33.34])).toEqual([33, 33, 34]);
    expect(redondearSuma([-1.5, 3.5])).toEqual([-1, 3]);
  });
});

describe("partesSegunLista", () => {
  it("usa precio × cantidad y deja afuera los regalos", () => {
    expect(partesSegunLista([{ cantidad: 1, precioUsd: 60 }, { cantidad: 2, precioUsd: 20 }, regalo])).toEqual([0.6, 0.4, 0]);
  });
  it("sin ningún precio de lista, partes iguales", () => {
    expect(partesSegunLista([{ cantidad: 1, precioUsd: 0 }, { cantidad: 1, precioUsd: 0 }])).toEqual([0.5, 0.5]);
  });
});

describe("preciosPorCobro · separado", () => {
  it("suma los varios pagos de cada producto", () => {
    const r = preciosPorCobro(
      [iphone, mac],
      [{ montoUsd: 500, item: 0 }, { montoUsd: 350, item: 0 }, { montoUsd: 1100, item: 1 }],
      "separado",
    );
    expect(r.valores).toEqual([850, 1100]);
    expect(r.items.map((i) => [i.precioUsd, i.precioListaUsd])).toEqual([[850, undefined], [1100, 1150]]);
    expect([r.totalUsd, r.ajusteUsd, r.diferenciaUsd]).toEqual([1950, 50, 0]);
  });
  it("reparte lo general (seña, canje, vuelto) según la lista", () => {
    const r = preciosPorCobro(
      [iphone, mac],
      [{ montoUsd: 750, item: 0 }, { montoUsd: 1035, item: 1 }, { montoUsd: 300 }, { montoUsd: -100 }],
      "separado",
    );
    expect(r.valores).toEqual([835, 1150]);
  });
  it("lo cobrado de más queda como diferencia negativa", () => {
    const r = preciosPorCobro([iphone], [{ montoUsd: 900, item: 0 }], "separado");
    expect([r.totalUsd, r.ajusteUsd, r.diferenciaUsd]).toEqual([900, -50, -50]);
  });
  it("los centavos de cobrar en pesos no son ni descuento ni sobrante", () => {
    const r = preciosPorCobro([iphone], [{ montoUsd: 850.146, item: 0 }], "separado");
    expect([r.totalUsd, r.ajusteUsd, r.diferenciaUsd]).toEqual([850.15, 0, 0]);
    expect(r.items[0].precioListaUsd).toBeUndefined();
  });
  it("un pago apuntado a un regalo se reparte entre los que se cobran", () => {
    expect(preciosPorCobro([iphone, regalo], [{ montoUsd: 850, item: 1 }], "separado").valores).toEqual([850, 0]);
  });
});

describe("preciosPorCobro · junto", () => {
  it("reparte todo según la lista, sin importar el ítem", () => {
    const r = preciosPorCobro([iphone, mac, regalo], [{ montoUsd: 1000, item: 0 }, { montoUsd: 900 }], "junto");
    expect(r.valores).toEqual([807.5, 1092.5, 0]);
    expect(r.items[2]).toMatchObject({ precioUsd: 0, regalo: true });
    expect(r.totalUsd).toBe(1900);
  });
  it("con cantidades, precio × cantidad cierra con el total", () => {
    const r = preciosPorCobro([iphone, fundas], [{ montoUsd: 877.77 }], "junto");
    const suma = r.items.reduce((a, i) => a + i.precioUsd * i.cantidad, 0);
    expect(suma).toBeCloseTo(877.77, 4);
    expect(r.valores[0] + r.valores[1]).toBeCloseTo(877.77, 6);
  });
});

describe("errorCobro", () => {
  it("avisa qué producto quedó sin cobrar", () => {
    expect(errorCobro([iphone, mac], [850, 0], "separado")).toBe("Falta cobrar «MacBook»");
    expect(errorCobro([iphone, regalo], [850, 0], "separado")).toBeNull();
  });
  it("en junto, un producto sin precio de lista no se puede repartir", () => {
    const servicio = { detalle: "Limpieza", cantidad: 1, precioUsd: 0 };
    const items = [iphone, servicio];
    const { valores } = preciosPorCobro(items, [{ montoUsd: 850 }], "junto");
    expect(errorCobro(items, valores, "junto")).toMatch(/no tiene precio de lista/);
  });
});
