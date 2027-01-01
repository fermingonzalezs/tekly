/** Qué se captura en `scripts/qa-ui.mjs`. Sección nueva → una línea acá y un
 * `case` en `app/qa/app/[seccion]/page.tsx`. */
const app = (id, q = "", seccion = id.split("-")[0]) => ({ id, url: `app/${seccion}${q}` });

export const PANTALLAS = [
  app("dashboard"),
  app("dashboard-vendedor", "?rol=vendedor"),
  app("dashboard-tecnico", "?rol=tecnico"),
  app("bienvenida"),
  app("novedades"),
  app("dashboard-cartel", "?cartel=1"),
  app("dashboard-cartel-varias", "?cartel=varias"),
  app("ventas"),
  app("ventas-items", "?vista=items"),
  app("ventas-vacio", "?vacio=1"),
  app("ventas-detalle", "?open=V-1005&preset=todo"),
  app("inventario"),
  app("inventario-notebooks", "?tab=notebooks"),
  app("inventario-ipad", "?tab=ipad"),
  app("inventario-repuestos", "?tab=repuestos"),
  app("inventario-otros", "?tab=otros"),
  app("inventario-vacio", "?vacio=1"),
  app("reparaciones"),
  app("reparaciones-servicios", "?vista=servicios"),
  app("agenda"),
  app("agenda-mes", "?vista=mes"),
  app("clientes"),
  app("compras"),
  app("compras-ingresos", "?tab=ingresos"),
  app("importar"),
  app("cajas"),
  app("cajas-conciliaciones", "?tab=conciliaciones"),
  app("cajas-cajas", "?tab=cajas"),
  app("cuentas", "", "cuentas-corrientes"),
  app("difusion"),
  app("recuentos"),
  ...["ventas", "reparaciones", "finanzas", "inventario", "clientes", "turnos"].map((t) => app(`analiticas-${t}`, `?tab=${t}`)),
  app("analiticas-pocos", "?pocos=1"),
  app("patrimonio"),
  app("resumenes"),
  app("resumen"),
  app("plan"),
  app("plan-vencido", "?plan=vencido"),
  ...["usuarios", "cuenta-negocio", "claude", "categorias", "recibos", "agenda"].map((t) => app(`configuracion-${t}`, `?tab=${t}`)),
];

/** Fila de una tabla en escritorio, su tarjeta en mobile. */
const fila = (p, texto, n) =>
  p.viewportSize().width < 768
    ? p.locator("main").getByText(texto).locator("visible=true").nth(n)
    : p.locator("tbody tr").locator("visible=true").nth(n);
const boton = (p, t) => p.getByRole("button", { name: t }).first();

/** Recorridos de varios pasos que tocar un botón solo no alcanza a mostrar. */
export const ESCENARIOS = [
  {
    id: "nav", url: "app/dashboard",
    pasos: async (p, foto) => {
      const menu = p.locator("header button");
      for (let i = 0; i < (await menu.count()); i++) {
        if (!(await menu.nth(i).isVisible())) continue;
        await menu.nth(i).click({ timeout: 1500 }).catch(() => {});
        await foto(`header-${i}`);
        await p.keyboard.press("Escape");
        await p.mouse.click(5, 600);
        await p.waitForTimeout(200);
      }
    },
  },
  {
    id: "venta", url: "app/ventas?accion=nueva-venta",
    pasos: async (p, foto) => {
      const d = p.getByRole("dialog").last();
      const buscar = d.getByPlaceholder(/Buscar por nombre/).first();
      await d.getByPlaceholder("Buscar cliente…").fill("maria");
      await foto("cliente-lista");
      await p.getByText("MARIA DE LOS ANGELES").last().click();
      await buscar.fill("iphone 14");
      await foto("items-lista");
      await p.keyboard.press("Enter");
      await buscar.fill("funda");
      await p.waitForTimeout(200);
      await p.keyboard.press("Enter");
      await foto("items");
      await boton(d, /Siguiente/).click();
      await foto("cobro");
      for (const t of ["Seña", "Vuelto", "Canje"]) await boton(d, t).click().catch(() => {});
      await foto("cobro-extras");
      await boton(d, "Todo junto").click();
      await foto("cobro-junto");
    },
  },
  {
    id: "compra", url: "app/compras",
    pasos: async (p, foto) => {
      await boton(p, "Nueva compra").click();
      for (const t of ["Celular", "Notebook", "Repuesto", "Otro producto", "Leer con IA"]) {
        await boton(p.getByRole("dialog").first(), t).click();
        await foto(t.toLowerCase().replace(/ /g, "-"));
        await p.keyboard.press("Escape");
        await p.waitForTimeout(250);
      }
      await boton(p, /Un gasto/).click();
      await foto("gasto");
    },
  },
  {
    id: "inventario-arbol", url: "app/inventario",
    pasos: async (p, foto) => {
      const filtros = boton(p, /^Filtros/);
      if (await filtros.isVisible()) await filtros.click(); // mobile
      await boton(p, "Agrupado").click();
      await boton(p, "Expandir IPHONE 14").click();
      await p.waitForTimeout(200);
      await p.getByRole("button", { name: /^Expandir IPHONE 14/ }).first().click();
      await foto("abierto");
      await boton(p, "Unidades").click();
      await foto("unidades");
      await fila(p, /^IPHONE/, 0).click();
      await foto("celular-ver");
      await boton(p.getByRole("dialog").last(), "Editar").click();
      await foto("celular-editar");
    },
  },
  {
    id: "ticket", url: "app/reparaciones",
    pasos: async (p, foto) => {
      await fila(p, /#20/, 1).click();
      await foto("detalle");
      await p.getByRole("dialog").last().evaluate((d) => { for (const e of [d, ...d.querySelectorAll("*")]) if (e.scrollHeight > e.clientHeight + 40) e.scrollTop = 9e4; });
      await foto("detalle-abajo");
    },
  },
];
