"use client";

import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Search, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { StatCard } from "@/components/ui/stat-card";
import { SeccionTabla } from "@/components/ui/seccion-tabla";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { ticketStatus, turnoStatus, dotClass, type Tone } from "@/lib/status";
import { fmtDayMonth, fmtUsd, plural } from "@/lib/format";
import { useRealtime } from "@/components/notifications/realtime-provider";
import { cn } from "@/lib/utils";
import { filterPill } from "@/lib/ui-styles";
import type { Cliente, ModalidadVenta } from "@/lib/types";
import { MODALIDAD_LABEL, MODALIDADES } from "@/lib/ventas";
import type { KpisClientes } from "@/lib/clientes-inteligencia";
import type { SessionUser } from "@/lib/auth/types";
import { tieneRol } from "@/lib/roles";
import {
  createClienteAction,
  updateClienteAction,
  deleteClienteAction,
  getClienteHistorialAction,
} from "./actions";
import type { HistorialEntry } from "@/lib/db/clientes";
import { isoAFechaDDMMAAAA } from "@/lib/clientes";
import {
  CamposCliente,
  datosDeBorrador,
  validarBorradorCliente,
  type BorradorCliente,
} from "@/components/clientes/campos-cliente";

export function ClientesClient({
  initialClientes,
  kpis,
  graficos,
  user,
}: {
  initialClientes: Cliente[];
  kpis: KpisClientes;
  graficos: React.ReactNode;
  user: SessionUser;
}) {
  const { publish } = useRealtime();
  const esAdmin = tieneRol(user, "admin");
  const [list, setList] = useState<Cliente[]>(initialClientes);
  const [q, setQ] = useState("");
  const [tipo, setTipo] = useState<"todos" | ModalidadVenta>("todos");
  // ?open=<id>: deep links desde Analíticas (mapa de valor, cohortes, listas
  // de atención) abren la ficha directo -- mismo patrón que compras.
  const openParam = useSearchParams().get("open");
  const [openId, setOpenId] = useState<string | null>(openParam);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [, startDeleteTransition] = useTransition();

  const open = list.find((c) => c.id === openId) ?? null;
  const searchParams = useSearchParams();
  const router = useRouter();

  // ?accion=nuevo-cliente: el buscador global (CommandPalette) navega acá con
  // ese param. Efecto (no useState inicial) para que también funcione estando
  // ya parado en /clientes -- el componente no se remonta en la misma ruta.
  useEffect(() => {
    if (searchParams.get("accion") !== "nuevo-cliente") return;
    setCreating(true);
    router.replace("/clientes"); // limpia el param -- evita reabrir con back/refresh
  }, [searchParams, router]);

  function eliminarCliente(id: string) {
    const c = list.find((x) => x.id === id);
    setList((p) => p.filter((c) => c.id !== id));
    setOpenId(null);
    setConfirmDelete(false);
    startDeleteTransition(async () => {
      await deleteClienteAction(id);
    });
    if (c) {
      publish({
        type: "item_deleted",
        actor: user.nombre,
        entity: "Cliente",
        label: c.nombre,
      });
    }
  }

  const filtered = useMemo(
    () =>
      list.filter(
        (c) =>
          c.nombre.toLowerCase().includes(q.toLowerCase()) && (tipo === "todos" || c.tipo === tipo),
      ),
    [list, q, tipo],
  );

  return (
    <SeccionTabla
      id="clientes"
      graficos={graficos}
      tarjetas={
        <>
          <StatCard align="left" label="Clientes" value={kpis.total} />
          <StatCard
            align="left"
            label="Activos"
            value={kpis.activos}
            hint="últimos 90 días"
            delta={kpis.deltaActivos ?? undefined}
            deltaHint="vs 90 d previos"
          />
          <StatCard
            align="left"
            label="Valor por activo"
            value={fmtUsd(kpis.valorPromedio)}
            delta={kpis.deltaValorPromedio ?? undefined}
            deltaHint="vs 90 d previos"
          />
          <StatCard
            align="left"
            label="En riesgo"
            value={kpis.enRiesgo}
            hint={kpis.riesgoValorUsd > 0 ? `${fmtUsd(kpis.riesgoValorUsd)} en juego` : "sin historial"}
          />
        </>
      }
      filtros={
        <BarraFiltros
          busqueda={
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar cliente…"
                className={cn("w-full pl-9", filterPill)}
                aria-label="Buscar clientes"
              />
            </div>
          }
          contadorFiltros={tipo === "todos" ? 0 : 1}
          filtros={
            <Select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as "todos" | ModalidadVenta)}
              className={cn("w-full sm:w-52", filterPill)}
              aria-label="Filtrar por tipo de cliente"
            >
              <option value="todos">Todos los tipos</option>
              {MODALIDADES.map((m) => (
                <option key={m} value={m}>
                  {MODALIDAD_LABEL[m]}
                </option>
              ))}
            </Select>
          }
          accion={
            <Button icon={Plus}
              onClick={() => setCreating(true)}
              variant="tonal" fullOnMobile
            >
              Nuevo cliente
            </Button>
          }
        />
      }
    >

      <div className="space-y-2 md:hidden">
        {filtered.map((c) => (
          <Card
            key={c.id}
            onClick={() => setOpenId(c.id)}
            className="cursor-pointer overflow-hidden p-0"
          >
            <div className="bg-table-header px-4 py-2 text-white">
              <p className="break-words text-sm font-semibold">{c.nombre}</p>
            </div>
            <div className="flex items-stretch gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-xs text-neutral-500">
                  {c.telefono} · {c.email}
                  {c.instagram ? ` · @${c.instagram}` : ""}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-[11px] text-neutral-500">
                  <ChipTipoCliente tipo={c.tipo} />
                  <span>Cliente desde {c.desde}</span>
                  <span>{plural(c.compras, "compra")}</span>
                  <span>{plural(c.reparaciones, "reparación", "reparaciones")}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center border-l border-neutral-100 pl-3">
                <p className="text-base font-semibold tabular-nums">
                  {fmtUsd(c.gastadoUsd)}
                </p>
              </div>
            </div>
          </Card>
        ))}
        {filtered.length === 0 && (
          <p className="rounded-2xl border border-dashed border-neutral-200 px-4 py-10 text-center text-sm text-neutral-500">
            Sin clientes para esta búsqueda.
          </p>
        )}
      </div>

      <Card className="hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs text-neutral-500">
              <th className="px-3 py-3 lg:px-5 text-center">Cliente</th>
              <th className="px-3 py-3 lg:px-5 text-center">Tipo</th>
              <th className="px-3 py-3 lg:px-5 text-center">Teléfono</th>
              <th className="px-3 py-3 lg:px-5 text-center">Email</th>
              <th className="px-3 py-3 lg:px-5 text-center">Desde</th>
              <th className="px-3 py-3 lg:px-5 text-center">Compras</th>
              <th className="px-3 py-3 lg:px-5 text-center">Reparaciones</th>
              <th className="px-3 py-3 lg:px-5 text-center">Gastado</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr
                key={c.id}
                onClick={() => setOpenId(c.id)}
                className="cursor-pointer border-t border-neutral-100 first:border-t-0 hover:bg-neutral-50"
              >
                <td className="max-w-[160px] truncate px-3 py-2 lg:px-5 font-medium" title={c.nombre ?? undefined}>
                  {c.nombre}
                </td>
                <td className="px-3 py-2 lg:px-5">
                  <ChipTipoCliente tipo={c.tipo} />
                </td>
                <td className="whitespace-nowrap px-3 py-2 lg:px-5 text-center text-neutral-500">{c.telefono}</td>
                <td className="max-w-[180px] truncate px-3 py-2 lg:px-5 text-center text-neutral-500" title={c.email ?? undefined}>
                  {c.email}
                  {c.instagram && (
                    <span className="block truncate text-[11px] text-accent">@{c.instagram}</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-3 py-2 lg:px-5 text-center text-neutral-500">{c.desde}</td>
                <td className="px-3 py-2 lg:px-5 text-center tabular-nums">{c.compras}</td>
                <td className="px-3 py-2 lg:px-5 text-center tabular-nums">{c.reparaciones}</td>
                <td className="px-3 py-2 lg:px-5 text-center font-semibold tabular-nums">
                  {fmtUsd(c.gastadoUsd)}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-5 py-10 text-center text-sm text-neutral-500">
                  Sin clientes para esta búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>

      <Dialog
        open={!!open && !editing}
        onClose={() => setOpenId(null)}
        size="2xl"
        title={open?.nombre ?? ""}
        description={open ? `${MODALIDAD_LABEL[open.tipo]} · Cliente desde ${open.desde}` : ""}
        footer={
          open && (
            <>
              {esAdmin && (
                <Button icon={Trash2}
                  onClick={() => setConfirmDelete(true)}
                  variant="danger-outline" fullOnMobile className="sm:mr-auto"
                >
                  Eliminar cliente
                </Button>
              )}
              <Button
                onClick={() => setOpenId(null)}
                variant="outline" fullOnMobile
              >
                Cerrar
              </Button>
              <Button
                onClick={() => setEditing(true)}
                variant="primary" fullOnMobile
              >
                Editar
              </Button>
            </>
          )
        }
      >
        {open && <Ficha cliente={open} />}
      </Dialog>

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => open && eliminarCliente(open.id)}
        title="¿Eliminar cliente?"
        confirmLabel="Eliminar cliente"
      >
        {open && `Se eliminará «${open.nombre}». Esta acción no se puede deshacer.`}
      </ConfirmDialog>

      <ClienteFormDialog
        key={open ? `edit-${open.id}-${editing}` : "edit-none"}
        cliente={open}
        open={editing}
        onClose={() => setEditing(false)}
        onSaved={(c) => {
          setList((p) => p.map((x) => (x.id === c.id ? c : x)));
          setOpenId(c.id);
          setEditing(false);
        }}
      />

      <ClienteFormDialog
        key={creating ? "n" : "n0"}
        open={creating}
        onClose={() => setCreating(false)}
        onSaved={(c) => {
          setList((p) => [c, ...p]);
          setCreating(false);
        }}
      />
    </SeccionTabla>
  );
}

/** Minorista / mayorista: chip gris con el color en el punto. */
function ChipTipoCliente({ tipo }: { tipo: ModalidadVenta }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
      <span
        className={cn("h-1.5 w-1.5 rounded-full", dotClass[tipo === "mayorista" ? "violet" : "gray"])}
      />
      {MODALIDAD_LABEL[tipo]}
    </span>
  );
}

type FilaHistorial = {
  key: string;
  fecha: string;
  tipo: string;
  tipoTone: Tone;
  detalle: string;
  estadoLabel: string;
  estadoTone: Tone;
  monto: number | null;
};

function filaDe(e: HistorialEntry): FilaHistorial {
  const fecha = fmtDayMonth(e.fechaISO);
  if (e.tipo === "venta") {
    return {
      key: `v-${e.id}`,
      fecha,
      tipo: "Venta",
      tipoTone: "green",
      detalle: e.detalle,
      estadoLabel: "Cobrada",
      estadoTone: "green",
      monto: e.montoUsd,
    };
  }
  if (e.tipo === "reparacion") {
    const st = ticketStatus[e.estado as keyof typeof ticketStatus];
    return {
      key: `r-${e.id}`,
      fecha,
      tipo: "Reparación",
      tipoTone: "blue",
      detalle: e.detalle,
      estadoLabel: st.label,
      estadoTone: st.tone,
      monto: e.montoUsd,
    };
  }
  const st = turnoStatus[e.estado as keyof typeof turnoStatus];
  return {
    key: `t-${e.id}`,
    fecha,
    tipo: "Turno",
    tipoTone: "violet",
    detalle: e.detalle,
    estadoLabel: st.label,
    estadoTone: st.tone,
    monto: null,
  };
}

function Ficha({ cliente }: { cliente: Cliente }) {
  const [historial, setHistorial] = useState<HistorialEntry[] | null>(null);
  useEffect(() => {
    let cancelado = false;
    getClienteHistorialAction(cliente.id)
      .then((h) => {
        if (!cancelado) setHistorial(h);
      })
      .catch(() => {
        if (!cancelado) setHistorial([]);
      });
    return () => {
      cancelado = true;
    };
  }, [cliente.id]);

  const filas = (historial ?? []).map(filaDe);

  const infoFields = [
    { label: "Teléfono", value: cliente.telefono },
    {
      label: cliente.instagram ? "Email · Instagram" : "Email",
      value: cliente.email,
      debajo: cliente.instagram ? "@" + cliente.instagram : undefined,
    },
    { label: "Cliente desde", value: cliente.desde },
    { label: "Compras", value: String(cliente.compras) },
    { label: "Reparaciones", value: String(cliente.reparaciones) },
    { label: "Gastado", value: fmtUsd(cliente.gastadoUsd) },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Información general
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {infoFields.map((f) => (
            <Card key={f.label} className="p-2 text-center">
              <p className="font-grotesk truncate border-b border-neutral-300 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                {f.label}
              </p>
              <p className="mt-1.5 break-words text-sm font-normal text-neutral-600">{f.value}</p>
              {"debajo" in f && f.debajo && (
                <p className="truncate text-xs font-medium text-accent">{f.debajo}</p>
              )}
            </Card>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-1.5 border-b border-neutral-200 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
          Historial
        </p>

        <Card className="divide-y divide-neutral-100 overflow-hidden md:hidden">
          {historial === null ? (
            <p className="px-4 py-3 text-center text-[13px] text-neutral-500">Cargando…</p>
          ) : filas.length === 0 ? (
            <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
              Sin actividad registrada.
            </p>
          ) : (
            filas.map((f) => (
              <div key={f.key} className="px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-neutral-700">
                    <span
                      className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass[f.tipoTone])}
                    />
                    {f.tipo}
                  </span>
                  <span className="text-xs tabular-nums text-neutral-500">{f.fecha}</span>
                </div>
                <p className="mt-1 truncate text-sm text-neutral-800">{f.detalle}</p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs text-neutral-500">
                    <span
                      className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass[f.estadoTone])}
                    />
                    {f.estadoLabel}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {f.monto != null ? fmtUsd(f.monto) : "—"}
                  </span>
                </div>
              </div>
            ))
          )}
        </Card>

        <div className="hidden overflow-hidden rounded-xl border border-neutral-200 font-mono md:block">
          <div className="grid grid-cols-[100px_110px_1fr_130px_84px] gap-2 border-b border-neutral-200 bg-neutral-50 px-4 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
            <span>Fecha</span>
            <span>Tipo</span>
            <span>Detalle</span>
            <span>Estado</span>
            <span>Monto</span>
          </div>
          {historial === null ? (
            <p className="px-4 py-3 text-center text-[13px] text-neutral-500">Cargando…</p>
          ) : filas.length === 0 ? (
            <p className="px-4 py-3 text-center text-[13px] text-neutral-500">
              Sin actividad registrada.
            </p>
          ) : (
            filas.map((f) => (
              <div
                key={f.key}
                className="grid grid-cols-[100px_110px_1fr_130px_84px] items-center gap-2 border-t border-neutral-100 px-4 py-2 text-[12px] first:border-t-0"
              >
                <span className="truncate text-center text-neutral-500">{f.fecha}</span>
                <span className="flex items-center justify-center gap-1.5 truncate text-neutral-700">
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass[f.tipoTone])} />
                  {f.tipo}
                </span>
                <span className="truncate text-start text-neutral-800">{f.detalle}</span>
                <span className="flex items-center justify-center gap-1.5 truncate text-neutral-700">
                  <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass[f.estadoTone])} />
                  {f.estadoLabel}
                </span>
                <span className="text-end tabular-nums text-neutral-500">
                  {f.monto != null ? fmtUsd(f.monto) : "—"}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function ClienteFormDialog({
  cliente,
  open,
  onClose,
  onSaved,
}: {
  cliente?: Cliente | null;
  open: boolean;
  onClose: () => void;
  onSaved: (c: Cliente) => void;
}) {
  const [borrador, setBorrador] = useState<BorradorCliente>({
    nombre: cliente?.nombre ?? "",
    telefono: cliente?.telefono && cliente.telefono !== "—" ? cliente.telefono : "",
    email: cliente?.email && cliente.email !== "—" ? cliente.email : "",
    instagram: cliente?.instagram ?? "",
    nacimiento: isoAFechaDDMMAAAA(cliente?.fechaNacimiento),
    modalidad: cliente?.tipo ?? "minorista",
  });
  // Teléfono obligatorio en el alta; al editar, solo si el cliente ya lo
  // tenía (los clientes viejos sin teléfono se pueden seguir editando).
  const telefonoObligatorio = !cliente || !!(cliente.telefono && cliente.telefono !== "—");
  const { valido } = validarBorradorCliente(borrador, { telefonoObligatorio });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const { modalidad, ...resto } = datosDeBorrador(borrador);
      // Al editar, el tipo solo viaja si cambió.
      const data = { ...resto, tipo: modalidad === cliente?.tipo ? undefined : modalidad };
      try {
        const saved = cliente
          ? await updateClienteAction(cliente.id, data)
          : await createClienteAction(data);
        onSaved(saved);
      } catch {
        setError("No se pudo guardar el cliente. Revisá los datos y probá de nuevo.");
      }
    });
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={cliente ? "Editar cliente" : "Nuevo cliente"}
      size="lg"
      formulario
      footer={
        <>
          <Button
            onClick={onClose}
            variant="outline" fullOnMobile
          >
            Cancelar
          </Button>
          <Button loading={pending}
            onClick={submit}
            disabled={!valido || pending}
            variant="primary" fullOnMobile
          >
            {pending ? "Guardando…" : cliente ? "Guardar" : "Crear cliente"}
          </Button>
        </>
      }
    >
      <CamposCliente
        value={borrador}
        onChange={setBorrador}
        telefonoObligatorio={telefonoObligatorio}
      />
      {error && <p className="mt-3 text-xs text-red-600">{error}</p>}
    </Dialog>
  );
}
