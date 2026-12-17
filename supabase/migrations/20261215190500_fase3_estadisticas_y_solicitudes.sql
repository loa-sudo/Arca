-- Fase 3: RPCs de estadísticas/alertas y aprobación atómica de solicitudes

create or replace function public.obtener_estadisticas_inventario(
  p_desde timestamptz default null,
  p_hasta timestamptz default null,
  p_almacen_id uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
stable
as $$
  with stock_base as (
    select
      a.id as articulo_id,
      a.codigo_base,
      a.descripcion,
      a.unidad,
      al.id as almacen_id,
      al.codigo as almacen_codigo,
      sa.cantidad,
      sa.ubicacion,
      sa.stock_minimo
    from public.articulos a
    join public.stock_almacen sa on sa.articulo_id = a.id
    join public.almacenes al on al.id = sa.almacen_id
    where a.activo = true
      and (p_almacen_id is null or sa.almacen_id = p_almacen_id)
  ),
  stock_por_art as (
    select
      a.id as articulo_id,
      a.codigo_base,
      a.descripcion,
      a.unidad,
      coalesce(sum(sb.cantidad), 0)::integer as stock_actual
    from public.articulos a
    left join stock_base sb on sb.articulo_id = a.id
    where a.activo = true
    group by a.id
  ),
  movs_filtrados as (
    select
      m.id as movimiento_id,
      m.tipo,
      m.fecha,
      m.cliente_id,
      md.articulo_id,
      abs(md.cantidad)::integer as cant_abs
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where (p_desde is null or m.fecha >= p_desde)
      and (p_hasta is null or m.fecha <= p_hasta)
      and (p_almacen_id is null or m.almacen_origen_id = p_almacen_id or m.almacen_destino_id = p_almacen_id)
  ),
  salidas_por_art as (
    select
      mf.articulo_id,
      sum(mf.cant_abs)::integer as unidades_salida,
      count(distinct mf.movimiento_id)::integer as frecuencia
    from movs_filtrados mf
    where mf.tipo = 'salida'
    group by mf.articulo_id
  ),
  top_cantidad as (
    select
      sa.articulo_id,
      spa.codigo_base,
      spa.descripcion,
      spa.unidad,
      sa.unidades_salida,
      sa.frecuencia,
      spa.stock_actual
    from salidas_por_art sa
    join stock_por_art spa on spa.articulo_id = sa.articulo_id
    order by sa.unidades_salida desc, sa.frecuencia desc, spa.codigo_base asc
    limit 15
  ),
  top_frecuencia as (
    select
      sa.articulo_id,
      spa.codigo_base,
      spa.descripcion,
      spa.unidad,
      sa.unidades_salida,
      sa.frecuencia,
      spa.stock_actual
    from salidas_por_art sa
    join stock_por_art spa on spa.articulo_id = sa.articulo_id
    order by sa.frecuencia desc, sa.unidades_salida desc, spa.codigo_base asc
    limit 15
  ),
  top_clientes as (
    select
      c.id as cliente_id,
      c.nombre,
      c.rif_cedula,
      count(distinct mf.movimiento_id)::integer as despachos,
      sum(mf.cant_abs)::integer as unidades
    from movs_filtrados mf
    join public.clientes c on c.id = mf.cliente_id
    where mf.tipo = 'salida'
    group by c.id, c.nombre, c.rif_cedula
    order by despachos desc, unidades desc
    limit 10
  ),
  serie_mensual as (
    select
      to_char(mf.fecha at time zone 'America/Caracas', 'YYYY-MM') as mes,
      coalesce(sum(case when mf.tipo = 'salida' then mf.cant_abs else 0 end), 0)::integer as salidas,
      coalesce(sum(case when mf.tipo = 'entrada' then mf.cant_abs else 0 end), 0)::integer as entradas,
      count(distinct mf.movimiento_id)::integer as movimientos
    from movs_filtrados mf
    group by 1
    order by 1 asc
  ),
  alertas as (
    select
      sb.articulo_id,
      sb.codigo_base,
      sb.descripcion,
      sb.unidad,
      sb.almacen_codigo,
      sb.ubicacion,
      sb.cantidad,
      sb.stock_minimo,
      case
        when sb.cantidad < 0 then 'negativo'
        when sb.cantidad = 0 then 'agotado'
        else 'bajo'
      end as tipo_alerta
    from stock_base sb
    where sb.cantidad <= 0
       or (sb.stock_minimo > 0 and sb.cantidad <= sb.stock_minimo)
    order by
      case when sb.cantidad < 0 then 0 when sb.stock_minimo > 0 and sb.cantidad > 0 then 1 else 2 end,
      sb.cantidad asc,
      sb.codigo_base asc
    limit 400
  )
  select jsonb_build_object(
    'resumen', jsonb_build_object(
      'total_articulos', (select count(*)::integer from stock_por_art),
      'unidades_totales', coalesce((select sum(stock_actual)::integer from stock_por_art), 0),
      'negativos', (select count(*)::integer from alertas where tipo_alerta = 'negativo'),
      'bajo_minimo', (select count(*)::integer from alertas where tipo_alerta = 'bajo'),
      'agotados', (select count(*)::integer from alertas where tipo_alerta = 'agotado'),
      'movimientos_periodo', (select count(distinct movimiento_id)::integer from movs_filtrados),
      'unidades_salidas', coalesce((select sum(cant_abs)::integer from movs_filtrados where tipo = 'salida'), 0),
      'unidades_entradas', coalesce((select sum(cant_abs)::integer from movs_filtrados where tipo = 'entrada'), 0)
    ),
    'top_cantidad', coalesce((select jsonb_agg(to_jsonb(t)) from top_cantidad t), '[]'::jsonb),
    'top_frecuencia', coalesce((select jsonb_agg(to_jsonb(t)) from top_frecuencia t), '[]'::jsonb),
    'top_clientes', coalesce((select jsonb_agg(to_jsonb(t)) from top_clientes t), '[]'::jsonb),
    'serie_mensual', coalesce((select jsonb_agg(to_jsonb(s)) from serie_mensual s), '[]'::jsonb),
    'alertas', coalesce((select jsonb_agg(to_jsonb(a)) from alertas a), '[]'::jsonb)
  );
$$;

create or replace function public.aprobar_y_aplicar_solicitud(
  p_solicitud_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sol record;
  v_items jsonb;
  v_res jsonb;
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo un Administrador puede aprobar y aplicar solicitudes.';
  end if;

  select * into v_sol
  from public.solicitudes
  where id = p_solicitud_id
  for update;

  if v_sol is null then
    raise exception 'La solicitud no existe.';
  end if;

  if v_sol.estado <> 'pendiente' then
    raise exception 'Solo se pueden aprobar solicitudes en estado pendiente (estado actual: %).', v_sol.estado;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'articulo_id', sd.articulo_id,
        'cantidad', sd.cantidad
      )
    ),
    '[]'::jsonb
  )
  into v_items
  from public.solicitudes_detalle sd
  where sd.solicitud_id = p_solicitud_id;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'La solicitud no tiene artículos en su detalle.';
  end if;

  v_res := public.registrar_movimiento_carrito(
    p_tipo := v_sol.tipo,
    p_almacen_origen_id := v_sol.almacen_origen_id,
    p_almacen_destino_id := v_sol.almacen_destino_id,
    p_cliente_id := null,
    p_correlativo_profit := v_sol.correlativo,
    p_nota := 'Solicitud aprobada ' || v_sol.correlativo || ' · ' || v_sol.motivo,
    p_items := v_items
  );

  update public.solicitudes
  set estado = 'aplicada',
      aprobado_por = v_uid,
      resuelto_en = now()
  where id = p_solicitud_id;

  return jsonb_build_object(
    'solicitud_id', p_solicitud_id,
    'estado', 'aplicada',
    'movimiento', v_res
  );
end;
$$;
