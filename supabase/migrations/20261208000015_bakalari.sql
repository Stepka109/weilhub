-- =============================================================================
-- WeilHub – napojení na Bakaláře (znamky.skolahostivar.cz)
-- Změny rozvrhu (odpadá, suplování, akce, volné dny) a domácí úkoly se
-- načítají ze dvou žákovských účtů (skupina S1 a S2). Synchronizace běží na
-- serveru se servisním klíčem; ručně zadané záznamy nikdy nepřepisuje.
-- =============================================================================

-- Odkud záznam pochází: ručně z administrace, nebo z Bakalářů
alter table public.timetable_overrides
  add column source text not null default 'manual' check (source in ('manual', 'bakalari'));
alter table public.timetable_day_overrides
  add column source text not null default 'manual' check (source in ('manual', 'bakalari'));

-- Úkol převzatý z Bakalářů (ID domácího úkolu v Bakalářích)
alter table public.assignments
  add column bakalari_id text unique check (char_length(bakalari_id) <= 100);

-- Úkoly z Bakalářů zveřejnit hned (jinak se uloží jako koncept ke schválení)
alter table public.app_settings
  add column bakalari_autopublish boolean not null default true;

-- Stav synchronizace (jeden řádek) – zámek proti souběhu a výsledek posledního běhu
create table public.bakalari_sync (
  id           boolean primary key default true check (id),
  started_at   timestamptz,
  finished_at  timestamptz,
  ok           boolean,
  message      text check (char_length(message) <= 2000),
  stats        jsonb not null default '{}'::jsonb
);
insert into public.bakalari_sync (id) values (true) on conflict do nothing;

alter table public.bakalari_sync enable row level security;
revoke all on public.bakalari_sync from anon;
revoke insert, update, delete on public.bakalari_sync from authenticated;
create policy "bakalari_sync: čtení" on public.bakalari_sync
  for select to authenticated using (public.is_staff());

-- -----------------------------------------------------------------------------
-- Push upozornění smí odeslat i server (servisní klíč) – změny z Bakalářů.
-- Tělo funkcí odpovídá migraci 11 (upozornění chodí i autorovi).
-- -----------------------------------------------------------------------------
create or replace function public.is_service_role()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    coalesce(
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      nullif(current_setting('request.jwt.claim.role', true), '')
    ) = 'service_role',
    false
  )
$$;

create or replace function public.push_targets(p_topic text, p_group text default null)
returns table (target_endpoint text, target_p256dh text, target_auth text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_staff() or public.is_service_role()) then
    raise exception 'K odeslání upozornění nemáte oprávnění.';
  end if;
  return query
    select s.endpoint, s.p256dh, s.auth
    from public.push_subscriptions s
    join public.profiles p on p.id = s.user_id and p.status = 'approved'
    where p_topic = any (s.topics)
      and (
        p_group is null
        or coalesce(p.preferences ->> 'studyGroup', '') not in ('S1', 'S2')
        or p.preferences ->> 'studyGroup' = p_group
      );
end;
$$;

create or replace function public.push_forget(p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.is_staff() or public.is_service_role()) then
    raise exception 'K této akci nemáte oprávnění.';
  end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints);
end;
$$;

revoke all on function public.push_targets(text, text) from public;
revoke all on function public.push_forget(text[]) from public;
grant execute on function public.push_targets(text, text) to authenticated, service_role;
grant execute on function public.push_forget(text[]) to authenticated, service_role;
