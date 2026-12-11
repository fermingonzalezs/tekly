"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, CircleCheck, Copy, Link2, Pencil, Receipt, RotateCcw, ShoppingCart, Smartphone, Trash2, UserX, Wrench, X } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/button";
import { puedePasarAVenta } from "@/lib/turno-venta";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { thDivider } from "@/lib/ui-styles";
import { fmtArs, fmtUsd } from "@/lib/format";
import { etiquetaDia, horaFin, textoTurno } from "@/lib/agenda";
import { MenuAcciones, type AccionMenu } from "@/components/ui/menu-acciones";
import { celularStatus, dotClass, medioPago, turnoBlockClass, turnoStatus, turnoTipo } from "@/lib/status";
import { TURNO_ICONO } from "./turno-icono";
import { TicketResumen } from "./ticket-resumen";
import type { Caja, Celular, ClienteOpcion, Ticket, Tienda, Turno, TurnoEstado } from "@/lib/types";
import type { Negocio } from "@/lib/db/configuracion";

/** Texto del turno para mandarle al cliente (WhatsApp): equipos =
 *  celulares + ítems del turno, o el equipo del ticket que viene a retirar.
 *  Lo usan el detalle y las tarjetas de «Próximos». */
export function textoParaCliente(
  turno: Turno,
  {
    celulares,
    ticketsListos,
    negocio,
    tiendas = [],
  }: {
    celulares: Celular[];
    ticketsListos: Ticket[];
    negocio: Pick<Negocio, "nombre" | "direccion" | "textoTurno">;
    /** Tiendas extra: cada una puede tener su propia plantilla de texto. */
    tiendas?: Tienda[];
  },
): string {
  // Plantilla de la tienda del turno (Configuración → Agenda); sin tienda =
  // la principal, que la guarda en la organización.
  const plantilla = turno.tiendaId
    ? tiendas.find((t) => t.id === turno.tiendaId)?.textoTurno
    : negocio.textoTurno;
  return textoTurno(turno, {
    equipos: [
      ...(turno.celularIds ?? []).map((id) => {
        const c = celulares.find((x) => x.id === id);
        return c ? [c.modelo, c.almacenamiento, c.color].filter(Boolean).join(" ") : "";
      }),
      ...(turno.itemsOtros ?? []).map((i) =>
        i.cantidad && i.cantidad > 1 ? `${i.cantidad}x ${i.nombre}` : i.nombre,
      ),
      ...(turno.tipo === "retira"
        ? [ticketsListos.find((t) => t.id === turno.ticketId)?.equipo ?? ""]
        : []),
    ],
    tienda: turno.tienda ?? negocio.nombre,
    direccion: negocio.direccion,
    plantilla,
  });
}

/** Detalle de solo lectura de un turno + acciones de estado, editar y eliminar. */
export function TurnoDetalle({
  turno,
  celulares,
  ticketsListos,
  clientes,
  esAdmin,
  negocio,
  tiendas = [],
  cajas = [],
  onClose,
  onEstado,
  onEditar,
  onEliminar,
}: {
  turno: Turno | null;
  celulares: Celular[];
  ticketsListos: Ticket[];
  clientes: ClienteOpcion[];
  esAdmin: boolean;
  /** Nombre (tienda principal) y dirección del local, para el texto a copiar. */
  negocio: Pick<Negocio, "nombre" | "direccion" | "textoTurno">;
  /** Tiendas extra (plantilla de texto propia de cada una). */
  tiendas?: Tienda[];
  /** Para mostrar la caja y la moneda de la seña. */
  cajas?: Caja[];
  onClose: () => void;
  onEstado: (t: Turno, estado: TurnoEstado) => void;
  onEditar: (t: Turno) => void;
  onEliminar: (t: Turno) => void;
}) {
  const abierto = turno && (turno.estado === "pendiente" || turno.estado === "confirmado");
  const IconoTipo = turno ? TURNO_ICONO[turno.tipo] : null;
  const cliente = turno?.clienteId ? clientes.find((c) => c.id === turno.clienteId) : undefined;
  const texto = turno ? textoParaCliente(turno, { celulares, ticketsListos, negocio, tiendas }) : "";
  // «Pasar a venta»: abre Nueva venta con los productos, el cliente, la
  // tienda y la seña del turno ya cargados (un turno «retira» es de un
  // ticket de Reparaciones, no de una venta).
  const router = useRouter();
  const [abriendoVenta, startAbrirVenta] = useTransition();
  // «Deja reparación» no es una venta: se pasa a un ticket de Reparaciones.
  const pasarAVenta =
    !!turno && turno.tipo !== "retira" && turno.tipo !== "deja" && puedePasarAVenta(turno);
  const pasarAReparacion =
    !!turno &&
    turno.tipo === "deja" &&
    !turno.ticketId &&
    turno.estado !== "cancelado" &&
    turno.estado !== "no_vino";

  // «Copiar texto» vive en el menú (que se cierra al elegir): el aviso de
  // copiado se muestra un instante al lado del botón.
  const [copiado, setCopiado] = useState<"ok" | "error" | null>(null);
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(null), 1800);
    return () => clearTimeout(t);
  }, [copiado]);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("ok");
    } catch {
      setCopiado("error");
    }
  }

  const acciones: AccionMenu[] = turno
    ? [
        { label: "Copiar texto para el cliente", icon: Copy, onClick: copiar },
        { label: "Editar", icon: Pencil, onClick: () => onEditar(turno) },
        ...(abierto
          ? [
              ...(turno.estado === "pendiente"
                ? [{ label: "Confirmar", icon: CircleCheck, onClick: () => onEstado(turno, "confirmado") }]
                : []),
              { label: "No vino", icon: UserX, onClick: () => onEstado(turno, "no_vino") },
              { label: "Cancelar turno", icon: X, onClick: () => onEstado(turno, "cancelado") },
            ]
          : [{ label: "Volver a confirmado", icon: RotateCcw, onClick: () => onEstado(turno, "confirmado") }]),
        ...(esAdmin
          ? [{ label: "Eliminar", icon: Trash2, onClick: () => onEliminar(turno), peligro: true }]
          : []),
      ]
    : [];

  return (
    <Dialog
      open={!!turno}
      onClose={onClose}
      size="2xl"
      title={turno ? turno.cliente : ""}
      description={
        turno
          ? `${etiquetaDia(turno.fecha)} · ${turno.hora}–${horaFin(turno.hora, turno.duracionMin)}`
          : ""
      }
      footer={
        turno && (
          <>
            <div className="flex w-full flex-col items-stretch gap-2 sm:mr-auto sm:w-auto sm:flex-row sm:items-center">
              <MenuAcciones texto="Acciones" label="Acciones del turno" acciones={acciones} fullOnMobile />
              {copiado && (
                <span role="status" className={cn("text-center text-xs font-medium", copiado === "ok" ? "text-emerald-600" : "text-red-600")}>
                  {copiado === "ok" ? "Texto copiado" : "El navegador no permitió copiar"}
                </span>
              )}
            </div>
            <Button onClick={onClose} variant="outline" fullOnMobile>
              Cerrar
            </Button>
            {abierto && (
              <Button
                icon={Check}
                onClick={() => onEstado(turno, "atendido")}
                variant={pasarAVenta || pasarAReparacion ? "tonal" : "primary"}
                fullOnMobile
              >
                Atendido
              </Button>
            )}
            {pasarAReparacion && (
              <Button
                icon={Wrench}
                variant="primary"
                fullOnMobile
                loading={abriendoVenta}
                onClick={() =>
                  startAbrirVenta(() =>
                    router.push(
                      `/reparaciones?accion=nuevo-ticket&turno=${encodeURIComponent(turno.id)}`,
                    ),
                  )
                }
              >
                {abriendoVenta ? "Abriendo la reparación…" : "Pasar a reparación"}
              </Button>
            )}
            {turno.tipo === "deja" && turno.ticketId && (
              <ButtonLink
                href={`/reparaciones?q=${encodeURIComponent(`#${turno.ticketId}`)}`}
                icon={Wrench}
                variant="tonal"
                fullOnMobile
              >
                Ver ticket #{turno.ticketId}
              </ButtonLink>
            )}
            {turno.ventaId ? (
              <ButtonLink
                href={`/ventas?open=${encodeURIComponent(turno.ventaId)}`}
                icon={Receipt}
                variant="tonal"
                fullOnMobile
              >
                Ver venta {turno.ventaId}
              </ButtonLink>
            ) : (
              pasarAVenta && (
                <Button
                  icon={ShoppingCart}
                  variant="primary"
                  fullOnMobile
                  loading={abriendoVenta}
                  onClick={() =>
                    startAbrirVenta(() =>
                      router.push(
                        `/ventas?accion=nueva-venta&turno=${encodeURIComponent(turno.id)}`,
                      ),
                    )
                  }
                >
                  {abriendoVenta ? "Abriendo la venta…" : "Pasar a venta"}
                </Button>
              )
            )}
          </>
        )
      }
    >
      {turno && (
        <>
        <div className="mb-5 grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Cliente</p>
            <p className="text-neutral-900">{turno.cliente}</p>
            {cliente?.telefono && <p className="text-xs tabular-nums text-neutral-500">{cliente.telefono}</p>}
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Atiende</p>
            <p className="text-neutral-900">{turno.atiende ?? "Sin asignar"}</p>
          </div>
          {turno.tienda && (
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Tienda</p>
              <p className="text-neutral-900">{turno.tienda}</p>
            </div>
          )}
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">Duración</p>
            <p className="tabular-nums text-neutral-900">{turno.duracionMin} min</p>
          </div>
        </div>
          <div className="space-y-5">
            <div>
              <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                Información general
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                  {IconoTipo && <IconoTipo
                    aria-hidden
                    className={cn("h-3.5 w-3.5", turnoBlockClass[turno.tipo].icono)}
                  />}
                  {turnoTipo[turno.tipo].label}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      dotClass[turnoStatus[turno.estado].tone],
                    )}
                  />
                  {turnoStatus[turno.estado].label}
                </span>
                {turno.ticketId && (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-accent">
                    <Link2 className="h-3.5 w-3.5" /> Ticket #{turno.ticketId}
                  </span>
                )}
              </div>
            </div>

            {turno.tipo === "retira" && turno.ticketId && (
              <TicketResumen ticket={ticketsListos.find((t) => t.id === turno.ticketId) ?? null} />
            )}

            {turno.celularIds && turno.celularIds.length > 0 && (
              <div>
                <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Celulares vinculados
                </p>
                <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
                  {turno.celularIds.map((id) => {
                    const e = celulares.find((x) => x.id === id);
                    if (!e) return null;
                    return (
                      <div key={id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span className="flex min-w-0 flex-1 items-center gap-2 truncate text-sm text-neutral-900">
                          <Smartphone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                          <span className="truncate">
                            {e.modelo} {e.almacenamiento} · {e.color}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              dotClass[celularStatus[e.estado].tone],
                            )}
                          />
                          {celularStatus[e.estado].label}
                        </span>
                        <span className="shrink-0 text-sm font-medium tabular-nums">
                          {fmtUsd(e.precioUsd)}
                        </span>
                      </div>
                    );
                  })}
                </Card>
                <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className={cn("px-4 py-2 text-center", thDivider)}>
                          Celular
                        </th>
                        <th className={cn("px-4 py-2 text-center", thDivider)}>
                          Estado
                        </th>
                        <th className="px-4 py-2 text-center">Precio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {turno.celularIds.map((id) => {
                        const e = celulares.find((x) => x.id === id);
                        if (!e) return null;
                        return (
                          <tr key={id}>
                            <td className="px-4 py-2.5">
                              <span className="flex items-center justify-center gap-2">
                                <Smartphone className="h-3.5 w-3.5 text-neutral-400" />
                                {e.modelo} {e.almacenamiento} · {e.color}
                              </span>
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
                                <span
                                  className={cn(
                                    "h-1.5 w-1.5 rounded-full",
                                    dotClass[celularStatus[e.estado].tone],
                                  )}
                                />
                                {celularStatus[e.estado].label}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-center font-medium tabular-nums">
                              {fmtUsd(e.precioUsd)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {turno.sena && (
              <div>
                <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Seña
                </p>
                <p className="text-center text-sm tabular-nums text-neutral-700">
                  {(() => {
                    const caja = cajas.find((c) => c.id === turno.sena!.cajaId);
                    const monto =
                      caja?.moneda === "ars" ? fmtArs(turno.sena!.monto) : fmtUsd(turno.sena!.monto);
                    return `${monto} · ${caja?.nombre ?? "Caja"}`;
                  })()}
                  {turno.sena.conciliado && (
                    <span className="ml-2 text-xs text-neutral-500">(conciliada)</span>
                  )}
                </p>
              </div>
            )}

            {turno.pagos && turno.pagos.length > 0 && (
              <div>
                <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Pago
                </p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {turno.pagos.map((p, i) => (
                    <Card key={i} className="flex flex-col p-3 text-center">
                      <p className="font-grotesk border-b border-neutral-300 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                        Método {i + 1}
                      </p>
                      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 pt-2">
                        <p className="truncate text-sm font-normal tabular-nums text-neutral-600">
                          {fmtUsd(p.montoUsd)}
                        </p>
                        <span className="inline-flex max-w-full items-center gap-1 truncate rounded-md bg-neutral-100 px-1.5 py-0.5 text-[10px] font-medium text-neutral-700">
                          <span
                            className={cn(
                              "h-1 w-1 shrink-0 rounded-full",
                              dotClass[medioPago[p.medio].tone],
                            )}
                          />
                          {medioPago[p.medio].label}
                        </span>
                      </div>
                    </Card>
                  ))}
                  <Card className="flex flex-col p-3 text-center">
                    <p className="font-grotesk border-b border-neutral-300 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                      Total abonado
                    </p>
                    <div className="flex flex-1 items-center justify-center pt-2">
                      <p className="truncate text-sm font-normal tabular-nums text-neutral-600">
                        {fmtUsd(turno.pagos.reduce((a, p) => a + p.montoUsd, 0))}
                      </p>
                    </div>
                  </Card>
                </div>
              </div>
            )}

            {turno.itemsOtros && turno.itemsOtros.length > 0 && (
              <div>
                <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Otros ítems vinculados
                </p>
                {/* Render simple a partir del snapshot guardado (nombre,
                    serial, precio) -- a diferencia de los celulares, no hace
                    falta resolver el estado en vivo de la unidad. */}
                <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
                  {turno.itemsOtros.map((i) => (
                    <div
                      key={`${i.otroId}-${i.serial ?? "x"}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[13px]"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        {i.nombre}
                        {i.cantidad != null && i.cantidad > 1 && ` ×${i.cantidad}`}
                        {i.serial && <span className="text-neutral-400"> · {i.serial}</span>}
                      </span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {fmtUsd(i.precioUsd * (i.cantidad ?? 1))}
                      </span>
                    </div>
                  ))}
                </Card>
                <div className="hidden overflow-hidden rounded-xl border border-neutral-200 md:block">
                  <table className="w-full text-sm">
                    <thead>
                      <tr>
                        <th className={cn("px-4 py-2 text-center", thDivider)}>Ítem</th>
                        <th className="px-4 py-2 text-center">Precio</th>
                      </tr>
                    </thead>
                    <tbody>
                      {turno.itemsOtros.map((i) => (
                        <tr key={`${i.otroId}-${i.serial ?? "x"}`}>
                          <td className="px-4 py-2.5">
                            {i.nombre}
                            {i.cantidad != null && i.cantidad > 1 && (
                              <span className="text-neutral-400"> ×{i.cantidad}</span>
                            )}
                            {i.serial && (
                              <span className="text-neutral-400"> · {i.serial}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-center font-medium tabular-nums">
                            {fmtUsd(i.precioUsd * (i.cantidad ?? 1))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {!turno.ticketId &&
              (!turno.celularIds || turno.celularIds.length === 0) &&
              (!turno.itemsOtros || turno.itemsOtros.length === 0) && (
                <p className="text-sm text-neutral-400">
                  Sin ticket ni ítems vinculados.
                </p>
              )}

            {turno.nota && (
              <div>
                <p className="mb-2 border-b border-neutral-200 pb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  Observaciones
                </p>
                <div className="rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-800">
                  {turno.nota}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}
