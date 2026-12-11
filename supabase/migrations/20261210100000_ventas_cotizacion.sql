-- La cotización del dólar de una venta se guarda UNA vez, en la venta
-- (antes iba copiada en cada pago/vuelto en pesos del jsonb). Los pagos
-- siguen guardando `montoArs` (los pesos reales cobrados) para mostrar
-- U$ arriba y ($) abajo; la seña de un turno conserva la suya (se cobró
-- otro día). Las ventas viejas toman la cotización de su primer pago en
-- pesos (o del vuelto); sin ninguna, queda null.
alter table public.ventas
  add column if not exists cotizacion numeric
  check (cotizacion is null or cotizacion > 0);

update public.ventas v
set cotizacion = coalesce(
  (
    select (p->>'cotizacion')::numeric
    from jsonb_array_elements(coalesce(v.pagos, '[]'::jsonb)) as p
    where (p->>'cotizacion') is not null
      and (p->>'senaTurnoId') is null
      and (p->>'cotizacion')::numeric > 0
    limit 1
  ),
  case
    when (v.vuelto->>'cotizacion') is not null and (v.vuelto->>'cotizacion')::numeric > 0
      then (v.vuelto->>'cotizacion')::numeric
  end
)
where v.cotizacion is null;
