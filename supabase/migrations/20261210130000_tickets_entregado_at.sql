-- Cuándo se entregó (retiró) el equipo (10/12): lo pide el detalle del
-- ticket («Cobro y entrega»). Se llena al entregar (`entregarTicket`) o al
-- pasar el estado a «entregado» a mano. Los tickets ya entregados toman la
-- fecha de su primer cobro (movimiento de caja o de cuenta corriente con
-- ticket_id); si no hay ninguno queda null («sin fecha registrada»).
alter table public.tickets add column if not exists entregado_at timestamptz;

update public.tickets t
set entregado_at = m.fecha
from (
  select ticket_id, min(fecha) as fecha
  from (
    select ticket_id, fecha from public.movimientos_caja where ticket_id is not null
    union all
    select ticket_id, fecha from public.movimientos_cc where ticket_id is not null
  ) x
  group by ticket_id
) m
where m.ticket_id = t.id and t.estado = 'entregado' and t.entregado_at is null;
