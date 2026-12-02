-- Pasar un turno a una venta con los productos precargados.
--
-- turnos.venta_id: la venta que salió del turno (un turno se pasa a venta
-- una sola vez; si se borra la venta, el turno vuelve a ofrecerlo).
-- turnos.stock_reservado: si al agendar se reservó el stock. Hasta ahora
-- `reservarStock` no se guardaba, y hace falta para no descontar dos veces
-- los productos de «Otros» por cantidad (el turno ya los restó).

alter table public.turnos
  add column if not exists venta_id uuid references public.ventas(id) on delete set null,
  add column if not exists stock_reservado boolean not null default false;

create index if not exists turnos_venta_id_idx on public.turnos (venta_id);

-- Backfill: un turno abierto cuyos celulares (o unidades serializadas de
-- «Otros») siguen reservados se agendó reservando stock.
update public.turnos t
set stock_reservado = true
where t.estado in ('pendiente', 'confirmado')
  and (
    exists (
      select 1 from public.celulares c
      where c.id = any (coalesce(t.celular_ids, '{}'))
        and c.estado = 'reservado'
    )
    or exists (
      select 1
      from jsonb_array_elements(coalesce(t.items_otros, '[]'::jsonb)) i
      join public.otros_items o on o.id::text = i->>'otroId'
      cross join jsonb_array_elements(coalesce(o.unidades, '[]'::jsonb)) u
      where i ? 'serial'
        and u->>'serial' = i->>'serial'
        and u->>'estado' = 'reservado'
    )
  );
