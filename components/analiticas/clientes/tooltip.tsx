import { cn } from "@/lib/utils";

/** Tooltip de hover de los gráficos (patrón global de CLAUDE.md): caja
 * `bg-neutral-900` texto blanco, `rounded-lg`, `shadow-lg`,
 * `pointer-events-none`; título centrado, cada fila label a la izquierda y
 * valor a la derecha (`ml-auto`). Quien lo usa lo posiciona. */
export function TooltipBox({
  title,
  rows,
  className,
  style,
}: {
  title: string;
  rows: [string, string][];
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={style}
      className={cn(
        "pointer-events-none absolute z-30 w-max max-w-[260px] rounded-lg bg-neutral-900 px-3 py-2 text-left text-xs text-white shadow-lg",
        className,
      )}
    >
      <p className="text-center font-semibold">{title}</p>
      <div className="mt-1 space-y-0.5">
        {rows.map(([label, value]) => (
          <p key={label} className="flex items-center gap-4 whitespace-nowrap">
            <span className="text-white/60">{label}</span>
            <span className="ml-auto font-semibold tabular-nums">{value}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** Al lado de la columna `i` de `n`, del lado que tiene lugar y sin pasarse del
 * borde (en el celular el cartelito es casi tan ancho como el gráfico). */
export function posicionTooltip(i: number, n: number): React.CSSProperties {
  const derecha = i >= n / 2;
  const pct = derecha ? 100 - (i / n) * 100 : ((i + 1) / n) * 100;
  return { top: 0, [derecha ? "right" : "left"]: `max(0px, min(${pct}% + 4px, 100% - 12rem))` };
}
