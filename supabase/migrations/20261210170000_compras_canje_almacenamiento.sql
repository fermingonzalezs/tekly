-- Almacenamiento (GB) del equipo recibido en canje (10/12): se carga en el
-- modal de canje de Nueva venta, se ve en el detalle y el recibo de canje y
-- precarga «Pasar al stock» (sugiere la variante). Canjes viejos: null.
alter table public.compras add column canje_almacenamiento text;
