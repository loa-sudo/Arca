-- Fase 1D: Módulo de Presupuestos / Cotizaciones con historial y RLS

create table if not exists public.presupuestos (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  cliente_id uuid references public.clientes(id) on delete set null,
  cliente_nombre text not null default '',
  cliente_rif text not null default '',
  cliente_telefono text not null default '',
  moneda text not null default 'USD' check (moneda in ('USD', 'BS')),
  tasa_cambio numeric(14, 4) not null default 0 check (tasa_cambio >= 0),
  iva_porcentaje numeric(5, 2) not null default 0 check (iva_porcentaje >= 0 and iva_porcentaje <= 100),
  descuento_porcentaje numeric(5, 2) not null default 0 check (descuento_porcentaje >= 0 and descuento_porcentaje <= 100),
  validez_dias integer not null default 5 check (validez_dias >= 0),
  condiciones text not null default '',
  subtotal numeric(14, 2) not null default 0,
  descuento_monto numeric(14, 2) not null default 0,
  iva_monto numeric(14, 2) not null default 0,
  total numeric(14, 2) not null default 0,
  usuario_id uuid not null references public.perfiles(id) on delete restrict,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index if not exists idx_presupuestos_fecha on public.presupuestos (creado_en desc);
create index if not exists idx_presupuestos_cliente on public.presupuestos (cliente_id);
create index if not exists idx_presupuestos_usuario on public.presupuestos (usuario_id);

create table if not exists public.presupuestos_detalle (
  id uuid primary key default gen_random_uuid(),
  presupuesto_id uuid not null references public.presupuestos(id) on delete cascade,
  articulo_id uuid references public.articulos(id) on delete set null,
  orden integer not null default 0,
  codigo text not null default '',
  descripcion text not null,
  unidad text not null default 'UNI',
  cantidad numeric(12, 2) not null check (cantidad > 0),
  precio_unitario numeric(14, 2) not null default 0 check (precio_unitario >= 0),
  subtotal numeric(14, 2) not null default 0
);

create index if not exists idx_pres_detalle_presupuesto on public.presupuestos_detalle (presupuesto_id);
create index if not exists idx_pres_detalle_articulo on public.presupuestos_detalle (articulo_id);

alter table public.presupuestos enable row level security;
alter table public.presupuestos_detalle enable row level security;

create policy presupuestos_select on public.presupuestos for select to authenticated
  using ((select private.es_usuario_activo()));

create policy presupuestos_insert on public.presupuestos for insert to authenticated
  with check ((select private.es_usuario_activo()) and usuario_id = (select auth.uid()));

create policy presupuestos_update on public.presupuestos for update to authenticated
  using (usuario_id = (select auth.uid()) or (select private.es_admin()))
  with check (usuario_id = (select auth.uid()) or (select private.es_admin()));

create policy presupuestos_delete on public.presupuestos for delete to authenticated
  using (usuario_id = (select auth.uid()) or (select private.es_admin()));

create policy pres_detalle_select on public.presupuestos_detalle for select to authenticated
  using ((select private.es_usuario_activo()));

create policy pres_detalle_insert on public.presupuestos_detalle for insert to authenticated
  with check (
    exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_id
        and (p.usuario_id = (select auth.uid()) or (select private.es_admin()))
    )
  );

create policy pres_detalle_update on public.presupuestos_detalle for update to authenticated
  using (
    exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_id
        and (p.usuario_id = (select auth.uid()) or (select private.es_admin()))
    )
  )
  with check (
    exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_id
        and (p.usuario_id = (select auth.uid()) or (select private.es_admin()))
    )
  );

create policy pres_detalle_delete on public.presupuestos_detalle for delete to authenticated
  using (
    exists (
      select 1 from public.presupuestos p
      where p.id = presupuesto_id
        and (p.usuario_id = (select auth.uid()) or (select private.es_admin()))
    )
  );
