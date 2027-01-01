import { describe, expect, it } from "vitest";
import { REGLAS, contarPocos, muestras, nivelMuestra, textoMuestra } from "./analiticas-muestra";

describe("muestra mínima de un gráfico", () => {
  it("distingue vacío, pocos datos y suficientes en el borde del mínimo", () => {
    const min = REGLAS.productos.minimo;
    expect(nivelMuestra({ id: "productos", tiene: 0 })).toBe("vacio");
    expect(nivelMuestra({ id: "productos", tiene: 1 })).toBe("pocos");
    expect(nivelMuestra({ id: "productos", tiene: min - 1 })).toBe("pocos");
    expect(nivelMuestra({ id: "productos", tiene: min })).toBe("ok");
  });

  it("arma el texto en singular y plural, y nombra el período solo si el gráfico lo respeta", () => {
    expect(textoMuestra({ id: "vendedores", tiene: 1 })).toBe(
      "Hay 1 venta en este período. Con 10 o más se lee bien.",
    );
    expect(textoMuestra({ id: "tendencia", tiene: 2 })).toBe(
      "Hay 2 meses con ventas. Con 3 o más se lee bien.",
    );
    expect(textoMuestra({ id: "vendedores", tiene: 0 })).toBe("Sin ventas en este período.");
  });

  it("cuenta los que tienen pocos, no los vacíos", () => {
    expect(contarPocos(muestras({ vendedores: 3, productos: 0, canales: 50, modalidad: 2 }))).toBe(2);
  });
});
