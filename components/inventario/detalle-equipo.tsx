"use client";

/**
 * Piezas del detalle de un equipo de Inventario (celular / notebook ya
 * cargado). Dos modos en el mismo `Dialog`:
 *
 * - **Ver** (`VerEquipo`): modal angosto de solo lectura — SKU arriba, estado,
 *   tarjetas Venta / Costo / Ganancia, datos en dos columnas, notas y los
 *   últimos movimientos.
 * - **Editar**: casillas compactas (`Dialog compacto`) separadas en
 *   «Detalles» y «Costos y precios» (`TituloSeccion`, `CampoEd`), con la
 *   variante en una banda (`BandaVariante`, lápiz para cambiarla), batería
 *   con el «%» fijo (`CampoBateria`), montos con «U$ 1.150» (`CampoMonto`) y
 *   el estado con el mismo chip de la tabla (`SelectEstado`).
 *
 * Maqueta de referencia: `plans/031-detalle-equipo-maqueta.html`.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Pencil, ShoppingCart } from "lucide-react";
import { Button, IconButton } from "@/components/ui/button";
import { ConNombre } from "@/components/ui/con-nombre";
import { useCarritoVenta } from "@/components/ventas/carrito-venta";
import { enCarrito, type TipoCarrito } from "@/lib/carrito-venta";
import { celularStatus, dotClass } from "@/lib/status";
import { fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CelularStatus, Movimiento } from "@/lib/types";

// ── Ver ─────────────────────────────────────────────────────────

/** Chip de estado: el mismo de las tablas (gris + punto de color). */
export function ChipEstado({ estado }: { estado: CelularStatus }) {
  const s = celularStatus[estado];
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-700">
      <span className={cn("h-1.5 w-1.5 rounded-full", dotClass[s.tone])} />
      {s.label}
    </span>
  );
}

export type DatoEquipo = { label: string; valor: React.ReactNode; mono?: boolean };

function Kpi({ label, valor, hint, tono }: { label: string; valor: string; hint?: string; tono?: "neg" }) {
  return (
    <div className="rounded-xl border border-neutral-200/80 bg-white px-3 py-2.5 text-start">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{label}</p>
      <p className={cn("whitespace-nowrap font-grotesk text-base font-semibold tabular-nums text-neutral-900 sm:text-xl", tono === "neg" && "text-red-600")}>
        {valor}
      </p>
      {hint && <p className="text-[11px] leading-tight text-neutral-500">{hint}</p>}
    </div>
  );
}

export function TituloSeccion({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("mb-2 mt-4 border-b border-neutral-200 pb-1.5 text-start text-[11px] font-semibold uppercase tracking-wider text-neutral-500", className)}>
      {children}
    </p>
  );
}

/** Últimos 3 movimientos + «Ver los N» (despliega el resto). */
function MovimientosCortos({ movimientos }: { movimientos: Movimiento[] | null }) {
  const [todos, setTodos] = useState(false);
  if (movimientos === null) return <p className="text-start text-[12px] text-neutral-500">Cargando…</p>;
  if (movimientos.length === 0) return <p className="text-start text-[12px] text-neutral-500">Sin movimientos registrados.</p>;
  const visibles = todos ? movimientos : movimientos.slice(0, 3);
  return (
    <div className="text-start">
      {visibles.map((m, i) => (
        <div key={i} className="flex items-baseline gap-3 border-b border-neutral-100 py-1.5 text-[12.5px] last:border-b-0">
          <span className="w-[92px] shrink-0 whitespace-nowrap tabular-nums text-neutral-500">
            {m.fecha} · {m.hora}
          </span>
          <span className="min-w-0 flex-1 text-neutral-800">{m.detalle}</span>
          <span className="shrink-0 whitespace-nowrap text-accent">{m.usuario}</span>
        </div>
      ))}
      {movimientos.length > 3 && (
        <button type="button" onClick={() => setTodos((t) => !t)} className="mt-1.5 text-xs text-accent hover:underline">
          {todos ? "Ver menos" : `Ver los ${movimientos.length} movimientos`}
        </button>
      )}
    </div>
  );
}

/** Cuerpo del modo Ver. `costoUsd` null = el usuario no ve costos. */
export function VerEquipo({
  sku,
  estado,
  ventaUsd,
  mayoristaUsd,
  costoUsd,
  datos,
  notas,
  movimientos,
  tituloDatos = "Datos del equipo",
  subtitulo,
  chip,
  ventaHint,
  costoHint,
  children,
}: {
  sku: string;
  estado?: CelularStatus;
  /** Línea chica bajo el título (ej. «iPad · serializado»). */
  subtitulo?: string;
  /** Reemplaza al chip de estado (ej. «14 uds»). */
  chip?: React.ReactNode;
  ventaHint?: string;
  costoHint?: string;
  /** Bloque extra después de los datos (ej. la tabla de unidades). */
  children?: React.ReactNode;
  ventaUsd: number;
  mayoristaUsd?: number | null;
  costoUsd: number | null;
  datos: DatoEquipo[];
  notas?: string;
  movimientos: Movimiento[] | null;
  tituloDatos?: string;
}) {
  const ganancia = costoUsd != null && costoUsd > 0 ? ventaUsd - costoUsd : null;
  const margen = ganancia != null && ventaUsd > 0 ? (ganancia / ventaUsd) * 100 : null;
  return (
    <div className="text-start">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "break-words font-medium tracking-tight text-neutral-900",
              sku.length > 28 ? "text-base" : "text-xl",
            )}
          >
            {sku}
          </p>
          {subtitulo && <p className="text-xs text-neutral-500">{subtitulo}</p>}
        </div>
        {chip ?? (estado && <ChipEstado estado={estado} />)}
      </div>

      <div className={cn("mt-4 grid gap-2", costoUsd != null ? "grid-cols-3" : "grid-cols-1")}>
        <Kpi
          label="Venta"
          valor={fmtUsd(ventaUsd)}
          hint={ventaHint ?? (mayoristaUsd != null ? `mayorista ${fmtUsd(mayoristaUsd)}` : undefined)}
        />
        {costoUsd != null && <Kpi label="Costo" valor={costoUsd > 0 ? fmtUsd(costoUsd) : "—"} hint={costoUsd > 0 ? costoHint : "sin costo cargado"} />}
        {costoUsd != null && (
          <Kpi
            label="Ganancia"
            valor={ganancia != null ? fmtUsd(ganancia) : "—"}
            hint={margen != null ? `margen ${margen.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%` : undefined}
            tono={ganancia != null && ganancia < 0 ? "neg" : undefined}
          />
        )}
      </div>

      <TituloSeccion>{tituloDatos}</TituloSeccion>
      <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {datos.map((d) => (
          <div key={d.label} className="flex justify-between gap-3 border-b border-neutral-100 py-1.5 text-[13px]">
            <span className="text-neutral-500">{d.label}</span>
            <span className={cn("text-right font-medium text-neutral-800", d.mono && "font-mono text-xs")}>{d.valor}</span>
          </div>
        ))}
      </div>

      {children}

      {notas?.trim() && (
        <>
          <TituloSeccion>Notas</TituloSeccion>
          <p className="whitespace-pre-line rounded-lg bg-accent-soft px-3 py-2 text-[13px] text-neutral-700">{notas}</p>
        </>
      )}

      <TituloSeccion>Últimos movimientos</TituloSeccion>
      <MovimientosCortos movimientos={movimientos} />
    </div>
  );
}

// ── Editar ──────────────────────────────────────────────────────

/** Casilla del modo Editar: título chico un poco corrido a la derecha. */
export function CampoEd({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 text-start", className)}>
      <span className="pl-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">{label}</span>
      {children}
    </div>
  );
}

/** Grilla de 4 casillas del modo Editar (2 en mobile). */
export function Grilla4({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-4">{children}</div>;
}

const CASILLA =
  "w-full !rounded-xl border !border-neutral-300 !bg-white/70 px-3 text-[13px] text-neutral-900 outline-none transition-colors focus:border-accent disabled:bg-neutral-50 disabled:text-neutral-400";

/** Batería con el «%» fijo al final (no se puede borrar). Solo 0–100. */
export function CampoBateria({
  value,
  onChange,
  disabled,
  placeholder,
  ariaLabel = "Batería",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}) {
  return (
    <div className="relative">
      <input
        inputMode="numeric"
        maxLength={3}
        aria-label={ariaLabel}
        disabled={disabled}
        placeholder={placeholder}
        className={cn(CASILLA, "!h-9 pr-8")}
        value={value ?? ""}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, "").slice(0, 3);
          onChange(d === "" ? null : Math.min(100, Number(d)));
        }}
      />
      {!disabled && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[13px] text-neutral-500">%</span>
      )}
    </div>
  );
}

/** Monto en U$: muestra «U$ 1.150» y al entrar a la casilla el número pelado. */
export function CampoMonto({
  value,
  onChange,
  disabled,
  placeholder,
  ariaLabel,
  title,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel: string;
  title?: string;
}) {
  const [editando, setEditando] = useState(false);
  return (
    <input
      inputMode="decimal"
      aria-label={ariaLabel}
      title={title}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(CASILLA, "!h-9 tabular-nums")}
      value={value == null ? "" : editando ? String(value) : fmtUsd(value)}
      onFocus={() => setEditando(true)}
      onBlur={() => setEditando(false)}
      onChange={(e) => {
        const limpio = e.target.value.replace(/[^\d.,]/g, "").replace(",", ".");
        onChange(limpio === "" ? null : Number(limpio) || 0);
      }}
    />
  );
}

/** Texto del modo Editar. */
export function CampoTexto(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(CASILLA, "!h-9", props.className)} />;
}

/** Desplegable de estado con el chip de la tabla (punto de color). El menú
 * va en un portal con `position: fixed`: el cuerpo del `Dialog` scrollea y
 * lo recortaría. */
export function SelectEstado({
  value,
  onChange,
  opciones,
  compacto = false,
  disabled = false,
  etiqueta = "Estado",
}: {
  value: CelularStatus;
  onChange: (v: CelularStatus) => void;
  opciones: CelularStatus[];
  /** El chip solo con la flecha, para una celda de tabla. */
  compacto?: boolean;
  disabled?: boolean;
  /** Para el lector de pantalla, ej. «Estado de IPAD9-010». */
  etiqueta?: string;
}) {
  const [pos, setPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const abierto = pos !== null;
  useEffect(() => {
    if (!abierto) return;
    const cerrar = (e: Event) => {
      const t = e.target as Node;
      if (menu.current?.contains(t) || boton.current?.contains(t)) return;
      setPos(null);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setPos(null);
        boton.current?.focus();
      }
    };
    document.addEventListener("mousedown", cerrar);
    document.addEventListener("scroll", cerrar, true);
    document.addEventListener("keydown", tecla, true);
    return () => {
      document.removeEventListener("mousedown", cerrar);
      document.removeEventListener("scroll", cerrar, true);
      document.removeEventListener("keydown", tecla, true);
    };
  }, [abierto]);
  function alternar() {
    if (abierto) return setPos(null);
    const r = boton.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 4, left: r.left, width: r.width });
  }
  function elegir(o: CelularStatus) {
    onChange(o);
    setPos(null);
    boton.current?.focus();
  }
  return (
    <>
      <button
        ref={boton}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={abierto}
        aria-label={`${etiqueta}: ${celularStatus[value].label}`}
        disabled={disabled}
        onClick={alternar}
        className={
          compacto
            ? "inline-flex h-8 items-center gap-1 rounded-lg px-1 outline-none transition-colors hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-50"
            : cn(CASILLA, "flex !h-9 items-center justify-between gap-2 pl-2 pr-3")
        }
      >
        <ChipEstado estado={value} />
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
      </button>
      {pos &&
        createPortal(
          <ul
            ref={menu}
            role="listbox"
            style={{ top: pos.top, left: pos.left, minWidth: pos.width }}
            className="fixed z-[200] rounded-xl border border-neutral-200 bg-white p-1 shadow-lg animate-fade-in"
          >
            {opciones.map((o) => (
              <li
                key={o}
                role="option"
                aria-selected={o === value}
                tabIndex={0}
                onClick={() => elegir(o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    elegir(o);
                  }
                }}
                className={cn("cursor-pointer rounded-lg px-1.5 py-1 hover:bg-accent-soft focus:bg-accent-soft focus:outline-none", o === value && "bg-neutral-50")}
              >
                <ChipEstado estado={o} />
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}

/** Banda de la variante en el modo Editar: SKU + sus datos + lápiz. */
export function BandaVariante({
  sku,
  datos,
  onCambiar,
}: {
  sku: string;
  datos: [string, string][];
  onCambiar: () => void;
}) {
  const largo = sku.length > 28;
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-accent-soft px-2.5 py-2 text-start">
      <span className={cn("mr-0.5 w-full break-all font-mono text-accent sm:w-auto sm:whitespace-nowrap", largo ? "text-[10px] tracking-tight" : "text-xs")} title={sku}>{sku}</span>
      <div className="flex min-w-0 flex-1 flex-wrap gap-1">
        {datos
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <span key={k} className="inline-flex shrink-0 items-baseline gap-1 whitespace-nowrap rounded-md bg-white px-1.5 py-0.5 text-[11px] text-neutral-800">
              <i className="text-[10px] font-semibold uppercase not-italic tracking-wide text-neutral-500">{k}</i>
              {v}
            </span>
          ))}
      </div>
      <ConNombre nombre="Cambiar variante">
        <IconButton
          icon={Pencil}
          aria-label="Cambiar variante"
          variant="ghost"
          size="sm"
          className="shrink-0 !text-accent"
          onClick={onCambiar}
        />
      </ConNombre>
    </div>
  );
}

/** Línea de abajo del modo Editar: «Precio propio» + ganancia en vivo. */
export function PieEdicion({
  precioPropio,
  onPrecioPropio,
  ventaUsd,
  costoUsd,
}: {
  precioPropio?: boolean;
  onPrecioPropio?: (v: boolean) => void;
  ventaUsd: number;
  costoUsd: number | null;
}) {
  const ganancia = costoUsd != null && costoUsd > 0 ? ventaUsd - costoUsd : null;
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-[12.5px]">
      {onPrecioPropio ? (
        <label className="inline-flex cursor-pointer items-center gap-2 text-neutral-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-accent"
            checked={!!precioPropio}
            onChange={(e) => onPrecioPropio(e.target.checked)}
          />
          Precio propio
        </label>
      ) : (
        <span />
      )}
      {ganancia != null && (
        <span className="whitespace-nowrap text-neutral-600">
          Ganancia{" "}
          <b className={cn("font-semibold", ganancia < 0 ? "text-red-600" : "text-emerald-700")}>{fmtUsd(ganancia)}</b>
          {ventaUsd > 0 && ` · margen ${((ganancia / ventaUsd) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`}
        </span>
      )}
    </div>
  );
}

/** «Vender» del modo Ver: agrega (o saca) la unidad del carrito 🛒. */
export function BotonVenderEquipo({
  tipo,
  id,
  nombre,
  precioUsd,
}: {
  tipo: TipoCarrito;
  id: string;
  nombre: string;
  precioUsd: number;
}) {
  const { carrito, alternar } = useCarritoVenta();
  const dentro = enCarrito(carrito, { tipo, id });
  return (
    <Button
      variant="tonal"
      icon={ShoppingCart}
      aria-pressed={dentro}
      fullOnMobile
      onClick={() => alternar({ tipo, id, nombre, precioUsd })}
    >
      {dentro ? "En la venta" : "Vender"}
    </Button>
  );
}
