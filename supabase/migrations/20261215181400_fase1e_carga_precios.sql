-- Fase 1E: RPC de actualización masiva de precios desde Excel/CSV

create or replace function public.actualizar_precios_lote(
  p_items jsonb,
  p_crear_faltantes boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_item jsonb;
  v_codigo text;
  v_precio numeric(12, 2);
  v_desc text;
  v_art_id uuid;
  v_actualizados integer := 0;
  v_creados integer := 0;
  v_no_encontrados integer := 0;
  v_faltantes jsonb := '[]'::jsonb;
begin
  if not (select private.puede_operar()) then
    raise exception 'No tienes permisos para actualizar precios del catálogo.';
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
  loop
    v_codigo := upper(trim(coalesce(v_item ->> 'codigo_base', '')));
    if v_codigo = '' then
      continue;
    end if;

    v_precio := greatest(0, coalesce((v_item ->> 'precio_ref')::numeric, 0));
    v_desc := trim(coalesce(v_item ->> 'descripcion', ''));

    select id into v_art_id
    from public.articulos
    where codigo_base = v_codigo;

    if v_art_id is not null then
      update public.articulos
      set precio_ref = v_precio
      where id = v_art_id;
      v_actualizados := v_actualizados + 1;
    elsif p_crear_faltantes then
      insert into public.articulos (codigo_base, descripcion, precio_ref)
      values (
        v_codigo,
        case when v_desc <> '' then v_desc else v_codigo end,
        v_precio
      );
      v_creados := v_creados + 1;
    else
      v_no_encontrados := v_no_encontrados + 1;
      if jsonb_array_length(v_faltantes) < 30 then
        v_faltantes := v_faltantes || to_jsonb(v_codigo);
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'actualizados', v_actualizados,
    'creados', v_creados,
    'no_encontrados', v_no_encontrados,
    'muestra_no_encontrados', v_faltantes
  );
end;
$$;
