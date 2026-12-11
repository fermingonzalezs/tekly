"use client";

import { Field, Input, Select } from "@/components/ui/field";
import { fmtArs, fmtUsd } from "@/lib/format";
import { useDolar } from "@/lib/dolar";
import { precioUsdDesde, usdAArs, type MonedaPrecio } from "@/lib/reparaciones";

/** Precio de un ítem de reparación: se tipea en U$ o en $, y debajo se ve el
 * equivalente en la otra moneda. Se guarda siempre en U$ (`precioUsdDesde`
 * con la cotización del momento). */
export function CampoPrecioMoneda({
  label,
  monto,
  moneda,
  onMonto,
  onMoneda,
  cotizacion,
  className,
}: {
  label: string;
  monto: string;
  moneda: MonedaPrecio;
  onMonto: (v: string) => void;
  onMoneda: (m: MonedaPrecio) => void;
  cotizacion: number;
  className?: string;
}) {
  const usd = monto === "" ? NaN : precioUsdDesde(Number(monto), moneda, cotizacion);
  return (
    <Field label={label} className={className}>
      <div className="flex gap-2">
        <Select
          aria-label="Moneda del precio"
          value={moneda}
          onChange={(e) => onMoneda(e.target.value as MonedaPrecio)}
          className="w-20 shrink-0"
        >
          <option value="usd">U$</option>
          <option value="ars">ARS</option>
        </Select>
        <Input
          type="number"
          min={0}
          value={monto}
          onChange={(e) => onMonto(e.target.value)}
          placeholder="0"
        />
      </div>
      {Number.isFinite(usd) && usd > 0 && (
        <p className="mt-1 text-[11px] tabular-nums text-neutral-500">
          {moneda === "ars"
            ? `Se guarda como ${fmtUsd(usd)} (dólar ${fmtArs(cotizacion)})`
            : `≈ ${fmtArs(usdAArs(usd, cotizacion))}`}
        </p>
      )}
    </Field>
  );
}

/** «≈ $ 85.000» de un monto en U$, a la cotización en vivo. Solo con la
 * cotización real de la API: el server no la tiene (evita el error de
 * hidratación) y el valor de respaldo es inventado. */
export function EquivalenteArs({
  usd,
  className,
  parentesis,
}: {
  usd: number;
  className?: string;
  /** «(≈ $ 72.500)» en vez de «≈ $ 72.500». */
  parentesis?: boolean;
}) {
  const dolar = useDolar();
  if (dolar.fuente !== "api" || usd <= 0) return null;
  return (
    <span className={className ?? "block text-[11px] font-normal text-neutral-500"}>
      {parentesis
        ? `(≈ ${fmtArs(usdAArs(usd, dolar.venta))})`
        : <>≈ {fmtArs(usdAArs(usd, dolar.venta))}</>}
    </span>
  );
}
