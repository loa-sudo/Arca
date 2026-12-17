-- Fase 1: Bucket de fotos de artículos + RPC buscar_articulos + RPC importar_catalogo_lote

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'articulos-imagenes',
  'articulos-imagenes',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists articulos_img_select on storage.objects;
create policy articulos_img_select on storage.objects
  for select to public
  using (bucket_id = 'articulos-imagenes');

drop policy if exists articulos_img_insert on storage.objects;
create policy articulos_img_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'articulos-imagenes' and (select private.puede_operar()));

drop policy if exists articulos_img_update on storage.objects;
create policy articulos_img_update on storage.objects
  for update to authenticated
  using (bucket_id = 'articulos-imagenes' and (select private.puede_operar()))
  with check (bucket_id = 'articulos-imagenes' and (select private.puede_operar()));

drop policy if exists articulos_img_delete on storage.objects;
create policy articulos_img_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'articulos-imagenes' and (select private.es_admin()));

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
    where a.activo = true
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
    c.stock_total,
    c.stock_visible,
    c.ubicacion_visible,
    c.stock_minimo_visible,
    c.estado_stock,
    c.almacenes,
    c.relevancia
  from calculado c
  where
    p_estado = 'todos'
    or (p_estado = 'con_stock' and c.stock_visible > 0)
    or (p_estado = 'bajo' and c.estado_stock = 'bajo')
    or (p_estado = 'agotado' and c.estado_stock = 'agotado')
    or (p_estado = 'negativo' and c.estado_stock = 'negativo')
  order by c.relevancia desc, c.codigo_base asc
  limit greatest(1, least(coalesce(p_limite, 60), 250));
$$;

create or replace function public.importar_catalogo_lote(
  p_almacen_id uuid,
  p_items jsonb,
  p_actualizar_stock boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_codigo text;
  v_descripcion text;
  v_cantidad integer;
  v_ubicacion text;
  v_precio numeric(12, 2);
  v_alternos text;
  v_minimo integer;
  v_articulo_id uuid;
  v_creados integer := 0;
  v_actualizados integer := 0;
  v_existe boolean;
begin
  if not (select private.puede_operar()) then
    raise exception 'No tienes permisos para importar artículos.';
  end if;

  if not exists (select 1 from public.almacenes where id = p_almacen_id) then
    raise exception 'El almacén seleccionado no existe.';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_codigo := upper(trim(coalesce(v_item ->> 'codigo_base', '')));
    if v_codigo = '' then
      continue;
    end if;

    v_descripcion := trim(coalesce(v_item ->> 'descripcion', ''));
    if v_descripcion = '' then
      v_descripcion := v_codigo;
    end if;

    v_cantidad := coalesce((v_item ->> 'cantidad')::integer, 0);
    v_ubicacion := trim(coalesce(v_item ->> 'ubicacion', ''));
    v_precio := greatest(0, coalesce((v_item ->> 'precio_ref')::numeric, 0));
    v_alternos := trim(coalesce(v_item ->> 'nombres_alternos', ''));
    v_minimo := greatest(0, coalesce((v_item ->> 'stock_minimo')::integer, 0));

    select id into v_articulo_id
    from public.articulos
    where codigo_base = v_codigo;

    v_existe := v_articulo_id is not null;

    if v_existe then
      update public.articulos
      set
        descripcion = case when v_descripcion <> '' and v_descripcion <> v_codigo then v_descripcion else descripcion end,
        precio_ref = case when v_precio > 0 then v_precio else precio_ref end,
        nombres_alternos = case when v_alternos <> '' then v_alternos else nombres_alternos end,
        activo = true
      where id = v_articulo_id;
      v_actualizados := v_actualizados + 1;
    else
      insert into public.articulos (
        codigo_base, descripcion, nombres_alternos, precio_ref
      )
      values (
        v_codigo, v_descripcion, v_alternos, v_precio
      )
      returning id into v_articulo_id;
      v_creados := v_creados + 1;
    end if;

    insert into public.stock_almacen (
      articulo_id, almacen_id, cantidad, ubicacion, stock_minimo
    )
    values (
      v_articulo_id, p_almacen_id, v_cantidad, v_ubicacion, v_minimo
    )
    on conflict (articulo_id, almacen_id) do update set
      cantidad = case when p_actualizar_stock then excluded.cantidad else public.stock_almacen.cantidad end,
      ubicacion = case when excluded.ubicacion <> '' then excluded.ubicacion else public.stock_almacen.ubicacion end,
      stock_minimo = case when excluded.stock_minimo > 0 then excluded.stock_minimo else public.stock_almacen.stock_minimo end,
      actualizado_en = now();
  end loop;

  return jsonb_build_object(
    'creados', v_creados,
    'actualizados', v_actualizados
  );
end;
$$;
