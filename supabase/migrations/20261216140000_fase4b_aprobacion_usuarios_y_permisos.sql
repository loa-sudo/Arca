-- Fase 4B: Candado de aprobación para nuevos usuarios (activo = false tras el 1er admin),
-- correo en perfiles y control granular de menús permitidos.

alter table public.perfiles
  add column if not exists email text not null default '',
  add column if not exists modulos_permitidos text[];

update public.perfiles p
set email = coalesce(u.email, '')
from auth.users u
where p.id = u.id
  and (p.email is null or p.email = '');

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_es_primero boolean;
  v_nombre text;
begin
  select not exists (select 1 from public.perfiles) into v_es_primero;
  v_nombre := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
    split_part(coalesce(new.email, 'usuario'), '@', 1)
  );
  insert into public.perfiles (id, nombre, email, rol, activo)
  values (
    new.id,
    v_nombre,
    coalesce(new.email, ''),
    case when v_es_primero then 'admin' else 'consulta' end,
    case when v_es_primero then true else false end
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
