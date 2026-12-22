// `useGrouping: "always"`: el locale es-AR por default NO agrupa los números
// de 4 dígitos ("1465" en vez de "1.465"); así el punto de miles aparece siempre.
const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
  useGrouping: "always",
});
const num = new Intl.NumberFormat("es-AR", { useGrouping: "always" });
const num1 = new Intl.NumberFormat("es-AR", {
  maximumFractionDigits: 1,
  useGrouping: "always",
});

/** Montos en dólares: "U$ 48.250" (separador de miles con punto, es-AR). */
export const fmtUsd = (n: number) =>
  `${Math.round(n) < 0 ? "-" : ""}U$ ${num.format(Math.abs(Math.round(n)))}`;

const num1Fijo = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: "always",
});
/** Dólares con **un decimal fijo**: "U$ 1.590,5" / "U$ 590,0". Para costos y
 * precios unitarios del detalle de una venta, donde los centavos del
 * prorrateo del descuento importan; el resto de la app sigue con `fmtUsd`. */
export const fmtUsd1 = (n: number) => `U$ ${num1Fijo.format(n)}`;

export const fmtArs = (n: number) => ars.format(n);

const PARTICULAS = new Set(["de", "del", "la", "las", "los", "y", "da", "di"]);
/** Nombre para mostrar sin gritar: los nombres se guardan en MAYÚSCULA (trigger
 * `zz_mayusculas`), en tablas se muestran «Maria Paz de la Torre». Solo
 * presentación: nunca para guardar ni comparar. */
export function nombrePropio(s: string): string {
  return s
    .toLocaleLowerCase("es-AR")
    .split(/(\s+|-)/)
    .map((p, i) =>
      i > 0 && PARTICULAS.has(p)
        ? p
        : p.charAt(0).toLocaleUpperCase("es-AR") + p.slice(1),
    )
    .join("");
}
export const fmtPct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1).replace(".", ",")}%`;
/** Porcentaje en formato argentino: "31,7%" (coma, sin espacio). Único formato
 * de porcentajes de la app; `decimales` fijos (0 por defecto). */
export const fmtPorc = (n: number, decimales = 0) =>
  `${n.toFixed(decimales).replace(".", ",")}%`;
/** "1 ticket" / "3 tickets": el plural suma una "s" salvo que se pase. */
export const plural = (n: number, uno: string, varios = `${uno}s`) =>
  `${num.format(n)} ${n === 1 ? uno : varios}`;
export const fmtNum = (n: number) => num.format(n);
/** Un decimal máximo, con miles agrupados ("12.345,6"). */
export const fmtNum1 = (n: number) => num1.format(n);

const MESES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

// ── Fechas en hora de Argentina ─────────────────────────────────
// Los timestamps de la base (`timestamptz`) llegan en UTC. Formatearlos con
// `getHours()`/`getDate()` depende del huso del proceso: el server corre en
// UTC y mostraba la hora 3 h adelantada (y el día siguiente después de las
// 21 h). Todo formateo de fecha/hora pasa por acá, siempre en hora argentina.

export const TZ_AR = "America/Argentina/Buenos_Aires";

const partesFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ_AR,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

type PartesAR = { y: number; m: number; d: number; hh: string; mm: string };

/** Año/mes/día/hora de un instante, en hora de Argentina. Una fecha sola
 * (`YYYY-MM-DD`, columnas `date`) se toma tal cual: no es un instante, y
 * `new Date("2026-12-02")` es la medianoche UTC (= 1/12 21 h en Argentina). */
export function partesAR(iso: string | Date): PartesAR {
  if (typeof iso === "string" && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m, d] = iso.split("-").map(Number);
    return { y, m, d, hh: "00", mm: "00" };
  }
  const p: Record<string, string> = {};
  for (const x of partesFmt.formatToParts(new Date(iso))) p[x.type] = x.value;
  return { y: Number(p.year), m: Number(p.month), d: Number(p.day), hh: p.hour, mm: p.minute };
}

/** Timestamp -> `YYYY-MM-DD` del día en Argentina (nunca
 * `toISOString().slice(0, 10)` ni `ts.slice(0, 10)`, que dan el día UTC). */
export function fechaISOAR(iso: string | Date): string {
  const { y, m, d } = partesAR(iso);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "2023-03-14T..." -> "mar 2023" -- formato de "cliente desde" / "caja
 * creada el" en toda la app. */
export const fmtMonthYear = (iso: string) => {
  const { y, m } = partesAR(iso);
  return `${MESES[m - 1]} ${y}`;
};

/** "2026-09-07T..." -> "07 sep" -- formato de fecha corta en logs de
 * movimientos (inventario, cajas, cuentas corrientes). */
export const fmtDayMonth = (iso: string) => {
  const { m, d } = partesAR(iso);
  return `${String(d).padStart(2, "0")} ${MESES[m - 1]}`;
};

/** "2026-09-17" (o con hora, se recorta) -> "17/09/2026" -- N.º/fecha de
 * los recibos. String, nunca `new Date().getDate()` -- mismo cuidado de
 * huso horario que `fechaISO` en `lib/analiticas.ts`. */
export const fmtDateSlash = (isoDate: string) => {
  const [y, m, d] = isoDate.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
};

/** "2026-09-07T14:32..." -> "14:32". */
export const fmtTime = (iso: string) => {
  const { hh, mm } = partesAR(iso);
  return `${hh}:${mm}`;
};

/** "07/09/2026 14:32" en hora argentina (en vez de `toLocaleString`, que
 * usa el huso del server o del navegador). */
export const fmtFechaHora = (iso: string) => {
  const { y, m, d, hh, mm } = partesAR(iso);
  return `${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y} ${hh}:${mm}`;
};
