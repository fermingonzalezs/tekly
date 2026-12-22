"use client";

import { useState, useTransition } from "react";
import Papa from "papaparse";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  RotateCcw,
  FileSpreadsheet,
  Laptop,
  Smartphone,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Chip, useRevisionFilas } from "@/components/importar/revision-filas";
import type { Variante } from "@/lib/types";
import { Textarea } from "@/components/ui/field";
import { IA_MAX_CARACTERES, etiquetaLecturasRestantes, type EntidadImportacion } from "@/lib/ia-lecturas";
import { useVolverAlOnboarding } from "@/components/onboarding/volver-al-onboarding";
import {
  CLIENTE_CSV_HEADERS,
  CELULAR_CSV_HEADERS,
  COLUMNAS_CELULAR,
  COLUMNAS_CLIENTE,
  COLUMNAS_NOTEBOOK,
  type ColumnaImport,
  NOTEBOOK_CSV_HEADERS,
  notebookTemplateCsv,
  parseNotebookRow,
  marcarSerieDuplicadaEnArchivo,
  clienteTemplateCsv,
  celularTemplateCsv,
  marcarClienteDuplicadoEnArchivo,
  marcarImeiDuplicadoEnArchivo,
  parseClienteRow,
  parseCelularRow,
  remapFilas,
  type ClienteImportInput,
  type FilaCruda,
  type ParseResult,
} from "@/lib/importacion";
import type { CelularInput } from "@/lib/db/inventario";
import type { NotebookInput } from "@/lib/notebooks";
import {
  importClientesAction,
  importCelularesAction,
  importNotebooksAction,
  leerConIaAction,
  retomarLecturaIaAction,
  type ImportResult,
} from "./actions";
import type { ComponentType } from "react";
import { tablaAHtml, tablaATsv } from "@/lib/portapapeles";

function descargar(contenido: string, filename: string) {
  const blob = new Blob([contenido], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Copia una tabla al portapapeles como HTML + TSV, **sincrónico** dentro del
 * click (`execCommand("copy")` + evento `copy`), así no depende de que la
 * página conserve el foco. Devuelve si se pudo copiar. */
function copiarTabla(filas: string[][]): boolean {
  const tsv = tablaATsv(filas);
  const html = tablaAHtml(filas);
  const alCopiar = (e: ClipboardEvent) => {
    e.preventDefault();
    e.clipboardData?.setData("text/plain", tsv);
    e.clipboardData?.setData("text/html", html);
  };
  document.addEventListener("copy", alCopiar);
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    document.removeEventListener("copy", alCopiar);
  }
}

/** Abre una planilla nueva de Google Sheets. No se abre sola al copiar la
 * plantilla: el navegador traería la pestaña nueva al frente y taparía el
 * modal con los pasos (no hay forma confiable de abrir una pestaña en el
 * fondo desde JS). Se abre desde el botón del modal, cuando ya se leyó.
 * `opener = null` corta el acceso de la planilla a esta ventana (mismo
 * resguardo que `noopener`, pero sin perder el handle). */
function abrirPlanillaNueva() {
  const ventana = window.open("https://sheets.new", "_blank");
  if (ventana) ventana.opener = null;
}

function ResultadoLista({
  rows,
}: {
  rows: { rowNum: number; status: "ok" | "error" | "duplicate" | "imported"; detail?: string }[];
}) {
  const problemas = rows.filter((r) => r.status !== "ok" && r.status !== "imported");
  if (problemas.length === 0) return null;
  return (
    <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-neutral-50 p-2 text-[11px]">
      {problemas.map((r) => (
        <p key={r.rowNum} className={r.status === "error" ? "text-red-600" : "text-amber-700"}>
          Fila {r.rowNum}: {r.detail}
        </p>
      ))}
    </div>
  );
}

/** Tarjeta de import genérica -- comparte el flujo cargar (CSV o texto leído
 * con IA) → tabla editable (parseo + dedupe client-side, recalculado en cada
 * cambio) → confirmar (la Server Action revalida todo de nuevo) → resultado,
 * para celulares, notebooks y clientes. Cada instancia sólo aporta el
 * schema/dedupe/action de su dominio (`lib/importacion.ts`). */
function ImportCard<T>({
  titulo,
  descripcion,
  icon: Icon,
  headers,
  columnas,
  templateCsv,
  templateFilename,
  parseRow,
  marcarDuplicados,
  action,
  entidad,
  iaRestantes,
  onIaRestantes,
  variantes,
}: {
  entidad: EntidadImportacion;
  iaRestantes: number;
  onIaRestantes: (restantes: number) => void;
  titulo: string;
  descripcion: string;
  icon: ComponentType<{ className?: string }>;
  headers: readonly string[];
  /** Título, desplegable, monto y "no aplica" de cada columna. */
  columnas: Record<string, ColumnaImport>;
  templateCsv: () => string;
  templateFilename: string;
  parseRow: (raw: Record<string, string>, rowNum: number) => ParseResult<T>;
  marcarDuplicados: (validos: { rowNum: number; data: T }[]) => Map<number, string>;
  action: (rows: FilaCruda[]) => Promise<ImportResult>;
  /** Celulares y notebooks: variantes para elegir por fila (obligatoria).
   * Pueden venir de todas las categorías: se usan las de la entidad. */
  variantes?: Variante[];
}) {
  const [estado, setEstado] = useState<"idle" | "preview" | "done">("idle");
  const [origen, setOrigen] = useState<"csv" | "ia">("csv");
  const [resultado, setResultado] = useState<ImportResult | null>(null);
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [modoIa, setModoIa] = useState(false);
  const [textoIa, setTextoIa] = useState("");
  const [leyendo, startLectura] = useTransition();
  const [avisoIa, setAvisoIa] = useState(false);
  const conCupo = Number.isFinite(iaRestantes);
  const [ayudaPlanilla, setAyudaPlanilla] = useState<"pegar" | "csv" | null>(null);
  const volverAlOnboarding = useVolverAlOnboarding();
  const revision = useRevisionFilas<T>({ entidad, headers, columnas, parseRow, marcarDuplicados, variantes });
  const { filas, validas, conError, duplicadas } = revision;

  /** Mismo preview editable para un CSV subido y para las filas de la IA. */
  function armarPreview(filasRaw: Record<string, string>[], desde: "csv" | "ia") {
    revision.armar(filasRaw);
    setOrigen(desde);
    setEstado("preview");
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErrorArchivo(null);

    const texto = await file.text();
    const csv = Papa.parse<Record<string, string>>(texto, { header: true, skipEmptyLines: true });
    const remap = remapFilas(headers, csv.data);
    if (!remap.ok) {
      setErrorArchivo(`Faltan columnas en el CSV: ${remap.faltantes.join(", ")}`);
      return;
    }
    armarPreview(remap.filas, "csv");
  }

  function leerConIa() {
    setAvisoIa(false);
    setErrorArchivo(null);
    startLectura(async () => {
      const res = await leerConIaAction(entidad, textoIa);
      onIaRestantes(res.restantes);
      if (!res.ok) {
        setErrorArchivo(res.error);
        return;
      }
      setModoIa(false);
      setTextoIa("");
      armarPreview(res.filas, "ia");
    });
  }

  function retomarLectura() {
    setErrorArchivo(null);
    startLectura(async () => {
      const guardadas = await retomarLecturaIaAction(entidad);
      if (!guardadas?.length) {
        setErrorArchivo("No se encontró la lectura con IA guardada.");
        return;
      }
      armarPreview(guardadas, "ia");
    });
  }

  /** Copia la plantilla al portapapeles y explica en un modal cómo cargarla
   * en una planilla nueva. Sheets no acepta datos por URL: la planilla nace
   * vacía y se pega a mano. La pestaña de Sheets la abre el botón del modal
   * (`abrirPlanillaNueva`), no este click: si se abriera acá, el navegador la
   * traería al frente y el modal quedaría detrás. La copia es sincrónica y
   * sale dentro del click; si falla no se abre el modal y se avisa. */
  function abrirEnSheets() {
    setErrorArchivo(null);
    const filas = Papa.parse<string[]>(templateCsv(), { skipEmptyLines: true }).data;
    if (!copiarTabla(filas)) {
      setErrorArchivo(
        "No se pudo copiar la plantilla. Descargá el CSV y abrilo en Google Sheets (Archivo → Importar).",
      );
      return;
    }
    setAyudaPlanilla("pegar");
  }

  /** Descarga el CSV y abre el mismo modal de ayuda, con los pasos para
   * importarlo en una planilla (Google Sheets, Excel o Numbers). */
  function descargarPlantilla() {
    descargar(templateCsv(), templateFilename);
    setAyudaPlanilla("csv");
  }

  function confirmar() {
    startTransition(async () => {
      const res = await action(filas);
      // Con errores se queda acá para que se vea el detalle de cada fila.
      if (res.errors === 0 && res.inserted > 0 && (await volverAlOnboarding())) return;
      setResultado(res);
      setEstado("done");
    });
  }

  function reiniciar() {
    setEstado("idle");
    revision.armar([]);
    setResultado(null);
    setErrorArchivo(null);
  }

  return (
    <Card className={estado === "idle" ? "p-5" : "p-5 lg:col-span-2"}>
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Icon className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-neutral-900">{titulo}</p>
              <p className="text-[13px] text-neutral-500">{descripcion}</p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
            <Button variant="outline" size="sm" icon={FileSpreadsheet} onClick={abrirEnSheets}>
              Google Sheets
            </Button>
            <Button variant="outline" size="sm" icon={Download} onClick={descargarPlantilla}>
              CSV
            </Button>
          </div>
        </div>

        {estado === "idle" && modoIa && (
          <div className="space-y-2">
            <Textarea
              value={textoIa}
              onChange={(e) => setTextoIa(e.target.value)}
              rows={8}
              maxLength={IA_MAX_CARACTERES}
              placeholder="Pegá acá tu lista tal como la tenés (WhatsApp, Excel, notas…). Una línea por equipo o cliente funciona mejor."
              aria-label={`Texto para leer con IA: ${titulo.toLowerCase()}`}
            />
            <p className="text-xs text-neutral-500">
              {textoIa.length.toLocaleString("es-AR")} / {IA_MAX_CARACTERES.toLocaleString("es-AR")}{" "}
              caracteres
              {conCupo && " · Una sola lectura por organización para este tipo: pegá la lista completa."}
            </p>
            {errorArchivo && <p className="text-xs text-red-600">{errorArchivo}</p>}
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setModoIa(false);
                  setErrorArchivo(null);
                }}
                disabled={leyendo}
              >
                Cancelar
              </Button>
              <Button icon={Sparkles} onClick={() => (conCupo ? setAvisoIa(true) : leerConIa())} loading={leyendo} disabled={!textoIa.trim()}>
                {leyendo ? "Leyendo…" : "Leer con IA"}
              </Button>
            </div>
          </div>
        )}

        {estado === "idle" && !modoIa && (
          <div className="space-y-2">
            <label className="group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-200 bg-neutral-50 px-4 py-8 text-center transition-colors hover:border-accent/40 hover:bg-accent-soft/40">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-accent shadow-sm ring-1 ring-neutral-200 transition-colors group-hover:ring-accent/30">
                <Upload className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-medium text-neutral-700">Elegir archivo CSV</p>
                <p className="text-xs text-neutral-500">Usá la plantilla para respetar las columnas</p>
              </div>
              <input type="file" accept=".csv" onChange={onFile} className="sr-only" />
            </label>
            {errorArchivo && <p className="text-xs text-red-600">{errorArchivo}</p>}
            <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center">
              {iaRestantes > 0 ? (
                <>
                  <Button
                    variant="link"
                    icon={Sparkles}
                    onClick={() => {
                      setModoIa(true);
                      setErrorArchivo(null);
                    }}
                  >
                    Pegar texto y leer con IA
                  </Button>
                  <span className="text-xs text-neutral-500">{etiquetaLecturasRestantes(iaRestantes)}</span>
                </>
              ) : (
                <>
                  <Button variant="link" icon={RotateCcw} onClick={retomarLectura} loading={leyendo}>
                    Retomar la lectura con IA
                  </Button>
                  <span className="text-xs text-neutral-500">Tu organización ya usó la lectura de este tipo</span>
                </>
              )}
            </div>
          </div>
        )}

        {estado === "preview" && (
          <div className="space-y-3">
            <p className="text-[13px] text-neutral-600">
              {origen === "ia"
                ? "Esto es lo que leyó la IA. Revisá y corregí cada dato antes de importar: nada se guarda hasta que confirmes."
                : "Revisá y corregí los datos antes de importar: nada se guarda hasta que confirmes."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip tone="green" label={`${validas} listas`} />
              {duplicadas > 0 && <Chip tone="amber" label={`${duplicadas} duplicadas`} />}
              {conError > 0 && <Chip tone="red" label={`${conError} con error`} />}
            </div>
            {revision.tabla}
            <p className="text-xs text-neutral-500">
              Es la carga inicial: con {entidad} ya cargados, esta importación no vuelve a aparecer
              cuando salgas de la pantalla.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={reiniciar} disabled={pending}>
                Cancelar
              </Button>
              <Button onClick={confirmar} disabled={validas === 0} loading={pending}>
                {pending ? "Importando…" : `Importar ${validas} ${validas === 1 ? "fila" : "filas"}`}
              </Button>
            </div>
            {conError + duplicadas > 0 && (
              <p className="text-xs text-neutral-500">
                Las filas con error o duplicadas no se importan: corregilas o quitalas.
              </p>
            )}
          </div>
        )}

        {estado === "done" && resultado && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              <p className="text-sm font-medium">Importación completa</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Chip tone="green" label={`${resultado.inserted} importados`} />
              {resultado.skipped > 0 && <Chip tone="amber" label={`${resultado.skipped} omitidos (duplicados)`} />}
              {resultado.errors > 0 && <Chip tone="red" label={`${resultado.errors} con error`} />}
            </div>
            <ResultadoLista rows={resultado.rows} />
            <Button variant="outline" onClick={reiniciar}>
              Importar otro archivo
            </Button>
          </div>
        )}
      </div>

      <Dialog
        open={avisoIa}
        onClose={() => setAvisoIa(false)}
        title="Una sola lectura por organización"
        footer={
          <>
            <Button variant="outline" fullOnMobile onClick={() => setAvisoIa(false)}>
              Volver a revisar
            </Button>
            <Button variant="primary" fullOnMobile icon={Sparkles} onClick={leerConIa}>
              Usar la lectura
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-neutral-700">
          <p>
            Tu organización puede leer <strong>{entidad}</strong> con IA{" "}
            <strong>una sola vez</strong>. Es una para todo el negocio, no una por usuario, y no se
            renueva.
          </p>
          <p>Antes de seguir, fijate que hayas pegado la lista completa.</p>
          <p className="text-xs text-neutral-500">
            Si la lectura falla, no se gasta. Después podés corregir los datos antes de importar, y
            la carga por CSV no tiene límite.
          </p>
        </div>
      </Dialog>

      <AyudaPlanillaDialog
        modo={ayudaPlanilla ?? "pegar"}
        abierto={ayudaPlanilla !== null}
        filename={templateFilename}
        onClose={() => setAyudaPlanilla(null)}
      />

      {revision.dialogo}
    </Card>
  );
}

/** Ayuda de la plantilla: un solo modal para las dos vías. `pegar` explica
 * cómo pegar lo que quedó en el portapapeles en una planilla nueva; `csv`
 * explica cómo importar el archivo descargado. El cierre del flujo
 * (completar, descargar CSV, subirlo acá) es el mismo en los dos. */
function AyudaPlanillaDialog({
  abierto,
  modo,
  filename,
  onClose,
}: {
  abierto: boolean;
  modo: "pegar" | "csv";
  filename: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={abierto}
      onClose={onClose}
      title="Cómo cargar la planilla"
      description={
        modo === "pegar"
          ? "Copiamos la plantilla: creá una planilla nueva y pegala en A1."
          : `Descargamos ${filename} con las columnas de la plantilla.`
      }
      size="lg"
      footer={
        <>
          <Button variant="outline" fullOnMobile onClick={onClose} className="sm:ml-auto">
            Cerrar
          </Button>
          <Button variant="primary" fullOnMobile icon={ExternalLink} onClick={abrirPlanillaNueva}>
            Abrir planilla
          </Button>
        </>
      }
    >
      <ol className="list-decimal space-y-2.5 pl-5 text-start text-[13px] text-neutral-700">
        {modo === "pegar" ? (
          <li>
            Tocá <strong>Abrir planilla</strong> acá abajo: se crea una planilla nueva de Google
            Sheets en otra pestaña.
          </li>
        ) : (
          <>
            <li>
              Tocá <strong>Abrir planilla</strong> acá abajo y andá a{" "}
              <strong>Archivo → Importar</strong>.
            </li>
            <li>
              Elegí <strong>Subir</strong> y seleccioná{" "}
              <code className="font-mono">{filename}</code>.
            </li>
            <li>
              Dejá el separador en <strong>Detectar automáticamente</strong> y elegí{" "}
              <strong>Reemplazar hoja de cálculo</strong>.
            </li>
          </>
        )}
        {modo === "pegar" && (
          <li>
            En la planilla, tocá la celda <strong>A1</strong> y pegá con <strong>Ctrl+V</strong> (
            <strong>⌘V</strong> en Mac): la plantilla entra en columnas.
          </li>
        )}
        <li>
          Cargá una fila por equipo (o cliente). Borrá la fila de ejemplo y las filas de notas de
          abajo.
        </li>
        <li>
          Bajala con <strong>Archivo → Descargar → CSV</strong> (en Excel o Numbers, «Guardar
          como» CSV).
        </li>
        <li>
          Volvé acá y subila con <strong>Elegir archivo CSV</strong>.
        </li>
      </ol>
      <p className="mt-3 text-xs text-neutral-500">
        Las columnas tienen que quedar como en la plantilla: la importación lee cada dato por
        nombre de columna, no por posición.
      </p>
    </Dialog>
  );
}

export function ImportarDatos({
  iaRestantes: iaRestantesInicial,
  variantes,
  disponibles: disponiblesInicial,
}: {
  iaRestantes: Record<EntidadImportacion, number>;
  /** Variantes de celulares y notebooks (obligatorias al importar). */
  variantes: Variante[];
  /** Tipos que la organización todavía no cargó. */
  disponibles: EntidadImportacion[];
}) {
  // Los de cuando se abrió la pantalla: al importar, el server refresca la
  // página y la tarjeta desaparecería antes de mostrar el resultado.
  const [disponibles] = useState(disponiblesInicial);
  // Una lectura con IA por tipo: lo actualiza la respuesta de cada lectura.
  const [iaRestantes, setIaRestantes] = useState(iaRestantesInicial);
  const ia = (entidad: EntidadImportacion) => ({
    iaRestantes: iaRestantes[entidad],
    onIaRestantes: (n: number) => setIaRestantes((prev) => ({ ...prev, [entidad]: n })),
  });
  if (disponibles.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-semibold text-neutral-900">Tu organización ya tiene datos cargados</p>
        <p className="mx-auto mt-1 max-w-md text-[13px] text-neutral-500">
          La importación es solo para empezar. Los equipos nuevos se cargan con «Nueva compra» y los
          clientes, desde su sección.
        </p>
        <ButtonLink href="/compras?accion=nueva-compra" className="mt-4">
          Nueva compra
        </ButtonLink>
      </Card>
    );
  }
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {disponibles.includes("celulares") && (
      <ImportCard<CelularInput>
        titulo="Importar celulares"
        descripcion="Alta masiva de celulares existentes por IMEI"
        icon={Smartphone}
        headers={CELULAR_CSV_HEADERS}
        columnas={COLUMNAS_CELULAR}
        templateCsv={celularTemplateCsv}
        variantes={variantes}
        entidad="celulares"
        {...ia("celulares")}
        templateFilename="plantilla-celulares.csv"
        parseRow={parseCelularRow}
        marcarDuplicados={(validos) =>
          marcarImeiDuplicadoEnArchivo(validos.map((v) => ({ rowNum: v.rowNum, imei: v.data.imei })))
        }
        action={importCelularesAction}
      />
      )}
      {disponibles.includes("notebooks") && (
      <ImportCard<NotebookInput>
        titulo="Importar notebooks"
        descripcion="Alta masiva de notebooks existentes por número de serie"
        icon={Laptop}
        headers={NOTEBOOK_CSV_HEADERS}
        columnas={COLUMNAS_NOTEBOOK}
        templateCsv={notebookTemplateCsv}
        variantes={variantes}
        entidad="notebooks"
        {...ia("notebooks")}
        templateFilename="plantilla-notebooks.csv"
        parseRow={parseNotebookRow}
        marcarDuplicados={(validos) =>
          marcarSerieDuplicadaEnArchivo(
            validos.map((v) => ({ rowNum: v.rowNum, numeroSerie: v.data.numeroSerie })),
          )
        }
        action={importNotebooksAction}
      />
      )}
      {disponibles.includes("clientes") && (
      <ImportCard<ClienteImportInput>
        titulo="Importar clientes"
        descripcion="Alta masiva de clientes existentes"
        icon={Users}
        headers={CLIENTE_CSV_HEADERS}
        columnas={COLUMNAS_CLIENTE}
        templateCsv={clienteTemplateCsv}
        entidad="clientes"
        {...ia("clientes")}
        templateFilename="plantilla-clientes.csv"
        parseRow={parseClienteRow}
        marcarDuplicados={(validos) =>
          marcarClienteDuplicadoEnArchivo(
            validos.map((v) => ({ rowNum: v.rowNum, telefono: v.data.telefono, email: v.data.email })),
          )
        }
        action={importClientesAction}
      />
      )}
    </div>
  );
}
