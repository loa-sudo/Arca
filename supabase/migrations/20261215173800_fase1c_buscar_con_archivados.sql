-- Fase 1C: Soporte del filtro 'archivados' y columna 'activo' en buscar_articulos

drop function if exists public.buscar_articulos(text, uuid, text, integer);

create or replace function public.buscar_articulos(
  p_termino text default '',
  p_almacen_id uuid default null,
  p_estado text default 'todos',
  p_limite integer default 60
)
returns table (
  id uuid,
  codigo_base text,
  descripcion text,
  nombres_alternos text,
  caracteristicas text,
  observaciones text,
  precio_ref numeric,
  imagen_url text,
  unidad text,
  activo boolean,
  stock_total bigint,
  stock_visible integer,
  ubicacion_visible text,
  stock_minimo_visible integer,
  estado_stock text,
  almacenes jsonb,
  relevancia real
)
language sql
security invoker
set search_path = ''
stable
as $$
  with consulta as (
    select
      trim(coalesce(p_termino, '')) as raw_q,
      lower(extensions.unaccent(trim(coalesce(p_termino, '')))) as norm_q
  ),
  tokens as (
    select array_remove(regexp_split_to_array(norm_q, '\s+'), '') as palabras
    from consulta
  ),
  base as (
    select
      a.id,
      a.codigo_base,
      a.descripcion,
      a.nombres_alternos,
      a.caracteristicas,
      a.observaciones,
      a.precio_ref,
      a.imagen_url,
      a.unidad,
      a.activo,
      a.texto_busqueda,
      coalesce(sum(sa.cantidad), 0)::bigint as stock_total,
      case
        when p_almacen_id is not null then coalesce(
          max(case when sa.almacen_id = p_almacen_id then sa.cantidad end),
          0
        )::integer
        else coalesce(sum(sa.cantidad), 0)::integer
      end as stock_visible,
      case
        when p_almacen_id is not null then coalesce(
          max(case when sa.almacen_id = p_almacen_id then nullif(sa.ubicacion, '') end),
          ''
        )
        else coalesce(
          string_agg(distinct nullif(sa.ubicacion, ''), ', '),
          ''
        )
      end as ubicacion_visible,
      case
        when p_almacen_id is not null then coalesce(
          max(case when sa.almacen_id = p_almacen_id then sa.stock_minimo end),
          0
        )::integer
        else coalesce(max(sa.stock_minimo), 0)::integer
      end as stock_minimo_visible,
      coalesce(
        jsonb_agg(
          jsonb_build_object(
            'almacen_id', al.id,
            'codigo', al.codigo,
            'nombre', al.nombre,
            'cantidad', sa.cantidad,
            'ubicacion', sa.ubicacion,
            'stock_minimo', sa.stock_minimo
          )
          order by al.codigo
        ) filter (where sa.id is not null),
        '[]'::jsonb
      ) as almacenes,
      lower(extensions.unaccent(coalesce(string_agg(distinct sa.ubicacion, ' '), ''))) as ubicaciones_norm
    from public.articulos a
    left join public.stock_almacen sa on sa.articulo_id = a.id
    left join public.almacenes al on al.id = sa.almacen_id
    where
      (p_estado = 'archivados' and a.activo = false)
      or (p_estado <> 'archivados' and a.activo = true)
    group by a.id
  ),
  calculado as (
    select
      b.*,
      case
        when b.stock_visible < 0 then 'negativo'
        when b.stock_visible = 0 then 'agotado'
        when b.stock_minimo_visible > 0 and b.stock_visible <= b.stock_minimo_visible then 'bajo'
        else 'ok'
      end as estado_stock,
      case
        when c.norm_q = '' then 1.0::real
        when lower(b.codigo_base) = c.norm_q then 10.0::real
        when lower(b.codigo_base) like c.norm_q || '%' then 6.0::real
        when b.ubicaciones_norm like '%' || c.norm_q || '%' then 4.5::real
        else (
          extensions.similarity(b.texto_busqueda, c.norm_q) * 3.0 +
          case
            when (
              select bool_and(
                (b.texto_busqueda || ' ' || b.ubicaciones_norm) like '%' || pal || '%'
              )
              from unnest(t.palabras) as pal
            ) then 2.5
            else 0.0
          end
        )::real
      end as relevancia
    from base b
    cross join consulta c
    cross join tokens t
    where
      c.norm_q = ''
      or lower(b.codigo_base) like '%' || c.norm_q || '%'
      or b.ubicaciones_norm like '%' || c.norm_q || '%'
      or (
        select bool_and(
          (b.texto_busqueda || ' ' || b.ubicaciones_norm) like '%' || pal || '%'
        )
        from unnest(t.palabras) as pal
      )
      or extensions.similarity(b.texto_busqueda, c.norm_q) >= 0.18
  )
  select
    c.id,
    c.codigo_base,
    c.descripcion,
    c.nombres_alternos,
    c.caracteristicas,
    c.observaciones,
    c.precio_ref,
    c.imagen_url,
    c.unidad,
    c.activo,
    c.stock_total,
    c.stock_visible,
    c.ubicacion_visible,
    c.stock_minimo_visible,
    c.estado_stock,
    c.almacenes,
    c.relevancia
  from calculado c
  where
    p_estado in ('todos', 'archivados')
    or (p_estado = 'con_stock' and c.stock_visible > 0)
    or (p_estado = 'bajo' and c.estado_stock = 'bajo')
    or (p_estado = 'agotado' and c.estado_stock = 'agotado')
    or (p_estado = 'negativo' and c.estado_stock = 'negativo')
  order by c.relevancia desc, c.codigo_base asc
  limit greatest(1, least(coalesce(p_limite, 60), 250));
$$;
