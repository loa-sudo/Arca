-- =============================================================================
-- FASE 5: Módulo Integrado de Etiquetas de Envío (White-Label)
-- Tablas: perfiles_remitente, etiquetas_envio, secuencia etiquetas_correlativo_seq
-- RPC: crear_etiqueta_envio (atómica, SECURITY INVOKER, sin colisiones)
-- =============================================================================

-- 1. Secuencia para correlativo global de etiquetas (EvR-00001, CoD-00002, etc.)
create sequence if not exists public.etiquetas_correlativo_seq
  as integer
  start with 1
  increment by 1
  minvalue 1;

grant usage, select on sequence public.etiquetas_correlativo_seq to authenticated;

-- 2. Perfiles de remitente configurables (ej. Sede Principal / Sucursales)
create table if not exists public.perfiles_remitente (
  id uuid primary key default gen_random_uuid(),
  etiqueta text not null unique,
  nombre text not null,
  rif text not null default '',
  telefono text not null default '',
  direccion text not null default '',
  qr_url text not null default 'https://miempresa.example.com/',
  es_default boolean not null default false,
  activo boolean not null default true,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

alter table public.perfiles_remitente enable row level security;

drop policy if exists "perfiles_remitente_select" on public.perfiles_remitente;
create policy "perfiles_remitente_select"
  on public.perfiles_remitente for select
  to authenticated
  using ((select private.es_usuario_activo()));

drop policy if exists "perfiles_remitente_insert" on public.perfiles_remitente;
create policy "perfiles_remitente_insert"
  on public.perfiles_remitente for insert
  to authenticated
  with check ((select private.puede_operar()));

drop policy if exists "perfiles_remitente_update" on public.perfiles_remitente;
create policy "perfiles_remitente_update"
  on public.perfiles_remitente for update
  to authenticated
  using ((select private.puede_operar()))
  with check ((select private.puede_operar()));

drop policy if exists "perfiles_remitente_delete" on public.perfiles_remitente;
create policy "perfiles_remitente_delete"
  on public.perfiles_remitente for delete
  to authenticated
  using ((select private.es_admin()));

-- Perfil por defecto de la empresa
insert into public.perfiles_remitente (
  etiqueta, nombre, rif, telefono, direccion, qr_url, es_default, activo
)
values (
  'Principal',
  'MI EMPRESA, C.A.',
  'J-00000000-0',
  '0400-000-0000',
  'Dirección Principal de tu Empresa',
  'https://miempresa.example.com/',
  true,
  true
)
on conflict (etiqueta) do nothing;

-- 3. Tabla principal de etiquetas de envío
create table if not exists public.etiquetas_envio (
  id uuid primary key default gen_random_uuid(),
  tracking text not null unique,
  correlativo integer not null,
  tipo_envio text not null default 'Envío regular'
    check (tipo_envio in ('Envío regular', 'Cobro a destino', 'Envío gratis', 'Casillero')),
  tipo_codigo text not null default 'EvR'
    check (tipo_codigo in ('EvR', 'CoD', 'EnG', 'CaS')),
  agencia text not null default '',
  pedido text not null default '',
  movimiento_id uuid references public.movimientos(id) on delete set null,
  cliente_id uuid references public.clientes(id) on delete set null,
  fecha date not null default current_date,
  peso text not null default '',
  bultos integer not null default 1 check (bultos >= 1 and bultos <= 99),
  rem_nombre text not null default 'MI EMPRESA, C.A.',
  rem_rif text not null default '',
  rem_telefono text not null default '',
  rem_direccion text not null default '',
  dest_nombre text not null,
  dest_cedula text not null default '',
  dest_telefono text not null default '',
  dest_ciudad text not null default '',
  dest_direccion text not null default '',
  nota text not null default '',
  formato text not null default '16:9'
    check (formato in ('16:9', '4:3', '1:1', '4x6')),
  fragil boolean not null default true,
  lado_arriba boolean not null default true,
  mostrar_qr boolean not null default true,
  qr_url text not null default 'https://miempresa.example.com/',
  mostrar_barcode boolean not null default true,
  estado text not null default 'En preparación'
    check (estado in ('En preparación', 'Enviado', 'Entregado', 'Devuelto', 'Cancelado')),
  eliminado boolean not null default false,
  usuario_id uuid references public.perfiles(id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_etiquetas_envio_eliminado_creado
  on public.etiquetas_envio (eliminado, creado_en desc);
create index if not exists idx_etiquetas_envio_estado
  on public.etiquetas_envio (estado) where not eliminado;
create index if not exists idx_etiquetas_envio_movimiento_id
  on public.etiquetas_envio (movimiento_id);
create index if not exists idx_etiquetas_envio_cliente_id
  on public.etiquetas_envio (cliente_id);
create index if not exists idx_etiquetas_envio_usuario_id
  on public.etiquetas_envio (usuario_id);

alter table public.etiquetas_envio enable row level security;

drop policy if exists "etiquetas_envio_select" on public.etiquetas_envio;
create policy "etiquetas_envio_select"
  on public.etiquetas_envio for select
  to authenticated
  using ((select private.es_usuario_activo()));

drop policy if exists "etiquetas_envio_insert" on public.etiquetas_envio;
create policy "etiquetas_envio_insert"
  on public.etiquetas_envio for insert
  to authenticated
  with check ((select private.puede_operar()));

drop policy if exists "etiquetas_envio_update" on public.etiquetas_envio;
create policy "etiquetas_envio_update"
  on public.etiquetas_envio for update
  to authenticated
  using ((select private.puede_operar()))
  with check ((select private.puede_operar()));

drop policy if exists "etiquetas_envio_delete" on public.etiquetas_envio;
create policy "etiquetas_envio_delete"
  on public.etiquetas_envio for delete
  to authenticated
  using ((select private.es_admin()));

-- 4. RPC atómica para generar el siguiente correlativo y crear la etiqueta sin colisiones
create or replace function public.crear_etiqueta_envio(
  p_tipo_envio text default 'Envío regular',
  p_agencia text default '',
  p_pedido text default '',
  p_movimiento_id uuid default null,
  p_cliente_id uuid default null,
  p_fecha date default current_date,
  p_peso text default '',
  p_bultos integer default 1,
  p_rem_nombre text default 'MI EMPRESA, C.A.',
  p_rem_rif text default '',
  p_rem_telefono text default '',
  p_rem_direccion text default '',
  p_dest_nombre text default '',
  p_dest_cedula text default '',
  p_dest_telefono text default '',
  p_dest_ciudad text default '',
  p_dest_direccion text default '',
  p_nota text default '',
  p_formato text default '16:9',
  p_fragil boolean default true,
  p_lado_arriba boolean default true,
  p_mostrar_qr boolean default true,
  p_qr_url text default 'https://miempresa.example.com/',
  p_mostrar_barcode boolean default true
)
returns public.etiquetas_envio
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_correlativo integer;
  v_tipo_codigo text;
  v_tracking text;
  v_row public.etiquetas_envio;
begin
  if not (select private.puede_operar()) then
    raise exception 'No tienes permisos para crear etiquetas de envío.';
  end if;

  if coalesce(trim(p_dest_nombre), '') = '' then
    raise exception 'El nombre del destinatario es obligatorio.';
  end if;

  v_tipo_codigo := case p_tipo_envio
    when 'Cobro a destino' then 'CoD'
    when 'Envío gratis' then 'EnG'
    when 'Casillero' then 'CaS'
    else 'EvR'
  end;

  v_correlativo := nextval('public.etiquetas_correlativo_seq');
  v_tracking := v_tipo_codigo || '-' || lpad(v_correlativo::text, 5, '0');

  insert into public.etiquetas_envio (
    tracking,
    correlativo,
    tipo_envio,
    tipo_codigo,
    agencia,
    pedido,
    movimiento_id,
    cliente_id,
    fecha,
    peso,
    bultos,
    rem_nombre,
    rem_rif,
    rem_telefono,
    rem_direccion,
    dest_nombre,
    dest_cedula,
    dest_telefono,
    dest_ciudad,
    dest_direccion,
    nota,
    formato,
    fragil,
    lado_arriba,
    mostrar_qr,
    qr_url,
    mostrar_barcode,
    estado,
    eliminado,
    usuario_id
  )
  values (
    v_tracking,
    v_correlativo,
    case
      when p_tipo_envio in ('Envío regular', 'Cobro a destino', 'Envío gratis', 'Casillero')
        then p_tipo_envio
      else 'Envío regular'
    end,
    v_tipo_codigo,
    coalesce(trim(p_agencia), ''),
    coalesce(trim(p_pedido), ''),
    p_movimiento_id,
    p_cliente_id,
    coalesce(p_fecha, current_date),
    coalesce(trim(p_peso), ''),
    greatest(1, least(99, coalesce(p_bultos, 1))),
    coalesce(nullif(trim(p_rem_nombre), ''), 'MI EMPRESA, C.A.'),
    coalesce(trim(p_rem_rif), ''),
    coalesce(trim(p_rem_telefono), ''),
    coalesce(trim(p_rem_direccion), ''),
    trim(p_dest_nombre),
    coalesce(trim(p_dest_cedula), ''),
    coalesce(trim(p_dest_telefono), ''),
    coalesce(trim(p_dest_ciudad), ''),
    coalesce(trim(p_dest_direccion), ''),
    coalesce(trim(p_nota), ''),
    case
      when p_formato in ('16:9', '4:3', '1:1', '4x6') then p_formato
      else '16:9'
    end,
    coalesce(p_fragil, true),
    coalesce(p_lado_arriba, true),
    coalesce(p_mostrar_qr, true),
    coalesce(trim(p_qr_url), ''),
    coalesce(p_mostrar_barcode, true),
    'En preparación',
    false,
    (select auth.uid())
  )
  returning * into v_row;

  return v_row;
end;
$$;

grant execute on function public.crear_etiqueta_envio(
  text, text, text, uuid, uuid, date, text, integer,
  text, text, text, text, text, text, text, text, text,
  text, text, boolean, boolean, boolean, text, boolean
) to authenticated;
