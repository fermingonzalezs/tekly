-- Categorías serializadas sí/no + búsqueda por número de serie en «Otros».
--
-- `categorias_inventario.vende_por` ya existía ('unidad' = serializada, cada
-- unidad con su serie/IMEI; 'cantidad' = stock por cantidad) pero era solo el
-- valor sugerido al dar de alta un producto. Desde acá es la REGLA:
--
-- 1. Un producto de Otros nuevo (o que cambia de categoría o de modo) tiene
--    que coincidir con su categoría. Los productos viejos que no coinciden
--    (cargados antes con el switch «Serializado» a mano) siguen andando tal
--    cual: solo se valida cuando cambia `categoria_id` o `serializado`.
-- 2. Cambiar `vende_por` de una categoría:
--    - se BLOQUEA si algún producto activo de la categoría que está en el
--      otro modo tiene stock (serializado: alguna unidad no vendida; por
--      cantidad: cantidad > 0). No se inventan series ni se tiran unidades:
--      el usuario vende/ajusta ese stock primero, o pasa esos productos a otra
--      categoría.
--    - si no hay stock en el otro modo, los productos sin stock se pasan solos
--      al modo nuevo (sus unidades vendidas quedan en el historial de ventas,
--      `venta_items.otro_serial`).
--
-- Además `otros_items.seriales`: columna generada con las series de las
-- unidades, para buscar por serie con un `ilike` simple (buscador global y
-- Ventas). PostgREST no filtra dentro de un array jsonb.

alter table public.otros_items
  add column seriales text
  generated always as (
    coalesce(jsonb_path_query_array(unidades, '$[*].serial')::text, '')
  ) stored;

-- 1. Producto ↔ categoría.
create or replace function public.otros_items_modo_de_categoria()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_vende_por text;
begin
  if tg_op = 'UPDATE'
     and new.categoria_id is not distinct from old.categoria_id
     and new.serializado is not distinct from old.serializado then
    return new;
  end if;
  select vende_por into v_vende_por
  from public.categorias_inventario
  where id = new.categoria_id;
  if v_vende_por is not null and new.serializado <> (v_vende_por = 'unidad') then
    raise exception using
      message = case when v_vende_por = 'unidad'
        then 'Esa categoría es serializada: cargá cada unidad con su número de serie.'
        else 'Esa categoría se maneja por cantidad, sin número de serie.' end,
      errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger otros_items_modo_de_categoria
  before insert or update on public.otros_items
  for each row execute function public.otros_items_modo_de_categoria();

-- 2. Cambio de modo de la categoría.
create or replace function public.categorias_inventario_cambio_modo()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_serializada boolean := new.vende_por = 'unidad';
  v_con_stock int;
begin
  if new.vende_por is not distinct from old.vende_por or new.tipo <> 'otro' then
    return new;
  end if;

  select count(*) into v_con_stock
  from public.otros_items o
  where o.categoria_id = new.id
    and o.activo
    and o.serializado <> v_serializada
    and case when o.serializado
      then exists (
        select 1 from jsonb_array_elements(coalesce(o.unidades, '[]'::jsonb)) u
        where coalesce(u ->> 'estado', 'disponible') <> 'vendido')
      else coalesce(o.cantidad, 0) > 0 end;

  if v_con_stock > 0 then
    raise exception using
      message = format(
        'No se puede cambiar: %s producto(s) de «%s» tienen stock %s. Vendé o ajustá ese stock primero, o pasá esos productos a otra categoría.',
        v_con_stock, new.nombre,
        case when v_serializada then 'por cantidad (sin número de serie)' else 'con número de serie' end),
      errcode = 'P0001';
  end if;

  -- Sin stock en el otro modo: se pasan solos.
  update public.otros_items o
  set serializado = v_serializada,
      cantidad = case when v_serializada then null else 0 end,
      costo_usd = case when v_serializada then null else coalesce((
        select round(avg((u ->> 'costoUsd')::numeric))
        from jsonb_array_elements(coalesce(o.unidades, '[]'::jsonb)) u), 0) end,
      unidades = case when v_serializada then '[]'::jsonb else null end,
      condicion = case when v_serializada then null else o.condicion end
  where o.categoria_id = new.id
    and o.serializado <> v_serializada
    and case when o.serializado
      then not exists (
        select 1 from jsonb_array_elements(coalesce(o.unidades, '[]'::jsonb)) u
        where coalesce(u ->> 'estado', 'disponible') <> 'vendido')
      else coalesce(o.cantidad, 0) <= 0 end;

  return new;
end;
$$;

create trigger categorias_inventario_cambio_modo
  after update of vende_por on public.categorias_inventario
  for each row execute function public.categorias_inventario_cambio_modo();
