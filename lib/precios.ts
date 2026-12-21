// Precios de venta de los equipos (celulares y notebooks): minorista,
// mayorista y la diferencia de cobro de «Nueva venta». Puro, sin
// Supabase: lo usan el modal de venta, `createVentaAction` y los tests.

import type { ModalidadVenta } from "@/lib/types";
import { fmtArs, fmtUsd } from "@/lib/format";

type ConMayorista = { precioMayoristaUsd?: number | null };

/** Precio mayorista efectivo de una unidad: el propio o, si no tiene, el de
 * su variante. `null` = no hay precio mayorista cargado. */
export function precioMayoristaDe(
  unidad: ConMayorista,
  variante: ConMayorista | null | undefined,
): number | null {
  const propio = unidad.precioMayoristaUsd;
  if (propio !== null && propio !== undefined) return propio;
  const deVariante = variante?.precioMayoristaUsd;
  return deVariante !== null && deVariante !== undefined ? deVariante : null;
}

/** Precio con el que entra un equipo a la venta según la modalidad: en
 * «Mayorista» el mayorista efectivo, o el de lista si no hay uno cargado. */
export function precioSegunModalidad(
  precioUsd: number,
  mayoristaUsd: number | null,
  modalidad: ModalidadVenta,
): number {
  return modalidad === "mayorista" && mayoristaUsd !== null ? mayoristaUsd : precioUsd;
}

const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Precio final de un ítem (21/12): **cualquier rol** lo elige en «Nueva
 * venta» (el precio del stock queda a la vista como referencia). Solo se
 * valida que sea un monto válido. `null` = está bien. */
export function errorPrecioFinal(detalle: string, precioUsd: number): string | null {
  if (!Number.isFinite(precioUsd) || precioUsd < 0) return `El precio de «${detalle}» no es válido.`;
  return null;
}

/** Diferencia de cobro de una venta: total − cobrado (U$, a centavos),
 * **firmada**: >0 = faltó cobrar, <0 = se cobró de más. Las dos se avisan y
 * se aceptan al confirmar (no hay «Saldar» automático). */
export function diferenciaDeVenta(totalUsd: number, cobradoUsd: number): number {
  const d = Math.round((totalUsd - cobradoUsd) * 100) / 100;
  return Math.abs(d) < 0.005 ? 0 : d;
}

/** Valida la diferencia en el server: tiene que ser exactamente la que se
 * aceptó en el cartel de «Nueva venta» (faltante o sobrante). */
export function errorDiferencia(params: {
  totalUsd: number;
  cobradoUsd: number;
  aceptadaUsd: number;
}): string | null {
  const diferencia = diferenciaDeVenta(params.totalUsd, params.cobradoUsd);
  if (diferencia === 0) return null;
  if (!igual(diferencia, params.aceptadaUsd)) {
    return "Los pagos no coinciden con lo que se confirmó. Revisá los montos y confirmá de nuevo.";
  }
  return null;
}

/** Texto de la diferencia para el usuario: «Faltan U$ 50» / «Sobran U$ 20». */
export function textoDiferencia(diferenciaUsd: number): string {
  return diferenciaUsd > 0 ? `Faltan ${fmtUsd(diferenciaUsd)}` : `Sobran ${fmtUsd(-diferenciaUsd)}`;
}

/** Precio de venta en U$ de un producto de «Otros»: si tiene precio fijo en
 * pesos (categoría en ARS), se convierte con la cotización `dolar` (2
 * decimales); si no, su `precioUsd`. Lo usan Nueva venta (cotización en
 * vivo) y el server (la misma cotización que manda la venta). */
export function precioOtroUsd(
  o: { precioUsd: number; precioArs?: number | null },
  dolar: number,
): number {
  if (o.precioArs != null && dolar > 0) return Math.round((o.precioArs / dolar) * 100) / 100;
  return o.precioUsd;
}

/** Precio de venta de un producto de «Otros» para mostrar: en pesos si es de
 * una categoría en ARS («$ 5.000»), si no en U$. */
export function precioOtroLabel(o: { precioUsd: number; precioArs?: number | null }): string {
  return o.precioArs != null ? fmtArs(o.precioArs) : fmtUsd(o.precioUsd);
}
