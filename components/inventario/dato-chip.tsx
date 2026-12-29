import { cn } from "@/lib/utils";
import type { DatoChip as Dato } from "@/lib/inventario-agrupado";

/** Tono de la paleta índigo (`--chart-0..4`) de cada característica: la
 * misma clave lleva siempre el mismo tono en todas las filas, así se lee en
 * columna («Almac.» siempre igual, «Cond.» siempre igual…). */
const TONO: Record<string, number> = {
  Almac: 0,
  Mem: 0,
  Cond: 1,
  Color: 2,
  Bat: 3,
  Ciclos: 3,
  IMEI: 4,
  Serie: 4,
  SKU: 4,
  Pantalla: 2,
  Res: 3,
  CPU: 1,
  GPU: 1,
};

function tono(clave: string): number {
  const k = clave.replace(/\.$/, "");
  if (k in TONO) return TONO[k];
  let h = 0;
  for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 5;
  return h;
}

/** Chip clave/valor de la vista Agrupada de Inventario: fondo claro del
 * tono de su característica, la clave en mayúscula chiquita de ese tono y el
 * valor en tinta (IMEI/serie en mono). */
export function DatoChip({ clave, valor, mono }: Dato) {
  const color = `var(--chart-${tono(clave)})`;
  return (
    <span
      className="inline-flex items-baseline gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-xs text-neutral-800"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 10%, white)` }}
    >
      <span className="text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
        {clave}
      </span>
      <span className={cn(mono && "font-mono")}>{valor}</span>
    </span>
  );
}

/** Chips en línea: el que no entra en el renglón se corta con «…» (lo hace
 * el contenedor, ver `TablaAgrupada`). */
export function ChipsDatos({ datos }: { datos: Dato[] }) {
  return (
    <span className="[&>*+*]:ml-1.5 [&>*]:align-middle">
      {datos.map((dato, i) => (
        <DatoChip key={`${dato.clave}-${i}`} {...dato} />
      ))}
    </span>
  );
}
