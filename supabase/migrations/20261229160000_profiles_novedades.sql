-- Novedades: hasta qué número leyó cada usuario (`lib/novedades.ts`) y cuándo
-- se le mostró el último cartel. Las escribe solo el server (service role:
-- profiles no tiene policy de update para authenticated).
alter table public.profiles
  add column if not exists novedades_vistas integer not null default 0,
  add column if not exists novedades_cartel_at timestamptz;
