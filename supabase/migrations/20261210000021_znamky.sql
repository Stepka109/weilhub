-- =============================================================================
-- WeilHub – známky z Bakalářů (každý student svým vlastním účtem)
--
-- Heslo k Bakalářům se nikdy neukládá. Po přihlášení se uloží jen
-- přístupový (refresh) token, zašifrovaný na serveru klíčem, který je pouze
-- v proměnných prostředí (BAKALARI_TOKEN_KEY) – v databázi je jen šifra.
--
-- bakalari_links:  bez jakýchkoli politik → klient (ani admin) se k tabulce
--                  nedostane; pracuje s ní jen server (service role).
-- grade_subjects,
-- grades:          každý vidí jen své; admin ani editor cizí známky nevidí.
--                  Zapisuje jen server, student smí jen označit „viděno“.
-- =============================================================================

create table public.bakalari_links (
  user_id          uuid primary key references public.profiles (id) on delete cascade,
  token_enc        text not null check (char_length(token_enc) <= 4000),
  active           boolean not null default true,
  linked_at        timestamptz not null default now(),
  synced_at        timestamptz,
  sync_started_at  timestamptz,
  last_error       text check (char_length(last_error) <= 300)
);
alter table public.bakalari_links enable row level security;
revoke all on public.bakalari_links from anon, authenticated;

create table public.grade_subjects (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  subject_id  text not null check (char_length(subject_id) <= 60),
  abbr        text not null default '' check (char_length(abbr) <= 30),
  name        text not null default '' check (char_length(name) <= 120),
  average     text not null default '' check (char_length(average) <= 20),
  position    integer not null default 0,
  primary key (user_id, subject_id)
);
alter table public.grade_subjects enable row level security;
revoke all on public.grade_subjects from anon;
create policy "grade_subjects: jen vlastní" on public.grade_subjects
  for select to authenticated using (user_id = auth.uid());

create table public.grades (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  id          text not null check (char_length(id) <= 60),
  subject_id  text not null check (char_length(subject_id) <= 60),
  mark_text   text not null check (char_length(mark_text) <= 20),
  caption     text not null default '' check (char_length(caption) <= 300),
  theme       text not null default '' check (char_length(theme) <= 500),
  weight      numeric(5, 2),
  points      text not null default '' check (char_length(points) <= 40),
  mark_date   date,
  seen        boolean not null default false,
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);
create index grades_user_date_idx on public.grades (user_id, mark_date desc);
alter table public.grades enable row level security;
revoke all on public.grades from anon;
create policy "grades: jen vlastní – čtení" on public.grades
  for select to authenticated using (user_id = auth.uid());
create policy "grades: jen vlastní – viděno" on public.grades
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke insert, update, delete on public.grades from authenticated;
grant update (seen) on public.grades to authenticated;
revoke insert, update, delete on public.grade_subjects from authenticated;

-- Pojistka nad rámec práv: přihlášený uživatel smí u známky změnit jen „viděno“
create or replace function public.grades_only_seen()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_seen boolean := new.seen;
begin
  if auth.uid() is not null then
    new := old;
    new.seen := v_seen;
  end if;
  return new;
end;
$$;
create trigger grades_only_seen before update on public.grades
  for each row execute function public.grades_only_seen();

-- Upozornění na novou známku (posílá jen server, jen majiteli známky)
alter table public.push_subscriptions drop constraint if exists push_subscriptions_topics_check;
alter table public.push_subscriptions
  add constraint push_subscriptions_topics_check
  check (topics <@ array['tests', 'assignments', 'announcements', 'timetable', 'materials', 'grades']);
alter table public.push_subscriptions
  alter column topics set default array['tests', 'assignments', 'announcements', 'timetable', 'materials', 'grades'];
update public.push_subscriptions set topics = array_append(topics, 'grades') where not ('grades' = any (topics));
