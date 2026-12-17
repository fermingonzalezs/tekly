-- Reporte 14/12 (Mundo Phone): en el detalle del ticket no se veía a qué
-- dólar se tomó un cobro en pesos. La UI ya lo muestra por pago
-- (`Pago.cotizacion`), pero los tickets entregados antes de que el pago
-- guardara `montoArs`/`cotizacion` no lo tienen. Su movimiento de caja sí
-- (monto en pesos + cotización), así que se completa desde ahí.
--
-- Solo se toca un pago ARS sin cotización cuando el ticket tiene exactamente
-- un ingreso de caja (no seña) en esa misma caja, con cotización: es
-- inequívocamente el mismo cobro. El resto queda como está («Cotización no
-- registrada» en la UI).

with candidatos as (
  select t.id as ticket_id, m.monto, m.cotizacion, m.caja_id
  from public.tickets t
  join public.movimientos_caja m
    on m.ticket_id = t.id
   and m.tipo = 'ingreso'
   and m.etiqueta is distinct from 'sena'
   and m.cotizacion is not null
  where exists (
    select 1 from jsonb_array_elements(t.pagos) p
    where p->>'caja' = 'ars' and not p ? 'cotizacion'
  )
  and (
    select count(*) from public.movimientos_caja m2
    where m2.ticket_id = t.id and m2.tipo = 'ingreso' and m2.etiqueta is distinct from 'sena'
  ) = 1
  and (
    select count(*) from jsonb_array_elements(t.pagos) p
    where p->>'caja' = 'ars' and not p ? 'cotizacion'
  ) = 1
),
nuevos as (
  select c.ticket_id,
         jsonb_agg(
           case
             when p->>'caja' = 'ars' and not p ? 'cotizacion' and p->>'cajaId' = c.caja_id::text
               then p || jsonb_build_object('montoArs', c.monto, 'cotizacion', c.cotizacion)
             else p
           end
           order by ord
         ) as pagos
  from candidatos c
  join public.tickets t on t.id = c.ticket_id
  cross join lateral jsonb_array_elements(t.pagos) with ordinality as e(p, ord)
  group by c.ticket_id
)
update public.tickets t
set pagos = n.pagos
from nuevos n
where t.id = n.ticket_id;
