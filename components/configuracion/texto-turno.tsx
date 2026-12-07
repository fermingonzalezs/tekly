"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChartTitle } from "@/components/ui/chart-title";
import { Field, Select, Textarea } from "@/components/ui/field";
import {
  CAMPOS_TEXTO_TURNO,
  TEXTO_TURNO_MAX,
  errorPlantillaTurno,
  plantillaTurnoInicial,
  textoTurno,
} from "@/lib/agenda";
import { hoyISO, sumarDias } from "@/lib/date-presets";
import { updatePlantillaTurnoAction } from "@/app/(app)/configuracion/actions";
import type { Negocio } from "@/lib/db/configuracion";
import type { PlantillaTurno, Tienda } from "@/lib/types";

const PRINCIPAL = "principal";

/** Configuración → Agenda: texto de «Copiar texto» de un turno, uno por
 * tienda. Texto de arriba, qué datos del turno van y texto de abajo, con la
 * vista previa al lado (con un turno de ejemplo). */
export function TextoTurnoConfig({ negocio, tiendas }: { negocio: Negocio; tiendas: Tienda[] }) {
  const [tiendaId, setTiendaId] = useState(PRINCIPAL);
  const tienda = tiendas.find((t) => t.id === tiendaId);
  const nombre = tienda?.nombre ?? negocio.nombre;
  const guardada = tienda ? tienda.textoTurno : negocio.textoTurno;

  return (
    <div className="space-y-4">
      {tiendas.length > 0 && (
        <Card className="max-w-md p-4">
          <Field label="Tienda / página">
            <Select value={tiendaId} onChange={(e) => setTiendaId(e.target.value)}>
              <option value={PRINCIPAL}>{negocio.nombre} (principal)</option>
              {tiendas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </Select>
          </Field>
        </Card>
      )}
      {/* `key`: al cambiar de tienda el editor arranca con la plantilla de esa. */}
      <EditorPlantilla
        key={tiendaId}
        tiendaId={tienda ? tienda.id : null}
        inicial={guardada ?? plantillaTurnoInicial(nombre, negocio.direccion)}
        configurada={!!guardada}
        nombreTienda={nombre}
        direccion={negocio.direccion}
      />
    </div>
  );
}

function EditorPlantilla({
  tiendaId,
  inicial,
  configurada,
  nombreTienda,
  direccion,
}: {
  tiendaId: string | null;
  inicial: PlantillaTurno;
  configurada: boolean;
  nombreTienda: string;
  direccion: string;
}) {
  const router = useRouter();
  const [p, setP] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pending, startTransition] = useTransition();

  const errorLocal = errorPlantillaTurno(p);
  const ejemplo = textoTurno(
    { cliente: "JUAN PÉREZ", tipo: "deja", fecha: sumarDias(hoyISO(), 1), hora: "15:30" },
    { equipos: ["IPHONE 13 128GB"], tienda: nombreTienda, direccion, plantilla: p },
  );

  function cambiar(cambio: Partial<PlantillaTurno>) {
    setP((x) => ({ ...x, ...cambio }));
    setGuardado(false);
    setError(null);
  }

  function guardar() {
    startTransition(async () => {
      const r = await updatePlantillaTurnoAction(tiendaId, p);
      if (r.error) {
        setError(r.error);
        return;
      }
      setGuardado(true);
      router.refresh();
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
      <Card className="p-5">
        <ChartTitle
          align="left"
          divider
          sub={
            configurada
              ? "Lo que se copia con «Copiar texto» en los turnos de esta tienda."
              : "Todavía no se personalizó: se copia el texto de siempre."
          }
        >
          Texto del turno
        </ChartTitle>
        <div className="space-y-4">
          <Field label="Texto de arriba">
            <Textarea
              rows={3}
              maxLength={TEXTO_TURNO_MAX}
              value={p.encabezado}
              onChange={(e) => cambiar({ encabezado: e.target.value })}
              placeholder="Ej: ¡Hola! Te confirmamos tu turno 👇"
            />
          </Field>

          <fieldset className="space-y-2">
            <legend className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Datos del turno
            </legend>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {CAMPOS_TEXTO_TURNO.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm text-neutral-700">
                  <input
                    type="checkbox"
                    checked={p.campos[c.id]}
                    onChange={(e) => cambiar({ campos: { ...p.campos, [c.id]: e.target.checked } })}
                    className="h-4 w-4 shrink-0 rounded border-neutral-300 text-accent"
                  />
                  {c.label}
                </label>
              ))}
            </div>
            <p className="text-xs text-neutral-500">
              Los que no tildes no se mandan. «Equipos» solo aparece si el turno tiene alguno.
            </p>
          </fieldset>

          <Field label="Texto de abajo">
            <Textarea
              rows={4}
              maxLength={TEXTO_TURNO_MAX}
              value={p.pie}
              onChange={(e) => cambiar({ pie: e.target.value })}
              placeholder="Ej: 🏢 Nuestra oficina se encuentra en …"
            />
          </Field>

          {(error ?? errorLocal) && (
            <p className="text-xs text-red-600">{error ?? errorLocal}</p>
          )}
          {guardado && <p className="text-xs text-emerald-600">Cambios guardados.</p>}
          <Button loading={pending} disabled={!!errorLocal} onClick={guardar} variant="primary">
            {pending ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </Card>

      <Card className="p-5">
        <ChartTitle align="left" divider sub="Con un turno de ejemplo.">
          Vista previa
        </ChartTitle>
        <pre className="whitespace-pre-wrap break-words rounded-xl bg-neutral-50 p-4 font-sans text-sm text-neutral-800">
          {ejemplo || "—"}
        </pre>
      </Card>
    </div>
  );
}
