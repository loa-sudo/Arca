-- Fase 3D: Campos operativos de solicitudes (documento_origen, cliente_referencia, correlativo_profit)
-- y requisito obligatorio de correlativo de Profit al aprobar y aplicar una solicitud.

alter table public.solicitudes
  add column if not exists documento_origen text not null default '',
  add column if not exists cliente_referencia text not null default '',
  add column if not exists correlativo_profit text not null default '';

create index if not exists idx_solicitudes_correlativo_profit
  on public.solicitudes (correlativo_profit)
  where correlativo_profit <> '';

drop function if exists public.aprobar_y_aplicar_solicitud(uuid);

create or replace function public.aprobar_y_aplicar_solicitud(
  p_solicitud_id uuid,
  p_correlativo_profit text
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
  v_correlativo text := trim(coalesce(p_correlativo_profit, ''));
  v_nota_completa text;
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo un Administrador puede aprobar y aplicar solicitudes.';
  end if;

  if v_correlativo = '' then
    raise exception 'Debes ingresar el correlativo asignado por Profit para aprobar y aplicar esta solicitud.';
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

  v_nota_completa := 'Solicitud ' || v_sol.correlativo || ' · ' || v_sol.motivo;
  if coalesce(v_sol.documento_origen, '') <> '' then
    v_nota_completa := v_nota_completa || ' · Doc. origen: ' || v_sol.documento_origen;
  end if;
  if coalesce(v_sol.cliente_referencia, '') <> '' then
    v_nota_completa := v_nota_completa || ' · Cliente/Sol.: ' || v_sol.cliente_referencia;
  end if;

  v_res := public.registrar_movimiento_carrito(
    p_tipo := v_sol.tipo,
    p_almacen_origen_id := v_sol.almacen_origen_id,
    p_almacen_destino_id := v_sol.almacen_destino_id,
    p_cliente_id := null,
    p_correlativo_profit := v_correlativo,
    p_nota := v_nota_completa,
    p_items := v_items
  );

  update public.solicitudes
  set estado = 'aplicada',
      aprobado_por = v_uid,
      correlativo_profit = v_correlativo,
      resuelto_en = now()
  where id = p_solicitud_id;

  return jsonb_build_object(
    'solicitud_id', p_solicitud_id,
    'estado', 'aplicada',
    'correlativo_profit', v_correlativo,
    'movimiento', v_res
  );
end;
$$;
