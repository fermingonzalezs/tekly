-- Moneda de los precios por categoría (10/12). Hay productos que el negocio
-- maneja en pesos con precio fijo (una funda «siempre está $ 5.000»): en esas
-- categorías el precio de venta se guarda en pesos (`otros_items.precio_ars`)
-- y se convierte a U$ con la cotización del momento de cada venta.
-- `otros_items.precio_usd` sigue existiendo (referencia, convertido al
-- guardar) para los listados/valuaciones que suman en dólares.
alter table public.categorias_inventario
  add column moneda_precio text not null default 'usd'
    check (moneda_precio in ('usd', 'ars'));

alter table public.otros_items
  add column precio_ars numeric check (precio_ars is null or precio_ars >= 0);
