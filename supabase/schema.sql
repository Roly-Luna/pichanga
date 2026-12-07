-- PICHANGA: estado compartido del torneo y permisos
-- Ejecutar en Supabase SQL Editor una sola vez.
create table if not exists public.tournament_state (
  id integer primary key check (id = 1),
  data jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.tournament_state (id, data)
values (1, '{"teams":[{"id":"a","name":"Equipo A","logo":"","players":[]},{"id":"b","name":"Equipo B","logo":"","players":[]},{"id":"c","name":"Equipo C","logo":"","players":[]}],"matches":[{"id":"m1","round":"Jornada 1","home":"a","away":"b","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"m2","round":"Jornada 2","home":"b","away":"c","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"m3","round":"Jornada 3","home":"c","away":"a","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"m4","round":"Jornada 4","home":"b","away":"a","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"m5","round":"Jornada 5","home":"c","away":"b","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"m6","round":"Jornada 6","home":"a","away":"c","played":false,"homeScore":0,"awayScore":0,"events":[]},{"id":"final","round":"Gran final","home":"a","away":"b","played":false,"homeScore":0,","awayScore":0,"events":[]}]}'::jsonb)
on conflict (id) do nothing;
alter table public.tournament_state enable row level security;
drop policy if exists "Public can read tournament" on public.tournament_state;
create policy "Public can read tournament" on public.tournament_state for select to anon, authenticated using (true);
drop policy if exists "Only authenticated admins can update" on public.tournament_state;
create policy "Only authenticated admins can update" on public.tournament_state for update to authenticated using (auth.jwt() ->> 'email' = 'pichanga@pichanga.local') with check (auth.jwt() ->> 'email' = 'pichanga@pichanga.local');
grant select on public.tournament_state to anon, authenticated;
grant update on public.tournament_state to authenticated;
-- Realtime: en Database > Replication, habilita la tabla tournament_state
-- En Authentication, crea manualmente el usuario pichanga@pichanga.local
-- Usa una contraseña segura de al menos 8 caracteres; no uses "123".
