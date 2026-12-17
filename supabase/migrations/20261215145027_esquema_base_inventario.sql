-- Migración inicial aplicada en Supabase (esquema base del sistema)
-- Incluye: perfiles y roles, almacenes (S011), artículos con búsqueda pg_trgm,
-- stock_almacen, clientes compartidos, movimientos, solicitudes y conciliaciones_profit.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null default '',
  rol text not null default 'consulta' check (rol in ('admin', 'almacenista', 'consulta')),
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create or replace function private.es_usuario_activo()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.perfiles where id = (select auth.uid()) and activo = true);
$$;

create or replace function private.es_admin()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.perfiles where id = (select auth.uid()) and activo = true and rol = 'admin');
$$;

create or replace function private.puede_operar()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.perfiles where id = (select auth.uid()) and activo = true and rol in ('admin', 'almacenista'));
$$;

revoke all on function private.es_usuario_activo() from public, anon;
revoke all on function private.es_admin() from public, anon;
revoke all on function private.puede_operar() from public, anon;
grant execute on function private.es_usuario_activo() to authenticated;
grant execute on function private.es_admin() to authenticated;
grant execute on function private.puede_operar() to authenticated;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_es_primero boolean;
  v_nombre text;
begin
  select not exists (select 1 from public.perfiles) into v_es_primero;
  v_nombre := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
    split_part(coalesce(new.email, 'usuario'), '@', 1)
  );
  insert into public.perfiles (id, nombre, rol, activo)
  values (new.id, v_nombre, case when v_es_primero then 'admin' else 'consulta' end, true)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create table public.almacenes (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,
  nombre text not null,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

insert into public.almacenes (codigo, nombre)
values ('S011', 'Almacén Principal (S011)')
on conflict (codigo) do nothing;

create table public.articulos (
  id uuid primary key default gen_random_uuid(),
  codigo_base text not null unique,
  descripcion text not null,
  nombres_alternos text not null default '',
  caracteristicas text not null default '',
  observaciones text not null default '',
  precio_ref numeric(12, 2) not null default 0 check (precio_ref >= 0),
  imagen_url text,
  unidad text not null default 'UNI',
  activo boolean not null default true,
  texto_busqueda text not null default '',
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create or replace function private.actualizar_texto_busqueda_articulo()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.codigo_base := upper(trim(new.codigo_base));
  new.texto_busqueda := lower(extensions.unaccent(
    coalesce(new.codigo_base, '') || ' ' ||
    coalesce(new.descripcion, '') || ' ' ||
    coalesce(new.nombres_alternos, '') || ' ' ||
    coalesce(new.caracteristicas, '') || ' ' ||
    coalesce(new.observaciones, '')
  ));
  new.actualizado_en := now();
  return new;
end;
$$;

create trigger trg_articulos_texto_busqueda
  before insert or update on public.articulos
  for each row execute function private.actualizar_texto_busqueda_articulo();

create index idx_articulos_texto_trgm on public.articulos using gin (texto_busqueda extensions.gin_trgm_ops);
create index idx_articulos_activo on public.articulos (activo);

create table public.stock_almacen (
  id uuid primary key default gen_random_uuid(),
  articulo_id uuid not null references public.articulos(id) on delete cascade,
  almacen_id uuid not null references public.almacenes(id) on delete restrict,
  cantidad integer not null default 0,
  ubicacion text not null default '',
  stock_minimo integer not null default 0 check (stock_minimo >= 0),
  actualizado_en timestamptz not null default now(),
  unique (articulo_id, almacen_id)
);

create index idx_stock_almacen_articulo on public.stock_almacen (articulo_id);
create index idx_stock_almacen_almacen on public.stock_almacen (almacen_id);
create index idx_stock_almacen_ubicacion_trgm on public.stock_almacen using gin (ubicacion extensions.gin_trgm_ops);

create table public.clientes (
  id uuid primary key default gen_random_uuid(),
  rif_cedula text not null default '',
  nombre text not null,
  telefono text not null default '',
  ciudad text not null default '',
  direccion text not null default '',
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index idx_clientes_nombre_trgm on public.clientes using gin (nombre extensions.gin_trgm_ops);
create index idx_clientes_rif on public.clientes (rif_cedula);

create table public.movimientos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('entrada', 'salida', 'traslado', 'ajuste')),
  correlativo_profit text not null default '',
  cliente_id uuid references public.clientes(id) on delete set null,
  almacen_origen_id uuid references public.almacenes(id) on delete restrict,
  almacen_destino_id uuid references public.almacenes(id) on delete restrict,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  nota text not null default '',
  fecha timestamptz not null default now()
);

create index idx_movimientos_fecha on public.movimientos (fecha desc);
create index idx_movimientos_cliente on public.movimientos (cliente_id);
create index idx_movimientos_usuario on public.movimientos (usuario_id);
create index idx_movimientos_origen on public.movimientos (almacen_origen_id);
create index idx_movimientos_destino on public.movimientos (almacen_destino_id);
create index idx_movimientos_correlativo on public.movimientos (correlativo_profit);

create table public.movimientos_detalle (
  id uuid primary key default gen_random_uuid(),
  movimiento_id uuid not null references public.movimientos(id) on delete cascade,
  articulo_id uuid not null references public.articulos(id) on delete restrict,
  cantidad integer not null check (cantidad <> 0),
  stock_anterior integer not null,
  stock_nuevo integer not null
);

create index idx_mov_detalle_movimiento on public.movimientos_detalle (movimiento_id);
create index idx_mov_detalle_articulo on public.movimientos_detalle (articulo_id);

create table public.solicitudes (
  id uuid primary key default gen_random_uuid(),
  correlativo text not null unique,
  tipo text not null check (tipo in ('traslado', 'ajuste')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobada', 'rechazada', 'aplicada')),
  almacen_origen_id uuid references public.almacenes(id) on delete restrict,
  almacen_destino_id uuid references public.almacenes(id) on delete restrict,
  solicitado_por uuid not null references public.perfiles(id) on delete restrict,
  aprobado_por uuid references public.perfiles(id) on delete set null,
  motivo text not null,
  fecha timestamptz not null default now(),
  resuelto_en timestamptz
);

create index idx_solicitudes_estado on public.solicitudes (estado);
create index idx_solicitudes_solicitado_por on public.solicitudes (solicitado_por);
create index idx_solicitudes_aprobado_por on public.solicitudes (aprobado_por);
create index idx_solicitudes_origen on public.solicitudes (almacen_origen_id);
create index idx_solicitudes_destino on public.solicitudes (almacen_destino_id);

create table public.solicitudes_detalle (
  id uuid primary key default gen_random_uuid(),
  solicitud_id uuid not null references public.solicitudes(id) on delete cascade,
  articulo_id uuid not null references public.articulos(id) on delete restrict,
  cantidad integer not null check (cantidad <> 0)
);

create index idx_sol_detalle_solicitud on public.solicitudes_detalle (solicitud_id);
create index idx_sol_detalle_articulo on public.solicitudes_detalle (articulo_id);

create table public.conciliaciones_profit (
  id uuid primary key default gen_random_uuid(),
  almacen_id uuid references public.almacenes(id) on delete set null,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  fecha_reporte text not null default '',
  archivo_nombre text not null,
  resumen jsonb not null default '{}'::jsonb,
  negativos_fiscales jsonb not null default '[]'::jsonb,
  creado_en timestamptz not null default now()
);

create index idx_conciliaciones_almacen on public.conciliaciones_profit (almacen_id);
create index idx_conciliaciones_usuario on public.conciliaciones_profit (usuario_id);
create index idx_conciliaciones_fecha on public.conciliaciones_profit (creado_en desc);

alter table public.perfiles enable row level security;
alter table public.almacenes enable row level security;
alter table public.articulos enable row level security;
alter table public.stock_almacen enable row level security;
alter table public.clientes enable row level security;
alter table public.movimientos enable row level security;
alter table public.movimientos_detalle enable row level security;
alter table public.solicitudes enable row level security;
alter table public.solicitudes_detalle enable row level security;
alter table public.conciliaciones_profit enable row level security;

create policy perfiles_select on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select private.es_admin()));
create policy perfiles_update_admin on public.perfiles for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

create policy almacenes_select on public.almacenes for select to authenticated
  using ((select private.es_usuario_activo()));
create policy almacenes_insert_admin on public.almacenes for insert to authenticated
  with check ((select private.es_admin()));
create policy almacenes_update_admin on public.almacenes for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));
create policy almacenes_delete_admin on public.almacenes for delete to authenticated
  using ((select private.es_admin()));

create policy articulos_select on public.articulos for select to authenticated
  using ((select private.es_usuario_activo()));
create policy articulos_insert on public.articulos for insert to authenticated
  with check ((select private.puede_operar()));
create policy articulos_update on public.articulos for update to authenticated
  using ((select private.puede_operar())) with check ((select private.puede_operar()));
create policy articulos_delete on public.articulos for delete to authenticated
  using ((select private.es_admin()));

create policy stock_almacen_select on public.stock_almacen for select to authenticated
  using ((select private.es_usuario_activo()));
create policy stock_almacen_insert on public.stock_almacen for insert to authenticated
  with check ((select private.puede_operar()));
create policy stock_almacen_update on public.stock_almacen for update to authenticated
  using ((select private.puede_operar())) with check ((select private.puede_operar()));
create policy stock_almacen_delete on public.stock_almacen for delete to authenticated
  using ((select private.es_admin()));

create policy clientes_select on public.clientes for select to authenticated
  using ((select private.es_usuario_activo()));
create policy clientes_insert on public.clientes for insert to authenticated
  with check ((select private.puede_operar()));
create policy clientes_update on public.clientes for update to authenticated
  using ((select private.puede_operar())) with check ((select private.puede_operar()));
create policy clientes_delete on public.clientes for delete to authenticated
  using ((select private.es_admin()));

create policy movimientos_select on public.movimientos for select to authenticated
  using ((select private.es_usuario_activo()));
create policy movimientos_insert on public.movimientos for insert to authenticated
  with check ((select private.puede_operar()) and usuario_id = (select auth.uid()));

create policy mov_detalle_select on public.movimientos_detalle for select to authenticated
  using ((select private.es_usuario_activo()));
create policy mov_detalle_insert on public.movimientos_detalle for insert to authenticated
  with check ((select private.puede_operar()));

create policy solicitudes_select on public.solicitudes for select to authenticated
  using ((select private.es_usuario_activo()));
create policy solicitudes_insert on public.solicitudes for insert to authenticated
  with check ((select private.puede_operar()) and solicitado_por = (select auth.uid()));
create policy solicitudes_update_admin on public.solicitudes for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

create policy sol_detalle_select on public.solicitudes_detalle for select to authenticated
  using ((select private.es_usuario_activo()));
create policy sol_detalle_insert on public.solicitudes_detalle for insert to authenticated
  with check ((select private.puede_operar()));

create policy conciliaciones_select on public.conciliaciones_profit for select to authenticated
  using ((select private.es_usuario_activo()));
create policy conciliaciones_insert on public.conciliaciones_profit for insert to authenticated
  with check ((select private.puede_operar()) and usuario_id = (select auth.uid()));
