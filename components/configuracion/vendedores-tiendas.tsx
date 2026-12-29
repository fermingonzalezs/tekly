"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { ChartTitle } from "@/components/ui/chart-title";
import { dotClass } from "@/lib/status";
import { errorNombreLista, TIENDA_NOMBRE_MAX } from "@/lib/tiendas";
import { cn } from "@/lib/utils";
import type { Tienda, Vendedor } from "@/lib/types";
import { guardarTiendaAction, guardarVendedorAction } from "@/app/(app)/configuracion/actions";

type Fila = { id: string; nombre: string; activo: boolean; nota?: string };
type Tipo = "vendedor" | "tienda";

/** Configuración → Usuarios y roles, debajo de la tabla: las listas que se
 * eligen al vender. Solo el admin las edita. */
export function VendedoresYTiendas({
  vendedores,
  tiendas,
  nombrePrincipal,
  onEditarNegocio,
}: {
  vendedores: Vendedor[];
  tiendas: Tienda[];
  nombrePrincipal: string;
  /** La tienda principal es el nombre del negocio: se edita ahí. */
  onEditarNegocio: () => void;
}) {
  const [editando, setEditando] = useState<{ tipo: Tipo; fila: Fila | null } | null>(null);

  const filasVendedores: Fila[] = vendedores.map((v) => ({
    id: v.id,
    nombre: v.nombre,
    activo: v.activo,
    nota: v.profileId ? "Usuario" : undefined,
  }));
  const filasTiendas: Fila[] = tiendas.map((t) => ({
    id: t.id,
    nombre: t.nombre,
    activo: t.activa !== false,
  }));

  return (
    <>
      <div className="grid gap-4 pt-3 lg:grid-cols-2 lg:items-start">
        <Lista
          titulo="Vendedores"
          sub="Los que se pueden elegir en una venta"
          boton="Nuevo vendedor"
          filas={filasVendedores}
          onNuevo={() => setEditando({ tipo: "vendedor", fila: null })}
          onEditar={(fila) => setEditando({ tipo: "vendedor", fila })}
        />
        <Lista
          titulo="Tiendas"
          sub="Para ventas, reparaciones y turnos"
          boton="Nueva tienda"
          principal={{ nombre: nombrePrincipal || "Tienda principal", onEditar: onEditarNegocio }}
          filas={filasTiendas}
          onNuevo={() => setEditando({ tipo: "tienda", fila: null })}
          onEditar={(fila) => setEditando({ tipo: "tienda", fila })}
        />
      </div>
      <EditarDialog
        key={editando ? `${editando.tipo}-${editando.fila?.id ?? "nuevo"}` : "lista-none"}
        editando={editando}
        otros={editando?.tipo === "tienda" ? filasTiendas : filasVendedores}
        reservado={editando?.tipo === "tienda" ? nombrePrincipal : undefined}
        onClose={() => setEditando(null)}
      />
    </>
  );
}

function Lista({
  titulo,
  sub,
  boton,
  principal,
  filas,
  onNuevo,
  onEditar,
}: {
  titulo: string;
  sub: string;
  boton: string;
  principal?: { nombre: string; onEditar: () => void };
  filas: Fila[];
  onNuevo: () => void;
  onEditar: (fila: Fila) => void;
}) {
  const orden = [...filas].sort((a, b) => Number(b.activo) - Number(a.activo));
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
        <ChartTitle align="left" sub={sub}>
          {titulo}
        </ChartTitle>
        <Button icon={Plus} variant="tonal" size="sm" onClick={onNuevo}>
          {boton}
        </Button>
      </div>
      <ul className="divide-y divide-neutral-100">
        {principal && (
          <FilaLista
            fila={{ id: "principal", nombre: principal.nombre, activo: true, nota: "Principal" }}
            onClick={principal.onEditar}
          />
        )}
        {orden.map((f) => (
          <FilaLista key={f.id} fila={f} onClick={() => onEditar(f)} />
        ))}
        {!principal && orden.length === 0 && (
          <li className="py-6 text-center text-sm text-neutral-500">Todavía no hay vendedores.</li>
        )}
      </ul>
    </Card>
  );
}

function FilaLista({ fila, onClick }: { fila: Fila; onClick: () => void }) {
  return (
    <li className="flex items-center gap-2 py-1.5">
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-sm",
          fila.activo ? "text-neutral-900" : "text-neutral-500",
        )}
        title={fila.nombre}
      >
        {fila.nombre}
      </span>
      {fila.nota && <span className="shrink-0 text-xs text-neutral-500">{fila.nota}</span>}
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
        <span
          className={cn("h-1.5 w-1.5 rounded-full", fila.activo ? dotClass.green : dotClass.gray)}
        />
        {fila.activo ? "Activo" : "Inactivo"}
      </span>
      <Button variant="ghost" size="sm" onClick={onClick} aria-label={`Editar ${fila.nombre}`}>
        Editar
      </Button>
    </li>
  );
}

function EditarDialog({
  editando,
  otros,
  reservado,
  onClose,
}: {
  editando: { tipo: Tipo; fila: Fila | null } | null;
  otros: Fila[];
  reservado?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const fila = editando?.fila ?? null;
  const esTienda = editando?.tipo === "tienda";
  const [nombre, setNombre] = useState(fila?.nombre ?? "");
  const [activo, setActivo] = useState(fila?.activo ?? true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = fila?.id ?? null;

  function guardar() {
    const local = errorNombreLista(nombre, otros, id, reservado);
    if (local) return setError(local);
    setError(null);
    startTransition(async () => {
      const r = await (esTienda ? guardarTiendaAction : guardarVendedorAction)(id, nombre, activo);
      if (r.error) return setError(r.error);
      router.refresh();
      onClose();
    });
  }

  const titulo = esTienda
    ? fila
      ? "Editar tienda"
      : "Nueva tienda"
    : fila
      ? "Editar vendedor"
      : "Nuevo vendedor";

  return (
    <Dialog
      open={!!editando}
      onClose={onClose}
      title={titulo}
      size="md"
      formulario
      footer={
        <>
          <Button variant="outline" fullOnMobile onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            fullOnMobile
            onClick={guardar}
            loading={pending}
            disabled={!nombre.trim()}
          >
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          guardar();
        }}
      >
        <Field label="Nombre">
          <Input
            autoFocus
            value={nombre}
            maxLength={TIENDA_NOMBRE_MAX}
            onChange={(e) => setNombre(e.target.value)}
          />
        </Field>
        {fila && (
          <label className="flex items-center gap-2 text-sm text-neutral-700">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="h-4 w-4 rounded border-neutral-300 text-accent"
            />
            {esTienda ? "Tienda activa" : "Vendedor activo"}
          </label>
        )}
        {fila && (
          <p className="text-xs text-neutral-500">
            El nombre nuevo se ve también en lo ya cargado.{" "}
            {esTienda ? "Desactivada" : "Desactivado"} no aparece para elegir, pero su historial
            queda.
          </p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </Dialog>
  );
}
