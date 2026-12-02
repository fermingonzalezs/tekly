import { describe, expect, it } from "vitest";
import { precargaDeTurno, puedePasarAVenta, senaEnUsd } from "./turno-venta";
import type { Celular, OtroItem, Turno } from "./types";

const cel = (id: string, estado: Celular["estado"]): Celular =>
  ({ id, modelo: "iPhone 13", almacenamiento: "128GB", color: "Negro", estado }) as Celular;

const airpods: OtroItem = {
  id: "o1",
  nombre: "AirPods Pro",
  categoriaId: "airpods",
  precioUsd: 200,
  serializado: true,
  unidades: [
    { serial: "A1", costoUsd: 120, estado: "reservado" },
    { serial: "A2", costoUsd: 120, estado: "vendido" },
  ],
} as OtroItem;
const funda: OtroItem = {
  id: "o2",
  nombre: "Funda",
  categoriaId: "accesorio",
  precioUsd: 15,
  serializado: false,
  cantidad: 0,
  costoUsd: 3,
};

const turno = (t: Partial<Turno> = {}): Turno =>
  ({
    id: "t1",
    fecha: "2026-12-01",
    dayOffset: 0,
    hora: "10:00",
    duracionMin: 30,
    atiendeId: null,
    atiende: null,
    cliente: "Ana",
    clienteId: "c1",
    tipo: "compra",
    estado: "confirmado",
    ticketId: null,
    ...t,
  }) as Turno;

describe("precargaDeTurno", () => {
  it("precarga celulares disponibles o reservados y avisa los vendidos", () => {
    const { precarga, afuera } = precargaDeTurno(
      turno({ celularIds: ["c-a", "c-b", "c-c"] }),
      { celulares: [cel("c-a", "reservado"), cel("c-b", "disponible"), cel("c-c", "vendido")], otros: [] },
      0,
    );
    expect(precarga.items).toEqual([
      { tipo: "celular", id: "c-a" },
      { tipo: "celular", id: "c-b" },
    ]);
    expect(afuera).toEqual(["iPhone 13 128GB Negro"]);
  });

  it("Otros: serial reservado entra, vendido queda afuera; por cantidad entra aunque el stock esté en 0 (el turno lo reservó)", () => {
    const { precarga, afuera } = precargaDeTurno(
      turno({
        itemsOtros: [
          { otroId: "o1", nombre: "AirPods Pro", precioUsd: 200, serial: "A1" },
          { otroId: "o1", nombre: "AirPods Pro", precioUsd: 200, serial: "A2" },
          { otroId: "o2", nombre: "Funda", precioUsd: 15, cantidad: 2 },
          { otroId: "borrado", nombre: "Cargador", precioUsd: 10, cantidad: 1 },
        ],
      }),
      { celulares: [], otros: [airpods, funda] },
      0,
    );
    expect(precarga.items).toEqual([
      { tipo: "otro", id: "o1", serial: "A1", cantidad: 1 },
      { tipo: "otro", id: "o2", cantidad: 2 },
    ]);
    expect(afuera).toEqual(["AirPods Pro (A2)", "Cargador"]);
  });

  it("cliente registrado o nuevo con el nombre; tienda y seña", () => {
    const a = precargaDeTurno(turno({ tiendaId: "tt" }), { celulares: [], otros: [] }, 50).precarga;
    expect(a.cliente).toEqual({ tipo: "existente", id: "c1", nombre: "Ana" });
    expect(a.tiendaId).toBe("tt");
    expect(a.turno).toEqual({ id: "t1", senaUsd: 50 });
    const b = precargaDeTurno(turno({ clienteId: null, cliente: " Juan " }), { celulares: [], otros: [] }, 0).precarga;
    expect(b.cliente).toEqual({ tipo: "nuevo", nombre: "Juan" });
  });
});

describe("senaEnUsd", () => {
  it("USD tal cual; pesos a la cotización guardada o la de respaldo", () => {
    expect(senaEnUsd({ monto: 100, cotizacion: null }, "usd", 1000)).toBe(100);
    expect(senaEnUsd({ monto: 150000, cotizacion: 1500 }, "ars", 1000)).toBe(100);
    expect(senaEnUsd({ monto: 100000, cotizacion: null }, "ars", 1000)).toBe(100);
    expect(senaEnUsd(undefined, "usd", 1000)).toBe(0);
  });
});

describe("puedePasarAVenta", () => {
  it("solo sin venta y sin cancelar / no vino", () => {
    expect(puedePasarAVenta({ estado: "confirmado" })).toBe(true);
    expect(puedePasarAVenta({ estado: "atendido" })).toBe(true);
    expect(puedePasarAVenta({ estado: "confirmado", ventaId: "v" })).toBe(false);
    expect(puedePasarAVenta({ estado: "cancelado" })).toBe(false);
    expect(puedePasarAVenta({ estado: "no_vino" })).toBe(false);
  });
});
