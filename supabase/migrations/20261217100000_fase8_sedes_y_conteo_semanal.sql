-- =============================================================================
-- FASE 8: Arquitectura Multi-Sede (S01 Sede Principal + S02 Sucursal 2)
-- y RPC obtener_conteo_semanal para Conteo Físico Semanal
-- =============================================================================

-- 1. Sede en almacenes + almacenes base de Sucursal 2 (S02)
alter table public.almacenes
  add column if not exists sede text not null default 'S01';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'almacenes_sede_check' and conrelid = 'public.almacenes'::regclass
  ) then
    alter table public.almacenes
      add constraint almacenes_sede_check check (sede in ('S01', 'S02'));
  end if;
end $$;

update public.almacenes
set sede = case when codigo ilike 'S02%' or codigo ilike 'B%' then 'S02' else 'S01' end;

insert into public.almacenes (codigo, nombre, sede, activo)
values
  ('S021', 'Almacén Principal (Sucursal 2)', 'S02', true),
  ('S023', 'Exhibidor (Sucursal 2)', 'S02', true),
  ('S024', 'Artículos dañados (Sucursal 2)', 'S02', true),
  ('S026', 'Almacén secundario (Sucursal 2)', 'S02', true)
on conflict (codigo) do update
  set sede = excluded.sede;

create index if not exists idx_almacenes_sede on public.almacenes (sede);

-- 2. Sede asignada por usuario en perfiles
alter table public.perfiles
  add column if not exists sede_asignada text not null default 'TODAS';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'perfiles_sede_asignada_check' and conrelid = 'public.perfiles'::regclass
  ) then
    alter table public.perfiles
      add constraint perfiles_sede_asignada_check check (sede_asignada in ('S01', 'S02', 'TODAS'));
  end if;
end $$;

-- 3. Sede en perfiles_remitente + perfil Sucursal 2
alter table public.perfiles_remitente
  add column if not exists sede text not null default 'S01';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'perfiles_remitente_sede_check' and conrelid = 'public.perfiles_remitente'::regclass
  ) then
    alter table public.perfiles_remitente
      add constraint perfiles_remitente_sede_check check (sede in ('S01', 'S02', 'TODAS'));
  end if;
end $$;

insert into public.perfiles_remitente (
  etiqueta, nombre, rif, telefono, direccion, qr_url, es_default, activo, sede
)
values (
  'Sucursal 2',
  'MI EMPRESA, C.A.',
  'J-00000000-0',
  '0400-000-0001',
  'Dirección de Sucursal 2',
  'https://miempresa.example.com/',
  false,
  true,
  'S02'
)
on conflict (etiqueta) do update
  set sede = excluded.sede;

-- 4. Función RLS para restringir operaciones de escritura según sede asignada
-- (Cualquier usuario activo conserva lectura en ambas sedes; la escritura exige sede permitida)
create or replace function private.puede_operar_almacen(p_almacen_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.perfiles p
    join public.almacenes a on a.id = p_almacen_id
    where p.id = (select auth.uid())
      and p.activo = true
      and (
        p.rol = 'admin'
        or (
          p.rol = 'almacenista'
          and (p.sede_asignada = 'TODAS' or p.sede_asignada = a.sede)
        )
      )
  );
$$;

grant execute on function private.puede_operar_almacen(uuid) to authenticated;

drop policy if exists "stock_almacen_insert" on public.stock_almacen;
create policy "stock_almacen_insert"
  on public.stock_almacen for insert
  to authenticated
  with check ((select private.puede_operar_almacen(almacen_id)));

drop policy if exists "stock_almacen_update" on public.stock_almacen;
create policy "stock_almacen_update"
  on public.stock_almacen for update
  to authenticated
  using ((select private.puede_operar_almacen(almacen_id)))
  with check ((select private.puede_operar_almacen(almacen_id)));

drop policy if exists "movimientos_insert" on public.movimientos;
create policy "movimientos_insert"
  on public.movimientos for insert
  to authenticated
  with check (
    (select private.puede_operar_almacen(almacen_origen_id))
    and usuario_id = (select auth.uid())
  );

-- 5. RPC para Reporte de Conteo Físico Semanal automático
-- Incluye automáticamente artículos con movimientos en el rango o solicitudes pendientes (+ negativos opcional)
create or replace function public.obtener_conteo_semanal(
  p_desde date default (current_date - 7),
  p_hasta date default current_date,
  p_almacen_id uuid default null,
  p_sede text default null,
  p_incluir_negativos boolean default true
)
returns table (
  articulo_id uuid,
  codigo_base text,
  descripcion text,
  unidad text,
  ubicacion text,
  control_interno integer,
  movimientos_semana integer,
  unidades_salidas integer,
  unidades_entradas integer,
  tiene_pendiente boolean,
  pendientes_detalle text,
  es_negativo boolean,
  motivo_inclusion text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with alc as (
    select id
    from public.almacenes
    where activo = true
      and (p_almacen_id is null or id = p_almacen_id)
      and (p_sede is null or p_sede = '' or p_sede = 'TODAS' or sede = p_sede)
  ),
  stock_agg as (
    select
      sa.articulo_id,
      coalesce(sum(sa.cantidad), 0)::integer as stock_actual,
      coalesce(min(nullif(trim(sa.ubicacion), '')), '')::text as ubicacion
    from public.stock_almacen sa
    join alc on alc.id = sa.almacen_id
    group by sa.articulo_id
  ),
  mov_agg as (
    select
      md.articulo_id,
      count(distinct m.id)::integer as movimientos_semana,
      coalesce(sum(case when md.cantidad < 0 then abs(md.cantidad) else 0 end), 0)::integer as unidades_salidas,
      coalesce(sum(case when md.cantidad > 0 then md.cantidad else 0 end), 0)::integer as unidades_entradas
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where m.fecha >= (coalesce(p_desde, current_date - 7))::timestamptz
      and m.fecha < ((coalesce(p_hasta, current_date) + 1))::timestamptz
      and (
        m.almacen_origen_id in (select id from alc)
        or m.almacen_destino_id in (select id from alc)
      )
    group by md.articulo_id
  ),
  pend_agg as (
    select
      sd.articulo_id,
      true as tiene_pendiente,
      coalesce(string_agg(distinct (s.correlativo || ' (' || s.tipo || ')'), ', '), '')::text as pendientes_detalle
    from public.solicitudes s
    join public.solicitudes_detalle sd on sd.solicitud_id = s.id
    where s.estado = 'pendiente'
      and (
        s.almacen_origen_id in (select id from alc)
        or s.almacen_destino_id in (select id from alc)
      )
    group by sd.articulo_id
  )
  select
    a.id as articulo_id,
    a.codigo_base,
    a.descripcion,
    coalesce(a.unidad, 'UNI') as unidad,
    coalesce(st.ubicacion, '') as ubicacion,
    coalesce(st.stock_actual, 0)::integer as control_interno,
    coalesce(mv.movimientos_semana, 0)::integer as movimientos_semana,
    coalesce(mv.unidades_salidas, 0)::integer as unidades_salidas,
    coalesce(mv.unidades_entradas, 0)::integer as unidades_entradas,
    coalesce(pn.tiene_pendiente, false) as tiene_pendiente,
    coalesce(pn.pendientes_detalle, '') as pendientes_detalle,
    (coalesce(st.stock_actual, 0) < 0) as es_negativo,
    array_to_string(
      array_remove(array[
        case when coalesce(mv.movimientos_semana, 0) > 0
          then mv.movimientos_semana::text || ' mov. en periodo' else null end,
        case when coalesce(pn.tiene_pendiente, false)
          then 'Pendiente: ' || coalesce(pn.pendientes_detalle, '') else null end,
        case when coalesce(st.stock_actual, 0) < 0
          then 'Stock negativo' else null end
      ], null),
      ' · '
    ) as motivo_inclusion
  from public.articulos a
  left join stock_agg st on st.articulo_id = a.id
  left join mov_agg mv on mv.articulo_id = a.id
  left join pend_agg pn on pn.articulo_id = a.id
  where a.activo = true
    and (
      coalesce(mv.movimientos_semana, 0) > 0
      or coalesce(pn.tiene_pendiente, false) = true
      or (p_incluir_negativos and coalesce(st.stock_actual, 0) < 0)
    )
  order by a.codigo_base asc;
$$;

grant execute on function public.obtener_conteo_semanal(date, date, uuid, text, boolean) to authenticated;
