import { fmtNum, fmtNum1 } from "@/lib/format";
// Paleta única de todos los gráficos de la app (dashboard, analíticas, …).
// Monocromática: mayor valor = tono más oscuro. Mismo índice ⇒ mismo color
// en cualquier card. Los valores son CSS vars (--chart-*, --accent-soft) que
// define el tema activo (app/globals.css) -- los charts siguen la paleta de
// la organización sin tocar acá. Como strings se usan igual en style={{...}}
// y en atributos SVG.
export const CHART_COLORS = [
  "var(--chart-0)",
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
] as const;

export const chartColor = (i: number) =>
  CHART_COLORS[i % CHART_COLORS.length];

// Tono fuerte de la paleta para líneas y rellenos con presencia (tendencia,
// objetivo).
export const CHART_ACCENT = "var(--chart-2)";

// Gráficos con categorías fijas: siempre el mismo tono por clave.
export const TURNO_TIPO_COLOR = {
  compra: CHART_COLORS[3],
  deja: CHART_COLORS[0],
  retira: CHART_COLORS[1],
  cotizar: CHART_COLORS[2],
  otro: CHART_COLORS[4],
} as const;

// Pista / fondo neutro de arcos y barras "fantasma".
export const CHART_TRACK = "var(--accent-soft)";

// Relleno rayado diagonal: barra en reposo / tramo no cumplido de un objetivo.
// Gris fijo a propósito: es "tramo no cumplido", no color de marca.
export const GHOST_STRIPES =
  "repeating-linear-gradient(45deg, #d4d4d8 0 4px, #ededf0 4px 8px)";

// Rampa secuencial para heatmaps: claro → oscuro (mismo hue de la paleta).
export const HEAT_SCALE = [
  "var(--accent-soft)",
  "var(--chart-4)",
  "var(--chart-3)",
  "var(--chart-2)",
  "var(--chart-1)",
  "var(--chart-0)",
] as const;

// Aliases: el dashboard estrenó estos nombres; ahora son la paleta de toda
// la app. Se mantienen para no tocar los imports existentes.
export const DASH_COLORS = CHART_COLORS;
export const dashColor = chartColor;
export const DASH_ACCENT = CHART_ACCENT;
export const DASH_HEAT = HEAT_SCALE;

// Analíticas: el dato que importa va en `CHART_ACCENT` y el resto en un tono
// claro del mismo color. El segundo de un par usa `CHART_SUAVE`.
export const CHART_SUAVE = "color-mix(in srgb, var(--chart-4) 62%, white)";
/** Fondo de una fila de ranking: la primera y las demás. */
export const FILA_FUERTE = "color-mix(in srgb, var(--chart-2) 36%, white)";
export const FILA_SUAVE = "color-mix(in srgb, var(--chart-2) 15%, white)";
/** Cinco categorías apiladas: tonos salteados, para que se distingan. */
export const CHART_APILADO = [
  "var(--chart-0)",
  "var(--chart-2)",
  "var(--chart-4)",
  "color-mix(in srgb, var(--chart-4) 45%, white)",
  "#a1a1aa",
] as const;

/** Celda de un mapa de calor claro: el texto siempre se lee en negro. */
export const tinte = (v: number, max: number) =>
  `color-mix(in srgb, var(--chart-2) ${Math.round(10 + 42 * Math.min(1, max > 0 ? v / max : 0))}%, white)`;

/** Devuelve `{ bg, dark }` para un valor `v` dentro de `[min, max]`.
 *  `dark` = true si el texto encima debería ser oscuro (celda clara). */
export function heatCell(
  v: number,
  min: number,
  max: number,
  scale: readonly string[] = HEAT_SCALE,
) {
  const t = max > min ? (v - min) / (max - min) : 0;
  const i = Math.round(t * (scale.length - 1));
  return { bg: scale[i], dark: i <= 2 };
}

/** Pasos "lindos" para redondear un máximo de eje hacia arriba. */
const NICE_STEPS = [1, 1.5, 2, 3, 4, 5, 6, 8, 10];

/** Marcas del eje Y de un gráfico de barras: `[0, mitad, máximo]` con el
 *  máximo redondeado hacia arriba a un número "lindo" (1,5×10^k, 2×10^k, …)
 *  para que las líneas guía caigan en valores reales. El gráfico tiene que
 *  escalar contra `ticks[ticks.length - 1]`, no contra el `max` crudo, o las
 *  marcas mienten. */
export function ticksEje(max: number): number[] {
  if (!(max > 0)) return [0, 5, 10];
  const exp = Math.floor(Math.log10(max));
  for (const e of [exp, exp + 1]) {
    const base = Math.pow(10, e);
    const nice = NICE_STEPS.find((s) => s * base >= max);
    if (nice) return [0, (nice * base) / 2, nice * base];
  }
  return [0, 5, 10];
}

/** Monto para ejes/etiquetas compactas: "U$ 500" / "U$ 1,5k" / "0". */
export function fmtUsdCompact(n: number): string {
  if (n === 0) return "0";
  if (Math.abs(n) < 1000) return `U$ ${fmtNum(n)}`;
  return `U$ ${fmtNum1(n / 1000)}k`;
}
