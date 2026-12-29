-- Cliente minorista / mayorista. Define con qué precio arranca «Nueva venta»
-- al elegirlo; la modalidad de cada venta se sigue guardando en `ventas`.
alter table public.clientes
  add column tipo text not null default 'minorista'
  constraint clientes_tipo_check check (tipo in ('minorista', 'mayorista'));
