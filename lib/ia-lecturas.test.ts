import { describe, expect, it } from "vitest";
import {
  IA_LECTURAS_POR_ENTIDAD,
  IA_MAX_CARACTERES,
  cupoIaCompra,
  etiquetaCupoIaCompra,
  etiquetaLecturasRestantes,
  lecturasRestantes,
  validarTextoIa,
} from "./ia-lecturas";

describe("lecturasRestantes", () => {
  it("una lectura por tipo, nunca negativo", () => {
    expect(lecturasRestantes(0)).toBe(IA_LECTURAS_POR_ENTIDAD);
    expect(lecturasRestantes(1)).toBe(0);
    expect(lecturasRestantes(5)).toBe(0);
  });
  it("sin límite si la organización lo tiene activado", () => {
    expect(lecturasRestantes(7, true)).toBe(Number.POSITIVE_INFINITY);
    expect(etiquetaLecturasRestantes(Number.POSITIVE_INFINITY)).toBe("Lecturas sin límite");
    expect(etiquetaLecturasRestantes(1)).toBe("1 lectura disponible");
  });
});

describe("validarTextoIa", () => {
  it("rechaza vacío y textos más largos que el máximo", () => {
    expect(validarTextoIa("   ")).not.toBeNull();
    expect(validarTextoIa("x".repeat(IA_MAX_CARACTERES + 1))).not.toBeNull();
    expect(validarTextoIa("iPhone 13 128GB azul")).toBeNull();
  });
});

describe("cupoIaCompra", () => {
  it("cuenta por mes según el plan, nunca negativo", () => {
    expect(cupoIaCompra("starter", 2)).toEqual({ usadas: 2, max: 30, restantes: 28 });
    expect(cupoIaCompra("business", 150).restantes).toBe(0);
    expect(etiquetaCupoIaCompra(cupoIaCompra("starter", 2))).toBe("Te quedan 28 de 30 lecturas este mes");
  });
  it("sin límite si la organización lo tiene activado", () => {
    expect(cupoIaCompra("starter", 99, true).restantes).toBe(Number.POSITIVE_INFINITY);
    expect(etiquetaCupoIaCompra(cupoIaCompra("starter", 99, true))).toBe("Lecturas sin límite");
  });
});
