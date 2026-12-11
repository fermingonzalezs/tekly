-- Descripción opcional de cada servicio del catálogo de Reparaciones (10/12):
-- se muestra debajo del nombre en la pestaña Servicios. Texto libre, no pasa
-- por el trigger de mayúsculas (es una descripción, no un nombre).
alter table public.servicios
  add column if not exists descripcion text not null default '';
