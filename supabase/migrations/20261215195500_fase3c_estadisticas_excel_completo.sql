-- Fase 3C: Enriquecer obtener_estadisticas_inventario con traslados, ajustes,
-- entradas por artículo, precio_ref, stock_minimo y desglose de almacenes para Excel completo.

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
      a.precio_ref,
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
      coalesce(a.precio_ref, 0)::double precision as precio_ref,
      coalesce(sum(sb.cantidad), 0)::integer as stock_actual,
      coalesce(max(sb.stock_minimo), 0)::integer as stock_minimo,
      coalesce(
        (array_agg(sb.ubicacion order by sb.cantidad desc, sb.almacen_codigo asc)
          filter (where sb.ubicacion is not null and sb.ubicacion <> ''))[1],
        ''
      ) as ubicacion,
      coalesce(
        string_agg(sb.almacen_codigo || ': ' || sb.cantidad::text, ' | ' order by sb.almacen_codigo asc),
        ''
      ) as almacenes_texto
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
      (m.fecha at time zone 'America/Caracas')::date as fecha_local,
      m.cliente_id,
      md.articulo_id,
      md.cantidad as cant_signed,
      abs(md.cantidad)::integer as cant_abs
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where (p_desde is null or m.fecha >= p_desde)
      and (p_hasta is null or m.fecha <= p_hasta)
      and (p_almacen_id is null or m.almacen_origen_id = p_almacen_id or m.almacen_destino_id = p_almacen_id)
  ),
  salidas_historicas as (
    select distinct md.articulo_id
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where m.tipo = 'salida'
      and (p_almacen_id is null or m.almacen_origen_id = p_almacen_id or m.almacen_destino_id = p_almacen_id)
  ),
  movs_por_art as (
    select
      mf.articulo_id,
      coalesce(sum(case when mf.tipo = 'salida' then mf.cant_abs else 0 end), 0)::integer as unidades_salida,
      count(distinct case when mf.tipo = 'salida' then mf.movimiento_id else null end)::integer as frecuencia,
      coalesce(sum(case when mf.tipo = 'entrada' then mf.cant_abs else 0 end), 0)::integer as unidades_entrada,
      coalesce(sum(case when mf.tipo = 'traslado' then mf.cant_abs else 0 end), 0)::integer as unidades_traslado,
      coalesce(sum(case when mf.tipo = 'ajuste' then mf.cant_signed else 0 end), 0)::integer as unidades_ajuste_neto
    from movs_filtrados mf
    group by mf.articulo_id
  ),
  salidas_por_art as (
    select articulo_id, unidades_salida, frecuencia
    from movs_por_art
    where unidades_salida > 0
  ),
  totales_salidas as (
    select
      coalesce(sum(unidades_salida), 0)::numeric as sum_unidades,
      coalesce(sum(frecuencia), 0)::numeric as sum_frecuencia
    from salidas_por_art
  ),
  catalogo_clasificado as (
    select
      spa.articulo_id,
      spa.codigo_base,
      spa.descripcion,
      spa.unidad,
      spa.precio_ref,
      spa.ubicacion,
      spa.almacenes_texto,
      spa.stock_actual,
      spa.stock_minimo,
      coalesce(ma.unidades_salida, 0)::integer as salidas_periodo,
      coalesce(ma.frecuencia, 0)::integer as frecuencia_periodo,
      coalesce(ma.unidades_entrada, 0)::integer as entradas_periodo,
      coalesce(ma.unidades_traslado, 0)::integer as traslados_periodo,
      coalesce(ma.unidades_ajuste_neto, 0)::integer as ajustes_periodo,
      (sh.articulo_id is not null) as tiene_demanda_historica,
      case
        when spa.stock_actual < 0 then 'negativos'
        when spa.stock_actual = 0 then 'agotados'
        when coalesce(ma.unidades_salida, 0) > 0 then 'rotacion_activa'
        else 'stock_estancado'
      end as categoria_id
    from stock_por_art spa
    left join movs_por_art ma on ma.articulo_id = spa.articulo_id
    left join salidas_historicas sh on sh.articulo_id = spa.articulo_id
  ),
  total_cat as (
    select greatest(count(*), 1)::numeric as n from catalogo_clasificado
  ),
  distribucion_base as (
    select * from (
      values
        (1, 'rotacion_activa', 'Rotación Activa', 'Normal', 'Monitoreo continuo'),
        (2, 'stock_estancado', 'Stock Estancado', 'Atención', 'Estrategia de liquidación / promoción'),
        (3, 'agotados', 'Agotados (Stock Cero)', 'Alta', 'Reposición y orden de compra'),
        (4, 'negativos', 'Stock en Negativo', 'Crítica', 'Auditoría física y ajuste inmediato')
    ) as t(orden, id, categoria, prioridad, accion)
  ),
  distribucion as (
    select
      db.id,
      db.categoria,
      db.prioridad,
      db.accion,
      count(cc.articulo_id)::integer as articulos,
      round((count(cc.articulo_id)::numeric / tc.n) * 100, 1)::double precision as porcentaje
    from distribucion_base db
    cross join total_cat tc
    left join catalogo_clasificado cc on cc.categoria_id = db.id
    group by db.orden, db.id, db.categoria, db.prioridad, db.accion, tc.n
    order by db.orden asc
  ),
  explorador as (
    select
      cc.articulo_id,
      cc.codigo_base,
      cc.descripcion,
      cc.unidad,
      cc.precio_ref,
      cc.ubicacion,
      cc.almacenes_texto,
      cc.stock_actual,
      cc.stock_minimo,
      cc.salidas_periodo,
      cc.frecuencia_periodo,
      cc.entradas_periodo,
      cc.traslados_periodo,
      cc.ajustes_periodo,
      cc.tiene_demanda_historica,
      cc.categoria_id
    from catalogo_clasificado cc
    order by
      case cc.categoria_id
        when 'negativos' then 0
        when 'agotados' then 1
        when 'rotacion_activa' then 2
        else 3
      end,
      cc.salidas_periodo desc,
      cc.stock_actual asc,
      cc.codigo_base asc
    limit 2000
  ),
  top_cantidad as (
    select
      sa.articulo_id,
      spa.codigo_base,
      spa.descripcion,
      spa.unidad,
      sa.unidades_salida,
      sa.frecuencia,
      spa.stock_actual,
      case when ts.sum_unidades > 0
        then round((sa.unidades_salida::numeric / ts.sum_unidades) * 100, 1)::double precision
        else 0::double precision
      end as pct_total
    from salidas_por_art sa
    join stock_por_art spa on spa.articulo_id = sa.articulo_id
    cross join totales_salidas ts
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
      spa.stock_actual,
      case when ts.sum_frecuencia > 0
        then round((sa.frecuencia::numeric / ts.sum_frecuencia) * 100, 1)::double precision
        else 0::double precision
      end as pct_salidas
    from salidas_por_art sa
    join stock_por_art spa on spa.articulo_id = sa.articulo_id
    cross join totales_salidas ts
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
  serie_diaria as (
    select
      to_char(mf.fecha_local, 'YYYY-MM-DD') as clave,
      to_char(mf.fecha_local, 'DD/MM') as etiqueta,
      coalesce(sum(case when mf.tipo = 'salida' then mf.cant_abs else 0 end), 0)::integer as salidas,
      coalesce(sum(case when mf.tipo = 'entrada' then mf.cant_abs else 0 end), 0)::integer as entradas,
      coalesce(sum(case when mf.tipo = 'traslado' then mf.cant_abs else 0 end), 0)::integer as traslados,
      coalesce(sum(case when mf.tipo = 'ajuste' then mf.cant_signed else 0 end), 0)::integer as ajustes,
      count(distinct mf.movimiento_id)::integer as movimientos
    from movs_filtrados mf
    group by mf.fecha_local
    order by mf.fecha_local asc
  ),
  serie_semanal as (
    select
      to_char(date_trunc('week', mf.fecha_local::timestamp), 'IYYY-"W"IW') as clave,
      'Sem ' || to_char(date_trunc('week', mf.fecha_local::timestamp), 'IW') ||
      ' (' || to_char(date_trunc('week', mf.fecha_local::timestamp), 'DD/MM') || ')' as etiqueta,
      date_trunc('week', mf.fecha_local::timestamp) as orden_fecha,
      coalesce(sum(case when mf.tipo = 'salida' then mf.cant_abs else 0 end), 0)::integer as salidas,
      coalesce(sum(case when mf.tipo = 'entrada' then mf.cant_abs else 0 end), 0)::integer as entradas,
      coalesce(sum(case when mf.tipo = 'traslado' then mf.cant_abs else 0 end), 0)::integer as traslados,
      coalesce(sum(case when mf.tipo = 'ajuste' then mf.cant_signed else 0 end), 0)::integer as ajustes,
      count(distinct mf.movimiento_id)::integer as movimientos
    from movs_filtrados mf
    group by 1, 2, 3
    order by orden_fecha asc
  ),
  serie_mensual as (
    select
      to_char(mf.fecha_local, 'YYYY-MM') as mes,
      to_char(mf.fecha_local, 'YYYY-MM') as clave,
      to_char(mf.fecha_local, 'MM/YYYY') as etiqueta,
      coalesce(sum(case when mf.tipo = 'salida' then mf.cant_abs else 0 end), 0)::integer as salidas,
      coalesce(sum(case when mf.tipo = 'entrada' then mf.cant_abs else 0 end), 0)::integer as entradas,
      coalesce(sum(case when mf.tipo = 'traslado' then mf.cant_abs else 0 end), 0)::integer as traslados,
      coalesce(sum(case when mf.tipo = 'ajuste' then mf.cant_signed else 0 end), 0)::integer as ajustes,
      count(distinct mf.movimiento_id)::integer as movimientos
    from movs_filtrados mf
    group by 1, 2, 3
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
      'total_articulos', (select count(*)::integer from catalogo_clasificado),
      'unidades_totales', coalesce((select sum(stock_actual)::integer from catalogo_clasificado), 0),
      'rotacion_activa', (select count(*)::integer from catalogo_clasificado where categoria_id = 'rotacion_activa'),
      'stock_estancado', (select count(*)::integer from catalogo_clasificado where categoria_id = 'stock_estancado'),
      'negativos', (select count(*)::integer from catalogo_clasificado where categoria_id = 'negativos'),
      'bajo_minimo', (select count(*)::integer from alertas where tipo_alerta = 'bajo'),
      'agotados', (select count(*)::integer from catalogo_clasificado where categoria_id = 'agotados'),
      'agotados_con_demanda', (select count(*)::integer from catalogo_clasificado where categoria_id = 'agotados' and tiene_demanda_historica),
      'movimientos_periodo', (select count(distinct movimiento_id)::integer from movs_filtrados),
      'unidades_salidas', coalesce((select sum(cant_abs)::integer from movs_filtrados where tipo = 'salida'), 0),
      'unidades_entradas', coalesce((select sum(cant_abs)::integer from movs_filtrados where tipo = 'entrada'), 0),
      'unidades_traslados', coalesce((select sum(cant_abs)::integer from movs_filtrados where tipo = 'traslado'), 0),
      'unidades_ajustes', coalesce((select sum(cant_signed)::integer from movs_filtrados where tipo = 'ajuste'), 0),
      'count_traslados', (select count(distinct movimiento_id)::integer from movs_filtrados where tipo = 'traslado'),
      'count_ajustes', (select count(distinct movimiento_id)::integer from movs_filtrados where tipo = 'ajuste')
    ),
    'distribucion', coalesce((select jsonb_agg(to_jsonb(d)) from distribucion d), '[]'::jsonb),
    'explorador', coalesce((select jsonb_agg(to_jsonb(e)) from explorador e), '[]'::jsonb),
    'top_cantidad', coalesce((select jsonb_agg(to_jsonb(t)) from top_cantidad t), '[]'::jsonb),
    'top_frecuencia', coalesce((select jsonb_agg(to_jsonb(t)) from top_frecuencia t), '[]'::jsonb),
    'top_clientes', coalesce((select jsonb_agg(to_jsonb(t)) from top_clientes t), '[]'::jsonb),
    'serie_diaria', coalesce((select jsonb_agg(to_jsonb(s)) from serie_diaria s), '[]'::jsonb),
    'serie_semanal', coalesce((select jsonb_agg(jsonb_build_object(
      'clave', s.clave,
      'etiqueta', s.etiqueta,
      'salidas', s.salidas,
      'entradas', s.entradas,
      'traslados', s.traslados,
      'ajustes', s.ajustes,
      'movimientos', s.movimientos
    )) from serie_semanal s), '[]'::jsonb),
    'serie_mensual', coalesce((select jsonb_agg(to_jsonb(s)) from serie_mensual s), '[]'::jsonb),
    'alertas', coalesce((select jsonb_agg(to_jsonb(a)) from alertas a), '[]'::jsonb)
  );
$$;
