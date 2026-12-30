"use client";

import { CopiarTexto } from "@/components/copiar-texto";
import { BotonCarrito } from "@/components/ventas/carrito-venta";
import { vendible } from "@/lib/carrito-venta";
import { copyOtro } from "@/lib/difusion";
import { estadoUnidad } from "@/lib/otros";
import type { OtroItem, OtroUnidad } from "@/lib/types";

/** 🛒 y 📋 de un producto de Otros: de una unidad serializada (`unidad`) o del
 * producto por cantidad. El carrito solo sale si se puede vender. */
export function AccionesOtro({
  producto,
  unidad,
}: {
  producto: OtroItem;
  unidad?: OtroUnidad;
}) {
  const seVende = producto.serializado
    ? !!unidad?.serial && vendible(estadoUnidad(unidad))
    : producto.cantidad > 0;
  return (
    <span className="inline-flex items-center gap-1">
      {seVende && (
        <BotonCarrito
          tipo="otro"
          id={producto.id}
          serial={unidad?.serial}
          nombre={[producto.nombre, unidad?.color].filter(Boolean).join(" ")}
          precioUsd={producto.precioUsd}
        />
      )}
      <CopiarTexto texto={copyOtro(producto, unidad)} />
    </span>
  );
}
