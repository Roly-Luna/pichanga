-- PICHANGA: estado compartido del torneo y permisos
-- Ejecutar en Supabase SQL Editor una sola vez.

create table if not exists public.tournament_state (
  id integer primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.tournament_state (id, data)
values (1, '{"teams":[],"matches":[]}'::jsonb)
on conflict (id) do nothing;

-- Limpia unicamente los tres equipos de ejemplo originales, si aun no fueron editados.
update public.tournament_state
set data = '{"teams":[],"matches":[]}'::jsonb,
    updated_at = now()
where id = 1
  and jsonb_array_length(coalesce(data -> 'teams', '[]'::jsonb)) = 3
  and not exists (
    select 1
    from jsonb_array_elements(coalesce(data -> 'teams', '[]'::jsonb)) as items(team)
    where coalesce(team ->> 'name', '') not in ('Equipo A', 'Equipo B', 'Equipo C')
       or jsonb_array_length(coalesce(team -> 'players', '[]'::jsonb)) > 0
       or coalesce(team ->> 'logo', '') <> ''
  );


alter table public.tournament_state enable row level security;

drop policy if exists "Public can read tournament" on public.tournament_state;
create policy "Public can read tournament"
on public.tournament_state for select to anon, authenticated using (true);

drop policy if exists "Only authenticated admins can update" on public.tournament_state;
create policy "Only authenticated admins can update"
on public.tournament_state for update to authenticated
using (auth.jwt() ->> 'email' = 'pichanga.admin@pichanga.local')
with check (auth.jwt() ->> 'email' = 'pichanga.admin@pichanga.local');

grant select on public.tournament_state to anon, authenticated;
grant update on public.tournament_state to authenticated;

-- Realtime: habilitar public.tournament_state en Database > Replication.
-- Crear manualmente pichanga.admin@pichanga.local en Authentication.
-- Usar una contraseña segura; no usar "123".
