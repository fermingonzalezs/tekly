-- Rendimiento: las policies llamaban a current_user_org_id() y compañía una vez
-- por FILA. Envueltas en `(select …)` Postgres las evalúa una sola vez por
-- consulta (movimientos_stock, 1.900 filas: 79 ms → 2 ms). Las condiciones no
-- cambian: si al sacar el envoltorio no queda el texto original, aborta todo.
-- Una policy nueva se escribe ya envuelta.
do $$
declare
  p record;
  fn constant text := '((?:public\.)?(?:current_user_org_id|org_puede_escribir|current_user_rol)\(\))';
  nuevo_qual text;
  nuevo_check text;
  tocadas int := 0;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
      from pg_policies where schemaname = 'public'
  loop
    nuevo_qual := regexp_replace(p.qual, '(?<!SELECT )' || fn, '(select \1)', 'g');
    nuevo_check := regexp_replace(p.with_check, '(?<!SELECT )' || fn, '(select \1)', 'g');
    if regexp_replace(nuevo_qual, '\(select ' || fn || '\)', '\1', 'g') is distinct from p.qual
       or regexp_replace(nuevo_check, '\(select ' || fn || '\)', '\1', 'g') is distinct from p.with_check
    then
      raise exception 'La policy % de % no quedó equivalente', p.policyname, p.tablename;
    end if;
    if nuevo_qual is distinct from p.qual then
      execute format('alter policy %I on %I.%I using (%s)', p.policyname, p.schemaname, p.tablename, nuevo_qual);
    end if;
    if nuevo_check is distinct from p.with_check then
      execute format('alter policy %I on %I.%I with check (%s)', p.policyname, p.schemaname, p.tablename, nuevo_check);
    end if;
    if nuevo_qual is distinct from p.qual or nuevo_check is distinct from p.with_check then
      tocadas := tocadas + 1;
    end if;
  end loop;
  raise notice 'policies actualizadas: %', tocadas;
end $$;
