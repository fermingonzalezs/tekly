import { describe, expect, it } from "vitest";
import {
  mesDashboard,
  moverMes,
  ritmoDelMes,
  metricasDashboard,
  metricasEmpleado,
  objetivoDelMes,
  ticketsDeTecnico,
  tiempoRelativo,
  fechaCorta,
  ventaGananciaPorPeriodo,
  ventasPorRubro,
  ventasRecientes,
  avanceObjetivo,
  agendaDelLocal,
} from "@/lib/dashboard";
import type { Ticket, Turno, Venta, VentaItem } from "@/lib/types";

function venta(fechaISO: string, totalUsd: number, margenPct = 20, extra?: Partial<Venta>): Venta {
  return {
    id: "V-1",
    fecha: "",
    fechaISO,
    clienteId: "",
    cliente: "Cliente",
    vendedorId: "",
    vendedor: "Vendedor",
    items: [{ detalle: "Item", cantidad: 1, precioUsd: totalUsd }],
    totalUsd,
    pagos: [],
    margenPct,
    tipo: "venta",
    modalidad: "minorista",
    ...extra,
  };
}

function ticket(fechaISO: string, extra?: Partial<Ticket>): Ticket {
  return {
    id: 1,
    clienteId: "",
    cliente: "Cliente",
    equipo: "iPhone 13",
    imei: "",
    falla: "Pantalla",
    tecnicoId: null,
    tecnico: null,
    estado: "recibido",
    ingreso: "",
    fechaISO,
    presupuestoUsd: 0,
    servicios: [],
    ...extra,
  };
}

function turno(dayOffset: number, extra?: Partial<Turno>): Turno {
  return {
    id: "t-1",
    fecha: "2026-11-24",
    duracionMin: 30,
    atiendeId: null,
    atiende: null,
    dayOffset,
    hora: "10:00",
    cliente: "Cliente",
    clienteId: "",
    tipo: "deja",
    estado: "pendiente",
    ticketId: null,
    ...extra,
  };
}

describe("metricasDashboard", () => {
  it("calcula ventas/margen/ticket del mes y delta vs mes anterior", () => {
    const hoy = new Date(2026, 8, 14); // 14 sep 2026
    const ventas = [venta("2026-09-05", 100, 20), venta("2026-08-05", 50, 10)];
    const out = metricasDashboard({ ventas, ticketsAbiertos: 3, turnosHoy: 2, hoy });
    const porKey = Object.fromEntries(out.map((m) => [m.key, m]));
    expect(porKey.ventas.value).toBe("U$ 100");
    expect(porKey.ventas.delta).toBe(100); // 100 vs 50 = +100%
    expect(porKey.ventas.destacada).toBe(true);
    expect(porKey.abiertos.value).toBe("3");
    expect(porKey.turnos.value).toBe("2");
  });

  it("conteos puntuales sin delta (no fabrica un '+0.0%')", () => {
    const hoy = new Date(2026, 8, 14);
    const out = metricasDashboard({ ventas: [], ticketsAbiertos: 3, turnosHoy: 2, hoy });
    const porKey = Object.fromEntries(out.map((m) => [m.key, m]));
    expect(porKey.abiertos.delta).toBeUndefined();
    expect(porKey.turnos.delta).toBeUndefined();
  });

  it("sin ventas del mes anterior no hay delta (no fabrica una comparación)", () => {
    const hoy = new Date(2026, 8, 14);
    const out = metricasDashboard({ ventas: [venta("2026-09-05", 100)], ticketsAbiertos: 0, turnosHoy: 0, hoy });
    expect(out.find((m) => m.key === "ventas")!.delta).toBeUndefined();
  });

  it("compara contra el mismo tramo del mes anterior, no contra el mes entero", () => {
    const ventas = [venta("2026-09-05", 100), venta("2026-08-05", 50), venta("2026-08-25", 400)];
    const base = { ventas, ticketsAbiertos: 0, turnosHoy: 0 };
    const delta = (hoy: Date) =>
      metricasDashboard({ ...base, hoy }).find((m) => m.key === "ventas")!.delta;
    expect(delta(new Date(2026, 8, 14))).toBe(100); // 100 vs 50: la del 25 no entra
    expect(delta(new Date(2026, 8, 30))).toBeCloseTo(-77.8); // último día: mes completo (450)
  });

  it("margen ponderado por facturación (solo ítems con costo), '—' si no hay ninguno", () => {
    const hoy = new Date(2026, 8, 14);
    // 2 ventas del mes: 100 facturado con costo 50 (50%) y 20 sin costo.
    // Ponderado: (100-50) / 100 = 50% -- el ítem sin costo no infla el margen.
    const ventas = [
      venta("2026-09-05", 100, 20, {
        items: [{ detalle: "Item", cantidad: 1, precioUsd: 100, costoUsd: 50 }],
      }),
      venta("2026-09-06", 20, 20, {
        items: [{ detalle: "Item", cantidad: 1, precioUsd: 20 }],
      }),
      venta("2026-08-05", 50, 20, {
        items: [{ detalle: "Item", cantidad: 1, precioUsd: 50, costoUsd: 40 }],
      }),
    ];
    const out = metricasDashboard({ ventas, ticketsAbiertos: 0, turnosHoy: 0, hoy });
    const porKey = Object.fromEntries(out.map((m) => [m.key, m]));
    expect(porKey.margen.value).toBe("50,0%");
    expect(porKey.margen.delta).toBe(30); // 50% vs 20% del mes anterior
  });

  it("margen '—' y sin delta si ningún ítem tiene costo cargado", () => {
    const hoy = new Date(2026, 8, 14);
    const out = metricasDashboard({ ventas: [venta("2026-09-05", 100)], ticketsAbiertos: 0, turnosHoy: 0, hoy });
    const porKey = Object.fromEntries(out.map((m) => [m.key, m]));
    expect(porKey.margen.value).toBe("—");
    expect(porKey.margen.delta).toBeUndefined();
  });
});

describe("metricasEmpleado", () => {
  const hoy = new Date(2026, 9, 7); // 7 oct 2026
  const ventas = [
    venta("2026-10-05", 100, 20, { vendedorId: "yo", id: "V-1" }),
    venta("2026-10-06", 60, 20, { vendedorId: "otro", id: "V-2" }),
    venta("2026-09-02", 50, 20, { vendedorId: "yo", id: "V-3" }),
  ];
  const tickets = [
    ticket("2026-10-01", { estado: "listo", tecnicoId: "otro", id: 1 }),
    ticket("2026-10-01", { estado: "en_reparacion", tecnicoId: "yo", id: 2 }),
    ticket("2026-09-01", { estado: "entregado", tecnicoId: "yo", id: 3 }),
  ];
  const turnos = [turno(0), turno(0, { estado: "cancelado" }), turno(1)];

  it("3 tarjetas: Mis ventas (destacada), Turnos hoy y Tickets abiertos", () => {
    const out = metricasEmpleado({ ventas, tickets, turnos, userId: "yo", hoy });
    expect(out.map((m) => m.label)).toEqual(["Mis ventas", "Turnos hoy", "Tickets abiertos"]);
    expect(out[0].destacada).toBe(true);
    expect(out.slice(1).every((m) => !m.destacada)).toBe(true);
  });

  it("Mis ventas: solo las propias del mes, con variación vs el mes anterior", () => {
    const [misVentas] = metricasEmpleado({ ventas, tickets, turnos, userId: "yo", hoy });
    expect(misVentas.value).toBe("U$ 100"); // solo V-1, no la de "otro"
    expect(misVentas.delta).toBe(100); // 100 vs 50 de sep
  });

  it("Turnos hoy sin cancelados; Tickets abiertos de todo el local", () => {
    const porKey = Object.fromEntries(
      metricasEmpleado({ ventas, tickets, turnos, userId: "yo", hoy }).map((m) => [m.key, m]),
    );
    expect(porKey.turnos.value).toBe("1");
    expect(porKey.abiertos.value).toBe("2"); // 1 y 2 (de cualquier técnico), no el entregado
  });

  it("no expone ganancia ni margen", () => {
    const keys = metricasEmpleado({ ventas, tickets, turnos, userId: "yo", hoy }).map((m) => m.key);
    expect(keys).not.toContain("ganancia");
    expect(keys).not.toContain("margen");
  });
});

describe("ticketsDeTecnico", () => {
  it("solo propios sin entregar, por estado (TICKET_FLOW) y luego ingreso reciente, máx 8", () => {
    const tickets = [
      ticket("2026-10-01", { tecnicoId: "yo", estado: "en_reparacion", id: 21 }),
      ticket("2026-10-05", { tecnicoId: "yo", estado: "recibido", id: 22 }),
      ticket("2026-10-02", { tecnicoId: "yo", estado: "recibido", id: 23 }),
      ticket("2026-10-06", { tecnicoId: "yo", estado: "entregado", id: 24 }),
      ticket("2026-10-06", { tecnicoId: "otro", estado: "listo", id: 25 }),
    ];
    const out = ticketsDeTecnico(tickets, "yo");
    // recibido va antes que en_reparacion en TICKET_FLOW; dentro de recibido, más reciente primero
    expect(out.map((t) => t.id)).toEqual([22, 23, 21]);
    expect(out[0]).toEqual({ id: 22, equipo: "iPhone 13", estado: "recibido" });
  });
});

describe("tiempoRelativo / fechaCorta", () => {
  it("hoy / ayer / hace N d / fecha corta a partir del 7mo día", () => {
    const hoy = new Date(2026, 9, 14); // mié 14 oct
    expect(tiempoRelativo("2026-10-14", hoy)).toBe("hoy");
    expect(tiempoRelativo("2026-10-13", hoy)).toBe("ayer");
    expect(tiempoRelativo("2026-10-11", hoy)).toBe("hace 3 d");
    expect(tiempoRelativo("2026-10-04", hoy)).toBe("4 oct");
  });

  it("fechaCorta con día de semana correcto sin importar el huso", () => {
    // 2026-10-14 es miércoles
    expect(fechaCorta("2026-10-14")).toBe("mié 14 oct");
    expect(fechaCorta("2026-10-11")).toBe("dom 11 oct");
    expect(fechaCorta("2026-01-01")).toBe("jue 1 ene");
  });
});

describe("objetivoDelMes", () => {
  it("suma el mes en curso y el anterior por separado", () => {
    const hoy = new Date(2026, 8, 14);
    const ventas = [venta("2026-09-01", 100), venta("2026-09-10", 30), venta("2026-08-20", 80)];
    const out = objetivoDelMes(ventas, hoy);
    expect(out.current).toBe(130);
    expect(out.prevTotal).toBe(80);
    expect(out.prevMes).toBe("ago");
    expect(out.dayOfMonth).toBe(14);
    expect(out.daysInMonth).toBe(30);
  });
});

describe("ventaGananciaPorPeriodo", () => {
  it("'quince' trae 15 días terminando hoy, con fechas alineadas", () => {
    const hoy = new Date(2026, 8, 14);
    const ventas = [venta("2026-09-14", 200, 50)];
    const out = ventaGananciaPorPeriodo(ventas, hoy).quince;
    expect(out.venta).toHaveLength(15);
    expect(out.venta[14]).toBe(200);
    expect(out.ganancia[14]).toBe(100);
    expect(out.venta[0]).toBe(0);
    expect(out.fechas).toHaveLength(15);
    expect(out.fechas[14]).toBe("2026-09-14");
    expect(out.fechas[0]).toBe("2026-08-31");
  });

  it("'mes' trae del día 1 a hoy", () => {
    const hoy = new Date(2026, 8, 14);
    const out = ventaGananciaPorPeriodo([venta("2026-09-01", 100)], hoy).mes;
    expect(out.venta).toHaveLength(14);
    expect(out.venta[0]).toBe(100);
    expect(out.fechas[0]).toBe("2026-09-01");
  });

  it("'mesPrevio' trae el mes calendario anterior completo", () => {
    const hoy = new Date(2026, 8, 14);
    const out = ventaGananciaPorPeriodo([venta("2026-08-31", 100)], hoy).mesPrevio;
    expect(out.venta).toHaveLength(31);
    expect(out.venta[30]).toBe(100);
    expect(out.fechas[30]).toBe("2026-08-31");
  });
});

describe("ventasPorRubro", () => {
  function item(precioUsd: number, extra?: Partial<VentaItem>): VentaItem {
    return { detalle: "Item", cantidad: 1, precioUsd, ...extra };
  }
  function porLabel(out: { label: string; value: number }[]) {
    return Object.fromEntries(out.map((r) => [r.label, r.value]));
  }

  it("agrupa por categoría del ítem, sólo ventas del período", () => {
    const hoy = new Date(2026, 8, 14);
    const ventas: Venta[] = [
      venta("2026-09-05", 100, 20, {
        items: [
          item(60, { categoria: "celular" }),
          item(40, { categoria: "otro" }),
        ],
      }),
      venta("2026-08-05", 999, 20, { items: [item(999, { categoria: "servicio" })] }),
    ];
    const mes = porLabel(ventasPorRubro(ventas, hoy).mes);
    expect(mes.Celulares).toBe(60);
    expect(mes["Otros productos"]).toBe(40);
    expect(mes.Reparaciones).toBe(0);
  });

  it("ítem sin categoria (venta anterior a este campo): celularId -> Celulares, si no -> Otros", () => {
    const hoy = new Date(2026, 8, 14);
    const ventas: Venta[] = [
      venta("2026-09-05", 150, 20, {
        items: [item(90, { celularId: "eq-1" }), item(60)],
      }),
    ];
    const mes = porLabel(ventasPorRubro(ventas, hoy).mes);
    expect(mes.Celulares).toBe(90);
    expect(mes["Ítems libres"]).toBe(60);
  });
});

describe("ventasRecientes", () => {
  it("ordena por fecha descendente y calcula el tiempo relativo contra hoy", () => {
    const hoy = new Date(2026, 9, 10);
    const ventas = [
      venta("2026-10-01", 50, 20, { tipo: "reparacion", id: "V-9" }),
      venta("2026-10-10", 100, 20, { tipo: "venta", id: "V-8" }),
    ];
    const out = ventasRecientes(ventas, 8, hoy);
    expect(out[0].id).toBe("V-8");
    expect(out[0].monto).toBe(100);
    expect(out[0].hace).toBe("hoy");
    expect(out[1].hace).toBe("1 oct");
    expect(out[1].vendedor).toBe("Vendedor");
  });
});

describe("mesDashboard", () => {
  const hoy = new Date(2026, 9, 17);
  it("sin param o inválido/futuro cae al mes en curso", () => {
    for (const raw of [undefined, "basura", "2026-11", "2027-01", "2026-13"]) {
      const m = mesDashboard(raw, hoy);
      expect(m.clave).toBe("2026-10");
      expect(m.esActual).toBe(true);
    }
  });
  it("un mes pasado usa su último día como referencia", () => {
    const m = mesDashboard("2026-02", hoy);
    expect(m.esActual).toBe(false);
    expect(m.ref.getDate()).toBe(28);
  });
  it("moverMes cruza años", () => {
    expect(moverMes("2026-01", -1)).toBe("2025-12");
    expect(moverMes("2026-12", 1)).toBe("2027-01");
  });
});

describe("ritmoDelMes", () => {
  it("acumula día a día y compara con el mismo tramo del mes anterior", () => {
    const hoy = new Date(2026, 9, 3);
    const ventas = [
      venta("2026-10-01", 100),
      venta("2026-10-03", 50),
      venta("2026-09-02", 10),
      venta("2026-09-20", 999),
    ];
    const r = ritmoDelMes(ventas, hoy, hoy);
    expect(r.acumulado).toEqual([100, 100, 150]);
    expect(r.anterior).toEqual([0, 10, 10]);
    expect(r.daysInMonth).toBe(31);
    expect(r.esActual).toBe(true);
  });
});

describe("ventasRecientes · rubro", () => {
  it("toma el rubro del ítem de mayor importe", () => {
    const v = venta("2026-10-10", 1010, 20, {
      items: [
        { detalle: "Funda", cantidad: 1, precioUsd: 10, categoria: "otro" },
        { detalle: "iPhone 14", cantidad: 1, precioUsd: 1000, categoria: "celular" },
      ],
    });
    const [r] = ventasRecientes([v], 8, new Date(2026, 9, 10));
    expect(r.rubro).toBe("Celulares");
    expect(r.rubroIdx).toBe(0);
  });
});

describe("avanceObjetivo", () => {
  it("compara lo cumplido con el ritmo ideal lineal", () => {
    const a = avanceObjetivo({ current: 18420, target: 25000, dayOfMonth: 24, daysInMonth: 30 });
    expect(a.pct).toBe(74);
    expect(a.ideal).toBe(80);
    expect(a.diffPts).toBe(-6);
    expect(a.falta).toBe(6580);
    expect(a.daysLeft).toBe(6);
    expect(a.perDay).toBe(1097);
    expect(a.projected).toBe(23025);
    expect(a.projectedPct).toBe(92);
  });
  it("meta cumplida: falta 0 y ritmo necesario 0", () => {
    const a = avanceObjetivo({ current: 30000, target: 25000, dayOfMonth: 30, daysInMonth: 30 });
    expect(a.pct).toBe(100);
    expect(a.falta).toBe(0);
    expect(a.perDay).toBe(0);
  });
  it("sin meta cargada no divide por cero", () => {
    const a = avanceObjetivo({ current: 500, target: 0, dayOfMonth: 10, daysInMonth: 30 });
    expect(a.pct).toBe(0);
    expect(a.ideal).toBe(0);
    expect(a.projectedPct).toBe(0);
  });
});

describe("agendaDelLocal", () => {
  const hoy = new Date(2026, 10, 24); // martes 24/11/2026
  const ticket = (id: number, estado: Ticket["estado"], fechaISO: string): Ticket => ({
    id, clienteId: "c", cliente: `Cliente ${id}`, equipo: "iPhone 12", imei: "", falla: "pantalla",
    tecnicoId: null, tecnico: "Nico", estado, ingreso: "", fechaISO, presupuestoUsd: 0, servicios: [],
  });
  const turno = (id: string, dayOffset: number, hora: string, extra?: Partial<Turno>): Turno => ({
    id, fecha: "2026-11-24", duracionMin: 30, atiendeId: null, atiende: null, dayOffset, hora, cliente: `T ${id}`, clienteId: null, tipo: "compra",
    estado: "pendiente", ticketId: null, ...extra,
  });

  it("listos más viejos primero, después los próximos turnos en orden", () => {
    const out = agendaDelLocal(
      [ticket(1, "listo", "2026-11-21"), ticket(2, "listo", "2026-11-23"), ticket(3, "en_reparacion", "2026-11-20")],
      [
        turno("b", 1, "10:00"),
        turno("a", 0, "16:00", { tipo: "deja" }),
        turno("x", 0, "09:00", { estado: "cancelado" }),
        turno("viejo", -1, "09:00"),
      ],
      hoy,
    );
    expect(out.items.map((i) => i.key)).toEqual(["t-1", "t-2", "u-a", "u-b"]);
    expect(out.items[0].banda).toBe("Listo · ingresó hace 3 días");
    expect(out.items[0].ref).toBe("1");
    expect(out.items[2].banda).toBe("Deja reparación · hoy 16:00");
    expect(out.items[3].banda).toBe("Compra equipo · mañana 10:00");
    expect(out).toMatchObject({ turnosHoy: 1, ticketsAbiertos: 3, listos: 2 });
  });

  it("sin turnos, llena con listos; sin listos, con turnos", () => {
    const listos = [1, 2, 3, 4, 5].map((i) => ticket(i, "listo", "2026-11-20"));
    expect(agendaDelLocal(listos, [], hoy).items).toHaveLength(4);
    const turnos = ["a", "b", "c", "d", "e"].map((id) => turno(id, 2, "10:00"));
    const out = agendaDelLocal([], turnos, hoy);
    expect(out.items).toHaveLength(4);
    expect(out.items[0].banda).toBe("Compra equipo · jueves 10:00");
  });

  it("con muchos listos deja lugar para los turnos", () => {
    const listos = [1, 2, 3, 4, 5].map((i) => ticket(i, "listo", "2026-11-20"));
    const out = agendaDelLocal(listos, [turno("a", 0, "10:00")], hoy);
    expect(out.items.map((i) => i.accion)).toEqual(["ticket", "ticket", "turno", "ticket"]);
  });
});
