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
