-- Fase 10: IVA 16% por artículo, Base Imponible, IGTF 3% y Tasa BCV desde PDF Profit

-- 1. Marca fiscal por artículo
alter table public.articulos
  add column if not exists aplica_iva boolean not null default false;

-- 2. Desglose fiscal e IGTF en presupuestos y detalle
alter table public.presupuestos
  add column if not exists monto_exento numeric(14, 2) not null default 0,
  add column if not exists base_imponible numeric(14, 2) not null default 0,
  add column if not exists aplicar_igtf boolean not null default false,
  add column if not exists igtf_porcentaje numeric(5, 2) not null default 3,
  add column if not exists igtf_monto numeric(14, 2) not null default 0;

alter table public.presupuestos_detalle
  add column if not exists aplica_iva boolean not null default false;

-- 3. Configuración fiscal global (última Tasa BCV cargada desde lista de precios)
create table if not exists public.configuracion_fiscal (
  id integer primary key default 1 check (id = 1),
  tasa_bcv numeric(14, 4) not null default 0 check (tasa_bcv >= 0),
  fecha_lista_precios text not null default '',
  actualizado_en timestamptz not null default now()
);

insert into public.configuracion_fiscal (id, tasa_bcv, fecha_lista_precios)
values (1, 0, '')
on conflict (id) do nothing;

alter table public.configuracion_fiscal enable row level security;

create policy config_fiscal_select on public.configuracion_fiscal
  for select to authenticated
  using ((select private.es_usuario_activo()));

create policy config_fiscal_insert on public.configuracion_fiscal
  for insert to authenticated
  with check ((select private.puede_operar()));

create policy config_fiscal_update on public.configuracion_fiscal
  for update to authenticated
  using ((select private.puede_operar()))
  with check ((select private.puede_operar()));
