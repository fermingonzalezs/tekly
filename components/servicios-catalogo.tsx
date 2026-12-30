"use client";

import { useState, useTransition } from "react";
import { Plus, Pencil, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AccionIcono, AccionesSeccion } from "@/components/ui/accion-icono";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Field, GrillaCampos, Input, Textarea } from "@/components/ui/field";
import { fmtUsd } from "@/lib/format";
import { useDolar } from "@/lib/dolar";
import { precioUsdDesde, type MonedaPrecio } from "@/lib/reparaciones";
import { CampoPrecioMoneda, EquivalenteArs } from "@/components/reparaciones/precio-moneda";
import type { Servicio } from "@/lib/types";

/** El global centra todo `th`/`td`; esto lo alinea al principio. */
const AL_PRINCIPIO = { textAlign: "left" } as const;

const blank: Servicio = {
  id: "",
  nombre: "",
  descripcion: "",
  precioUsd: 0,
  garantiaDias: 90,
  activo: true,
};

/** Catálogo editable de servicios de reparación. Vive dentro de Reparaciones. */
export function ServiciosCatalogo({
  initialServicios,
  onSave,
}: {
  initialServicios: Servicio[];
  onSave: (s: Servicio) => Promise<Servicio>;
}) {
  const [list, setList] = useState<Servicio[]>(initialServicios);
  const [editing, setEditing] = useState<Servicio | null>(null);
  const [pending, startTransition] = useTransition();

  function save(s: Servicio) {
    startTransition(async () => {
      const guardado = await onSave(s);
      setList((prev) =>
        s.id
          ? prev.map((x) => (x.id === guardado.id ? guardado : x))
          : [...prev, guardado],
      );
      setEditing(null);
    });
  }

  return (
    <div className="space-y-4">
      <AccionesSeccion className="md:justify-end">
        <AccionIcono
          icon={Plus}
          nombre="Nuevo servicio"
          principal
          onClick={() => setEditing(blank)}
        />
      </AccionesSeccion>

      <div className="space-y-2 md:hidden">
        {list.map((s) => (
          <Card key={s.id} className="p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-neutral-900">{s.nombre}</p>
                {s.descripcion && (
                  <p className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{s.descripcion}</p>
                )}
              </div>
              <p className="shrink-0 text-right text-sm font-semibold tabular-nums">
                {fmtUsd(s.precioUsd)}
                <EquivalenteArs usd={s.precioUsd} />
              </p>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2 text-xs text-neutral-500">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-neutral-400" />
                {s.garantiaDias === 0 ? "Sin garantía" : `${s.garantiaDias} días`}
              </span>
              <button
                onClick={() => setEditing(s)}
                className="inline-flex items-center gap-1 font-medium text-neutral-400 hover:text-accent"
              >
                <Pencil className="h-3.5 w-3.5" /> Editar
              </button>
              <Badge tone={s.activo ? "green" : "gray"}>
                {s.activo ? "Activo" : "Inactivo"}
              </Badge>
            </div>
          </Card>
        ))}
      </div>
      <Card className="hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-neutral-100 text-xs text-neutral-500">
              <th className="px-5 py-3" style={AL_PRINCIPIO}>Servicio</th>
              <th className="px-5 py-3">Precio</th>
              <th className="px-5 py-3">Garantía</th>
              <th className="px-5 py-3">Estado</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {list.map((s) => (
              <tr
                key={s.id}
                className="border-t border-neutral-100 first:border-t-0"
              >
                <td className="max-w-[420px] px-5 py-3" style={AL_PRINCIPIO}>
                  <span className="block text-[13px] font-medium text-neutral-900">{s.nombre}</span>
                  {s.descripcion && (
                    <span className="mt-0.5 block line-clamp-2 text-xs text-neutral-500" title={s.descripcion}>
                      {s.descripcion}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 font-semibold tabular-nums">
                  {fmtUsd(s.precioUsd)}
                  <EquivalenteArs usd={s.precioUsd} />
                </td>
                <td className="px-5 py-3 text-neutral-500 text-center">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-neutral-400" />
                    {s.garantiaDias === 0
                      ? "Sin garantía"
                      : `${s.garantiaDias} días`}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <Badge tone={s.activo ? "green" : "gray"}>
                    {s.activo ? "Activo" : "Inactivo"}
                  </Badge>
                </td>
                <td className="px-5 py-3">
                  <button
                    onClick={() => setEditing(s)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-accent"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <ServicioDialog
        key={editing?.id || "new"}
        servicio={editing}
        onClose={() => setEditing(null)}
        onSave={save}
        pending={pending}
      />
    </div>
  );
}

function ServicioDialog({
  servicio,
  onClose,
  onSave,
  pending,
}: {
  servicio: Servicio | null;
  onClose: () => void;
  onSave: (s: Servicio) => void;
  pending: boolean;
}) {
  const [draft, setDraft] = useState<Servicio>(servicio ?? blank);
  // El precio se puede tipear en U$ o en $; se guarda siempre en U$
  // (`precioUsdDesde`, a la cotización del momento), igual que los ítems del ticket.
  const [moneda, setMoneda] = useState<MonedaPrecio>("usd");
  const [monto, setMonto] = useState(servicio?.precioUsd ? String(servicio.precioUsd) : "");
  const cotizacion = useDolar().venta;
  const precioUsd = monto === "" ? NaN : precioUsdDesde(Number(monto), moneda, cotizacion);
  const precioValido = Number.isFinite(precioUsd) && precioUsd > 0;

  return (
    <Dialog
      open={!!servicio}
      onClose={onClose}
      title={servicio?.id ? "Editar servicio" : "Nuevo servicio"}
      formulario
      footer={
        <>
          <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={onClose}>
            Cancelar
          </Button>
          <Button loading={pending}
            size="sm"
            className="w-full sm:w-auto"
            disabled={!draft.nombre.trim() || !precioValido || pending}
            onClick={() => onSave({ ...draft, precioUsd })}
          >
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <GrillaCampos>
        <Field label="Nombre" className="sm:col-span-3">
          <Input
            value={draft.nombre}
            onChange={(e) => setDraft({ ...draft, nombre: e.target.value })}
            placeholder="Cambio de pantalla"
          />
        </Field>
        <Field label="Descripción" className="sm:col-span-3">
          <Textarea
            rows={2}
            value={draft.descripcion ?? ""}
            onChange={(e) => setDraft({ ...draft, descripcion: e.target.value })}
            placeholder="Opcional"
          />
        </Field>
        <CampoPrecioMoneda
          label="Precio"
          className="sm:col-span-2"
          monto={monto}
          moneda={moneda}
          onMonto={setMonto}
          onMoneda={setMoneda}
          cotizacion={cotizacion}
        />
        <Field label="Garantía (días)">
          <Input
            type="number"
            min={0}
            value={draft.garantiaDias}
            onChange={(e) =>
              setDraft({ ...draft, garantiaDias: Number(e.target.value) || 0 })
            }
          />
        </Field>
        <label className="flex items-center justify-center gap-2 text-sm text-neutral-600 sm:col-span-3">
          <input
            type="checkbox"
            checked={draft.activo}
            onChange={(e) => setDraft({ ...draft, activo: e.target.checked })}
            className="h-4 w-4 rounded border-neutral-300 text-accent"
          />
          Servicio activo (visible al cargar tickets)
        </label>
      </GrillaCampos>
    </Dialog>
  );
}
