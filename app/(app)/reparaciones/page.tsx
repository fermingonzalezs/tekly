import { Section } from "@/components/section";
import { requireUser } from "@/lib/auth";
import { listClientesOpciones } from "@/lib/db/clientes";
import { listCajas } from "@/lib/db/cajas";
import { listRepuestos } from "@/lib/db/inventario";
import { listServicios, listTecnicos, listTickets } from "@/lib/db/reparaciones";
import { getNegocio } from "@/lib/db/configuracion";
import { listTiendas } from "@/lib/db/tiendas";
import { getTurno } from "@/lib/db/turnos";
import { ticketParaRol } from "@/lib/reparaciones";
import { ReparacionesClient } from "./reparaciones-client";

export default async function ReparacionesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  // «Pasar a reparación» desde la Agenda: el turno a precargar en Nuevo ticket.
  const sp = await searchParams;
  const turnoId = sp.accion === "nuevo-ticket" && typeof sp.turno === "string" ? sp.turno : null;
  const [tickets, servicios, repuestos, tecnicos, clientesOpciones, cajas, negocio, user, tiendas, turno] =
    await Promise.all([
      listTickets(),
      listServicios(),
      listRepuestos(),
      listTecnicos(),
      listClientesOpciones(),
      listCajas(),
      getNegocio(),
      requireUser(),
      listTiendas(),
      turnoId ? getTurno(turnoId).catch(() => null) : Promise.resolve(null),
    ]);
  // Un turno que ya tiene ticket (o se canceló) no se vuelve a pasar.
  const turnoOrigen =
    turno && !turno.ticketId && turno.estado !== "cancelado" && turno.estado !== "no_vino"
      ? turno
      : null;

  return (
    <Section title="Reparaciones" ayuda="reparaciones">
      <ReparacionesClient
        initialTickets={tickets.map((t) => ticketParaRol(t, user.roles))}
        initialServicios={servicios}
        repuestos={repuestos}
        tecnicos={tecnicos}
        clientesOpciones={clientesOpciones}
        cajas={cajas}
        negocio={negocio}
        user={user}
        tiendas={tiendas}
        turnoOrigen={turnoOrigen}
      />
    </Section>
  );
}
