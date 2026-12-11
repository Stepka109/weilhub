-- Čas učení: měří se sám v sekci Materiály. Prohlížeč posílá každých
-- 30 s „jsem tu“ (jen když je stránka vidět a člověk je aktivní).
-- Každý vidí a mění jen své záznamy; časy nastavuje databáze (now()).

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  subject_id uuid references public.subjects (id) on delete set null,
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint study_sessions_order check (last_seen_at >= started_at)
);

create index study_sessions_user_started on public.study_sessions (user_id, started_at desc);

create or replace function public.study_sessions_times()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.started_at := now();
    new.last_seen_at := now();
  else
    new.user_id := old.user_id;
    new.subject_id := old.subject_id;
    new.started_at := old.started_at;
    -- Prodloužit jde jen navazující záznam (poslední „jsem tu“ před max. 90 s), nejvýš na 12 h
    if old.last_seen_at >= now() - interval '90 seconds' and now() <= old.started_at + interval '12 hours' then
      new.last_seen_at := now();
    else
      new.last_seen_at := old.last_seen_at;
    end if;
  end if;
  return new;
end;
$$;

create trigger study_sessions_times before insert or update on public.study_sessions
  for each row execute function public.study_sessions_times();

alter table public.study_sessions enable row level security;
revoke all on public.study_sessions from anon;
grant select, insert, update, delete on public.study_sessions to authenticated;

create policy "study_sessions: vlastní" on public.study_sessions for all to authenticated
  using (user_id = auth.uid() and public.is_approved())
  with check (user_id = auth.uid() and public.is_approved());
