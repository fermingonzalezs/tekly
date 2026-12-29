import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("server-only", () => ({}));
// `cache` solo existe en el React de los Server Components.
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

const { HERRAMIENTAS } = await import("./index");

describe("catálogo del conector", () => {
  it("nombres únicos y válidos para MCP", () => {
    const nombres = HERRAMIENTAS.map((h) => h.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
    for (const n of nombres) expect(n).toMatch(/^[a-z_]{1,64}$/);
  });
  it("todos los esquemas se pueden publicar", () => {
    for (const h of HERRAMIENTAS) {
      expect(z.toJSONSchema(h.esquema, { io: "input" }), h.nombre).toMatchObject({ type: "object" });
    }
  });
  it("lo que borra es solo de admin (salvo conciliar) y muestra vista previa", () => {
    const borran = HERRAMIENTAS.filter((h) => /^(eliminar|dar_de_baja)/.test(h.nombre));
    expect(borran.length).toBeGreaterThan(8);
    for (const h of borran) {
      expect(h, h.nombre).toMatchObject({ escribe: true, destructiva: true, roles: ["admin"] });
    }
  });
  it("cajas, compras y cuentas corrientes no son para un vendedor", () => {
    for (const h of HERRAMIENTAS) {
      if (/caja|compra|corriente|concilia/.test(h.nombre)) expect(h.roles, h.nombre).not.toContain("vendedor");
      if (/caja|compra|corriente|concilia/.test(h.nombre)) expect(h.roles, h.nombre).toBeDefined();
    }
  });
});
