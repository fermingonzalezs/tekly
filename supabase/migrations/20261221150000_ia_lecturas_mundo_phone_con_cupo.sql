-- Mundo Phone vuelve al cupo normal de «Leer con IA»: una lectura por tipo y
-- por organización (21/12). Se lo había sacado
-- 20261124190000_ia_lecturas_ilimitadas.sql. La columna queda: solo se apaga.
update public.organizations
  set ia_lecturas_ilimitadas = false
  where id = '6cb98a66-544c-4899-b5ca-da2ae6a39a27';
