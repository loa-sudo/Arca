-- =============================================================================
-- FASE 12: Portabilidad y Respaldos Integrales (Fusión Segura), Recordatorio 7d,
-- Tutorial Interactivo por Rol y Corrección de Triggers de Auditoría Fase 11
-- =============================================================================

-- 1. Columnas de tutorial en perfiles y último respaldo en configuracion_fiscal
alter table public.perfiles
  add column if not exists tutorial_completado boolean not null default false;

alter table public.configuracion_fiscal
  add column if not exists ultimo_respaldo_en timestamptz,
  add column if not exists ultimo_respaldo_por text not null default '';

-- 2. Actualizar helper de auditoría para respetar bandera de restauración masiva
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
  if coalesce(current_setting('app.en_restauracion_respaldo', true), '') = 'true'
     and coalesce(p_accion, '') <> 'restaurar_respaldo' then
    return;
  end if;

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

-- 3. Corregir triggers de solicitudes y perfiles (columnas reales del esquema)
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
      coalesce(new.motivo, ''),
      jsonb_build_object('estado', old.estado, 'correlativo_profit', old.correlativo_profit),
      jsonb_build_object('estado', new.estado, 'correlativo_profit', new.correlativo_profit)
    );
  end if;
  return new;
end;
$$;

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
     and old.sede_asignada is not distinct from new.sede_asignada
     and old.modulos_permitidos is not distinct from new.modulos_permitidos then
    return new;
  end if;

  if old.activo = false and new.activo = true then
    v_accion := 'aprobar_usuario';
    v_resumen := 'Aprobó/activó la cuenta de ' || coalesce(new.nombre, new.email) || ' como ' || new.rol;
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
      'sede_asignada', old.sede_asignada,
      'modulos_permitidos', old.modulos_permitidos
    ),
    jsonb_build_object(
      'rol', new.rol,
      'activo', new.activo,
      'sede_asignada', new.sede_asignada,
      'modulos_permitidos', new.modulos_permitidos
    )
  );
  return new;
end;
$$;

-- 3b. Helper seguro para parsear UUIDs en respaldos/Excel sin fallar si viene texto no-UUID
create or replace function private.safe_uuid(p_texto text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when trim(coalesce(p_texto, '')) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then trim(p_texto)::uuid
    else null::uuid
  end;
$$;

-- 4. RPC para marcar el tutorial de bienvenida como completado u omitido
create or replace function public.marcar_tutorial_usuario(
  p_completado boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Sesión requerida para guardar estado del tutorial.';
  end if;

  update public.perfiles
  set tutorial_completado = coalesce(p_completado, true),
      actualizado_en = now()
  where id = v_uid;
end;
$$;

revoke execute on function public.marcar_tutorial_usuario(boolean) from public, anon;
grant execute on function public.marcar_tutorial_usuario(boolean) to authenticated;

-- 5. RPC Solo Admin: registrar exportación de respaldo y actualizar recordatorio de 7 días
create or replace function public.registrar_evento_respaldo(
  p_accion text,
  p_formato text,
  p_secciones text[],
  p_total_registros integer,
  p_hash_sha256 text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_nombre text := 'Administrador';
  v_es_completo boolean := false;
  v_now timestamptz := now();
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo los administradores pueden registrar respaldos integrales.';
  end if;

  select coalesce(nullif(trim(nombre), ''), email, 'Administrador')
    into v_nombre
  from public.perfiles
  where id = v_uid;

  v_es_completo :=
    coalesce(p_accion, '') = 'exportar_respaldo'
    and (
      'todo' = any(coalesce(p_secciones, array[]::text[]))
      or coalesce(array_length(p_secciones, 1), 0) >= 6
    );

  if v_es_completo then
    insert into public.configuracion_fiscal (id, ultimo_respaldo_en, ultimo_respaldo_por)
    values (1, v_now, v_nombre)
    on conflict (id) do update
      set ultimo_respaldo_en = excluded.ultimo_respaldo_en,
          ultimo_respaldo_por = excluded.ultimo_respaldo_por;
  end if;

  perform private.registrar_auditoria(
    'sistema',
    coalesce(nullif(trim(p_accion), ''), 'exportar_respaldo'),
    'respaldo',
    null,
    upper(coalesce(nullif(trim(p_formato), ''), 'JSON')),
    'Respaldo ' || case when v_es_completo then 'completo' else 'por secciones' end
      || ' (' || upper(coalesce(p_formato, 'JSON')) || ') · '
      || coalesce(p_total_registros, 0)::text || ' registro(s)',
    '',
    null,
    jsonb_build_object(
      'formato', p_formato,
      'secciones', coalesce(to_jsonb(p_secciones), '[]'::jsonb),
      'total_registros', coalesce(p_total_registros, 0),
      'sha256', nullif(trim(coalesce(p_hash_sha256, '')), '')
    )
  );

  return jsonb_build_object(
    'ok', true,
    'fecha', v_now,
    'respaldo_completo', v_es_completo
  );
end;
$$;

revoke execute on function public.registrar_evento_respaldo(text, text, text[], integer, text) from public, anon;
grant execute on function public.registrar_evento_respaldo(text, text, text[], integer, text) to authenticated;

-- 6. RPC Solo Admin: Restaurar respaldo integral por Fusión Segura (UPSERT) sin borrar historial
create or replace function public.restaurar_respaldo_integral(
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_sede_default text := 'S01';
  v_elem jsonb;
  v_id uuid;
  v_target_id uuid;
  v_art_id uuid;
  v_alm_id uuid;
  v_alm_dest_id uuid;
  v_cli_id uuid;
  v_mov_id uuid;
  v_sol_id uuid;
  v_pre_id uuid;
  v_usr_id uuid;
  v_apr_id uuid;
  v_anu_id uuid;

  v_c_config integer := 0;
  v_c_alm integer := 0;
  v_c_rem integer := 0;
  v_c_cli integer := 0;
  v_c_art integer := 0;
  v_c_stk integer := 0;
  v_c_mov integer := 0;
  v_c_movd integer := 0;
  v_c_sol integer := 0;
  v_c_sold integer := 0;
  v_c_pre integer := 0;
  v_c_pred integer := 0;
  v_c_etq integer := 0;
  v_c_con integer := 0;
  v_resumen jsonb;
begin
  if v_uid is null or not (select private.es_admin()) then
    raise exception 'Solo los administradores pueden restaurar respaldos del sistema.';
  end if;

  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'El paquete de respaldo tiene un formato inválido.';
  end if;

  select coalesce((select sede from public.almacenes order by creado_en asc limit 1), 'S01')
    into v_sede_default;

  -- Evitar inundar auditoria_eventos durante fusión masiva; se grabará un resumen único al final
  perform set_config('app.en_restauracion_respaldo', 'true', true);

  -- 1) configuracion_fiscal
  if p_payload ? 'configuracion_fiscal' then
    if jsonb_typeof(p_payload -> 'configuracion_fiscal') = 'array' then
      v_elem := (p_payload -> 'configuracion_fiscal') -> 0;
    elsif jsonb_typeof(p_payload -> 'configuracion_fiscal') = 'object' then
      v_elem := p_payload -> 'configuracion_fiscal';
    else
      v_elem := null;
    end if;

    if v_elem is not null then
      insert into public.configuracion_fiscal (id, tasa_bcv, fecha_lista_precios)
      values (
        1,
        greatest(0, coalesce(nullif(trim(v_elem ->> 'tasa_bcv'), '')::numeric, 0)),
        coalesce(v_elem ->> 'fecha_lista_precios', '')
      )
      on conflict (id) do update
        set tasa_bcv = excluded.tasa_bcv,
            fecha_lista_precios = case
              when excluded.fecha_lista_precios <> '' then excluded.fecha_lista_precios
              else public.configuracion_fiscal.fecha_lista_precios
            end,
            actualizado_en = now();
      v_c_config := 1;
    end if;
  end if;

  -- 2) almacenes
  if jsonb_typeof(p_payload -> 'almacenes') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'almacenes')
    loop
      if nullif(trim(coalesce(v_elem ->> 'codigo', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      select id into v_target_id
      from public.almacenes
      where codigo = upper(trim(v_elem ->> 'codigo'))
      limit 1;

      if v_target_id is not null then
        update public.almacenes
        set nombre = coalesce(nullif(trim(v_elem ->> 'nombre'), ''), nombre),
            sede = coalesce(nullif(trim(v_elem ->> 'sede'), ''), sede),
            activo = coalesce((v_elem ->> 'activo')::boolean, activo)
        where id = v_target_id;
      else
        insert into public.almacenes (id, codigo, nombre, sede, activo)
        values (
          coalesce(v_id, gen_random_uuid()),
          upper(trim(v_elem ->> 'codigo')),
          coalesce(nullif(trim(v_elem ->> 'nombre'), ''), upper(trim(v_elem ->> 'codigo'))),
          coalesce(nullif(trim(v_elem ->> 'sede'), ''), v_sede_default),
          coalesce((v_elem ->> 'activo')::boolean, true)
        )
        on conflict (id) do update
          set codigo = excluded.codigo,
              nombre = excluded.nombre,
              sede = excluded.sede,
              activo = excluded.activo;
      end if;
      v_c_alm := v_c_alm + 1;
    end loop;
  end if;

  -- 3) perfiles_remitente
  if jsonb_typeof(p_payload -> 'perfiles_remitente') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'perfiles_remitente')
    loop
      if nullif(trim(coalesce(v_elem ->> 'etiqueta', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      select id into v_target_id
      from public.perfiles_remitente
      where etiqueta = trim(v_elem ->> 'etiqueta')
      limit 1;

      if v_target_id is not null then
        update public.perfiles_remitente
        set nombre = coalesce(nullif(trim(v_elem ->> 'nombre'), ''), nombre),
            rif = coalesce(v_elem ->> 'rif', rif),
            telefono = coalesce(v_elem ->> 'telefono', telefono),
            direccion = coalesce(v_elem ->> 'direccion', direccion),
            qr_url = coalesce(v_elem ->> 'qr_url', qr_url),
            es_default = coalesce((v_elem ->> 'es_default')::boolean, es_default),
            activo = coalesce((v_elem ->> 'activo')::boolean, activo),
            sede = coalesce(nullif(trim(v_elem ->> 'sede'), ''), sede),
            actualizado_en = now()
        where id = v_target_id;
      else
        insert into public.perfiles_remitente (
          id, etiqueta, nombre, rif, telefono, direccion, qr_url, es_default, activo, sede
        )
        values (
          coalesce(v_id, gen_random_uuid()),
          trim(v_elem ->> 'etiqueta'),
          coalesce(nullif(trim(v_elem ->> 'nombre'), ''), trim(v_elem ->> 'etiqueta')),
          coalesce(v_elem ->> 'rif', ''),
          coalesce(v_elem ->> 'telefono', ''),
          coalesce(v_elem ->> 'direccion', ''),
          coalesce(v_elem ->> 'qr_url', ''),
          coalesce((v_elem ->> 'es_default')::boolean, false),
          coalesce((v_elem ->> 'activo')::boolean, true),
          coalesce(nullif(trim(v_elem ->> 'sede'), ''), v_sede_default)
        )
        on conflict (id) do update
          set etiqueta = excluded.etiqueta,
              nombre = excluded.nombre,
              rif = excluded.rif,
              telefono = excluded.telefono,
              direccion = excluded.direccion,
              qr_url = excluded.qr_url,
              es_default = excluded.es_default,
              activo = excluded.activo,
              sede = excluded.sede,
              actualizado_en = now();
      end if;
      v_c_rem := v_c_rem + 1;
    end loop;
  end if;

  -- 4) clientes
  if jsonb_typeof(p_payload -> 'clientes') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'clientes')
    loop
      if nullif(trim(coalesce(v_elem ->> 'nombre', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      v_target_id := null;
      if v_id is not null and exists (select 1 from public.clientes where id = v_id) then
        v_target_id := v_id;
      elsif nullif(trim(coalesce(v_elem ->> 'rif_cedula', '')), '') is not null then
        select id into v_target_id
        from public.clientes
        where upper(trim(rif_cedula)) = upper(trim(v_elem ->> 'rif_cedula'))
        limit 1;
      end if;

      if v_target_id is not null then
        update public.clientes
        set rif_cedula = coalesce(v_elem ->> 'rif_cedula', rif_cedula),
            nombre = trim(v_elem ->> 'nombre'),
            telefono = coalesce(v_elem ->> 'telefono', telefono),
            ciudad = coalesce(v_elem ->> 'ciudad', ciudad),
            direccion = coalesce(v_elem ->> 'direccion', direccion),
            activo = coalesce((v_elem ->> 'activo')::boolean, activo),
            actualizado_en = now()
        where id = v_target_id;
      else
        insert into public.clientes (id, rif_cedula, nombre, telefono, ciudad, direccion, activo)
        values (
          coalesce(v_id, gen_random_uuid()),
          coalesce(v_elem ->> 'rif_cedula', ''),
          trim(v_elem ->> 'nombre'),
          coalesce(v_elem ->> 'telefono', ''),
          coalesce(v_elem ->> 'ciudad', ''),
          coalesce(v_elem ->> 'direccion', ''),
          coalesce((v_elem ->> 'activo')::boolean, true)
        );
      end if;
      v_c_cli := v_c_cli + 1;
    end loop;
  end if;

  -- 5) articulos
  if jsonb_typeof(p_payload -> 'articulos') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'articulos')
    loop
      if nullif(trim(coalesce(v_elem ->> 'codigo_base', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      select id into v_target_id
      from public.articulos
      where upper(codigo_base) = upper(trim(v_elem ->> 'codigo_base'))
      limit 1;

      if v_target_id is not null then
        update public.articulos
        set descripcion = coalesce(nullif(trim(v_elem ->> 'descripcion'), ''), descripcion),
            nombres_alternos = coalesce(v_elem ->> 'nombres_alternos', nombres_alternos),
            caracteristicas = coalesce(v_elem ->> 'caracteristicas', caracteristicas),
            observaciones = coalesce(v_elem ->> 'observaciones', observaciones),
            precio_ref = coalesce(nullif(trim(v_elem ->> 'precio_ref'), '')::numeric, precio_ref),
            aplica_iva = coalesce((v_elem ->> 'aplica_iva')::boolean, aplica_iva),
            imagen_url = coalesce(nullif(trim(coalesce(v_elem ->> 'imagen_url', '')), ''), imagen_url),
            unidad = coalesce(nullif(trim(v_elem ->> 'unidad'), ''), unidad),
            activo = coalesce((v_elem ->> 'activo')::boolean, activo),
            actualizado_en = now()
        where id = v_target_id;
      else
        insert into public.articulos (
          id, codigo_base, descripcion, nombres_alternos, caracteristicas,
          observaciones, precio_ref, aplica_iva, imagen_url, unidad, activo
        )
        values (
          coalesce(v_id, gen_random_uuid()),
          upper(trim(v_elem ->> 'codigo_base')),
          coalesce(nullif(trim(v_elem ->> 'descripcion'), ''), upper(trim(v_elem ->> 'codigo_base'))),
          coalesce(v_elem ->> 'nombres_alternos', ''),
          coalesce(v_elem ->> 'caracteristicas', ''),
          coalesce(v_elem ->> 'observaciones', ''),
          coalesce(nullif(trim(v_elem ->> 'precio_ref'), '')::numeric, 0),
          coalesce((v_elem ->> 'aplica_iva')::boolean, false),
          nullif(trim(coalesce(v_elem ->> 'imagen_url', '')), ''),
          coalesce(nullif(trim(v_elem ->> 'unidad'), ''), 'UNI'),
          coalesce((v_elem ->> 'activo')::boolean, true)
        )
        on conflict (id) do update
          set codigo_base = excluded.codigo_base,
              descripcion = excluded.descripcion,
              nombres_alternos = excluded.nombres_alternos,
              caracteristicas = excluded.caracteristicas,
              observaciones = excluded.observaciones,
              precio_ref = excluded.precio_ref,
              aplica_iva = excluded.aplica_iva,
              imagen_url = coalesce(excluded.imagen_url, public.articulos.imagen_url),
              unidad = excluded.unidad,
              activo = excluded.activo,
              actualizado_en = now();
      end if;
      v_c_art := v_c_art + 1;
    end loop;
  end if;

  -- 6) stock_almacen
  if jsonb_typeof(p_payload -> 'stock_almacen') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'stock_almacen')
    loop
      v_art_id := null;
      v_id := private.safe_uuid(v_elem ->> 'articulo_id');
      if v_id is not null and exists (select 1 from public.articulos where id = v_id) then
        v_art_id := v_id;
      elsif nullif(trim(coalesce(v_elem ->> 'articulo_codigo', v_elem ->> 'codigo_base', '')), '') is not null then
        select id into v_art_id
        from public.articulos
        where upper(codigo_base) = upper(trim(coalesce(v_elem ->> 'articulo_codigo', v_elem ->> 'codigo_base')))
        limit 1;
      end if;

      v_alm_id := null;
      v_id := private.safe_uuid(v_elem ->> 'almacen_id');
      if v_id is not null and exists (select 1 from public.almacenes where id = v_id) then
        v_alm_id := v_id;
      elsif nullif(trim(coalesce(v_elem ->> 'almacen_codigo', '')), '') is not null then
        select id into v_alm_id
        from public.almacenes
        where upper(codigo) = upper(trim(v_elem ->> 'almacen_codigo'))
        limit 1;
      end if;

      if v_art_id is null or v_alm_id is null then
        continue;
      end if;

      insert into public.stock_almacen (articulo_id, almacen_id, cantidad, ubicacion, stock_minimo)
      values (
        v_art_id,
        v_alm_id,
        coalesce(nullif(trim(v_elem ->> 'cantidad'), '')::integer, 0),
        coalesce(v_elem ->> 'ubicacion', ''),
        greatest(0, coalesce(nullif(trim(v_elem ->> 'stock_minimo'), '')::integer, 0))
      )
      on conflict (articulo_id, almacen_id) do update
        set cantidad = excluded.cantidad,
            ubicacion = excluded.ubicacion,
            stock_minimo = excluded.stock_minimo,
            actualizado_en = now();
      v_c_stk := v_c_stk + 1;
    end loop;
  end if;

  -- 7) movimientos
  if jsonb_typeof(p_payload -> 'movimientos') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'movimientos')
    loop
      v_id := private.safe_uuid(v_elem ->> 'id');
      if v_id is null then
        continue;
      end if;

      v_alm_id := private.safe_uuid(v_elem ->> 'almacen_origen_id');
      if v_alm_id is not null and not exists (select 1 from public.almacenes where id = v_alm_id) then
        v_alm_id := null;
      end if;
      if v_alm_id is null and nullif(trim(coalesce(v_elem ->> 'almacen_origen_codigo', '')), '') is not null then
        select id into v_alm_id
        from public.almacenes
        where upper(codigo) = upper(trim(v_elem ->> 'almacen_origen_codigo'))
        limit 1;
      end if;

      v_alm_dest_id := private.safe_uuid(v_elem ->> 'almacen_destino_id');
      if v_alm_dest_id is not null and not exists (select 1 from public.almacenes where id = v_alm_dest_id) then
        v_alm_dest_id := null;
      end if;
      if v_alm_dest_id is null and nullif(trim(coalesce(v_elem ->> 'almacen_destino_codigo', '')), '') is not null then
        select id into v_alm_dest_id
        from public.almacenes
        where upper(codigo) = upper(trim(v_elem ->> 'almacen_destino_codigo'))
        limit 1;
      end if;

      v_cli_id := private.safe_uuid(v_elem ->> 'cliente_id');
      if v_cli_id is not null and not exists (select 1 from public.clientes where id = v_cli_id) then
        v_cli_id := null;
      end if;

      v_usr_id := private.safe_uuid(v_elem ->> 'usuario_id');
      if v_usr_id is null or not exists (select 1 from public.perfiles where id = v_usr_id) then
        v_usr_id := v_uid;
      end if;

      v_anu_id := private.safe_uuid(v_elem ->> 'anulado_por');
      if v_anu_id is not null and not exists (select 1 from public.perfiles where id = v_anu_id) then
        v_anu_id := v_uid;
      end if;

      insert into public.movimientos (
        id, tipo, tipo_documento, estado, correlativo_profit, documento_anterior,
        cliente_id, almacen_origen_id, almacen_destino_id, usuario_id, nota,
        fecha, id_externo, anulado_por, anulado_en, motivo_anulacion
      )
      values (
        v_id,
        case when lower(coalesce(v_elem ->> 'tipo', '')) in ('entrada','salida','traslado','ajuste')
          then lower(v_elem ->> 'tipo') else 'ajuste' end,
        case when lower(coalesce(v_elem ->> 'tipo_documento', '')) in ('factura','nota_entrega','traslado','ajuste','otro')
          then lower(v_elem ->> 'tipo_documento') else 'otro' end,
        case when lower(coalesce(v_elem ->> 'estado', '')) in ('activo','anulado')
          then lower(v_elem ->> 'estado') else 'activo' end,
        coalesce(v_elem ->> 'correlativo_profit', ''),
        coalesce(v_elem ->> 'documento_anterior', ''),
        v_cli_id,
        v_alm_id,
        v_alm_dest_id,
        v_usr_id,
        coalesce(v_elem ->> 'nota', ''),
        coalesce(nullif(trim(coalesce(v_elem ->> 'fecha', '')), '')::timestamptz, now()),
        nullif(trim(coalesce(v_elem ->> 'id_externo', '')), ''),
        v_anu_id,
        nullif(trim(coalesce(v_elem ->> 'anulado_en', '')), '')::timestamptz,
        coalesce(v_elem ->> 'motivo_anulacion', '')
      )
      on conflict (id) do update
        set tipo_documento = excluded.tipo_documento,
            estado = excluded.estado,
            correlativo_profit = excluded.correlativo_profit,
            documento_anterior = excluded.documento_anterior,
            nota = excluded.nota,
            anulado_por = excluded.anulado_por,
            anulado_en = excluded.anulado_en,
            motivo_anulacion = excluded.motivo_anulacion;
      v_c_mov := v_c_mov + 1;
    end loop;
  end if;

  -- 8) movimientos_detalle
  if jsonb_typeof(p_payload -> 'movimientos_detalle') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'movimientos_detalle')
    loop
      v_id := private.safe_uuid(v_elem ->> 'id');
      v_mov_id := private.safe_uuid(v_elem ->> 'movimiento_id');
      if v_mov_id is null or not exists (select 1 from public.movimientos where id = v_mov_id) then
        continue;
      end if;

      v_art_id := private.safe_uuid(v_elem ->> 'articulo_id');
      if v_art_id is null or not exists (select 1 from public.articulos where id = v_art_id) then
        if nullif(trim(coalesce(v_elem ->> 'articulo_codigo', v_elem ->> 'codigo_base', '')), '') is not null then
          select id into v_art_id
          from public.articulos
          where upper(codigo_base) = upper(trim(coalesce(v_elem ->> 'articulo_codigo', v_elem ->> 'codigo_base')))
          limit 1;
        else
          v_art_id := null;
        end if;
      end if;

      if v_art_id is null then
        continue;
      end if;

      insert into public.movimientos_detalle (
        id, movimiento_id, articulo_id, cantidad, stock_anterior, stock_nuevo, id_externo
      )
      values (
        coalesce(v_id, gen_random_uuid()),
        v_mov_id,
        v_art_id,
        coalesce(nullif(trim(v_elem ->> 'cantidad'), '')::integer, 0),
        coalesce(nullif(trim(v_elem ->> 'stock_anterior'), '')::integer, 0),
        coalesce(nullif(trim(v_elem ->> 'stock_nuevo'), '')::integer, 0),
        nullif(trim(coalesce(v_elem ->> 'id_externo', '')), '')
      )
      on conflict (id) do nothing;
      v_c_movd := v_c_movd + 1;
    end loop;
  end if;

  -- 9) solicitudes
  if jsonb_typeof(p_payload -> 'solicitudes') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'solicitudes')
    loop
      if nullif(trim(coalesce(v_elem ->> 'correlativo', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      v_usr_id := private.safe_uuid(v_elem ->> 'solicitado_por');
      if v_usr_id is null or not exists (select 1 from public.perfiles where id = v_usr_id) then
        v_usr_id := v_uid;
      end if;
      v_apr_id := private.safe_uuid(v_elem ->> 'aprobado_por');
      if v_apr_id is not null and not exists (select 1 from public.perfiles where id = v_apr_id) then
        v_apr_id := v_uid;
      end if;
      v_alm_id := private.safe_uuid(v_elem ->> 'almacen_origen_id');
      if v_alm_id is not null and not exists (select 1 from public.almacenes where id = v_alm_id) then
        v_alm_id := null;
      end if;
      v_alm_dest_id := private.safe_uuid(v_elem ->> 'almacen_destino_id');
      if v_alm_dest_id is not null and not exists (select 1 from public.almacenes where id = v_alm_dest_id) then
        v_alm_dest_id := null;
      end if;

      select id into v_target_id
      from public.solicitudes
      where correlativo = trim(v_elem ->> 'correlativo')
      limit 1;

      if v_target_id is not null then
        update public.solicitudes
        set estado = coalesce(nullif(trim(v_elem ->> 'estado'), ''), estado),
            correlativo_profit = coalesce(v_elem ->> 'correlativo_profit', correlativo_profit),
            motivo = coalesce(v_elem ->> 'motivo', motivo),
            aprobado_por = coalesce(v_apr_id, aprobado_por),
            resuelto_en = coalesce(nullif(trim(coalesce(v_elem ->> 'resuelto_en', '')), '')::timestamptz, resuelto_en)
        where id = v_target_id;
      else
        insert into public.solicitudes (
          id, correlativo, tipo, estado, almacen_origen_id, almacen_destino_id,
          solicitado_por, aprobado_por, motivo, correlativo_profit, documento_origen,
          cliente_referencia, fecha, resuelto_en
        )
        values (
          coalesce(v_id, gen_random_uuid()),
          trim(v_elem ->> 'correlativo'),
          case when lower(coalesce(v_elem ->> 'tipo', '')) in ('traslado','ajuste')
            then lower(v_elem ->> 'tipo') else 'traslado' end,
          case when lower(coalesce(v_elem ->> 'estado', '')) in ('pendiente','aprobada','rechazada')
            then lower(v_elem ->> 'estado') else 'pendiente' end,
          v_alm_id,
          v_alm_dest_id,
          v_usr_id,
          v_apr_id,
          coalesce(v_elem ->> 'motivo', ''),
          coalesce(v_elem ->> 'correlativo_profit', ''),
          coalesce(v_elem ->> 'documento_origen', ''),
          coalesce(v_elem ->> 'cliente_referencia', ''),
          coalesce(nullif(trim(coalesce(v_elem ->> 'fecha', '')), '')::timestamptz, now()),
          nullif(trim(coalesce(v_elem ->> 'resuelto_en', '')), '')::timestamptz
        )
        on conflict (id) do update
          set estado = excluded.estado,
              correlativo_profit = excluded.correlativo_profit,
              motivo = excluded.motivo,
              aprobado_por = excluded.aprobado_por,
              resuelto_en = excluded.resuelto_en;
      end if;
      v_c_sol := v_c_sol + 1;
    end loop;
  end if;

  -- 10) solicitudes_detalle
  if jsonb_typeof(p_payload -> 'solicitudes_detalle') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'solicitudes_detalle')
    loop
      v_id := private.safe_uuid(v_elem ->> 'id');
      v_sol_id := private.safe_uuid(v_elem ->> 'solicitud_id');
      if v_sol_id is null or not exists (select 1 from public.solicitudes where id = v_sol_id) then
        if nullif(trim(coalesce(v_elem ->> 'solicitud_correlativo', '')), '') is not null then
          select id into v_sol_id
          from public.solicitudes
          where correlativo = trim(v_elem ->> 'solicitud_correlativo')
          limit 1;
        else
          v_sol_id := null;
        end if;
      end if;

      v_art_id := private.safe_uuid(v_elem ->> 'articulo_id');
      if v_art_id is null or not exists (select 1 from public.articulos where id = v_art_id) then
        if nullif(trim(coalesce(v_elem ->> 'articulo_codigo', '')), '') is not null then
          select id into v_art_id
          from public.articulos
          where upper(codigo_base) = upper(trim(v_elem ->> 'articulo_codigo'))
          limit 1;
        else
          v_art_id := null;
        end if;
      end if;

      if v_sol_id is null or v_art_id is null then
        continue;
      end if;

      insert into public.solicitudes_detalle (id, solicitud_id, articulo_id, cantidad)
      values (
        coalesce(v_id, gen_random_uuid()),
        v_sol_id,
        v_art_id,
        coalesce(nullif(trim(v_elem ->> 'cantidad'), '')::integer, 0)
      )
      on conflict (id) do nothing;
      v_c_sold := v_c_sold + 1;
    end loop;
  end if;

  -- 11) presupuestos
  if jsonb_typeof(p_payload -> 'presupuestos') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'presupuestos')
    loop
      if nullif(trim(coalesce(v_elem ->> 'numero', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      v_usr_id := private.safe_uuid(v_elem ->> 'usuario_id');
      if v_usr_id is null or not exists (select 1 from public.perfiles where id = v_usr_id) then
        v_usr_id := v_uid;
      end if;
      v_cli_id := private.safe_uuid(v_elem ->> 'cliente_id');
      if v_cli_id is not null and not exists (select 1 from public.clientes where id = v_cli_id) then
        v_cli_id := null;
      end if;

      select id into v_target_id
      from public.presupuestos
      where numero = trim(v_elem ->> 'numero')
      limit 1;

      if v_target_id is not null then
        update public.presupuestos
        set cliente_nombre = coalesce(v_elem ->> 'cliente_nombre', cliente_nombre),
            cliente_rif = coalesce(v_elem ->> 'cliente_rif', cliente_rif),
            cliente_telefono = coalesce(v_elem ->> 'cliente_telefono', cliente_telefono),
            total = coalesce(nullif(trim(v_elem ->> 'total'), '')::numeric, total),
            actualizado_en = now()
        where id = v_target_id;
      else
        insert into public.presupuestos (
          id, numero, cliente_id, cliente_nombre, cliente_rif, cliente_telefono,
          moneda, tasa_cambio, iva_porcentaje, descuento_porcentaje,
          subtotal, descuento_monto, iva_monto, monto_exento, base_imponible,
          aplicar_igtf, igtf_porcentaje, igtf_monto, total, validez_dias,
          condiciones, usuario_id
        )
        values (
          coalesce(v_id, gen_random_uuid()),
          trim(v_elem ->> 'numero'),
          v_cli_id,
          coalesce(v_elem ->> 'cliente_nombre', ''),
          coalesce(v_elem ->> 'cliente_rif', ''),
          coalesce(v_elem ->> 'cliente_telefono', ''),
          coalesce(nullif(trim(v_elem ->> 'moneda'), ''), 'USD'),
          coalesce(nullif(trim(v_elem ->> 'tasa_cambio'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'iva_porcentaje'), '')::numeric, 16),
          coalesce(nullif(trim(v_elem ->> 'descuento_porcentaje'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'subtotal'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'descuento_monto'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'iva_monto'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'monto_exento'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'base_imponible'), '')::numeric, 0),
          coalesce((v_elem ->> 'aplicar_igtf')::boolean, false),
          coalesce(nullif(trim(v_elem ->> 'igtf_porcentaje'), '')::numeric, 3),
          coalesce(nullif(trim(v_elem ->> 'igtf_monto'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'total'), '')::numeric, 0),
          coalesce(nullif(trim(v_elem ->> 'validez_dias'), '')::integer, 5),
          coalesce(v_elem ->> 'condiciones', ''),
          v_usr_id
        )
        on conflict (id) do nothing;
      end if;
      v_c_pre := v_c_pre + 1;
    end loop;
  end if;

  -- 12) presupuestos_detalle
  if jsonb_typeof(p_payload -> 'presupuestos_detalle') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'presupuestos_detalle')
    loop
      v_id := private.safe_uuid(v_elem ->> 'id');
      v_pre_id := private.safe_uuid(v_elem ->> 'presupuesto_id');
      if v_pre_id is null or not exists (select 1 from public.presupuestos where id = v_pre_id) then
        if nullif(trim(coalesce(v_elem ->> 'presupuesto_numero', '')), '') is not null then
          select id into v_pre_id
          from public.presupuestos
          where numero = trim(v_elem ->> 'presupuesto_numero')
          limit 1;
        else
          v_pre_id := null;
        end if;
      end if;
      if v_pre_id is null then
        continue;
      end if;

      v_art_id := private.safe_uuid(v_elem ->> 'articulo_id');
      if v_art_id is not null and not exists (select 1 from public.articulos where id = v_art_id) then
        v_art_id := null;
      end if;

      insert into public.presupuestos_detalle (
        id, presupuesto_id, articulo_id, orden, codigo, descripcion,
        unidad, cantidad, precio_unitario, subtotal, aplica_iva
      )
      values (
        coalesce(v_id, gen_random_uuid()),
        v_pre_id,
        v_art_id,
        coalesce(nullif(trim(v_elem ->> 'orden'), '')::integer, 0),
        coalesce(v_elem ->> 'codigo', ''),
        coalesce(nullif(trim(v_elem ->> 'descripcion'), ''), 'Ítem'),
        coalesce(nullif(trim(v_elem ->> 'unidad'), ''), 'UNI'),
        coalesce(nullif(trim(v_elem ->> 'cantidad'), '')::numeric, 1),
        coalesce(nullif(trim(v_elem ->> 'precio_unitario'), '')::numeric, 0),
        coalesce(nullif(trim(v_elem ->> 'subtotal'), '')::numeric, 0),
        coalesce((v_elem ->> 'aplica_iva')::boolean, false)
      )
      on conflict (id) do nothing;
      v_c_pred := v_c_pred + 1;
    end loop;
  end if;

  -- 13) etiquetas_envio
  if jsonb_typeof(p_payload -> 'etiquetas_envio') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'etiquetas_envio')
    loop
      if nullif(trim(coalesce(v_elem ->> 'tracking', '')), '') is null then
        continue;
      end if;

      v_id := private.safe_uuid(v_elem ->> 'id');
      v_usr_id := private.safe_uuid(v_elem ->> 'usuario_id');
      if v_usr_id is not null and not exists (select 1 from public.perfiles where id = v_usr_id) then
        v_usr_id := v_uid;
      end if;
      v_cli_id := private.safe_uuid(v_elem ->> 'cliente_id');
      if v_cli_id is not null and not exists (select 1 from public.clientes where id = v_cli_id) then
        v_cli_id := null;
      end if;
      v_mov_id := private.safe_uuid(v_elem ->> 'movimiento_id');
      if v_mov_id is not null and not exists (select 1 from public.movimientos where id = v_mov_id) then
        v_mov_id := null;
      end if;

      select id into v_target_id
      from public.etiquetas_envio
      where tracking = trim(v_elem ->> 'tracking')
      limit 1;

      if v_target_id is not null then
        update public.etiquetas_envio
        set estado = coalesce(nullif(trim(v_elem ->> 'estado'), ''), estado),
            eliminado = coalesce((v_elem ->> 'eliminado')::boolean, eliminado),
            nota = coalesce(v_elem ->> 'nota', nota),
            actualizado_en = now()
        where id = v_target_id;
      else
        insert into public.etiquetas_envio (
          id, correlativo, tracking, tipo_envio, agencia, formato,
          rem_nombre, rem_rif, rem_telefono, rem_direccion, qr_url,
          dest_nombre, dest_cedula, dest_telefono, dest_ciudad, dest_direccion,
          bultos, peso, pedido, fecha, nota, fragil, lado_arriba,
          mostrar_qr, mostrar_barcode, tipo_codigo, estado, eliminado,
          cliente_id, movimiento_id, usuario_id
        )
        values (
          coalesce(v_id, gen_random_uuid()),
          coalesce(nullif(trim(v_elem ->> 'correlativo'), '')::integer, 1),
          trim(v_elem ->> 'tracking'),
          coalesce(nullif(trim(v_elem ->> 'tipo_envio'), ''), 'EvR'),
          coalesce(v_elem ->> 'agencia', ''),
          coalesce(nullif(trim(v_elem ->> 'formato'), ''), '16:9'),
          coalesce(v_elem ->> 'rem_nombre', ''),
          coalesce(v_elem ->> 'rem_rif', ''),
          coalesce(v_elem ->> 'rem_telefono', ''),
          coalesce(v_elem ->> 'rem_direccion', ''),
          coalesce(v_elem ->> 'qr_url', ''),
          coalesce(nullif(trim(v_elem ->> 'dest_nombre'), ''), 'Destinatario'),
          coalesce(v_elem ->> 'dest_cedula', ''),
          coalesce(v_elem ->> 'dest_telefono', ''),
          coalesce(v_elem ->> 'dest_ciudad', ''),
          coalesce(v_elem ->> 'dest_direccion', ''),
          greatest(1, coalesce(nullif(trim(v_elem ->> 'bultos'), '')::integer, 1)),
          coalesce(v_elem ->> 'peso', ''),
          coalesce(v_elem ->> 'pedido', ''),
          coalesce(v_elem ->> 'fecha', ''),
          coalesce(v_elem ->> 'nota', ''),
          coalesce((v_elem ->> 'fragil')::boolean, true),
          coalesce((v_elem ->> 'lado_arriba')::boolean, true),
          coalesce((v_elem ->> 'mostrar_qr')::boolean, true),
          coalesce((v_elem ->> 'mostrar_barcode')::boolean, true),
          coalesce(nullif(trim(v_elem ->> 'tipo_codigo'), ''), 'CODE128'),
          coalesce(nullif(trim(v_elem ->> 'estado'), ''), 'Emitida'),
          coalesce((v_elem ->> 'eliminado')::boolean, false),
          v_cli_id,
          v_mov_id,
          v_usr_id
        )
        on conflict (id) do nothing;
      end if;
      v_c_etq := v_c_etq + 1;
    end loop;
  end if;

  -- 14) conciliaciones_profit
  if jsonb_typeof(p_payload -> 'conciliaciones_profit') = 'array' then
    for v_elem in select value from jsonb_array_elements(p_payload -> 'conciliaciones_profit')
    loop
      if nullif(trim(coalesce(v_elem ->> 'archivo_nombre', '')), '') is null then
        continue;
      end if;
      v_id := private.safe_uuid(v_elem ->> 'id');
      v_usr_id := private.safe_uuid(v_elem ->> 'usuario_id');
      if v_usr_id is null or not exists (select 1 from public.perfiles where id = v_usr_id) then
        v_usr_id := v_uid;
      end if;
      v_alm_id := private.safe_uuid(v_elem ->> 'almacen_id');
      if v_alm_id is not null and not exists (select 1 from public.almacenes where id = v_alm_id) then
        v_alm_id := null;
      end if;

      insert into public.conciliaciones_profit (
        id, almacen_id, archivo_nombre, fecha_reporte,
        negativos_fiscales, resumen, usuario_id
      )
      values (
        coalesce(v_id, gen_random_uuid()),
        v_alm_id,
        trim(v_elem ->> 'archivo_nombre'),
        coalesce(nullif(trim(coalesce(v_elem ->> 'fecha_reporte', '')), '')::timestamptz, now()),
        coalesce(v_elem -> 'negativos_fiscales', '[]'::jsonb),
        coalesce(v_elem -> 'resumen', '{}'::jsonb),
        v_usr_id
      )
      on conflict (id) do nothing;
      v_c_con := v_c_con + 1;
    end loop;
  end if;

  v_resumen := jsonb_build_object(
    'configuracion_fiscal', v_c_config,
    'almacenes', v_c_alm,
    'perfiles_remitente', v_c_rem,
    'clientes', v_c_cli,
    'articulos', v_c_art,
    'stock_almacen', v_c_stk,
    'movimientos', v_c_mov,
    'movimientos_detalle', v_c_movd,
    'solicitudes', v_c_sol,
    'solicitudes_detalle', v_c_sold,
    'presupuestos', v_c_pre,
    'presupuestos_detalle', v_c_pred,
    'etiquetas_envio', v_c_etq,
    'conciliaciones_profit', v_c_con,
    'total_procesados',
      v_c_config + v_c_alm + v_c_rem + v_c_cli + v_c_art + v_c_stk +
      v_c_mov + v_c_movd + v_c_sol + v_c_sold + v_c_pre + v_c_pred +
      v_c_etq + v_c_con
  );

  perform private.registrar_auditoria(
    'sistema',
    'restaurar_respaldo',
    'respaldo',
    null,
    coalesce(nullif(trim(p_payload ->> 'origen'), ''), 'PAQUETE'),
    'Restauración por fusión segura: ' || (v_resumen ->> 'total_procesados') || ' registro(s) procesados',
    coalesce(p_payload ->> 'motivo', ''),
    null,
    v_resumen
  );

  return v_resumen;
end;
$$;

revoke execute on function public.restaurar_respaldo_integral(jsonb) from public, anon;
grant execute on function public.restaurar_respaldo_integral(jsonb) to authenticated;
