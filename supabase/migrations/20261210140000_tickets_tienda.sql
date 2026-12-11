-- Tienda / página que se encarga de cada reparación (10/12), mismo circuito
-- que ventas.tienda_id y turnos.tienda_id: null = la principal.
alter table public.tickets
  add column if not exists tienda_id uuid references public.tiendas(id) on delete set null;
create index if not exists tickets_tienda_id_idx on public.tickets (tienda_id);
