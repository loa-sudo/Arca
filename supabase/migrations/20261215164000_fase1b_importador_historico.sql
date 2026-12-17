-- Fase 1B: Claves externas para importación idempotente + RPC importar_libro_historico

alter table public.movimientos
  add column if not exists id_externo text;

alter table public.movimientos_detalle
  add column if not exists id_externo text;

create unique index if not exists idx_movimientos_id_externo_uk
  on public.movimientos (id_externo)
  where id_externo is not null;

create unique index if not exists idx_mov_detalle_id_externo_uk
  on public.movimientos_detalle (id_externo)
  where id_externo is not null;

create or replace function public.importar_libro_historico(
  p_almacenes jsonb default '[]'::jsonb,
  p_articulos jsonb default '[]'::jsonb,
  p_movimientos jsonb default '[]'::jsonb,
  p_actualizar_stock boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_alm jsonb;
  v_art jsonb;
  v_mov jsonb;
  v_det jsonb;
  v_cod_alm text;
  v_nom_alm text;
  v_codigo text;
  v_desc text;
  v_obs text;
  v_carac text;
  v_img text;
  v_ubic text;
  v_cant integer;
  v_art_id uuid;
  v_alm_id uuid;
  v_alm_orig_id uuid;
  v_alm_dest_id uuid;
  v_mov_id uuid;
  v_mov_ext text;
  v_det_ext text;
  v_tipo text;
  v_fecha timestamptz;
  v_existe boolean;
  v_almacenes_ok integer := 0;
  v_art_creados integer := 0;
  v_art_actualizados integer := 0;
  v_fotos integer := 0;
  v_mov_creados integer := 0;
  v_mov_omitidos integer := 0;
  v_det_creados integer := 0;
begin
  if not (select private.puede_operar()) then
    raise exception 'No tienes permisos para importar datos del libro.';
  end if;

  for v_alm in select * from jsonb_array_elements(coalesce(p_almacenes, '[]'::jsonb))
  loop
    v_cod_alm := upper(trim(coalesce(v_alm ->> 'codigo', '')));
    v_nom_alm := trim(coalesce(v_alm ->> 'nombre', ''));
    if v_cod_alm = '' then continue; end if;
    if v_nom_alm = '' then v_nom_alm := v_cod_alm; end if;

    if (select private.es_admin()) then
      insert into public.almacenes (codigo, nombre, activo)
      values (v_cod_alm, v_nom_alm, true)
      on conflict (codigo) do update set
        nombre = excluded.nombre,
        activo = true;
      v_almacenes_ok := v_almacenes_ok + 1;
    end if;
  end loop;

  for v_art in select * from jsonb_array_elements(coalesce(p_articulos, '[]'::jsonb))
  loop
    v_codigo := upper(trim(coalesce(v_art ->> 'codigo_base', '')));
    if v_codigo = '' then continue; end if;

    v_desc := trim(coalesce(v_art ->> 'descripcion', ''));
    if v_desc = '' then v_desc := v_codigo; end if;
    v_obs := trim(coalesce(v_art ->> 'observaciones', ''));
    v_carac := trim(coalesce(v_art ->> 'caracteristicas', ''));
    v_img := nullif(trim(coalesce(v_art ->> 'imagen_url', '')), '');
    v_ubic := trim(coalesce(v_art ->> 'ubicacion', ''));
    v_cod_alm := upper(trim(coalesce(v_art ->> 'almacen_codigo', 'S011')));
    v_cant := (v_art ->> 'cantidad')::integer;

    select id into v_art_id from public.articulos where codigo_base = v_codigo;
    v_existe := v_art_id is not null;

    if v_existe then
      update public.articulos
      set
        descripcion = case when v_desc <> '' and v_desc <> v_codigo then v_desc else descripcion end,
        observaciones = case when v_obs <> '' and observaciones = '' then v_obs else observaciones end,
        caracteristicas = case when v_carac <> '' and caracteristicas = '' then v_carac else caracteristicas end,
        imagen_url = case
          when v_img is not null and (imagen_url is null or imagen_url = '') then v_img
          else imagen_url
        end,
        activo = true
      where id = v_art_id;
      v_art_actualizados := v_art_actualizados + 1;
    else
      insert into public.articulos (
        codigo_base, descripcion, observaciones, caracteristicas, imagen_url
      )
      values (v_codigo, v_desc, v_obs, v_carac, v_img)
      returning id into v_art_id;
      v_art_creados := v_art_creados + 1;
    end if;

    if v_img is not null then
      v_fotos := v_fotos + 1;
    end if;

    select id into v_alm_id from public.almacenes where codigo = v_cod_alm;
    if v_alm_id is null then
      select id into v_alm_id from public.almacenes where codigo = 'S011' limit 1;
    end if;

    if v_alm_id is not null and (v_ubic <> '' or v_cant is not null) then
      insert into public.stock_almacen (articulo_id, almacen_id, cantidad, ubicacion)
      values (v_art_id, v_alm_id, coalesce(v_cant, 0), v_ubic)
      on conflict (articulo_id, almacen_id) do update set
        cantidad = case
          when p_actualizar_stock and v_cant is not null then v_cant
          else public.stock_almacen.cantidad
        end,
        ubicacion = case
          when v_ubic <> '' and (public.stock_almacen.ubicacion = '' or p_actualizar_stock) then v_ubic
          else public.stock_almacen.ubicacion
        end,
        actualizado_en = now();
    end if;
  end loop;

  for v_mov in select * from jsonb_array_elements(coalesce(p_movimientos, '[]'::jsonb))
  loop
    v_mov_ext := nullif(trim(coalesce(v_mov ->> 'id_externo', '')), '');
    if v_mov_ext is null then continue; end if;

    select id into v_mov_id from public.movimientos where id_externo = v_mov_ext;

    if v_mov_id is not null then
      v_mov_omitidos := v_mov_omitidos + 1;
    else
      v_tipo := lower(trim(coalesce(v_mov ->> 'tipo', 'ajuste')));
      if v_tipo not in ('entrada', 'salida', 'traslado', 'ajuste') then
        v_tipo := 'ajuste';
      end if;

      v_alm_orig_id := null;
      v_alm_dest_id := null;

      if nullif(trim(coalesce(v_mov ->> 'almacen_origen', '')), '') is not null then
        select id into v_alm_orig_id
        from public.almacenes
        where codigo = upper(trim(v_mov ->> 'almacen_origen'));
      end if;
      if v_alm_orig_id is null then
        select id into v_alm_orig_id from public.almacenes where codigo = 'S011' limit 1;
      end if;

      if nullif(trim(coalesce(v_mov ->> 'almacen_destino', '')), '') is not null then
        select id into v_alm_dest_id
        from public.almacenes
        where codigo = upper(trim(v_mov ->> 'almacen_destino'));
      end if;

      begin
        v_fecha := coalesce((v_mov ->> 'fecha')::timestamptz, now());
      exception when others then
        v_fecha := now();
      end;

      insert into public.movimientos (
        id_externo, tipo, correlativo_profit, almacen_origen_id,
        almacen_destino_id, usuario_id, nota, fecha
      )
      values (
        v_mov_ext, v_tipo, trim(coalesce(v_mov ->> 'correlativo_profit', '')),
        v_alm_orig_id, v_alm_dest_id, v_uid,
        trim(coalesce(v_mov ->> 'nota', '')), v_fecha
      )
      returning id into v_mov_id;

      v_mov_creados := v_mov_creados + 1;
    end if;

    for v_det in select * from jsonb_array_elements(coalesce(v_mov -> 'detalles', '[]'::jsonb))
    loop
      v_det_ext := nullif(trim(coalesce(v_det ->> 'id_externo', '')), '');
      v_codigo := upper(trim(coalesce(v_det ->> 'codigo_base', '')));
      v_cant := coalesce((v_det ->> 'cantidad')::integer, 0);

      if v_codigo = '' or v_cant = 0 then continue; end if;

      if v_det_ext is not null and exists (
        select 1 from public.movimientos_detalle where id_externo = v_det_ext
      ) then
        continue;
      end if;

      select id into v_art_id from public.articulos where codigo_base = v_codigo;
      if v_art_id is null then
        insert into public.articulos (codigo_base, descripcion)
        values (v_codigo, v_codigo)
        returning id into v_art_id;
        v_art_creados := v_art_creados + 1;
      end if;

      insert into public.movimientos_detalle (
        id_externo, movimiento_id, articulo_id, cantidad, stock_anterior, stock_nuevo
      )
      values (
        v_det_ext, v_mov_id, v_art_id, v_cant,
        coalesce((v_det ->> 'stock_anterior')::integer, 0),
        coalesce((v_det ->> 'stock_nuevo')::integer, v_cant)
      );
      v_det_creados := v_det_creados + 1;
    end loop;
  end loop;

  return jsonb_build_object(
    'almacenes', v_almacenes_ok,
    'articulos_creados', v_art_creados,
    'articulos_actualizados', v_art_actualizados,
    'fotos_procesadas', v_fotos,
    'movimientos_creados', v_mov_creados,
    'movimientos_omitidos', v_mov_omitidos,
    'detalles_creados', v_det_creados
  );
end;
$$;
