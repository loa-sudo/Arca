-- Fase 2: RPC transaccional atómica para registrar movimientos desde el carrito

create or replace function public.registrar_movimiento_carrito(
  p_tipo text,
  p_almacen_origen_id uuid,
  p_almacen_destino_id uuid default null,
  p_cliente_id uuid default null,
  p_correlativo_profit text default '',
  p_nota text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tipo text := lower(trim(coalesce(p_tipo, '')));
  v_mov_id uuid;
  v_item record;
  v_stock_ant integer;
  v_stock_nvo integer;
  v_delta integer;
  v_stock_dest_ant integer;
  v_total_items integer := 0;
  v_total_unidades integer := 0;
begin
  if v_uid is null or not (select private.puede_operar()) then
    raise exception 'No tienes permisos para registrar movimientos de inventario.';
  end if;

  if v_tipo not in ('entrada', 'salida', 'traslado', 'ajuste') then
    raise exception 'Tipo de movimiento no válido: %', p_tipo;
  end if;

  if p_almacen_origen_id is null or not exists (
    select 1 from public.almacenes where id = p_almacen_origen_id and activo = true
  ) then
    raise exception 'El almacén seleccionado no existe o está inactivo.';
  end if;

  if v_tipo = 'traslado' then
    if p_almacen_destino_id is null or p_almacen_destino_id = p_almacen_origen_id then
      raise exception 'Para un traslado debes elegir un almacén destino distinto al origen.';
    end if;
    if not exists (
      select 1 from public.almacenes where id = p_almacen_destino_id and activo = true
    ) then
      raise exception 'El almacén destino no existe o está inactivo.';
    end if;
  end if;

  if jsonb_typeof(coalesce(p_items, '[]'::jsonb)) <> 'array'
     or jsonb_array_length(coalesce(p_items, '[]'::jsonb)) = 0 then
    raise exception 'El carrito está vacío. Agrega al menos un artículo.';
  end if;

  insert into public.movimientos (
    tipo,
    correlativo_profit,
    cliente_id,
    almacen_origen_id,
    almacen_destino_id,
    usuario_id,
    nota,
    fecha
  )
  values (
    v_tipo,
    trim(coalesce(p_correlativo_profit, '')),
    p_cliente_id,
    p_almacen_origen_id,
    case when v_tipo = 'traslado' then p_almacen_destino_id else null end,
    v_uid,
    trim(coalesce(p_nota, '')),
    now()
  )
  returning id into v_mov_id;

  for v_item in
    select
      (elem ->> 'articulo_id')::uuid as articulo_id,
      sum((elem ->> 'cantidad')::integer)::integer as cantidad
    from jsonb_array_elements(p_items) as elem
    where nullif(trim(coalesce(elem ->> 'articulo_id', '')), '') is not null
    group by (elem ->> 'articulo_id')::uuid
    order by (elem ->> 'articulo_id')::uuid
  loop
    if v_item.cantidad is null or v_item.cantidad = 0 then
      continue;
    end if;

    if not exists (select 1 from public.articulos where id = v_item.articulo_id) then
      raise exception 'Uno de los artículos del carrito no existe en el catálogo.';
    end if;

    if v_tipo = 'entrada' then
      v_delta := abs(v_item.cantidad);
    elsif v_tipo = 'salida' or v_tipo = 'traslado' then
      v_delta := -abs(v_item.cantidad);
    else
      v_delta := v_item.cantidad;
    end if;

    insert into public.stock_almacen (articulo_id, almacen_id, cantidad)
    values (v_item.articulo_id, p_almacen_origen_id, 0)
    on conflict (articulo_id, almacen_id) do nothing;

    select cantidad into v_stock_ant
    from public.stock_almacen
    where articulo_id = v_item.articulo_id
      and almacen_id = p_almacen_origen_id
    for update;

    v_stock_nvo := v_stock_ant + v_delta;

    update public.stock_almacen
    set cantidad = v_stock_nvo,
        actualizado_en = now()
    where articulo_id = v_item.articulo_id
      and almacen_id = p_almacen_origen_id;

    if v_tipo = 'traslado' then
      insert into public.stock_almacen (articulo_id, almacen_id, cantidad)
      values (v_item.articulo_id, p_almacen_destino_id, 0)
      on conflict (articulo_id, almacen_id) do nothing;

      select cantidad into v_stock_dest_ant
      from public.stock_almacen
      where articulo_id = v_item.articulo_id
        and almacen_id = p_almacen_destino_id
      for update;

      update public.stock_almacen
      set cantidad = v_stock_dest_ant + abs(v_item.cantidad),
          actualizado_en = now()
      where articulo_id = v_item.articulo_id
        and almacen_id = p_almacen_destino_id;
    end if;

    insert into public.movimientos_detalle (
      movimiento_id,
      articulo_id,
      cantidad,
      stock_anterior,
      stock_nuevo
    )
    values (
      v_mov_id,
      v_item.articulo_id,
      v_delta,
      v_stock_ant,
      v_stock_nvo
    );

    v_total_items := v_total_items + 1;
    v_total_unidades := v_total_unidades + abs(v_delta);
  end loop;

  if v_total_items = 0 then
    raise exception 'Ningún artículo del carrito tenía una cantidad válida distinta de 0.';
  end if;

  return jsonb_build_object(
    'movimiento_id', v_mov_id,
    'total_items', v_total_items,
    'total_unidades', v_total_unidades
  );
end;
$$;
