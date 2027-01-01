import { Card } from "@/components/ui/card";
import { fmtPorc } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Variación porcentual como pill verde/rojo (sin flecha). `inverso`: subir es
 * malo (egresos). `puntos`: es una diferencia entre dos porcentajes. */
export function Delta({
  value,
  decimales = 1,
  inverso = false,
  puntos = false,
  className,
}: {
  value: number;
  decimales?: number;
  inverso?: boolean;
  puntos?: boolean;
  className?: string;
}) {
  // Redondeado antes del signo: un −0,3 sin decimales no es «−0%».
  const up = Number(value.toFixed(decimales)) >= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold leading-none tabular-nums",
        up !== inverso ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700",
        className,
      )}
    >
      {up ? "+" : "−"}
      {puntos
        ? fmtPorc(Math.abs(value), decimales).replace("%", " pts")
        : fmtPorc(Math.abs(value), decimales)}
    </span>
  );
}

/**
 * Tarjeta de métrica reutilizable (estilo Dashboard): ícono opcional,
 * label chico, valor grande con tabular-nums y, si se pasa `delta`,
 * la variación % con su leyenda. Centrada por defecto.
 *
 * Usar en TODA la app para filas de KPIs — no rehacer cards de stats a mano.
 */
export function StatCard({
  label,
  value,
  delta,
  deltaDecimales,
  deltaInverso,
  deltaPuntos,
  deltaHint = "vs mes previo",
  hint,
  align = "center",
  valueClassName,
  className,
  onClick,
  active,
}: {
  label: string;
  value: React.ReactNode;
  /** Si se pasa, se muestra la variación % con flecha y `deltaHint`. */
  delta?: number;
  /** Decimales del `delta` (1 por defecto; Ventas usa 0). */
  deltaDecimales?: number;
  /** Subir es malo (egresos): invierte verde y rojo. */
  deltaInverso?: boolean;
  /** `delta` es una diferencia en puntos, no un % (margen). */
  deltaPuntos?: boolean;
  deltaHint?: string;
  /** Nota secundaria cuando no hay `delta`. */
  hint?: string;
  align?: "center" | "left";
  /** Para teñir el valor, ej. "text-emerald-700". */
  valueClassName?: string;
  className?: string;
  /** Vuelve la card clickeable (ej. filtro tipo pipeline). */
  onClick?: () => void;
  /** Estado seleccionado cuando la card es clickeable. */
  active?: boolean;
}) {
  const center = align === "center";
  return (
    <Card
      onClick={onClick}
      className={cn(
        "overflow-hidden px-3 py-2.5 sm:px-3.5",
        center && "text-center",
        onClick && "cursor-pointer transition duration-150 hover:border-neutral-300 active:scale-[0.97]",
        active && "border-accent bg-accent-soft",
        className,
      )}
    >
      <p className="text-[10px] font-semibold uppercase leading-tight tracking-wider text-neutral-500 sm:text-[11px]">
        {label}
      </p>
      <p
        className={cn(
          "mt-0.5 whitespace-nowrap font-grotesk text-xl font-semibold leading-7 tracking-tight tabular-nums sm:text-[22px]",
          valueClassName,
        )}
      >
        {value}
      </p>
      {delta !== undefined ? (
        <div
          className={cn(
            "mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5",
            center && "justify-center",
          )}
        >
          <Delta
            value={delta}
            decimales={deltaDecimales}
            inverso={deltaInverso}
            puntos={deltaPuntos}
          />
          <span className="text-[11px] text-neutral-500">{deltaHint}</span>
        </div>
      ) : hint ? (
        <p className="mt-0.5 text-[11px] text-neutral-500">{hint}</p>
      ) : null}
    </Card>
  );
}
