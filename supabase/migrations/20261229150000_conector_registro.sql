-- Conector para Claude: registro de cada operación pedida por la IA, a nombre
-- del usuario que la conectó. Lo escribe solo el server (service role); el
-- admin de la organización lo puede leer. No se edita ni se borra.
create table public.conector_registro (
  id bigint generated always as identity primary key,
  organization_id uuid not null default public.current_user_org_id()
    references public.organizations (id) on delete cascade,
  usuario_id uuid references public.profiles (id) on delete set null,
  usuario_nombre text not null,
  cliente_oauth text not null,
  herramienta text not null,
  argumentos jsonb not null default '{}'::jsonb,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);

create index conector_registro_org_idx on public.conector_registro (organization_id, created_at desc);
create index conector_registro_usuario_idx on public.conector_registro (usuario_id);

alter table public.conector_registro enable row level security;

create policy conector_registro_select on public.conector_registro
  for select to authenticated
  using (
    organization_id = (select public.current_user_org_id())
    and (select public.current_user_rol()) = 'admin'
  );

revoke all on public.conector_registro from anon, authenticated;
grant select on public.conector_registro to authenticated;
grant select, insert on public.conector_registro to service_role;
