-- Plantilla del texto «Copiar texto» de un turno (Agenda), editable por
-- tienda en Configuración → Agenda: texto de arriba, texto de abajo y qué
-- campos del turno se incluyen. Shape (lib/agenda.ts, `PlantillaTurno`):
--   { "encabezado": text, "pie": text,
--     "campos": { "nombre": bool, "motivo": bool, "equipos": bool,
--                 "dia": bool, "horario": bool } }
-- null = sin configurar (todos los campos + Página/Dirección como antes).
--
-- La tienda principal no es una fila de `tiendas`: su plantilla vive en
-- `organizations` (sin policy de update para authenticated: se escribe por
-- service role, igual que el resto de «Datos del negocio»). Las tiendas
-- extra la guardan en su fila (las 4 policies de `tiendas` ya la cubren).

alter table public.organizations add column if not exists texto_turno jsonb;
alter table public.tiendas add column if not exists texto_turno jsonb;

alter table public.organizations
  add constraint organizations_texto_turno_objeto
  check (texto_turno is null or jsonb_typeof(texto_turno) = 'object');
alter table public.tiendas
  add constraint tiendas_texto_turno_objeto
  check (texto_turno is null or jsonb_typeof(texto_turno) = 'object');
