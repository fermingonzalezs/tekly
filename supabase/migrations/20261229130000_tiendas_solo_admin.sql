-- PASO 2: aplicar recién después del deploy. La versión anterior de la app
-- creaba tiendas desde Nueva venta con cualquier rol; ahora solo el admin,
-- desde Configuración → Usuarios y roles.
drop policy tiendas_insert on public.tiendas;
create policy tiendas_insert on public.tiendas
  for insert to authenticated
  with check (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  );

drop policy tiendas_update on public.tiendas;
create policy tiendas_update on public.tiendas
  for update to authenticated
  using (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  )
  with check (
    organization_id = (select public.current_user_org_id())
    and (select public.org_puede_escribir())
    and (select public.current_user_rol()) = 'admin'
  );
