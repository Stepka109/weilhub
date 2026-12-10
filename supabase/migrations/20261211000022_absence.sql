-- =============================================================================
-- WeilHub – absence z Bakalářů (stejné propojení jako známky)
--
-- Poslední stav absence každého studenta jako jeden snímek (JSON).
-- Vidí ho jen jeho majitel – ani admin ani editor. Zapisuje jen server.
-- =============================================================================

create table public.absence_snapshots (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  data        jsonb not null default '{}'::jsonb check (pg_column_size(data) <= 200000),
  updated_at  timestamptz not null default now()
);
alter table public.absence_snapshots enable row level security;
revoke all on public.absence_snapshots from anon;
revoke insert, update, delete on public.absence_snapshots from authenticated;
create policy "absence_snapshots: jen vlastní" on public.absence_snapshots
  for select to authenticated using (user_id = auth.uid());
