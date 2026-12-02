-- Todo el texto que carga el negocio (nombres de clientes y productos) se
-- guarda en MAYÚSCULA, para que no queden mezclados «iPhone 18 Pro» e
-- «IPHONE 18 PRO» (reporte de Mundo Phone, 01/12). Se hace con triggers
-- BEFORE INSERT/UPDATE: cubre todas las vías de carga (formularios,
-- importación, lectura con IA, canjes, API REST). Emails, Instagram, IMEI,
-- series y SKU no se tocan.
--
-- Respaldo: los valores originales quedan en el esquema `respaldo` (no
-- expuesto por la API) por si hay que volver atrás.

create schema if not exists respaldo;
revoke all on schema respaldo from public, anon, authenticated;

create table respaldo.mayus_clientes     as select id, nombre from public.clientes;
create table respaldo.mayus_ventas       as select id, cliente, vendedor_nombre from public.ventas;
create table respaldo.mayus_venta_items  as select id, detalle from public.venta_items;
create table respaldo.mayus_celulares    as select id, modelo, color from public.celulares;
create table respaldo.mayus_notebooks    as select id, modelo, color, cpu, gpu from public.notebooks;
create table respaldo.mayus_variantes    as select id, grupo, modelo, color from public.variantes;
create table respaldo.mayus_otros_items  as select id, nombre, descripcion, unidades from public.otros_items;
create table respaldo.mayus_repuestos    as select id, nombre, modelo from public.repuestos;
create table respaldo.mayus_proveedores  as select id, nombre from public.proveedores;
create table respaldo.mayus_turnos       as select id, cliente from public.turnos;
create table respaldo.mayus_pedidos      as select id, cliente from public.pedidos;
create table respaldo.mayus_tickets      as select id, equipo, marca from public.tickets;
create table respaldo.mayus_compras      as select id, proveedor_nombre, canje_modelo, canje_color from public.compras;

-- Sin policies a propósito: nadie lee el respaldo desde la API (el esquema
-- tampoco está expuesto). Se lee/restaura solo desde el SQL Editor.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'respaldo' and tablename like 'mayus_%' loop
    execute format('alter table respaldo.%I enable row level security', t);
  end loop;
end $$;

-- Pasa a mayúscula las columnas de texto nombradas en los argumentos del
-- trigger (`tg_argv`).
create or replace function public.a_mayusculas()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  col text;
  j jsonb := to_jsonb(new);
begin
  foreach col in array tg_argv loop
    if jsonb_typeof(j -> col) = 'string' then
      j := jsonb_set(j, array[col], to_jsonb(upper(j ->> col)));
    end if;
  end loop;
  new := jsonb_populate_record(new, j);
  return new;
end;
$$;

-- Otros: además del nombre, el color y las observaciones de cada unidad
-- (jsonb `unidades`).
create or replace function public.otros_items_unidades_mayusculas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.unidades is not null and jsonb_typeof(new.unidades) = 'array' then
    select coalesce(jsonb_agg(
      case
        when jsonb_typeof(u) <> 'object' then u
        else u
          || case when jsonb_typeof(u -> 'color') = 'string'
                  then jsonb_build_object('color', upper(u ->> 'color')) else '{}'::jsonb end
          || case when jsonb_typeof(u -> 'notas') = 'string'
                  then jsonb_build_object('notas', upper(u ->> 'notas')) else '{}'::jsonb end
      end
      order by ord), '[]'::jsonb)
    into new.unidades
    from jsonb_array_elements(new.unidades) with ordinality as e(u, ord);
  end if;
  return new;
end;
$$;

create trigger zz_mayusculas before insert or update on public.clientes
  for each row execute function public.a_mayusculas('nombre');
create trigger zz_mayusculas before insert or update on public.ventas
  for each row execute function public.a_mayusculas('cliente', 'vendedor_nombre');
create trigger zz_mayusculas before insert or update on public.venta_items
  for each row execute function public.a_mayusculas('detalle');
create trigger zz_mayusculas before insert or update on public.celulares
  for each row execute function public.a_mayusculas('modelo', 'color');
create trigger zz_mayusculas before insert or update on public.notebooks
  for each row execute function public.a_mayusculas('modelo', 'color', 'cpu', 'gpu');
create trigger zz_mayusculas before insert or update on public.variantes
  for each row execute function public.a_mayusculas('grupo', 'modelo', 'color');
create trigger zz_mayusculas before insert or update on public.otros_items
  for each row execute function public.a_mayusculas('nombre', 'descripcion');
create trigger zz_mayusculas_unidades before insert or update on public.otros_items
  for each row execute function public.otros_items_unidades_mayusculas();
create trigger zz_mayusculas before insert or update on public.repuestos
  for each row execute function public.a_mayusculas('nombre', 'modelo');
create trigger zz_mayusculas before insert or update on public.proveedores
  for each row execute function public.a_mayusculas('nombre');
create trigger zz_mayusculas before insert or update on public.turnos
  for each row execute function public.a_mayusculas('cliente');
create trigger zz_mayusculas before insert or update on public.pedidos
  for each row execute function public.a_mayusculas('cliente');
create trigger zz_mayusculas before insert or update on public.tickets
  for each row execute function public.a_mayusculas('equipo', 'marca');
create trigger zz_mayusculas before insert or update on public.compras
  for each row execute function public.a_mayusculas('proveedor_nombre', 'canje_modelo', 'canje_color');

-- Lo ya cargado (los triggers hacen el resto al actualizar).
update public.clientes    set nombre = upper(nombre) where nombre is distinct from upper(nombre);
update public.ventas      set cliente = cliente
  where cliente is distinct from upper(cliente) or vendedor_nombre is distinct from upper(vendedor_nombre);
update public.venta_items set detalle = upper(detalle) where detalle is distinct from upper(detalle);
update public.celulares   set modelo = modelo
  where modelo is distinct from upper(modelo) or color is distinct from upper(color);
update public.notebooks   set modelo = modelo
  where modelo is distinct from upper(modelo) or color is distinct from upper(color)
     or cpu is distinct from upper(cpu) or gpu is distinct from upper(gpu);
update public.variantes   set grupo = grupo
  where grupo is distinct from upper(grupo) or modelo is distinct from upper(modelo) or color is distinct from upper(color);
update public.otros_items set nombre = nombre;
update public.repuestos   set nombre = nombre
  where nombre is distinct from upper(nombre) or modelo is distinct from upper(modelo);
update public.proveedores set nombre = upper(nombre) where nombre is distinct from upper(nombre);
update public.turnos      set cliente = upper(cliente) where cliente is distinct from upper(cliente);
update public.pedidos     set cliente = upper(cliente) where cliente is distinct from upper(cliente);
update public.tickets     set equipo = equipo
  where equipo is distinct from upper(equipo) or marca is distinct from upper(marca);
update public.compras     set proveedor_nombre = proveedor_nombre
  where proveedor_nombre is distinct from upper(proveedor_nombre)
     or canje_modelo is distinct from upper(canje_modelo) or canje_color is distinct from upper(canje_color);
