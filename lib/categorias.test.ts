import { describe, expect, it } from "vitest";
import {
  CATEGORIAS_DEFAULT,
  categoriasConPestana,
  categoriasEnOtros,
  errorCategoria,
  garantiaDeCategoria,
  indiceColorCategoria,
  moverCategoria,
  nombreTipo,
  resolverCategoria,
  singular,
} from "./categorias";
import type { CategoriaInventario } from "./types";

const conNombres = (cel: string, nb: string): CategoriaInventario[] =>
  CATEGORIAS_DEFAULT.map((c) =>
    c.tipo === "celular" ? { ...c, nombre: cel } : c.tipo === "notebook" ? { ...c, nombre: nb } : c,
  );

describe("nombreTipo", () => {
  it("usa el nombre que eligió la tienda, en plural o singular", () => {
    const cats = conNombres("iPhones", "MacBooks");
    expect(nombreTipo(cats, "celular")).toBe("iPhones");
    expect(nombreTipo(cats, "notebook", { singular: true })).toBe("MacBook");
    expect(nombreTipo(CATEGORIAS_DEFAULT, "celular", { singular: true })).toBe("Celular");
  });
  it("sin categorías cae a los nombres de siempre", () => {
    expect(nombreTipo([], "notebook")).toBe("Notebooks");
  });
});

describe("singular", () => {
  it("saca la s final o el «es»", () => {
    expect(singular("Celulares")).toBe("Celular");
    expect(singular("Notebooks")).toBe("Notebook");
    expect(singular("Equipos")).toBe("Equipo");
    expect(singular("iPhones")).toBe("iPhone");
    expect(singular("Cargadores")).toBe("Cargador");
    expect(singular("Stock")).toBe("Stock");
  });
});

describe("pestañas", () => {
  it("con pestaña propia van aparte; el resto (y las desactivadas) dentro de Otros", () => {
    const cats = CATEGORIAS_DEFAULT.map((c) =>
      c.clave === "watch" ? { ...c, activa: false } : c.clave === "tablet" ? { ...c, enPestana: true } : c,
    );
    expect(categoriasConPestana(cats).map((c) => c.clave)).toEqual(["ipad", "airpods", "tablet"]);
    expect(categoriasEnOtros(cats).map((c) => c.clave)).toEqual(["watch", "accesorio", "otro"]);
  });
});

describe("resolverCategoria", () => {
  it("por id o por la clave vieja de Difusión", () => {
    const cats = CATEGORIAS_DEFAULT.map((c) => ({ ...c, id: "uuid-" + c.clave }));
    expect(resolverCategoria(cats, "uuid-ipad")?.nombre).toBe("iPad");
    expect(resolverCategoria(cats, "airpods")?.nombre).toBe("AirPods");
    expect(resolverCategoria(cats, "no-existe")).toBeUndefined();
  });
});

describe("errorCategoria", () => {
  it("nombre obligatorio, único sin mayúsculas ni espacios, y con tope", () => {
    expect(errorCategoria({ nombre: "  " }, CATEGORIAS_DEFAULT)).toMatch(/nombre/);
    expect(errorCategoria({ nombre: " ipad " }, CATEGORIAS_DEFAULT)).toMatch(/Ya hay/);
    expect(errorCategoria({ nombre: "iPad" }, CATEGORIAS_DEFAULT, "ipad")).toBeNull();
    expect(errorCategoria({ nombre: "x".repeat(41) }, CATEGORIAS_DEFAULT)).toMatch(/40/);
    expect(errorCategoria({ nombre: "Parlantes" }, CATEGORIAS_DEFAULT)).toBeNull();
  });
});

describe("moverCategoria", () => {
  it("intercambia con la vecina y renumera desde 10", () => {
    const r = moverCategoria(CATEGORIAS_DEFAULT, "airpods", -1);
    expect(r.slice(0, 2)).toEqual([
      { id: "airpods", orden: 10 },
      { id: "ipad", orden: 11 },
    ]);
    expect(moverCategoria(CATEGORIAS_DEFAULT, "ipad", -1)).toEqual([]);
  });
});

describe("garantía y color", () => {
  it("garantía propia, si no la del negocio", () => {
    expect(garantiaDeCategoria({ garantia: "3 meses" }, "6 meses")).toBe("3 meses");
    expect(garantiaDeCategoria({ garantia: "" }, "6 meses")).toBe("6 meses");
    expect(garantiaDeCategoria(undefined, "")).toBe("—");
  });
  it("color estable por posición entre las de Otros", () => {
    expect(indiceColorCategoria(CATEGORIAS_DEFAULT, "ipad")).toBe(0);
    expect(indiceColorCategoria(CATEGORIAS_DEFAULT, "otro")).toBe(5);
  });
});
