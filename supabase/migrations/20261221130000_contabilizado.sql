-- Check «CONTAB» de Ventas y Reparaciones (21/12): marca la venta / el
-- ticket como ya pasado a la contabilidad. `null` = sin contabilizar; la
-- fecha queda como registro de cuándo se marcó. Lo escribe un admin desde
-- la tabla (`marcarContabilizada*Action`), por la policy de update de
-- siempre (org + org_puede_escribir()).
alter table public.ventas  add column if not exists contabilizado_at timestamptz;
alter table public.tickets add column if not exists contabilizado_at timestamptz;
