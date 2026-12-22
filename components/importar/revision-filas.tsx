"use client";

import { Fragment, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { IconButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { VarianteDialog } from "@/components/inventario/variante-dialog";
import {
  agruparPorGrupo,
  buscarVariante,
  claveVariante,
  nombreVariante,
  ordenarGrupos,
} from "@/lib/variantes";
import {
  completarFila,
  evaluarFilas,
  montoParaMostrar,
  opcionDe,
  ordenColumnas,
  type ColumnaImport,
  type EstadoFilaPreview,
  type FilaCruda,
  type ParseResult,
} from "@/lib/importacion";
import type { EntidadImportacion } from "@/lib/ia-lecturas";
import { dotClass, type Tone } from "@/lib/status";
import { cn } from "@/lib/utils";
import type { Variante, VarianteCategoria } from "@/lib/types";

export function Chip({ tone, label }: { tone: Tone; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-neutral-100 px-2 py-0.5 text-xs text-neutral-700">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass[tone]}`} />
      {label}
    </span>
  );
}

const TONO_ESTADO: Record<EstadoFilaPreview["status"], { tone: Tone; label: string }> = {
  ok: { tone: "green", label: "Lista" },
  error: { tone: "red", label: "Error" },
  duplicate: { tone: "amber", label: "Duplicada" },
};

const CELDA = "h-8 min-w-[7.5rem] px-2 text-center text-xs";

/** Monto en dólares: `U$ 1.300` a la vista; al editar, solo dígitos. */
function MontoCelda({
  valor,
  onChange,
  ariaLabel,
}: {
  valor: string;
  onChange: (v: string) => void;
  ariaLabel: string;
}) {
  const [editando, setEditando] = useState(false);
  return (
    <Input
      inputMode="numeric"
      value={editando ? valor : montoParaMostrar(valor)}
      placeholder="U$ 0"
      onFocus={() => setEditando(true)}
      onBlur={() => setEditando(false)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))}
      aria-label={ariaLabel}
      className={`${CELDA} tabular-nums`}
    />
  );
}

/** Preview editable: una fila por equipo/cliente, una columna por campo de la
 * plantilla (`estado` primero). La validez de cada fila no ocupa una columna:
 * va como un punto al lado del número y, si hay problema, en una línea debajo.
 * Cada cambio recalcula el estado de las filas (`evaluarFilas`). */
function TablaEditable({
  headers,
  columnas,
  filas,
  estados,
  onCambiar,
  onQuitar,
  orden: ordenProp,
  renderCeldaExtra,
  bloqueadas,
}: {
  headers: readonly string[];
  columnas: Record<string, ColumnaImport>;
  filas: FilaCruda[];
  estados: EstadoFilaPreview[];
  onCambiar: (rowNum: number, campo: string, valor: string) => void;
  onQuitar: (rowNum: number) => void;
  /** Orden de columnas ya resuelto (celulares mete la virtual «varianteId»). */
  orden?: string[];
  /** Celda propia por columna (la variante, que no es un input de texto). */
  renderCeldaExtra?: (campo: string, fila: FilaCruda) => React.ReactNode | null;
  /** Columnas de solo lectura para esa fila (datos que define la variante). */
  bloqueadas?: (fila: FilaCruda) => string[];
}) {
  const orden = ordenProp ?? ordenColumnas(headers);
  return (
    <div className="max-h-[28rem] overflow-auto rounded-xl border border-neutral-200">
      <table className="w-full text-center text-xs">
        <thead className="sticky top-0 z-10">
          <tr className="text-xs">
            <th className="px-2 py-2">#</th>
            {orden.map((h) => (
              <th key={h} className="whitespace-nowrap px-2 py-2">
                {columnas[h]?.label ?? h}
              </th>
            ))}
            <th className="px-2 py-2">
              <span className="sr-only">Quitar</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) => {
            const estado = estados[i];
            const tono = TONO_ESTADO[estado.status];
            return (
              <Fragment key={fila.rowNum}>
                <tr>
                  <td className="px-2 py-1.5">
                    <span
                      className="inline-flex items-center gap-1.5 tabular-nums text-neutral-500"
                      title={estado.detail ?? tono.label}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${dotClass[tono.tone]}`} />
                      {fila.rowNum}
                      <span className="sr-only">{tono.label}</span>
                    </span>
                  </td>
                  {orden.map((h) => {
                    const col = columnas[h] ?? { label: h };
                    const valor = fila.raw[h] ?? "";
                    const label = `${col.label}, fila ${fila.rowNum}`;
                    const cambiar = (v: string) => onCambiar(fila.rowNum, h, v);
                    const extra = renderCeldaExtra?.(h, fila);
                    if (extra) {
                      return (
                        <td key={h} className="px-1 py-1.5">
                          {extra}
                        </td>
                      );
                    }
                    if (col.monto) {
                      return (
                        <td key={h} className="px-1 py-1.5">
                          <MontoCelda valor={valor} onChange={cambiar} ariaLabel={label} />
                        </td>
                      );
                    }
                    if (col.opciones) {
                      // Si lo que vino no es ninguna opción, queda a la vista como
                      // «valor» para que se vea qué había, y la fila marca el error.
                      const elegida = opcionDe(col, valor);
                      return (
                        <td key={h} className="px-1 py-1.5">
                          <Select
                            value={elegida?.value ?? ""}
                            onChange={(e) => cambiar(e.target.value)}
                            aria-label={label}
                            className={`${CELDA} [text-align-last:center]`}
                          >
                            {!elegida && (
                              <option value="" disabled>
                                {valor.trim() ? `«${valor.trim()}» · elegí` : "Elegí…"}
                              </option>
                            )}
                            {col.opciones.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </Select>
                        </td>
                      );
                    }
                    const noAplica = col.deshabilitada?.(fila.raw) ?? false;
                    // Lo define la variante: se ve, pero no se edita acá.
                    const deVariante = (bloqueadas?.(fila) ?? []).includes(h);
                    return (
                      <td key={h} className="px-1 py-1.5">
                        <Input
                          value={noAplica ? "" : valor}
                          disabled={noAplica || deVariante}
                          title={deVariante ? "Lo define la variante" : undefined}
                          placeholder={noAplica ? "No aplica" : undefined}
                          inputMode={col.entero ? "numeric" : undefined}
                          onChange={(e) =>
                            cambiar(col.entero ? e.target.value.replace(/\D/g, "") : e.target.value)
                          }
                          aria-label={label}
                          className={cn(
                            CELDA,
                            col.entero && "tabular-nums",
                            (h === "imei" || h === "numeroSerie") && "min-w-[10.5rem] font-mono",
                          )}
                        />
                      </td>
                    );
                  })}
                  <td className="px-1 py-1.5">
                    <IconButton
                      aria-label={`Quitar fila ${fila.rowNum}`}
                      icon={Trash2}
                      variant="danger-ghost"
                      size="sm"
                      onClick={() => onQuitar(fila.rowNum)}
                    />
                  </td>
                </tr>
                {estado.detail && (
                  <tr>
                    <td
                      colSpan={orden.length + 2}
                      className={`px-2 pb-2 pt-0 text-[11px] leading-tight ${estado.status === "error" ? "text-red-600" : "text-amber-700"}`}
                    >
                      Fila {fila.rowNum} · {tono.label}: {estado.detail}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Revisión de filas crudas (CSV o leídas con IA): estado, tabla editable y
 * elección de variante. La usan Importar datos y «Leer con IA» de Nueva
 * compra; cada una aporta su parseo, su dedupe y qué hace al confirmar. */
export function useRevisionFilas<T>({
  entidad,
  headers,
  columnas,
  parseRow,
  marcarDuplicados,
  variantes,
  onVarianteCreada,
  precioDeVariante = false,
  orden,
}: {
  entidad: EntidadImportacion;
  headers: readonly string[];
  columnas: Record<string, ColumnaImport>;
  parseRow: (raw: Record<string, string>, rowNum: number) => ParseResult<T>;
  marcarDuplicados: (validos: { rowNum: number; data: T }[]) => Map<number, string>;
  /** Celulares y notebooks: variantes para elegir por fila (obligatoria).
   * Pueden venir de todas las categorías: se usan las de la entidad. */
  variantes?: Variante[];
  onVarianteCreada?: (v: Variante) => void;
  /** Una fila sin precio toma el de su variante. */
  precioDeVariante?: boolean;
  /** Orden de columnas propio (default: estado, variante y el resto). */
  orden?: string[];
}) {
  const [filas, setFilas] = useState<FilaCruda[]>([]);
  const [creadas, setCreadas] = useState<Variante[]>([]);
  const [creandoVariante, setCreandoVariante] = useState<FilaCruda | null>(null);
  const conVariantes = variantes !== undefined;
  const categoriaVariante: VarianteCategoria = entidad === "notebooks" ? "notebook" : "celular";
  const listaVariantes = useMemo(() => {
    const base = variantes ?? [];
    return [...base, ...creadas.filter((c) => !base.some((v) => v.id === c.id))].filter(
      (v) => v.categoria === categoriaVariante,
    );
  }, [variantes, creadas, categoriaVariante]);

  const varianteDe = (fila: FilaCruda) =>
    listaVariantes.find((v) => v.id === (fila.raw.varianteId ?? "")) ?? null;
  const gruposVariantes = ordenarGrupos(
    agruparPorGrupo(listaVariantes.filter((v) => v.activa)),
  );

  /** Columnas de la fila que define la variante (y que la fila no puede
   * editar mientras la tenga elegida). */
  function camposDeVariante(variante: Variante): Record<string, string> {
    if (variante.categoria === "notebook") {
      return {
        modelo: variante.modelo,
        memoria: variante.memoria,
        almacenamiento: variante.almacenamiento,
        ...(variante.pantalla ? { pantalla: variante.pantalla } : {}),
        condicion: variante.condicion,
      };
    }
    return {
      modelo: variante.modelo,
      almacenamiento: variante.almacenamiento,
      condicion: variante.condicion,
      ...(variante.color ? { color: variante.color } : {}),
    };
  }

  /** Datos clave de una fila, para sugerir/agrupar por variante. */
  function datosDeFila(raw: Record<string, string>) {
    return {
      categoria: categoriaVariante,
      modelo: raw.modelo ?? "",
      memoria: raw.memoria ?? "",
      almacenamiento: raw.almacenamiento ?? "",
      pantalla: categoriaVariante === "notebook" ? (raw.pantalla ?? "") : "",
      condicion: raw.condicion ?? "",
      color: categoriaVariante === "notebook" ? "" : (raw.color ?? ""),
    };
  }

  /** Copia a la fila los datos clave de la variante elegida (el precio de la
   * planilla se respeta: `precioPropio: true`). */
  function aplicarVariante(rowNum: number, varianteId: string) {
    const variante = listaVariantes.find((v) => v.id === varianteId);
    if (!variante) return;
    setFilas((prev) =>
      prev.map((f) =>
        f.rowNum === rowNum
          ? {
              ...f,
              raw: {
                ...f.raw,
                varianteId: variante.id,
                ...camposDeVariante(variante),
                ...precioSiFalta(f.raw, variante),
              },
            }
          : f,
      ),
    );
  }

  const estados = useMemo(
    () => evaluarFilas(filas, parseRow, marcarDuplicados),
    [filas, parseRow, marcarDuplicados],
  );

  /** Reemplaza las filas en revisión (vacío = limpiar). */
  function armar(filasRaw: Record<string, string>[]) {
    setFilas(
      filasRaw.map((raw, i) => {
        const filaRaw = completarFila(
          Object.fromEntries(headers.map((h) => [h, raw[h] ?? ""])),
          columnas,
        );
        if (!conVariantes) return { rowNum: i + 1, raw: filaRaw };
        // Sugerencia: la variante activa que coincide con los datos de la
        // fila (la primera con su color y, si no, la de cualquier color).
        const sugerida = buscarVariante(listaVariantes, datosDeFila(filaRaw));
        return {
          rowNum: i + 1,
          raw: { ...filaRaw, varianteId: sugerida?.id ?? "", ...(sugerida ? precioSiFalta(filaRaw, sugerida) : {}) },
        };
      }),
    );
  }

  function precioSiFalta(raw: Record<string, string>, v: Variante): Record<string, string> {
    return precioDeVariante && !raw.precioUsd?.trim() ? { precioUsd: String(v.precioUsd) } : {};
  }

  function cambiarCelda(rowNum: number, campo: string, valor: string) {
    setFilas((prev) =>
      prev.map((f) =>
        f.rowNum === rowNum ? { ...f, raw: completarFila({ ...f.raw, [campo]: valor }, columnas) } : f,
      ),
    );
  }

  function quitarFila(rowNum: number) {
    setFilas((prev) => prev.filter((f) => f.rowNum !== rowNum));
  }

  /** Celda de la columna virtual «variante»: selector agrupado + alta con los
   * datos de la fila. */
  function celdaVariante(fila: FilaCruda) {
    const actual = varianteDe(fila);
    return (
      <Select
        value={actual?.id ?? ""}
        onChange={(e) => {
          if (e.target.value === "__nueva") {
            setCreandoVariante(fila);
            return;
          }
          aplicarVariante(fila.rowNum, e.target.value);
        }}
        aria-label={`Variante, fila ${fila.rowNum}`}
        className={`${CELDA} min-w-[17rem] [text-align-last:center]`}
      >
        <option value="" disabled>
          Elegí…
        </option>
        {gruposVariantes.map((g) => (
          <optgroup key={g.clave} label={g.grupo}>
            {g.variantes.map((v) => (
              <option key={v.id} value={v.id}>
                {v.sku} · {nombreVariante(v)}
              </option>
            ))}
          </optgroup>
        ))}
        <option value="__nueva">+ Nueva variante con estos datos</option>
      </Select>
    );
  }

  const tabla = (
    <TablaEditable
      headers={headers}
      columnas={columnas}
      filas={filas}
      estados={estados}
      onCambiar={cambiarCelda}
      onQuitar={quitarFila}
      orden={
        orden ?? (conVariantes
          ? ["estado", "varianteId", ...headers.filter((h) => h !== "estado")]
          : undefined)
      }
      renderCeldaExtra={
        conVariantes
          ? (campo, fila) => (campo === "varianteId" ? celdaVariante(fila) : null)
          : undefined
      }
      bloqueadas={
        conVariantes
          ? (fila) => {
              const variante = varianteDe(fila);
              return variante ? Object.keys(camposDeVariante(variante)) : [];
            }
          : undefined
      }
    />
  );

  const dialogo = creandoVariante && (
        <VarianteDialog
          key={`import-variante-${creandoVariante.rowNum}`}
          open
          categoria={categoriaVariante}
          onClose={() => setCreandoVariante(null)}
          inicial={{
            grupo: creandoVariante.raw.modelo ?? "",
            modelo: creandoVariante.raw.modelo ?? "",
            memoria: creandoVariante.raw.memoria ?? "",
            almacenamiento: creandoVariante.raw.almacenamiento ?? "",
            pantalla: creandoVariante.raw.pantalla ?? "",
            condicion: creandoVariante.raw.condicion ?? "",
            color: creandoVariante.raw.color ?? "",
          }}
          grupos={gruposVariantes.map((g) => g.grupo)}
          skus={listaVariantes.map((v) => v.sku)}
          onSaved={(v) => {
            const clave = claveVariante(v);
            const coincide = (f: FilaCruda) => {
              const datos = datosDeFila(f.raw);
              return (
                claveVariante(datos) === clave ||
                (v.color === "" && claveVariante({ ...datos, color: "" }) === clave)
              );
            };
            setCreadas((prev) => [...prev, v]);
            onVarianteCreada?.(v);
            setFilas((prev) =>
              prev.map((f) =>
                !f.raw.varianteId && coincide(f)
                  ? {
                      ...f,
                      raw: {
                        ...f.raw,
                        varianteId: v.id,
                        ...camposDeVariante(v),
                        ...precioSiFalta(f.raw, v),
                      },
                    }
                  : f,
              ),
            );
            setCreandoVariante(null);
          }}
        />
  );

  const cuantas = (s: EstadoFilaPreview["status"]) => estados.filter((e) => e.status === s).length;
  return {
    filas,
    armar,
    tabla,
    dialogo,
    validas: cuantas("ok"),
    conError: cuantas("error"),
    duplicadas: cuantas("duplicate"),
  };
}
