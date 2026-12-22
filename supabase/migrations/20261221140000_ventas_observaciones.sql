-- Nueva venta (21/12): observaciones libres de la venta (uso interno, se ven
-- en el detalle; no salen en el recibo). `null` = sin observaciones.
alter table public.ventas
  add column if not exists observaciones text
    check (observaciones is null or char_length(observaciones) <= 1000);
