"use client";

import { useCallback, useState, useTransition } from "react";
import { RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Select, Textarea } from "@/components/ui/field";
import { Chip, useRevisionFilas } from "@/components/importar/revision-filas";
import {
  COLUMNAS_COMPRA,
  filaAItemCompra,
  seriesRepetidas,
  type EntidadCompra,
} from "@/lib/compras-ia";
import type { ItemCompraStock } from "@/lib/compras";
import { IA_MAX_CARACTERES, etiquetaCupoIaCompra, type CupoIaCompra } from "@/lib/ia-lecturas";
import type { Variante } from "@/lib/types";
import { leerCompraConIaAction, retomarLecturaCompraAction } from "./actions";

/** «Leer con IA» de Nueva compra: pegar la lista del proveedor → revisar la
 * tabla → agregar todo a la compra. No guarda nada: los equipos entran al
 * stock cuando se guarda la compra. */
export function LeerConIaDialog({
  open,
  onClose,
  cupo,
  onCupo,
  variantes,
  onVarianteCreada,
  seriesEnStock,
  seriesEnCompra,
  onAgregar,
}: {
  open: boolean;
  onClose: () => void;
  cupo: CupoIaCompra;
  onCupo: (c: CupoIaCompra) => void;
  variantes: Variante[];
  onVarianteCreada: (v: Variante) => void;
  seriesEnStock: string[];
  /** IMEI/series ya agregados a esta compra. */
  seriesEnCompra: string[];
  onAgregar: (items: ItemCompraStock[]) => void;
}) {
  const [entidad, setEntidad] = useState<EntidadCompra>("celulares");
  const [texto, setTexto] = useState("");
  const [revisando, setRevisando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, startLectura] = useTransition();
  const [retomando, startRetomar] = useTransition();

  const parseRow = useCallback(
    (raw: Record<string, string>, rowNum: number) => filaAItemCompra(entidad, raw, rowNum, variantes),
    [entidad, variantes],
  );
  const revision = useRevisionFilas<ItemCompraStock>({
    entidad,
    ...COLUMNAS_COMPRA[entidad],
    parseRow,
    marcarDuplicados: (validos) => seriesRepetidas(validos, seriesEnStock, seriesEnCompra),
    variantes,
    onVarianteCreada,
    precioDeVariante: true,
  });
  const conProblemas = revision.conError + revision.duplicadas;

  function revisar(filas: Record<string, string>[]) {
    revision.armar(filas);
    setRevisando(true);
  }

  function leer() {
    setError(null);
    startLectura(async () => {
      try {
        const res = await leerCompraConIaAction(entidad, texto);
        if (res.cupo) onCupo(res.cupo);
        if (res.ok) revisar(res.filas);
        else setError(res.error);
      } catch {
        setError("No se pudo conectar. Probá de nuevo.");
      }
    });
  }

  function retomar() {
    setError(null);
    startRetomar(async () => {
      const filas = await retomarLecturaCompraAction(entidad).catch(() => null);
      if (filas?.length) revisar(filas);
      else setError(`No hay una lectura anterior de ${entidad}.`);
    });
  }

  function agregar() {
    const items = revision.filas.flatMap((f) => {
      const p = parseRow(f.raw, f.rowNum);
      return p.ok ? [p.data] : [];
    });
    onAgregar(items);
    onClose();
  }

  const n = revision.validas;
  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        size="4xl"
        title="Leer con IA"
        description={
          revisando
            ? "Revisá y corregí los datos antes de agregarlos a la compra"
            : "Pegá la lista del proveedor y la IA la ordena"
        }
        footer={
          revisando ? (
            <>
              <Button variant="outline" fullOnMobile onClick={() => setRevisando(false)}>
                Volver al texto
              </Button>
              <Button fullOnMobile disabled={n === 0 || conProblemas > 0} onClick={agregar}>
                {`Agregar ${n} a la compra`}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" fullOnMobile onClick={onClose} disabled={leyendo}>
                Cancelar
              </Button>
              <Button
                icon={Sparkles}
                fullOnMobile
                onClick={leer}
                loading={leyendo}
                disabled={!texto.trim() || cupo.restantes === 0 || retomando}
              >
                {leyendo ? "Leyendo…" : "Leer con IA"}
              </Button>
            </>
          )
        }
      >
        {revisando ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Chip tone="green" label={`${n} ${n === 1 ? "lista" : "listas"}`} />
              {revision.duplicadas > 0 && <Chip tone="amber" label={`${revision.duplicadas} ${revision.duplicadas === 1 ? "repetida" : "repetidas"}`} />}
              {revision.conError > 0 && <Chip tone="red" label={`${revision.conError} con error`} />}
            </div>
            {revision.tabla}
            <p className="text-xs text-neutral-500">
              {conProblemas > 0
                ? "Corregí o quitá las filas con error o repetidas para poder agregarlas."
                : "El precio que falta se completa con el de la variante. Los equipos entran al stock cuando guardes la compra."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <Field label="Qué vas a cargar" className="sm:max-w-xs">
              <Select value={entidad} onChange={(e) => setEntidad(e.target.value as EntidadCompra)}>
                <option value="celulares">Celulares</option>
                <option value="notebooks">Notebooks</option>
              </Select>
            </Field>
            <Textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              rows={10}
              maxLength={IA_MAX_CARACTERES}
              placeholder={
                "Pegá la lista tal como te la pasaron (WhatsApp, Excel, notas…). Ej.:\niPhone 13 128 azul 92% IMEI 353456789012345 U$ 300"
              }
              aria-label="Lista del proveedor"
            />
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-neutral-500">
              <span>
                Si hay un solo monto por equipo, se toma como <strong>costo</strong>.
              </span>
              <span>{etiquetaCupoIaCompra(cupo)}</span>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {cupo.usadas > 0 && (
              <Button variant="link" icon={RotateCcw} onClick={retomar} loading={retomando} disabled={leyendo}>
                Retomar la última lectura
              </Button>
            )}
          </div>
        )}
      </Dialog>
      {revision.dialogo}
    </>
  );
}
