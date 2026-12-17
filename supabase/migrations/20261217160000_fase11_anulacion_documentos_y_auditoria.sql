-- =============================================================================
-- FASE 11: Control Documental (N/E -> Factura), Anulación Contable de Movimientos
-- y Bitácora de Auditoría Integral Inalterable
-- =============================================================================

-- 1. Nuevas columnas de estado y documento en public.movimientos
alter table public.movimientos
  add column if not exists tipo_documento text not null default 'otro';

alter table public.movimientos
  add column if not exists estado text not null default 'activo';

alter table public.movimientos
  add column if not exists documento_anterior text not null default '';

alter table public.movimientos
  add column if not exists anulado_por uuid references public.perfiles(id);

alter table public.movimientos
  add column if not exists anulado_en timestamptz;

alter table public.movimientos
  add column if not exists motivo_anulacion text not null default '';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'movimientos_tipo_documento_check'
      and conrelid = 'public.movimientos'::regclass
  ) then
    alter table public.movimientos
      add constraint movimientos_tipo_documento_check
      check (tipo_documento in ('factura', 'nota_entrega', 'traslado', 'ajuste', 'otro'));
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'movimientos_estado_check'
      and conrelid = 'public.movimientos'::regclass
  ) then
    alter table public.movimientos
      add constraint movimientos_estado_check
      check (estado in ('activo', 'anulado'));
  end if;
end $$;

-- Backfill inteligente para movimientos históricos existentes
update public.movimientos
set tipo_documento = case
  when correlativo_profit ~* '^(n/?e|nota)' then 'nota_entrega'
  when tipo = 'traslado' then 'traslado'
  when tipo = 'ajuste' then 'ajuste'
  when tipo = 'salida' and trim(coalesce(correlativo_profit, '')) <> '' then 'factura'
  else 'otro'
end
where tipo_documento = 'otro';

create index if not exists idx_movimientos_estado on public.movimientos (estado);
create index if not exists idx_movimientos_tipo_documento on public.movimientos (tipo_documento);
create index if not exists idx_movimientos_anulado_por on public.movimientos (anulado_por) where anulado_por is not null;

-- 2. Tabla de Bitácora de Auditoría Inalterable
create table if not exists public.auditoria_eventos (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  usuario_id uuid references public.perfiles(id),
  usuario_nombre text not null default '',
  usuario_rol text not null default '',
  modulo text not null,
  accion text not null,
  entidad_tipo text not null default '',
  entidad_id uuid,
  entidad_ref text not null default '',
  resumen text not null default '',
  motivo text not null default '',
  datos_anteriores jsonb,
  datos_nuevos jsonb
);

create index if not exists idx_auditoria_fecha_desc on public.auditoria_eventos (fecha desc);
create index if not exists idx_auditoria_modulo_fecha on public.auditoria_eventos (modulo, fecha desc);
create index if not exists idx_auditoria_usuario_fecha on public.auditoria_eventos (usuario_id, fecha desc);
create index if not exists idx_auditoria_entidad on public.auditoria_eventos (entidad_tipo, entidad_id);

alter table public.auditoria_eventos enable row level security;

-- Solo Administradores pueden LEER la bitácora; nadie tiene política de INSERT/UPDATE/DELETE directa
drop policy if exists "auditoria_eventos_select_admin" on public.auditoria_eventos;
create policy "auditoria_eventos_select_admin"
  on public.auditoria_eventos for select
  to authenticated
  using ((select private.es_admin()));

-- 3. Blindaje físico de inalterabilidad: prohibir UPDATE y DELETE incluso con rol privilegiado
create or replace function private.bloquear_mutacion_auditoria()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La bitácora de auditoría es inalterable: no se permite modificar ni eliminar registros históricos.';
end;
$$;

drop trigger if exists trg_auditoria_no_update on public.auditoria_eventos;
create trigger trg_auditoria_no_update
  before update on public.auditoria_eventos
  for each row execute function private.bloquear_mutacion_auditoria();

drop trigger if exists trg_auditoria_no_delete on public.auditoria_eventos;
create trigger trg_auditoria_no_delete
  before delete on public.auditoria_eventos
  for each row execute function private.bloquear_mutacion_auditoria();

-- 4. Helper interno SECURITY DEFINER para insertar eventos de auditoría
create or replace function private.registrar_auditoria(
  p_modulo text,
  p_accion text,
  p_entidad_tipo text default '',
  p_entidad_id uuid default null,
  p_entidad_ref text default '',
  p_resumen text default '',
  p_motivo text default '',
  p_datos_anteriores jsonb default null,
  p_datos_nuevos jsonb default null,
  p_usuario_id_override uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := coalesce(p_usuario_id_override, (select auth.uid()));
  v_nombre text := 'Sistema';
  v_rol text := 'sistema';
begin
  if v_uid is not null then
    select coalesce(nullif(trim(nombre), ''), email, 'Usuario'), coalesce(rol, 'consulta')
      into v_nombre, v_rol
    from public.perfiles
    where id = v_uid;
  end if;

  insert into public.auditoria_eventos (
    usuario_id,
    usuario_nombre,
    usuario_rol,
    modulo,
    accion,
    entidad_tipo,
    entidad_id,
    entidad_ref,
    resumen,
    motivo,
    datos_anteriores,
    datos_nuevos
  )
  values (
    v_uid,
    coalesce(v_nombre, 'Sistema'),
    coalesce(v_rol, 'sistema'),
    coalesce(p_modulo, 'sistema'),
    coalesce(p_accion, 'evento'),
    coalesce(p_entidad_tipo, ''),
    p_entidad_id,
    coalesce(p_entidad_ref, ''),
    coalesce(p_resumen, ''),
    coalesce(p_motivo, ''),
    p_datos_anteriores,
    p_datos_nuevos
  );
end;
$$;

-- 5. Triggers automáticos de auditoría integral

-- 5a. Movimientos: registrar creación de cada movimiento
create or replace function private.trg_auditar_movimiento_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alm_origen text := '';
  v_alm_dest text := '';
  v_cli_nombre text := '';
begin
  select codigo into v_alm_origen from public.almacenes where id = new.almacen_origen_id;
  if new.almacen_destino_id is not null then
    select codigo into v_alm_dest from public.almacenes where id = new.almacen_destino_id;
  end if;
  if new.cliente_id is not null then
    select nombre into v_cli_nombre from public.clientes where id = new.cliente_id;
  end if;

  perform private.registrar_auditoria(
    'movimientos',
    'crear_movimiento',
    'movimiento',
    new.id,
    coalesce(nullif(trim(new.correlativo_profit), ''), upper(new.tipo)),
    upper(new.tipo) || ' (' || new.tipo_documento || ')'
      || case when trim(coalesce(new.correlativo_profit, '')) <> '' then ' #' || trim(new.correlativo_profit) else '' end
      || case when v_alm_origen <> '' then ' · ' || v_alm_origen else '' end
      || case when v_alm_dest <> '' then ' → ' || v_alm_dest else '' end
      || case when v_cli_nombre <> '' then ' · Cliente: ' || v_cli_nombre else '' end,
    coalesce(new.nota, ''),
    null,
    jsonb_build_object(
      'tipo', new.tipo,
      'tipo_documento', new.tipo_documento,
      'correlativo_profit', new.correlativo_profit,
      'almacen_origen', v_alm_origen,
      'almacen_destino', nullif(v_alm_dest, ''),
      'cliente', nullif(v_cli_nombre, ''),
      'nota', new.nota
    ),
    new.usuario_id
  );
  return new;
end;
$$;

drop trigger if exists trg_movimientos_auditoria_insert on public.movimientos;
create trigger trg_movimientos_auditoria_insert
  after insert on public.movimientos
  for each row execute function private.trg_auditar_movimiento_insert();

-- 5b. Artículos: creación, edición, archivado/reactivado y cambios de precio/IVA
create or replace function private.trg_auditar_articulos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_accion text;
  v_resumen text;
  v_ant jsonb := '{}'::jsonb;
  v_nvo jsonb := '{}'::jsonb;
begin
  if tg_op = 'INSERT' then
    perform private.registrar_auditoria(
      'inventario',
      'crear_articulo',
      'articulo',
      new.id,
      new.codigo_base,
      'Alta de artículo ' || new.codigo_base || ' — ' || left(coalesce(new.descripcion, ''), 80),
      '',
      null,
      jsonb_build_object(
        'codigo_base', new.codigo_base,
        'descripcion', new.descripcion,
        'precio_ref', new.precio_ref,
        'aplica_iva', new.aplica_iva,
        'unidad', new.unidad
      )
    );
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.codigo_base is not distinct from new.codigo_base
       and old.descripcion is not distinct from new.descripcion
       and old.nombres_alternos is not distinct from new.nombres_alternos
       and old.caracteristicas is not distinct from new.caracteristicas
       and old.observaciones is not distinct from new.observaciones
       and old.precio_ref is not distinct from new.precio_ref
       and old.aplica_iva is not distinct from new.aplica_iva
       and old.unidad is not distinct from new.unidad
       and old.activo is not distinct from new.activo
       and old.imagen_url is not distinct from new.imagen_url then
      return new;
    end if;

    if old.codigo_base is distinct from new.codigo_base then
      v_ant := v_ant || jsonb_build_object('codigo_base', old.codigo_base);
      v_nvo := v_nvo || jsonb_build_object('codigo_base', new.codigo_base);
    end if;
    if old.descripcion is distinct from new.descripcion then
      v_ant := v_ant || jsonb_build_object('descripcion', old.descripcion);
      v_nvo := v_nvo || jsonb_build_object('descripcion', new.descripcion);
    end if;
    if old.precio_ref is distinct from new.precio_ref then
      v_ant := v_ant || jsonb_build_object('precio_ref', old.precio_ref);
      v_nvo := v_nvo || jsonb_build_object('precio_ref', new.precio_ref);
    end if;
    if old.aplica_iva is distinct from new.aplica_iva then
      v_ant := v_ant || jsonb_build_object('aplica_iva', old.aplica_iva);
      v_nvo := v_nvo || jsonb_build_object('aplica_iva', new.aplica_iva);
    end if;
    if old.activo is distinct from new.activo then
      v_ant := v_ant || jsonb_build_object('activo', old.activo);
      v_nvo := v_nvo || jsonb_build_object('activo', new.activo);
    end if;
    if old.unidad is distinct from new.unidad then
      v_ant := v_ant || jsonb_build_object('unidad', old.unidad);
      v_nvo := v_nvo || jsonb_build_object('unidad', new.unidad);
    end if;
    if old.nombres_alternos is distinct from new.nombres_alternos then
      v_ant := v_ant || jsonb_build_object('nombres_alternos', old.nombres_alternos);
      v_nvo := v_nvo || jsonb_build_object('nombres_alternos', new.nombres_alternos);
    end if;
    if old.imagen_url is distinct from new.imagen_url then
      v_ant := v_ant || jsonb_build_object('imagen_url', coalesce(old.imagen_url, ''));
      v_nvo := v_nvo || jsonb_build_object('imagen_url', coalesce(new.imagen_url, ''));
    end if;

    if old.activo is distinct from new.activo then
      v_accion := case when new.activo then 'reactivar_articulo' else 'archivar_articulo' end;
      v_resumen := (case when new.activo then 'Reactivó artículo ' else 'Archivó artículo ' end) || new.codigo_base;
    elsif (old.precio_ref is distinct from new.precio_ref or old.aplica_iva is distinct from new.aplica_iva)
          and old.descripcion is not distinct from new.descripcion then
      v_accion := 'cambiar_precio_iva';
      v_resumen := 'Actualizó precio/IVA de ' || new.codigo_base
        || ' ($' || coalesce(old.precio_ref::text, '0') || ' → $' || coalesce(new.precio_ref::text, '0') || ')';
    else
      v_accion := 'editar_articulo';
      v_resumen := 'Editó ficha de artículo ' || new.codigo_base;
    end if;

    perform private.registrar_auditoria(
      case when v_accion = 'cambiar_precio_iva' then 'presupuestos' else 'inventario' end,
      v_accion,
      'articulo',
      new.id,
      new.codigo_base,
      v_resumen,
      '',
      v_ant,
      v_nvo
    );
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_articulos_auditoria on public.articulos;
create trigger trg_articulos_auditoria
  after insert or update on public.articulos
  for each row execute function private.trg_auditar_articulos();

-- 5c. Solicitudes: aprobación y rechazo
create or replace function private.trg_auditar_solicitudes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.estado is distinct from new.estado then
    perform private.registrar_auditoria(
      'solicitudes',
      case when new.estado = 'aprobada' then 'aprobar_solicitud'
           when new.estado = 'rechazada' then 'rechazar_solicitud'
           else 'actualizar_solicitud' end,
      'solicitud',
      new.id,
      new.correlativo,
      'Solicitud ' || new.correlativo || ' (' || new.tipo || ') pasó de ' || old.estado || ' a ' || new.estado
        || case when trim(coalesce(new.correlativo_profit, '')) <> '' then ' · Profit #' || trim(new.correlativo_profit) else '' end,
      coalesce(new.nota_resolucion, new.motivo, ''),
      jsonb_build_object('estado', old.estado, 'correlativo_profit', old.correlativo_profit),
      jsonb_build_object('estado', new.estado, 'correlativo_profit', new.correlativo_profit, 'nota_resolucion', new.nota_resolucion)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists trg_solicitudes_auditoria on public.solicitudes;
create trigger trg_solicitudes_auditoria
  after update on public.solicitudes
  for each row execute function private.trg_auditar_solicitudes();

-- 5d. Perfiles: aprobaciones, suspensiones, cambios de rol, sede y módulos
create or replace function private.trg_auditar_perfiles()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_accion text := 'editar_permisos_usuario';
  v_resumen text;
begin
  if old.rol is not distinct from new.rol
     and old.activo is not distinct from new.activo
     and old.aprobado is not distinct from new.aprobado
     and old.sede_asignada is not distinct from new.sede_asignada
     and old.modulos_permitidos is not distinct from new.modulos_permitidos then
    return new;
  end if;

  if old.aprobado = false and new.aprobado = true then
    v_accion := 'aprobar_usuario';
    v_resumen := 'Aprobó la cuenta de ' || coalesce(new.nombre, new.email) || ' como ' || new.rol;
  elsif old.activo = true and new.activo = false then
    v_accion := 'suspender_usuario';
    v_resumen := 'Suspendió el acceso de ' || coalesce(new.nombre, new.email);
  elsif old.rol is distinct from new.rol then
    v_accion := 'cambiar_rol_usuario';
    v_resumen := 'Cambió rol de ' || coalesce(new.nombre, new.email) || ' (' || old.rol || ' → ' || new.rol || ')';
  else
    v_resumen := 'Actualizó permisos/sede de ' || coalesce(new.nombre, new.email);
  end if;

  perform private.registrar_auditoria(
    'usuarios',
    v_accion,
    'perfil',
    new.id,
    coalesce(new.email, new.nombre),
    v_resumen,
    '',
    jsonb_build_object(
      'rol', old.rol,
      'activo', old.activo,
      'aprobado', old.aprobado,
      'sede_asignada', old.sede_asignada,
      'modulos_permitidos', old.modulos_permitidos
    ),
    jsonb_build_object(
      'rol', new.rol,
      'activo', new.activo,
      'aprobado', new.aprobado,
      'sede_asignada', new.sede_asignada,
      'modulos_permitidos', new.modulos_permitidos
    )
  );
  return new;
end;
$$;

drop trigger if exists trg_perfiles_auditoria on public.perfiles;
create trigger trg_perfiles_auditoria
  after update on public.perfiles
  for each row execute function private.trg_auditar_perfiles();

-- 6. RPC v2 del Carrito con tipo_documento estructurado
create or replace function public.registrar_movimiento_carrito_v2(
  p_tipo text,
  p_almacen_origen_id uuid,
  p_almacen_destino_id uuid default null,
  p_cliente_id uuid default null,
  p_correlativo_profit text default '',
  p_nota text default '',
  p_items jsonb default '[]'::jsonb,
  p_tipo_documento text default 'otro'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_tipo text := lower(trim(coalesce(p_tipo, '')));
  v_tipo_doc text := lower(trim(coalesce(p_tipo_documento, 'otro')));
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

  if v_tipo_doc not in ('factura', 'nota_entrega', 'traslado', 'ajuste', 'otro') then
    v_tipo_doc := 'otro';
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
    tipo_documento,
    estado,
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
    v_tipo_doc,
    'activo',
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

revoke execute on function public.registrar_movimiento_carrito_v2(text, uuid, uuid, uuid, text, text, jsonb, text) from public, anon;
grant execute on function public.registrar_movimiento_carrito_v2(text, uuid, uuid, uuid, text, text, jsonb, text) to authenticated;

-- 7. RPC Solo Admin: Cambiar Tipo de Documento (ej. Nota de Entrega -> Factura) y/o Correlativo sin tocar stock
create or replace function public.cambiar_documento_movimiento(
  p_movimiento_id uuid,
  p_nuevo_tipo_documento text,
  p_nuevo_correlativo text,
  p_motivo text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mov record;
  v_tipo_nvo text := lower(trim(coalesce(p_nuevo_tipo_documento, '')));
  v_corr_nvo text := trim(coalesce(p_nuevo_correlativo, ''));
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_ref_anterior text;
  v_doc_anterior_final text;
begin
  if not (select private.es_admin()) then
    raise exception 'Solo los administradores pueden cambiar el documento o correlativo de un movimiento.';
  end if;

  if v_tipo_nvo not in ('factura', 'nota_entrega', 'traslado', 'ajuste', 'otro') then
    raise exception 'Tipo de documento no válido: %', p_nuevo_tipo_documento;
  end if;

  if length(v_motivo) < 3 then
    raise exception 'Debes indicar un motivo claro para cambiar el documento (mínimo 3 caracteres).';
  end if;

  select * into v_mov
  from public.movimientos
  where id = p_movimiento_id
  for update;

  if not found then
    raise exception 'El movimiento especificado no existe.';
  end if;

  if v_mov.estado <> 'activo' then
    raise exception 'No se puede modificar el documento de un movimiento anulado.';
  end if;

  if v_mov.tipo_documento = v_tipo_nvo and coalesce(v_mov.correlativo_profit, '') = v_corr_nvo then
    raise exception 'El nuevo tipo de documento y correlativo son idénticos a los actuales.';
  end if;

  v_ref_anterior := case v_mov.tipo_documento
    when 'factura' then 'Factura'
    when 'nota_entrega' then 'Nota de Entrega'
    when 'traslado' then 'Traslado'
    when 'ajuste' then 'Ajuste'
    else 'Documento'
  end || case when trim(coalesce(v_mov.correlativo_profit, '')) <> ''
    then ' #' || trim(v_mov.correlativo_profit)
    else ' (sin correlativo)'
  end;

  v_doc_anterior_final := case
    when trim(coalesce(v_mov.documento_anterior, '')) <> ''
      then v_mov.documento_anterior || ' → ' || v_ref_anterior
    else v_ref_anterior
  end;

  update public.movimientos
  set tipo_documento = v_tipo_nvo,
      correlativo_profit = v_corr_nvo,
      documento_anterior = v_doc_anterior_final
  where id = p_movimiento_id;

  perform private.registrar_auditoria(
    'movimientos',
    'cambiar_documento',
    'movimiento',
    p_movimiento_id,
    coalesce(nullif(v_corr_nvo, ''), upper(v_tipo_nvo)),
    'Cambio documental: ' || v_ref_anterior || ' → ' || upper(replace(v_tipo_nvo, '_', ' '))
      || case when v_corr_nvo <> '' then ' #' || v_corr_nvo else '' end
      || ' (stock sin cambios)',
    v_motivo,
    jsonb_build_object(
      'tipo_documento', v_mov.tipo_documento,
      'correlativo_profit', v_mov.correlativo_profit
    ),
    jsonb_build_object(
      'tipo_documento', v_tipo_nvo,
      'correlativo_profit', v_corr_nvo,
      'documento_anterior', v_doc_anterior_final
    )
  );

  return jsonb_build_object(
    'movimiento_id', p_movimiento_id,
    'tipo_documento', v_tipo_nvo,
    'correlativo_profit', v_corr_nvo,
    'documento_anterior', v_doc_anterior_final
  );
end;
$$;

revoke execute on function public.cambiar_documento_movimiento(uuid, text, text, text) from public, anon;
grant execute on function public.cambiar_documento_movimiento(uuid, text, text, text) to authenticated;

-- 8. RPC Solo Admin: Anular Movimiento de forma contable y atómica (revierte stock + auditoría inalterable)
create or replace function public.anular_movimiento_admin(
  p_movimiento_id uuid,
  p_motivo text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_mov record;
  v_det record;
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_stock_ant integer;
  v_stock_nvo integer;
  v_stock_dest_ant integer;
  v_stock_dest_nvo integer;
  v_items_revertidos jsonb := '[]'::jsonb;
  v_total_items integer := 0;
  v_total_unidades integer := 0;
  v_etiquetas_vinculadas integer := 0;
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo los administradores pueden anular movimientos de inventario.';
  end if;

  if length(v_motivo) < 5 then
    raise exception 'Debes indicar un motivo detallado para anular el movimiento (mínimo 5 caracteres).';
  end if;

  select * into v_mov
  from public.movimientos
  where id = p_movimiento_id
  for update;

  if not found then
    raise exception 'El movimiento especificado no existe.';
  end if;

  if v_mov.estado = 'anulado' then
    raise exception 'Este movimiento ya fue anulado anteriormente.';
  end if;

  for v_det in
    select
      md.articulo_id,
      md.cantidad,
      a.codigo_base,
      a.descripcion
    from public.movimientos_detalle md
    left join public.articulos a on a.id = md.articulo_id
    where md.movimiento_id = p_movimiento_id
    order by md.articulo_id asc
  loop
    insert into public.stock_almacen (articulo_id, almacen_id, cantidad)
    values (v_det.articulo_id, v_mov.almacen_origen_id, 0)
    on conflict (articulo_id, almacen_id) do nothing;

    select cantidad into v_stock_ant
    from public.stock_almacen
    where articulo_id = v_det.articulo_id
      and almacen_id = v_mov.almacen_origen_id
    for update;

    -- Si md.cantidad fue -5 (salida/traslado), -(-5) = +5 devuelve el stock al origen.
    -- Si md.cantidad fue +5 (entrada), -(+5) = -5 revierte la entrada.
    v_stock_nvo := v_stock_ant - v_det.cantidad;

    update public.stock_almacen
    set cantidad = v_stock_nvo,
        actualizado_en = now()
    where articulo_id = v_det.articulo_id
      and almacen_id = v_mov.almacen_origen_id;

    if v_mov.tipo = 'traslado' and v_mov.almacen_destino_id is not null then
      insert into public.stock_almacen (articulo_id, almacen_id, cantidad)
      values (v_det.articulo_id, v_mov.almacen_destino_id, 0)
      on conflict (articulo_id, almacen_id) do nothing;

      select cantidad into v_stock_dest_ant
      from public.stock_almacen
      where articulo_id = v_det.articulo_id
        and almacen_id = v_mov.almacen_destino_id
      for update;

      v_stock_dest_nvo := v_stock_dest_ant - abs(v_det.cantidad);

      update public.stock_almacen
      set cantidad = v_stock_dest_nvo,
          actualizado_en = now()
      where articulo_id = v_det.articulo_id
        and almacen_id = v_mov.almacen_destino_id;
    end if;

    v_items_revertidos := v_items_revertidos || jsonb_build_object(
      'codigo_base', coalesce(v_det.codigo_base, v_det.articulo_id::text),
      'delta_original', v_det.cantidad,
      'delta_reverso', -v_det.cantidad,
      'stock_antes_anular', v_stock_ant,
      'stock_despues_anular', v_stock_nvo
    );
    v_total_items := v_total_items + 1;
    v_total_unidades := v_total_unidades + abs(v_det.cantidad);
  end loop;

  update public.movimientos
  set estado = 'anulado',
      anulado_por = v_uid,
      anulado_en = now(),
      motivo_anulacion = v_motivo
  where id = p_movimiento_id;

  select count(*)::integer into v_etiquetas_vinculadas
  from public.etiquetas_envio
  where movimiento_id = p_movimiento_id;

  perform private.registrar_auditoria(
    'movimientos',
    'anular_movimiento',
    'movimiento',
    p_movimiento_id,
    coalesce(nullif(trim(v_mov.correlativo_profit), ''), upper(v_mov.tipo)),
    'Anuló ' || upper(v_mov.tipo) || ' (' || v_mov.tipo_documento || ')'
      || case when trim(coalesce(v_mov.correlativo_profit, '')) <> '' then ' #' || trim(v_mov.correlativo_profit) else '' end
      || ' · ' || v_total_items::text || ' art. (' || v_total_unidades::text || ' u. revertidas)',
    v_motivo,
    jsonb_build_object(
      'estado', 'activo',
      'tipo', v_mov.tipo,
      'tipo_documento', v_mov.tipo_documento,
      'correlativo_profit', v_mov.correlativo_profit
    ),
    jsonb_build_object(
      'estado', 'anulado',
      'motivo_anulacion', v_motivo,
      'etiquetas_vinculadas', v_etiquetas_vinculadas,
      'items_revertidos', v_items_revertidos
    )
  );

  return jsonb_build_object(
    'movimiento_id', p_movimiento_id,
    'total_items', v_total_items,
    'total_unidades', v_total_unidades,
    'etiquetas_vinculadas', v_etiquetas_vinculadas
  );
end;
$$;

revoke execute on function public.anular_movimiento_admin(uuid, text) from public, anon;
grant execute on function public.anular_movimiento_admin(uuid, text) to authenticated;

-- 9. Actualizar RPCs de Estadísticas, Búsqueda y Conteo Semanal para EXCLUIR movimientos anulados
-- (CREATE OR REPLACE manteniendo exactamente las mismas firmas — sin DROP FUNCTION)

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
    where m.estado = 'activo'
      and (p_desde is null or m.fecha >= p_desde)
      and (p_hasta is null or m.fecha <= p_hasta)
      and (p_almacen_id is null or m.almacen_origen_id = p_almacen_id or m.almacen_destino_id = p_almacen_id)
  ),
  salidas_historicas as (
    select distinct md.articulo_id
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where m.estado = 'activo'
      and m.tipo = 'salida'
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

create or replace function public.obtener_conteo_semanal(
  p_desde date default (current_date - 7),
  p_hasta date default current_date,
  p_almacen_id uuid default null,
  p_sede text default null,
  p_incluir_negativos boolean default true
)
returns table (
  articulo_id uuid,
  codigo_base text,
  descripcion text,
  unidad text,
  ubicacion text,
  control_interno integer,
  movimientos_semana integer,
  unidades_salidas integer,
  unidades_entradas integer,
  tiene_pendiente boolean,
  pendientes_detalle text,
  es_negativo boolean,
  motivo_inclusion text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with alc as (
    select id
    from public.almacenes
    where activo = true
      and (p_almacen_id is null or id = p_almacen_id)
      and (p_sede is null or p_sede = '' or p_sede = 'TODAS' or sede = p_sede)
  ),
  stock_agg as (
    select
      sa.articulo_id,
      coalesce(sum(sa.cantidad), 0)::integer as stock_actual,
      coalesce(min(nullif(trim(sa.ubicacion), '')), '')::text as ubicacion
    from public.stock_almacen sa
    join alc on alc.id = sa.almacen_id
    group by sa.articulo_id
  ),
  mov_agg as (
    select
      md.articulo_id,
      count(distinct m.id)::integer as movimientos_semana,
      coalesce(sum(case when md.cantidad < 0 then abs(md.cantidad) else 0 end), 0)::integer as unidades_salidas,
      coalesce(sum(case when md.cantidad > 0 then md.cantidad else 0 end), 0)::integer as unidades_entradas
    from public.movimientos m
    join public.movimientos_detalle md on md.movimiento_id = m.id
    where m.estado = 'activo'
      and m.fecha >= (coalesce(p_desde, current_date - 7))::timestamptz
      and m.fecha < ((coalesce(p_hasta, current_date) + 1))::timestamptz
      and (
        m.almacen_origen_id in (select id from alc)
        or m.almacen_destino_id in (select id from alc)
      )
    group by md.articulo_id
  ),
  pend_agg as (
    select
      sd.articulo_id,
      true as tiene_pendiente,
      coalesce(string_agg(distinct (s.correlativo || ' (' || s.tipo || ')'), ', '), '')::text as pendientes_detalle
    from public.solicitudes s
    join public.solicitudes_detalle sd on sd.solicitud_id = s.id
    where s.estado = 'pendiente'
      and (
        s.almacen_origen_id in (select id from alc)
        or s.almacen_destino_id in (select id from alc)
      )
    group by sd.articulo_id
  )
  select
    a.id as articulo_id,
    a.codigo_base,
    a.descripcion,
    coalesce(a.unidad, 'UNI') as unidad,
    coalesce(st.ubicacion, '') as ubicacion,
    coalesce(st.stock_actual, 0)::integer as control_interno,
    coalesce(mv.movimientos_semana, 0)::integer as movimientos_semana,
    coalesce(mv.unidades_salidas, 0)::integer as unidades_salidas,
    coalesce(mv.unidades_entradas, 0)::integer as unidades_entradas,
    coalesce(pn.tiene_pendiente, false) as tiene_pendiente,
    coalesce(pn.pendientes_detalle, '') as pendientes_detalle,
    (coalesce(st.stock_actual, 0) < 0) as es_negativo,
    array_to_string(
      array_remove(array[
        case when coalesce(mv.movimientos_semana, 0) > 0
          then mv.movimientos_semana::text || ' mov. en periodo' else null end,
        case when coalesce(pn.tiene_pendiente, false)
          then 'Pendiente: ' || coalesce(pn.pendientes_detalle, '') else null end,
        case when coalesce(st.stock_actual, 0) < 0
          then 'Stock negativo' else null end
      ], null),
      ' · '
    ) as motivo_inclusion
  from public.articulos a
  left join stock_agg st on st.articulo_id = a.id
  left join mov_agg mv on mv.articulo_id = a.id
  left join pend_agg pn on pn.articulo_id = a.id
  where a.activo = true
    and (
      coalesce(mv.movimientos_semana, 0) > 0
      or coalesce(pn.tiene_pendiente, false) = true
      or (p_incluir_negativos and coalesce(st.stock_actual, 0) < 0)
    )
  order by a.codigo_base asc;
$$;
