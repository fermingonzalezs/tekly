import { describe, expect, it } from "vitest";
import {
  NOVEDADES,
  novedadesDeCampanita,
  novedadesDelCartel,
  novedadesPara,
  type LecturaNovedades,
  type Novedad,
} from "@/lib/novedades";

const lista: Novedad[] = [
  { numero: 3, fecha: "2026-12-20", titulo: "C", cartel: true, puntos: [{ titulo: "ganancia", texto: "x", roles: ["admin"] }] },
  { numero: 2, fecha: "2026-12-10", titulo: "B", cartel: true, puntos: [{ titulo: "p", texto: "x" }, { titulo: "costo", texto: "x", roles: ["tecnico"] }] },
  { numero: 1, fecha: "2026-11-01", titulo: "A", cartel: false, puntos: [{ titulo: "p", texto: "x" }] },
];
const lectura: LecturaNovedades = { vistas: 0, cartelAt: null, usuarioDesde: "2026-01-01T12:00:00Z" };
const admin = { roles: ["admin"] as const };
const vendedor = { roles: ["vendedor"] as const };
const ahora = new Date("2026-12-21T12:00:00Z");

describe("novedadesPara", () => {
  it("cada rol recibe solo sus puntos", () => {
    const v = novedadesPara(vendedor, lectura, lista);
    expect(v.map((n) => n.numero)).toEqual([2, 1]);
    expect(v[0].puntos.map((p) => p.titulo)).toEqual(["p"]);
    expect(novedadesPara(admin, lectura, lista)[1].puntos).toHaveLength(2);
  });

  it("lo leído y lo anterior al alta del usuario no es nuevo", () => {
    const nuevas = (l?: LecturaNovedades) =>
      novedadesPara(admin, l, lista).filter((n) => n.nueva).map((n) => n.numero);
    expect(nuevas({ ...lectura, vistas: 2 })).toEqual([3]);
    expect(nuevas({ ...lectura, usuarioDesde: "2026-12-10T12:00:00Z" })).toEqual([3]);
    expect(nuevas(undefined)).toEqual([]);
  });
});

describe("cartel y campanita", () => {
  const todas = novedadesPara(admin, lectura, lista);

  it("junta en uno solo todas las importantes sin leer", () => {
    expect(novedadesDelCartel(todas, null, ahora).map((n) => n.numero)).toEqual([3, 2]);
  });

  it("no hay dos carteles en la misma semana", () => {
    expect(novedadesDelCartel(todas, "2026-12-16T12:00:00Z", ahora)).toEqual([]);
    expect(novedadesDelCartel(todas, "2026-12-14T11:00:00Z", ahora)).toHaveLength(2);
  });

  it("la campanita guarda un mes de leídas y todas las nuevas", () => {
    const leidas = novedadesPara(admin, { ...lectura, vistas: 3 }, lista);
    expect(novedadesDeCampanita(leidas, ahora).map((n) => n.numero)).toEqual([3, 2]);
    expect(novedadesDeCampanita(todas, ahora)).toHaveLength(3);
  });
});

describe("NOVEDADES", () => {
  it("números únicos y ordenados, la más nueva primero", () => {
    for (let i = 1; i < NOVEDADES.length; i++) {
      expect(NOVEDADES[i - 1].numero).toBeGreaterThan(NOVEDADES[i].numero);
      expect(NOVEDADES[i - 1].fecha >= NOVEDADES[i].fecha).toBe(true);
    }
  });

  it("un vendedor no recibe textos de ganancia, margen ni costo", () => {
    const texto = JSON.stringify(novedadesPara(vendedor, undefined).map((n) => [n.titulo, n.puntos]));
    expect(texto).not.toMatch(/ganancia|margen|costo/i);
  });
});
