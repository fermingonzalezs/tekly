import { cn } from "@/lib/utils";
import { fmtArs, fmtUsd } from "@/lib/format";
import type { MontoDoble as Monto } from "@/lib/ventas";

/** Monto ya cobrado/devuelto: U$ arriba y, si fue en pesos, los pesos reales
 * abajo entre paréntesis y más chicos -- «U$ 50 / ($ 72.500)». Regla de toda
 * la app para mostrar un movimiento en pesos: primero lo que representa en
 * dólares, después lo que se pagó de verdad. */
export function MontoDoble({
  monto,
  negativo,
  align = "end",
  className,
}: {
  monto: Monto;
  /** Antepone «−» a los dos montos (vuelto). */
  negativo?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
}) {
  const signo = negativo ? "−" : "";
  return (
    <span
      className={cn(
        "inline-flex flex-col leading-tight tabular-nums",
        align === "end" ? "items-end" : align === "center" ? "items-center" : "items-start",
        className,
      )}
    >
      <span>
        {signo}
        {fmtUsd(monto.usd)}
      </span>
      {monto.ars !== undefined && (
        <span className="text-[11px] font-normal text-neutral-500">
          ({signo}
          {fmtArs(monto.ars)})
        </span>
      )}
    </span>
  );
}
