-- Reporte 16/12 (Mundo Phone): estado «Depósito» para celulares y notebooks.
-- Es stock propio guardado fuera del local: cuenta como stock y se puede
-- vender igual que uno disponible (ver `vendible` en lib/carrito-venta.ts).
alter table public.celulares drop constraint celulares_estado_check;
alter table public.celulares add constraint celulares_estado_check
  check (estado in ('en_revision', 'disponible', 'deposito', 'reservado', 'vendido', 'extraviado', 'fallado'));
alter table public.notebooks drop constraint notebooks_estado_check;
alter table public.notebooks add constraint notebooks_estado_check
  check (estado in ('en_revision', 'disponible', 'deposito', 'reservado', 'vendido', 'extraviado', 'fallado'));
