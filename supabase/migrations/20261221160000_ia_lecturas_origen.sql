-- «Leer con IA» dentro de Nueva compra (21/12): distingue la lectura de la
-- carga inicial (`importar`, una por tipo sin renovación) de la de una compra
-- (`compra`, cupo mensual por plan: `PLANES.lecturasIaMes`).
alter table public.ia_lecturas
  add column if not exists origen text not null default 'importar'
    check (origen in ('importar', 'compra'));

create index if not exists ia_lecturas_org_origen_idx
  on public.ia_lecturas (organization_id, origen, created_at desc);
