-- Vendedores de la organización: la lista que se elige en Nueva venta. La
-- edita solo un admin (Configuración → Usuarios y roles). Un vendedor puede
-- estar vinculado a un usuario del sistema (`profile_id`) o ser solo un nombre.
create table public.vendedores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null default public.current_user_org_id()
    references public.organizations (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  profile_id uuid unique references public.profiles (id) on delete set null,
  activo boolean not null default true,
  created_at timestamptz not null default now()
);

create unique index vendedores_org_nombre_uidx
  on public.vendedores (organization_id, lower(trim(nombre)));

create trigger zz_mayusculas before insert or update on public.vendedores
  for each row execute function public.a_mayusculas('nombre');

alter table public.vendedores enable row level security;

create policy vendedores_select on public.vendedores
  for select to authenticated
  using (organization_id = (select public.current_user_org_id()));

create policy vendedores_insert on public.vendedores
  for insert to authenticated
  with check (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  );

create policy vendedores_update on public.vendedores
  for update to authenticated
  using (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  )
  with check (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  );

create policy vendedores_delete on public.vendedores
  for delete to authenticated
  using (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  );

revoke all on public.vendedores from anon;
grant select, insert, update, delete on public.vendedores to authenticated, service_role;

-- ── Usuarios → vendedores ──────────────────────────────────────────────

-- Vendedor de un usuario: toma uno sin vincular con el mismo nombre o crea
-- otro (con « 2», « 3»… si el nombre ya es de otra persona).
create function public.vincular_vendedor(p_org uuid, p_profile uuid, p_nombre text, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text := left(coalesce(nullif(trim(p_nombre), ''), 'Vendedor'), 55);
  candidato text := base;
  n int := 1;
begin
  update public.vendedores
     set profile_id = p_profile, activo = p_activo
   where organization_id = p_org and profile_id is null
     and lower(trim(nombre)) = lower(base);
  if found then return; end if;
  while exists (
    select 1 from public.vendedores
     where organization_id = p_org and lower(trim(nombre)) = lower(candidato)
  ) loop
    n := n + 1;
    candidato := base || ' ' || n;
  end loop;
  insert into public.vendedores (organization_id, nombre, profile_id, activo)
  values (p_org, candidato, p_profile, p_activo);
end;
$$;
revoke all on function public.vincular_vendedor(uuid, uuid, text, boolean) from public, anon, authenticated;

create function public.profiles_sync_vendedor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.vincular_vendedor(new.organization_id, new.id, new.nombre, new.activo);
    return new;
  end if;
  if tg_op = 'DELETE' then
    delete from public.vendedores v
     where v.profile_id = old.id
       and not exists (select 1 from public.ventas x where x.vendedor_ref = v.id);
    return old;
  end if;
  if new.activo is distinct from old.activo then
    update public.vendedores set activo = new.activo where profile_id = new.id;
  end if;
  -- Si el admin no le puso otro nombre, sigue al del usuario.
  if new.nombre is distinct from old.nombre and length(trim(new.nombre)) between 1 and 60 then
    update public.vendedores v
       set nombre = new.nombre
     where v.profile_id = new.id
       and lower(trim(v.nombre)) = lower(trim(old.nombre))
       and not exists (
         select 1 from public.vendedores o
          where o.organization_id = v.organization_id and o.id <> v.id
            and lower(trim(o.nombre)) = lower(trim(new.nombre))
       );
  end if;
  return new;
end;
$$;
revoke all on function public.profiles_sync_vendedor() from public, anon, authenticated;

-- ── Ventas ─────────────────────────────────────────────────────────────

alter table public.ventas
  add column vendedor_ref uuid references public.vendedores (id) on delete set null;
create index ventas_vendedor_ref_idx on public.ventas (vendedor_ref);

create trigger profiles_vendedor_alta after insert on public.profiles
  for each row execute function public.profiles_sync_vendedor();
create trigger profiles_vendedor_cambio after update of nombre, activo on public.profiles
  for each row execute function public.profiles_sync_vendedor();
create trigger profiles_vendedor_baja before delete on public.profiles
  for each row execute function public.profiles_sync_vendedor();

-- Completa `vendedor_ref` cuando la venta no lo trae (versión anterior de la
-- app) y rechaza un vendedor de otra organización. Un nombre a mano que no
-- está en la lista entra desactivado: queda en el historial, no en el selector.
create function public.ventas_vendedor_ref()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.vendedor_ref is not null then
    if not exists (
      select 1 from public.vendedores
       where id = new.vendedor_ref and organization_id = new.organization_id
    ) then
      raise exception 'El vendedor no es de la organización';
    end if;
    return new;
  end if;
  if new.vendedor_id is not null then
    select id into new.vendedor_ref from public.vendedores
     where profile_id = new.vendedor_id and organization_id = new.organization_id;
  elsif length(trim(coalesce(new.vendedor_nombre, ''))) between 1 and 60 then
    insert into public.vendedores (organization_id, nombre, activo)
    values (new.organization_id, trim(new.vendedor_nombre), false)
    on conflict (organization_id, lower(trim(nombre))) do nothing;
    select id into new.vendedor_ref from public.vendedores
     where organization_id = new.organization_id
       and lower(trim(nombre)) = lower(trim(new.vendedor_nombre));
  end if;
  return new;
end;
$$;
revoke all on function public.ventas_vendedor_ref() from public, anon, authenticated;

create trigger ventas_vendedor_ref before insert on public.ventas
  for each row execute function public.ventas_vendedor_ref();

-- ── Datos actuales ─────────────────────────────────────────────────────

-- Nombres escritos a mano. Los de menos de 3 ventas (pruebas, errores de
-- tipeo) quedan desactivados: el admin los puede reactivar.
insert into public.vendedores (organization_id, nombre, activo)
select organization_id, trim(max(vendedor_nombre)), count(*) >= 3
  from public.ventas
 where vendedor_id is null and length(trim(coalesce(vendedor_nombre, ''))) between 1 and 60
 group by organization_id, lower(trim(vendedor_nombre));

do $$
declare p record;
begin
  for p in select id, organization_id, nombre, activo from public.profiles order by created_at, id loop
    perform public.vincular_vendedor(p.organization_id, p.id, p.nombre, p.activo);
  end loop;
end $$;

update public.ventas x set vendedor_ref = v.id
  from public.vendedores v
 where x.vendedor_id is not null and v.profile_id = x.vendedor_id;
update public.ventas x set vendedor_ref = v.id
  from public.vendedores v
 where x.vendedor_id is null and v.organization_id = x.organization_id
   and lower(trim(v.nombre)) = lower(trim(x.vendedor_nombre));
