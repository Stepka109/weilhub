-- =============================================================================
-- WeilHub – celý rozvrh z Bakalářů
-- Výchozí (stálý) rozvrh se přebírá ze stálého rozvrhu v Bakalářích a týdny
-- z aktuálního rozvrhu. Před prvním přepsáním výchozího rozvrhu se uloží
-- záloha; tady se eviduje, které týdny se kdy načetly.
-- =============================================================================

alter table public.bakalari_sync
  add column slots_backup jsonb,
  add column slots_backup_at timestamptz,
  add column base_synced_at timestamptz;

-- Týdny načtené z aktuálního rozvrhu Bakalářů (i ty otevřené v kalendáři)
create table public.bakalari_weeks (
  week_start  date primary key check (extract(isodow from week_start) = 1),
  synced_at   timestamptz not null default now(),
  cycle_week  text check (cycle_week ~ '^[A-Z]$')
);

alter table public.bakalari_weeks enable row level security;
revoke all on public.bakalari_weeks from anon;
revoke insert, update, delete on public.bakalari_weeks from authenticated;
create policy "bakalari_weeks: čtení" on public.bakalari_weeks
  for select to authenticated using (public.is_approved());
