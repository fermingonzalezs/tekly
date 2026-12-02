-- Plan 030: categorías de inventario editables por organización.
--
-- `celular` y `notebook` son una fila fija cada una (solo se renombran: la
-- entidad tiene campos propios). Las de tipo `otro` son libres: cada tienda
-- crea, renombra, ordena y desactiva las suyas, y elige si se muestran en su
-- propia pestaña de Inventario o dentro de «Otros».

create table public.categorias_inventario (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_user_org_id()
    references public.organizations (id) on delete cascade,
  tipo text not null check (tipo in ('celular', 'notebook', 'otro')),
  -- Solo las sembradas por defecto: migrar `otros_items.categoria` y leer
  -- listas de Difusión viejas (que guardan 'ipad', 'airpods'…).
  clave text,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 40),
  orden int not null default 0,
  en_pestana boolean not null default false,
  activa boolean not null default true,
  vende_por text not null default 'unidad' check (vende_por in ('unidad', 'cantidad')),
  pide_bateria boolean not null default false,
  garantia text not null default '' check (char_length(garantia) <= 80),
  created_at timestamptz not null default now(),
  -- Celulares y Notebooks siempre tienen su pestaña y nunca se desactivan.
  check (tipo = 'otro' or (en_pestana and activa))
);

create unique index categorias_inventario_nombre_uidx
  on public.categorias_inventario (organization_id, lower(btrim(nombre)));
create unique index categorias_inventario_tipo_fijo_uidx
  on public.categorias_inventario (organization_id, tipo)
  where tipo in ('celular', 'notebook');
create unique index categorias_inventario_clave_uidx
  on public.categorias_inventario (organization_id, clave)
  where clave is not null;

alter table public.categorias_inventario enable row level security;

create policy categorias_inventario_select on public.categorias_inventario
  for select to authenticated
  using (organization_id = public.current_user_org_id());

-- Solo un admin crea / edita categorías, y solo de tipo `otro` se crean.
create policy categorias_inventario_insert on public.categorias_inventario
  for insert to authenticated
  with check (
    organization_id = public.current_user_org_id()
    and public.org_puede_escribir()
    and public.current_user_rol() = 'admin'
    and tipo = 'otro'
  );

create policy categorias_inventario_update on public.categorias_inventario
  for update to authenticated
  using (
    organization_id = public.current_user_org_id()
    and public.org_puede_escribir()
    and public.current_user_rol() = 'admin'
  )
  with check (
    organization_id = public.current_user_org_id()
    and public.org_puede_escribir()
    and public.current_user_rol() = 'admin'
  );

create policy categorias_inventario_delete on public.categorias_inventario
  for delete to authenticated
  using (
    organization_id = public.current_user_org_id()
    and public.org_puede_escribir()
    and public.current_user_rol() = 'admin'
    and tipo = 'otro'
  );

revoke all on public.categorias_inventario from anon;
grant select, insert, update, delete on public.categorias_inventario to authenticated, service_role;

-- Un update no puede cambiar el tipo ni la clave (celular/notebook quedan
-- fijas; la clave es solo de las sembradas).
create or replace function public.categorias_inventario_inmutables()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.tipo is distinct from old.tipo or new.clave is distinct from old.clave
     or new.organization_id is distinct from old.organization_id then
    raise exception 'No se puede cambiar el tipo de una categoría.';
  end if;
  return new;
end;
$$;

create trigger categorias_inventario_inmutables
  before update on public.categorias_inventario
  for each row execute function public.categorias_inventario_inmutables();

-- Categorías por defecto de una organización (idempotente).
create or replace function public.sembrar_categorias(org uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.categorias_inventario
    (organization_id, tipo, clave, nombre, orden, en_pestana, vende_por, pide_bateria)
  values
    (org, 'celular',  'celular',   'Celulares',  0,  true,  'unidad',   false),
    (org, 'notebook', 'notebook',  'Notebooks',  1,  true,  'unidad',   false),
    (org, 'otro',     'ipad',      'iPad',       10, true,  'unidad',   true),
    (org, 'otro',     'airpods',   'AirPods',    11, true,  'unidad',   false),
    (org, 'otro',     'watch',     'Watch',      12, true,  'unidad',   true),
    (org, 'otro',     'tablet',    'Tablet',     13, false, 'unidad',   true),
    (org, 'otro',     'accesorio', 'Accesorios', 14, false, 'cantidad', false),
    (org, 'otro',     'otro',      'Otro',       15, false, 'cantidad', false)
  on conflict do nothing;
$$;

revoke execute on function public.sembrar_categorias(uuid) from public, anon, authenticated;

create or replace function public.organizations_sembrar_categorias()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.sembrar_categorias(new.id);
  return new;
end;
$$;

revoke execute on function public.organizations_sembrar_categorias() from public, anon, authenticated;

create trigger organizations_sembrar_categorias
  after insert on public.organizations
  for each row execute function public.organizations_sembrar_categorias();

select public.sembrar_categorias(id) from public.organizations;

-- Productos de «Otros»: apuntan a su categoría por id (renombrar no rompe
-- nada; una categoría con productos no se borra, se desactiva) y suman la
-- condición (productos por cantidad; las unidades la guardan en `unidades`).
alter table public.otros_items
  add column categoria_id uuid references public.categorias_inventario (id) on delete restrict,
  add column condicion text check (condicion is null or char_length(condicion) <= 20);

update public.otros_items o
set categoria_id = c.id
from public.categorias_inventario c
where c.organization_id = o.organization_id and c.clave = o.categoria;

-- Compatibilidad con el código desplegado antes de este plan (escribe
-- `categoria` como texto) y viceversa: cada lado completa el otro mientras
-- convivan. Se borra junto con la columna vieja.
create or replace function public.otros_items_categoria_compat()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.categoria_id is null and new.categoria is not null then
    select id into new.categoria_id
    from public.categorias_inventario
    where organization_id = new.organization_id and clave = new.categoria;
  elsif new.categoria_id is not null then
    select coalesce(clave, 'otro') into new.categoria
    from public.categorias_inventario
    where id = new.categoria_id;
  end if;
  return new;
end;
$$;

create trigger otros_items_categoria_compat
  before insert or update on public.otros_items
  for each row execute function public.otros_items_categoria_compat();

alter table public.otros_items alter column categoria_id set not null;
create index otros_items_categoria_idx on public.otros_items (categoria_id);

-- La columna vieja queda (nullable, sin CHECK) un deploy más; se borra en un
-- plan posterior. El código ya no la lee.
alter table public.otros_items drop constraint otros_items_categoria_check;
alter table public.otros_items alter column categoria drop not null;
