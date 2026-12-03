-- La garantía de un producto de «Otros» se elige por producto (como
-- `notebooks.garantia`), no por categoría. `categorias_inventario.garantia`
-- queda sin uso en la UI (estaba vacía en todas las organizaciones al
-- aplicar esta migración); el recibo la sigue leyendo como respaldo.
alter table public.otros_items
  add column if not exists garantia text not null default '';

alter table public.otros_items
  add constraint otros_items_garantia_largo check (char_length(garantia) <= 200);
