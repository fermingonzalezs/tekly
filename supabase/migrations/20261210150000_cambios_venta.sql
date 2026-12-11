-- Cambios por producto fallado (10/12). Un cambio reemplaza un ítem ya
-- vendido por otro del stock, dentro de la misma venta:
--   * el devuelto, si es serializado (celular, notebook, unidad de «Otros»),
--     vuelve al stock como «fallado» (no se puede vender); si es por cantidad
--     no vuelve (se registra el movimiento y su costo pasa a pérdida);
--   * el de reemplazo sale del stock;
--   * la línea de la venta pasa a apuntar al nuevo (garantía/recibo con su
--     serie) y su costo es el del reemplazo (+ el del descartado);
--   * si hay diferencia de precio, se cobra o se devuelve por caja
--     (movimiento con venta_id, cambio_id y etiqueta «cambio»). El total de
--     la venta no cambia: la diferencia queda en el cambio y en Cajas.

-- 1. Estado «fallado» para unidades únicas.
alter table public.celulares drop constraint celulares_estado_check;
alter table public.celulares add constraint celulares_estado_check
  check (estado in ('en_revision', 'disponible', 'reservado', 'vendido', 'extraviado', 'fallado'));
alter table public.notebooks drop constraint notebooks_estado_check;
alter table public.notebooks add constraint notebooks_estado_check
  check (estado in ('en_revision', 'disponible', 'reservado', 'vendido', 'extraviado', 'fallado'));

-- 2. Registro del cambio.
create table public.cambios_venta (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_user_org_id()
    references public.organizations (id) on delete cascade,
  venta_id uuid not null references public.ventas (id) on delete cascade,
  venta_item_id uuid references public.venta_items (id) on delete set null,
  fecha timestamptz not null default now(),
  motivo text not null default '' check (char_length(motivo) <= 500),
  -- Sin FK a profiles a propósito (no bloquea borrar usuarios): snapshot.
  usuario_id uuid,
  usuario_nombre text not null default '',
  cantidad int not null default 1 check (cantidad >= 1),
  -- Snapshots { detalle, serial?, categoria, celularId?, notebookId?, otroId?,
  -- otroSerial?, precioUsd, costoUsd? } del ítem que vuelve y del que se lleva.
  devuelto jsonb not null,
  nuevo jsonb not null,
  destino text not null check (destino in ('fallado', 'descartado')),
  diferencia_tipo text not null default 'ninguna'
    check (diferencia_tipo in ('ninguna', 'cobra', 'devuelve')),
  diferencia_usd numeric not null default 0 check (diferencia_usd >= 0),
  created_at timestamptz not null default now()
);
create index cambios_venta_venta_idx on public.cambios_venta (venta_id);
create index cambios_venta_org_idx on public.cambios_venta (organization_id, fecha desc);

alter table public.cambios_venta enable row level security;
create policy cambios_venta_select on public.cambios_venta
  for select to authenticated
  using (organization_id = public.current_user_org_id());
create policy cambios_venta_insert on public.cambios_venta
  for insert to authenticated
  with check (organization_id = public.current_user_org_id() and public.org_puede_escribir());
create policy cambios_venta_update on public.cambios_venta
  for update to authenticated
  using (organization_id = public.current_user_org_id() and public.org_puede_escribir())
  with check (organization_id = public.current_user_org_id() and public.org_puede_escribir());
-- Sin rol admin: `registrarCambio` compensa una falla borrando lo que creó.
create policy cambios_venta_delete on public.cambios_venta
  for delete to authenticated
  using (organization_id = public.current_user_org_id() and public.org_puede_escribir());
grant select, insert, update, delete on public.cambios_venta to authenticated, service_role;

-- 3. Movimiento de caja de la diferencia.
alter table public.movimientos_caja
  add column cambio_id uuid references public.cambios_venta (id) on delete set null;
alter table public.movimientos_caja drop constraint movimientos_caja_etiqueta_check;
alter table public.movimientos_caja add constraint movimientos_caja_etiqueta_check
  check (etiqueta in ('sena', 'vuelto', 'cambio'));
