import { notFound } from "next/navigation";
import { Section } from "@/components/section";
import { CartelNovedades } from "@/components/novedades/cartel-novedades";
import { ListaNovedades } from "@/components/novedades/lista-novedades";
import { novedadesDelCartel, novedadesPara } from "@/lib/novedades";
import { TopNav } from "@/components/topnav";
import { FabDock } from "@/components/fab-dock";
import { PlanBanner } from "@/components/plan-banner";
import { CategoriasProvider } from "@/components/categorias-provider";
import { DemografiaClientes } from "@/components/clientes/demografia";
import { FuenteClientes } from "@/components/clientes/fuente-clientes";
import { Bienvenida } from "@/components/dashboard/bienvenida";
import { AgendaClient } from "@/app/(app)/agenda/agenda-client";
import { AnaliticasClient } from "@/app/(app)/analiticas/analiticas-client";
import { CajasClient } from "@/app/(app)/cajas/cajas-client";
import { ClientesClient } from "@/app/(app)/clientes/clientes-client";
import { ComprasClient } from "@/app/(app)/compras/compras-client";
import { ImportarDatos } from "@/app/(app)/compras/importar/importar-datos";
import { ConfiguracionClient } from "@/app/(app)/configuracion/configuracion-client";
import { CuentasCorrientesClient } from "@/app/(app)/cuentas-corrientes/cuentas-corrientes-client";
import { DashboardAdmin } from "@/app/(app)/dashboard/dashboard-admin";
import { DashboardEmpleado } from "@/app/(app)/dashboard/dashboard-empleado";
import { DifusionClient } from "@/app/(app)/difusion/difusion-client";
import { InventarioClient } from "@/app/(app)/inventario/inventario-client";
import { PatrimonioClient } from "@/app/(app)/patrimonio/patrimonio-client";
import { PlanesSelector } from "@/app/(app)/plan/suscripcion-client";
import { RecuentosClient } from "@/app/(app)/recuentos/recuentos-client";
import { ReparacionesClient } from "@/app/(app)/reparaciones/reparaciones-client";
import { ResumenesClient } from "@/app/(app)/resumenes/resumenes-client";
import { ResumenDetalle } from "@/app/(app)/resumenes/[periodo]/resumen-detalle";
import { VentasClient } from "@/app/(app)/ventas/ventas-client";
import type { Rol, SessionUser } from "@/lib/auth/types";
import { parseFiltrosAgenda } from "@/lib/agenda";
import { antiguedadTicketsAbiertos } from "@/lib/analiticas";
import { parseFiltrosAnaliticas, rangoDe as rangoAnaliticas } from "@/lib/analiticas-filtros";
import * as an from "@/lib/analiticas-resumen";
import { CATEGORIAS_DEFAULT } from "@/lib/categorias";
import { demografiaClientes } from "@/lib/clientes";
import { clientesIntel, kpisClientes } from "@/lib/clientes-inteligencia";
import * as dash from "@/lib/dashboard";
import { contextoPeriodo, hoyISO, periodoAnterior } from "@/lib/date-presets";
import { USUARIO_DEMO } from "@/lib/demo/usuario";
import { consultarVentas } from "@/lib/demo/ventas-query";
import { cupoIaCompra } from "@/lib/ia-lecturas";
import { armarPatrimonio } from "@/lib/patrimonio";
import { crearDatosQa } from "@/lib/qa/datos";
import { ticketParaRol } from "@/lib/reparaciones";
import { armarResumenMensual, periodoACerrar } from "@/lib/resumen-mensual";
import { deltaHintDe, parseFiltrosVentas, rangoDe } from "@/lib/ventas-filtros";
import { rubroLabels } from "@/lib/ventas";

const DOLAR = 1465;

/** `/qa/app/<seccion>?rol=admin|vendedor|tecnico&plan=vencido&vacio=1&pocos=1` + los
 * mismos params que la pantalla real (`tab`, `open`, `accion`, `vista`…). */
export default async function QaSeccion(props: {
  params: Promise<{ seccion: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { seccion } = await props.params;
  const sp = await props.searchParams;
  const rol = (["vendedor", "tecnico"].includes(String(sp.rol)) ? sp.rol : "admin") as Rol;
  const hoy = new Date();
  const completos = crearDatosQa(hoy);
  const d = sp.vacio
    ? (Object.fromEntries(
        Object.entries(completos).map(([k, v]) => [k, Array.isArray(v) ? [] : v]),
      ) as unknown as typeof completos)
    : sp.pocos
      ? // Un negocio recién empezado: dos o tres filas de cada cosa.
        (Object.fromEntries(
          Object.entries(completos).map(([k, v]) => [k, Array.isArray(v) ? v.slice(0, 3) : v]),
        ) as unknown as typeof completos)
      : completos;
  const user: SessionUser = {
    ...USUARIO_DEMO,
    id: rol === "admin" ? "demo-user" : rol === "vendedor" ? "demo-vendedor-1" : "demo-tecnico-1",
    roles: [rol],
    rol,
    suscripcion: sp.plan === "vencido"
      ? { plan: "trial", estado: "trial", trialTerminaAt: "2026-01-01T00:00:00Z", periodoTerminaAt: null }
      : USUARIO_DEMO.suscripcion,
  };
  // `?cartel=1` = una pendiente · `?cartel=varias` = carrusel · `?muchas=1` = historial paginado.
  const novedades = novedadesPara(user, { vistas: 0, cartelAt: null, usuarioDesde: "2026-01-01T00:00:00Z" });
  const pantalla = armar(seccion, sp, d, user, hoy);
  if (!pantalla) notFound();

  return (
    <CategoriasProvider categorias={CATEGORIAS_DEFAULT}>
      <TopNav user={user} logoUrl={null} nombre="Tekly Demo" adminPlataforma={false} resoluciones={[]} novedades={novedades} />
      <PlanBanner suscripcion={user.suscripcion} esAdmin={rol === "admin"} />
      {pantalla}
      <FabDock roles={user.roles} />
      {sp.cartel && <CartelNovedades novedades={novedadesDelCartel(sp.cartel === "varias" ? novedades.map((n) => ({ ...n, cartel: true })) : novedades, null)} />}
    </CategoriasProvider>
  );
}

function armar(
  seccion: string,
  sp: Record<string, string | string[] | undefined>,
  d: ReturnType<typeof crearDatosQa>,
  user: SessionUser,
  hoy: Date,
): React.ReactNode {
  const iso = hoyISO();
  const admin = user.rol === "admin";
  const rubros = rubroLabels(CATEGORIAS_DEFAULT);
  switch (seccion) {
    case "novedades":
      return (
        <Section title="Novedades">
          <ListaNovedades
            novedades={
              sp.muchas
                ? Array.from({ length: 12 }, (_, i) =>
                    novedadesPara(user, undefined).map((n) => ({ ...n, numero: 24 - i * 2 - (n.numero === 1 ? 1 : 0) })),
                  ).flat()
                : novedadesPara(user, undefined)
            }
          />
        </Section>
      );
    case "dashboard": {
      const mes = dash.mesDashboard(typeof sp.mes === "string" ? sp.mes : undefined, hoy);
      const agenda = dash.agendaDelLocal(d.tickets, d.turnos, hoy);
      if (admin) {
        return (
          <DashboardAdmin
            metrics={dash.metricasDashboard({ ventas: d.ventas, ticketsAbiertos: agenda.ticketsAbiertos, turnosHoy: agenda.turnosHoy, hoy: mes.ref })}
            objetivo={dash.objetivoDelMes(d.ventas, mes.ref)}
            objetivoTarget={d.negocio.objetivoMesUsd}
            ritmo={dash.ritmoDelMes(d.ventas, mes.ref, hoy)}
            rubros={dash.ventasPorRubro(d.ventas, mes.ref, rubros).mes}
            mes={mes}
            recentSales={dash.ventasRecientes(d.ventas, 6, hoy, rubros)}
            agenda={agenda}
          />
        );
      }
      const mias = d.ventas.filter((v) => v.vendedorId === user.id);
      return (
        <DashboardEmpleado
          roles={user.roles}
          metrics={dash.metricasEmpleado({ ventas: d.ventas, tickets: d.tickets, turnos: d.turnos, userId: user.id, hoy })}
          mes={mes}
          agenda={agenda}
          misVentas={user.rol === "vendedor" ? {
            ritmo: dash.ritmoDelMes(mias, mes.ref, hoy),
            rubros: dash.ventasPorRubro(mias, mes.ref, rubros).mes,
            totalMes: dash.objetivoDelMes(mias, mes.ref).current,
            recientes: dash.ventasRecientes(mias, 6, hoy, rubros),
          } : undefined}
          misTickets={user.rol === "tecnico" ? dash.ticketsDeTecnico(d.tickets, user.id) : undefined}
        />
      );
    }
    case "bienvenida":
      return <Bienvenida negocio={{ ...d.negocio, onboardingPasos: { negocio: true } }} />;
    case "ventas": {
      const puedeVerCosto = user.rol !== "vendedor";
      const filtros = parseFiltrosVentas(sp, { puedeVerCosto });
      const rango = rangoDe(filtros);
      const openId = typeof sp.open === "string" ? sp.open : null;
      const c = consultarVentas(d, filtros, rango, periodoAnterior(filtros.preset, rango), openId);
      return (
        <Section title="Ventas" ayuda="ventas">
          <VentasClient
            filtros={filtros}
            contexto={contextoPeriodo(filtros.preset, rango)}
            deltaHint={deltaHintDe(filtros.preset)}
            {...c}
            openId={openId}
            clientesOpciones={d.clientesOpciones}
            celulares={d.celulares}
            notebooks={d.notebooks}
            otros={d.otros}
            servicios={d.servicios}
            repuestos={d.repuestos}
            vendedores={d.vendedores}
            tiendas={d.tiendas}
            cajas={d.cajas}
            negocio={d.negocio}
            variantes={d.variantes}
            user={user}
            basePath="/qa/app/ventas"
          />
        </Section>
      );
    }
    case "inventario":
      return (
        <Section title="Inventario" ayuda="inventario">
          <InventarioClient
            initialCelulares={d.celulares}
            initialNotebooks={d.notebooks}
            initialRepuestos={d.repuestos}
            initialOtros={d.otros}
            initialVariantes={d.variantes}
            movimientos={d.movimientosStock}
            hoy={iso}
            user={user}
          />
        </Section>
      );
    case "reparaciones":
      return (
        <Section title="Reparaciones" ayuda="reparaciones">
          <ReparacionesClient
            initialTickets={d.tickets.map((t) => ticketParaRol(t, user.roles))}
            initialServicios={d.servicios}
            repuestos={d.repuestos}
            tecnicos={d.usuarios}
            clientesOpciones={d.clientesOpciones}
            cajas={d.cajas}
            negocio={d.negocio}
            user={user}
            tiendas={d.tiendas}
          />
        </Section>
      );
    case "agenda": {
      const { vista, fecha } = parseFiltrosAgenda(sp, iso);
      return (
        <Section title="Agenda" ayuda="turnos">
          <AgendaClient
            vista={vista}
            fecha={fecha}
            hoy={iso}
            turnos={d.turnos}
            pedidos={d.pedidos}
            pedidosAbiertos={d.pedidos}
            proximos={d.turnos}
            celulares={d.celulares}
            otros={d.otros}
            ticketsListos={d.tickets.filter((t) => t.estado === "listo")}
            clientesOpciones={d.clientesOpciones}
            atendientes={d.usuarios}
            user={user}
            negocio={d.negocio}
            cajas={d.cajas}
            tiendas={d.tiendas}
          />
        </Section>
      );
    }
    case "clientes":
      return (
        <Section title="Clientes" ayuda="clientes">
          <ClientesClient
            initialClientes={d.clientes}
            kpis={kpisClientes(clientesIntel(d.clientes, d.ventas, d.tickets, hoy), hoy)}
            user={user}
            graficos={
              <>
                <DemografiaClientes data={demografiaClientes(d.clientes.map((c) => ({ fechaNacimiento: c.fechaNacimiento, desdeISO: iso })), hoy)} />
                <FuenteClientes rows={[{ label: "Instagram", value: 12 }, { label: "Recomendado", value: 7 }, { label: "Local", value: 4 }, { label: "Google", value: 2 }]} />
              </>
            }
          />
        </Section>
      );
    case "compras":
      return (
        <Section title="Compras / Ingresos" ayuda="compras">
          <ComprasClient
            initialCompras={d.compras}
            ingresos={d.ingresos}
            user={user}
            negocio={d.negocio}
            cajas={d.cajas}
            puedeImportar={!!sp.vacio}
            cupoIaInicial={cupoIaCompra("business", 4)}
            stock={d}
          />
        </Section>
      );
    case "importar":
      return (
        <Section title="Importar datos" ayuda="compras">
          <ImportarDatos
            disponibles={["celulares", "notebooks", "clientes"]}
            variantes={d.variantes}
            iaRestantes={{ celulares: 1, notebooks: 0, clientes: 1 }}
          />
        </Section>
      );
    case "cajas":
      return (
        <Section title="Cajas" ayuda="cajas">
          <CajasClient
            initialCajas={d.cajas}
            initialMovimientosSinConciliar={d.movimientos.filter((m) => !m.conciliacionId)}
            initialMovimientosTodos={d.movimientos}
            initialConciliaciones={d.conciliaciones}
            usuarioNombre={user.nombre}
            user={user}
          />
        </Section>
      );
    case "cuentas-corrientes":
      return (
        <Section title="Cuentas corrientes" ayuda="cuentas-corrientes">
          <CuentasCorrientesClient
            initialMovimientos={d.movimientosCC}
            clientes={d.clientesOpciones}
            usuarioNombre={user.nombre}
            user={user}
          />
        </Section>
      );
    case "difusion":
      return (
        <Section title="Difusión" ayuda="difusion">
          <DifusionClient initialListas={d.listas} celulares={d.celulares} notebooks={d.notebooks} otros={d.otros} />
        </Section>
      );
    case "recuentos":
      return (
        <Section title="Recuentos" ayuda="recuentos">
          <RecuentosClient initialRecuentos={d.recuentos} initialMovimientos={d.movimientosItem} user={user} />
        </Section>
      );
    case "configuracion":
      return (
        <ConfiguracionClient
          user={user}
          miembros={admin ? d.miembros : []}
          negocio={admin ? d.negocio : null}
          tiendas={d.tiendas}
          vendedores={d.vendedores}
        />
      );
    case "patrimonio":
      return (
        <Section title="Patrimonio" ayuda="patrimonio">
          <PatrimonioClient
            patrimonio={armarPatrimonio({ ...d, cotizacion: DOLAR, clientes: d.clientesOpciones })}
            dolar={{ venta: DOLAR, fuente: "api" }}
            hoyIso={iso}
            historial={[]}
            variacion={null}
            desdeFoto={null}
          />
        </Section>
      );
    case "plan":
      return (
        <Section title="Plan">
          <div className="mx-auto max-w-5xl">
            <PlanesSelector planActual={user.suscripcion.plan} cicloActual="mensual" debitoActivo={false} conMp emailInicial={user.email} primerCobro={null} />
          </div>
        </Section>
      );
    case "resumenes":
    case "resumen": {
      const periodo = periodoACerrar(hoy);
      const resumen = armarResumenMensual({
        ...d, periodo, hoy, cotizacion: DOLAR, objetivoMesUsd: d.negocio.objetivoMesUsd, rubros,
      });
      const generadoAt = hoy.toISOString();
      if (seccion === "resumen") {
        return (
          <Section title="Resumen mensual" ayuda="resumenes">
            <ResumenDetalle resumen={resumen} origen="cron" generadoAt={generadoAt} negocio={d.negocio} />
          </Section>
        );
      }
      return (
        <Section title="Resúmenes" ayuda="resumenes">
          <ResumenesClient
            resumenes={sp.vacio ? [] : [{ periodo, facturadoUsd: 12450, ventasCantidad: 18, gananciaUsd: 3890, cobradoReparacionesUsd: 640, comprasUsd: 2590, patrimonioUsd: 41200, origen: "cron", fotoFiable: true, generadoAt }]}
            mesActual={iso.slice(0, 7)}
            mesACerrar={periodo}
          />
        </Section>
      );
    }
    case "analiticas": {
      const filtros = parseFiltrosAnaliticas(sp);
      const rango = rangoAnaliticas(filtros, hoy);
      const rangoAnterior = periodoAnterior(filtros.preset, rango);
      const ctx: an.ContextoAnaliticas = { rango, rangoAnterior, preset: filtros.preset, hoy, rubros };
      const t = filtros.tab;
      const antiguedad = antiguedadTicketsAbiertos(d.tickets, hoy);
      return (
        <AnaliticasClient
          filtros={filtros}
          rango={rango}
          rangoAnterior={rangoAnterior}
          ventas={t === "ventas" ? an.resumenVentas(d.ventas, ctx) : null}
          reparaciones={t === "reparaciones" ? an.resumenReparaciones(d.tickets, d.movimientos, d.movimientosCC, d.cajas, d.repuestos, ctx, antiguedad) : null}
          finanzas={t === "finanzas" ? an.resumenFinanzas(d.ventas, d.movimientos, d.cajas, d.compras, ctx) : null}
          inventario={t === "inventario" ? an.resumenInventario(d.celulares, d.repuestos, d.otros, d.movimientosStock, d.ventas, d.tickets, ctx, d.notebooks) : null}
          clientes={t === "clientes" ? an.resumenClientes(d.clientes, d.ventas, d.tickets, ctx) : null}
          turnos={t === "turnos" ? an.resumenTurnos(d.turnos.filter((x) => x.dayOffset <= 0)) : null}
          antiguedadTickets={antiguedad}
        />
      );
    }
    default:
      return null;
  }
}
