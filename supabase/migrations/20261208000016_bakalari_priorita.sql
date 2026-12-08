-- =============================================================================
-- WeilHub – ruční zásahy mají před Bakaláři přednost
-- Když člověk smaže změnu rozvrhu, volný den nebo úkol převzatý z Bakalářů,
-- uloží se to sem a synchronizace ho už znovu nevytvoří. (Ručně zadané
-- a ručně upravené záznamy synchronizace nemění už od migrace 15.)
-- =============================================================================

create table public.bakalari_ignored (
  kind        text not null check (kind in ('override', 'day', 'assignment')),
  key         text not null check (char_length(key) between 1 and 120),
  created_at  timestamptz not null default now(),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  primary key (kind, key)
);

alter table public.bakalari_ignored enable row level security;
revoke all on public.bakalari_ignored from anon;
create policy "bakalari_ignored: čtení" on public.bakalari_ignored
  for select to authenticated using (public.is_staff());
create policy "bakalari_ignored: smazání" on public.bakalari_ignored
  for delete to authenticated using (public.is_staff());

-- Smazání záznamu z Bakalářů přihlášeným člověkem (ne synchronizací) = „už nevracet“
create or replace function public.bakalari_remember_deleted()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
  v_key text;
begin
  if auth.uid() is null then
    return old;
  end if;
  -- Vnořené podmínky: každá tabulka má jiné sloupce
  if tg_table_name = 'assignments' then
    if old.bakalari_id is not null then
      v_kind := 'assignment';
      v_key := old.bakalari_id;
    end if;
  elsif old.source = 'bakalari' then
    if tg_table_name = 'timetable_overrides' then
      v_kind := 'override';
      v_key := old.week_start::text || '|' || old.day_of_week || '|' || old.lesson_number || '|' || old.study_group;
    else
      v_kind := 'day';
      v_key := old.date::text;
    end if;
  end if;
  if v_kind is not null then
    insert into public.bakalari_ignored (kind, key) values (v_kind, v_key) on conflict do nothing;
  end if;
  return old;
end;
$$;

create trigger timetable_overrides_bakalari_deleted after delete on public.timetable_overrides
  for each row execute function public.bakalari_remember_deleted();
create trigger timetable_day_overrides_bakalari_deleted after delete on public.timetable_day_overrides
  for each row execute function public.bakalari_remember_deleted();
create trigger assignments_bakalari_deleted after delete on public.assignments
  for each row execute function public.bakalari_remember_deleted();
