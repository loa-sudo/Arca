-- Fase 4C: Ordenar buscar_articulos por frecuencia de salidas por defecto
-- + filtros de marca/línea, rotación, foto y precio para el panel "Vistas y Filtros".

drop function if exists public.buscar_articulos(text, uuid, text, integer);

create or replace function public.buscar_articulos(
  p_termino text default '',
  p_almacen_id uuid default null,
  p_estado text default 'todos',
  p_limite integer default 60,
  p_orden text default 'frecuencia',
  p_categoria text default '',
  p_rotacion text default 'todos',
  p_foto text default 'todos',
  p_precio text default 'todos'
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
  frecuencia_salidas integer,
  unidades_salidas integer,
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
      lower(extensions.unaccent(trim(coalesce(p_termino, '')))) as norm_q,
      lower(extensions.unaccent(trim(coalesce(p_categoria, '')))) as norm_cat
  ),
  tokens as (
    select array_remove(regexp_split_to_array(norm_q, '\s+'), '') as palabras
    from consulta
  ),
  salidas_agg as (
    select
      md.articulo_id,
      count(distinct m.id)::integer as frecuencia_salidas,
      coalesce(sum(abs(md.cantidad)), 0)::integer as unidades_salidas
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where m.tipo = 'salida'
      and (p_almacen_id is null or m.almacen_origen_id = p_almacen_id)
    group by md.articulo_id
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
      coalesce(sagg.frecuencia_salidas, 0)::integer as frecuencia_salidas,
      coalesce(sagg.unidades_salidas, 0)::integer as unidades_salidas,
      lower(extensions.unaccent(coalesce(string_agg(distinct sa.ubicacion, ' '), ''))) as ubicaciones_norm
    from public.articulos a
    left join public.stock_almacen sa on sa.articulo_id = a.id
    left join public.almacenes al on al.id = sa.almacen_id
    left join salidas_agg sagg on sagg.articulo_id = a.id
    where
      (p_estado = 'archivados' and a.activo = false)
      or (p_estado <> 'archivados' and a.activo = true)
    group by a.id, sagg.frecuencia_salidas, sagg.unidades_salidas
  ),
  calculado as (
    select
      b.*,
      (c.norm_q <> '' and lower(b.codigo_base) = c.norm_q) as es_codigo_exacto,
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
      (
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
      and (
        c.norm_cat = ''
        or (c.norm_cat = 'perkins' and (b.texto_busqueda like '%perkins%' or lower(b.codigo_base) like 'pmt%'))
        or (c.norm_cat = 'belarus' and b.texto_busqueda like '%belarus%')
        or (c.norm_cat = 'ford' and (b.texto_busqueda like '%ford%' or lower(b.codigo_base) like 'ford%'))
        or (c.norm_cat = 'mot' and lower(b.codigo_base) like 'mot%')
        or (c.norm_cat = 'fil' and (lower(b.codigo_base) like 'fil%' or b.texto_busqueda like '%filtro%'))
        or (c.norm_cat = 'bom' and (lower(b.codigo_base) like 'bom%' or b.texto_busqueda like '%bomba%'))
        or (c.norm_cat = 'caj' and lower(b.codigo_base) like 'caj%')
        or (c.norm_cat = 'rod' and lower(b.codigo_base) like 'rod%')
        or (c.norm_cat = 'cro' and (lower(b.codigo_base) like 'cro%' or b.texto_busqueda like '%crochet%'))
        or (c.norm_cat = 'tom' and lower(b.codigo_base) like 'tom%')
        or (c.norm_cat = 'kit' and b.texto_busqueda like '%kit%')
        or (c.norm_cat = 'estopera' and b.texto_busqueda like '%estop%')
        or (
          c.norm_cat not in ('perkins','belarus','ford','mot','fil','bom','caj','rod','cro','tom','kit','estopera')
          and (lower(b.codigo_base) like c.norm_cat || '%' or b.texto_busqueda like '%' || c.norm_cat || '%')
        )
      )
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
    c.frecuencia_salidas,
    c.unidades_salidas,
    c.relevancia
  from calculado c
  where
    (
      p_estado in ('todos', 'archivados')
      or (p_estado = 'con_stock' and c.stock_visible > 0)
      or (p_estado = 'bajo' and c.estado_stock = 'bajo')
      or (p_estado = 'agotado' and c.estado_stock = 'agotado')
      or (p_estado = 'negativo' and c.estado_stock = 'negativo')
    )
    and (
      coalesce(p_rotacion, 'todos') = 'todos'
      or (p_rotacion = 'con_salidas' and c.frecuencia_salidas > 0)
      or (p_rotacion = 'sin_salidas' and c.frecuencia_salidas = 0)
    )
    and (
      coalesce(p_foto, 'todos') = 'todos'
      or (p_foto = 'con_foto' and c.imagen_url is not null and c.imagen_url <> '')
      or (p_foto = 'sin_foto' and (c.imagen_url is null or c.imagen_url = ''))
    )
    and (
      coalesce(p_precio, 'todos') = 'todos'
      or (p_precio = 'con_precio' and coalesce(c.precio_ref, 0) > 0)
      or (p_precio = 'sin_precio' and coalesce(c.precio_ref, 0) = 0)
    )
  order by
    case when c.es_codigo_exacto then 0 else 1 end asc,
    case when coalesce(p_orden, 'frecuencia') = 'frecuencia' then c.frecuencia_salidas else 0 end desc,
    case when coalesce(p_orden, 'frecuencia') = 'frecuencia' then c.unidades_salidas else 0 end desc,
    case when p_orden = 'volumen' then c.unidades_salidas else 0 end desc,
    case when p_orden = 'volumen' then c.frecuencia_salidas else 0 end desc,
    case when p_orden = 'stock_desc' then c.stock_visible else 0 end desc,
    case when p_orden = 'stock_asc' then c.stock_visible else 0 end asc,
    case when p_orden = 'precio_desc' then c.precio_ref else 0 end desc,
    case when p_orden = 'precio_asc' then c.precio_ref else 0 end asc,
    c.relevancia desc,
    c.codigo_base asc
  limit greatest(1, least(coalesce(p_limite, 60), 250));
$$;
