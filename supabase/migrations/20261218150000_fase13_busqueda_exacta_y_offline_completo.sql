-- ============================================================================
-- Fase 13 (Arca): Ranking de Búsqueda Inteligente (Precisión + Prioridad de Salidas)
--                 y elevación de tope para Precarga Offline del Catálogo Completo
-- ============================================================================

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
    where m.estado = 'activo'
      and m.tipo = 'salida'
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
      lower(extensions.unaccent(coalesce(string_agg(distinct sa.ubicacion, ' '), ''))) as ubicaciones_norm,
      (
        lower(extensions.unaccent(coalesce(a.codigo_base, '')))
        || ' ' || coalesce(a.texto_busqueda, '')
        || ' ' || lower(extensions.unaccent(coalesce(string_agg(distinct sa.ubicacion, ' '), '')))
      ) as doc_busqueda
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
      coalesce(tk.total_tokens, 0) as total_tokens,
      coalesce(tk.tokens_coincidentes, 0) as tokens_coincidentes,
      coalesce(tk.tokens_exactos, 0) as tokens_exactos,
      coalesce(tk.tokens_num_exactos, 0) as tokens_num_exactos,
      coalesce(tk.tokens_borde_o_codigo, 0) as tokens_borde_o_codigo,
      case
        when b.stock_visible < 0 then 'negativo'
        when b.stock_visible = 0 then 'agotado'
        when b.stock_minimo_visible > 0 and b.stock_visible <= b.stock_minimo_visible then 'bajo'
        else 'ok'
      end as estado_stock,
      case
        when c.norm_q = '' then 1.0::real
        when lower(b.codigo_base) = c.norm_q then 15.0::real
        when lower(b.codigo_base) like c.norm_q || '%' then 10.0::real
        when lower(b.codigo_base) like '%' || c.norm_q then 9.0::real
        else (
          coalesce(tk.tokens_coincidentes, 0)::real * 3.0
          + coalesce(tk.tokens_num_exactos, 0)::real * 2.5
          + coalesce(tk.tokens_borde_o_codigo, 0)::real * 1.0
          + extensions.similarity(b.texto_busqueda, c.norm_q) * 2.0
        )::real
      end as relevancia
    from base b
    cross join consulta c
    cross join tokens t
    left join lateral (
      select
        count(*)::integer as total_tokens,
        count(*) filter (
          where strpos(b.doc_busqueda, pal) > 0
             or (
               pal !~ '[0-9]'
               and length(pal) >= 4
               and extensions.word_similarity(pal, b.doc_busqueda) >= 0.55
             )
        )::integer as tokens_coincidentes,
        count(*) filter (
          where strpos(b.doc_busqueda, pal) > 0
        )::integer as tokens_exactos,
        count(*) filter (
          where pal ~ '[0-9]' and strpos(b.doc_busqueda, pal) > 0
        )::integer as tokens_num_exactos,
        count(*) filter (
          where lower(b.codigo_base) = pal
             or lower(b.codigo_base) like pal || '%'
             or lower(b.codigo_base) like '%' || pal
             or strpos(b.doc_busqueda || ' ', pal || ' ') > 0
             or strpos(b.doc_busqueda, pal || ')') > 0
             or strpos(b.doc_busqueda, pal || '-') > 0
             or strpos(b.doc_busqueda, pal || '/') > 0
             or strpos(b.doc_busqueda, pal || ',') > 0
        )::integer as tokens_borde_o_codigo
      from unnest(t.palabras) as pal
    ) tk on c.norm_q <> ''
    where
      (
        c.norm_q = ''
        or strpos(lower(b.codigo_base), c.norm_q) > 0
        or strpos(b.ubicaciones_norm, c.norm_q) > 0
        or (
          coalesce(tk.total_tokens, 0) > 0
          and coalesce(tk.tokens_coincidentes, 0) = coalesce(tk.total_tokens, 0)
        )
        or (
          coalesce(tk.total_tokens, 0) >= 2
          and coalesce(tk.tokens_coincidentes, 0) >= coalesce(tk.total_tokens, 0) - 1
          and (
            coalesce(tk.tokens_num_exactos, 0) > 0
            or extensions.similarity(b.texto_busqueda, c.norm_q) >= 0.18
          )
        )
        or extensions.similarity(b.texto_busqueda, c.norm_q) >= 0.18
      )
      and (
        c.norm_cat = ''
        or lower(b.codigo_base) like c.norm_cat || '%'
        or b.texto_busqueda like '%' || c.norm_cat || '%'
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
      or (p_rotacion = 'alta' and c.frecuencia_salidas >= 3)
      or (p_rotacion in ('sin_salidas', 'estancado') and c.frecuencia_salidas = 0)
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
    c.tokens_coincidentes desc,
    c.tokens_num_exactos desc,
    c.tokens_exactos desc,
    c.tokens_borde_o_codigo desc,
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
  limit greatest(1, least(coalesce(p_limite, 60), 5000));
$$;
