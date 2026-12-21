-- Nueva venta (21/12): precio final por ítem en U$ o en pesos, pago por ítem y
-- sin «Saldar»: si falta o sobra plata se avisa y la venta se guarda igual.
--
-- 1. `ventas.diferencia_usd` pasa a ser **firmada**: >0 = faltó cobrar (baja la
--    ganancia, como hasta ahora), <0 = se cobró de más (sube la ganancia). Se
--    reparte en los ítems con el mismo prorrateo (`preciosConDiferencia`).
-- 2. `venta_items.precio_ars`: precio final que se cargó en pesos (snapshot,
--    nunca recalculado). `precio_usd` sigue siendo el efectivo en U$ (el
--    convertido con `ventas.cotizacion`, ya con descuento/diferencia).
--    `null` = el precio se cargó en dólares.

alter table public.ventas drop constraint if exists ventas_diferencia_usd_check;

alter table public.venta_items
  add column if not exists precio_ars numeric(14,2)
    check (precio_ars is null or precio_ars > 0);
