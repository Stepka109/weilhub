-- =============================================================================
-- WeilHub – čeština ČJ-L / ČJ-M a dopisování testů
--
-- 1) Varianty hodin: hodina češtiny (CJL) se dá v administraci rozvrhu označit
--    jako literatura (ČJ-L), nebo mluvnice (ČJ-M) – buď ve stálém rozvrhu
--    (týden cyklu + den + hodina), nebo jen pro konkrétní den. Je to samostatná
--    vrstva nad rozvrhem, kterou synchronizace s Bakaláři nepřepisuje.
--    U výjimky pro jeden den může být varianta prázdná = ten den nerozlišovat.
-- 2) Dopisování testu: student propojený s Bakaláři si může u testu, na kterém
--    chyběl jen část dne, potvrdit, že ho nepsal (missed = true), nebo naopak
--    automatické „dopisuje“ skrýt (missed = false). Vidí to jen on sám.
-- 3) Widget rozvrhu dostane i varianty hodin.
-- =============================================================================

create table public.timetable_variants (
  id             uuid primary key default gen_random_uuid(),
  -- Stálý rozvrh: týden cyklu + den. Jeden den: datum.
  cycle_week     text check (cycle_week ~ '^[A-Z]$'),
  day_of_week    smallint check (day_of_week between 1 and 5),
  date           date check (extract(isodow from date) between 1 and 5),
  lesson_number  smallint not null references public.timetable_periods (lesson_number),
  study_group    text not null default 'all' check (study_group in ('all', 'S1', 'S2')),
  subject_code   text not null check (char_length(subject_code) between 1 and 10),
  variant        text check (variant in ('ČJ-L', 'ČJ-M')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by     uuid references public.profiles (id) on delete set null,
  check (
    (date is null and cycle_week is not null and day_of_week is not null and variant is not null)
    or (date is not null and cycle_week is null and day_of_week is null)
  )
);
create unique index timetable_variants_permanent_key
  on public.timetable_variants (cycle_week, day_of_week, lesson_number, study_group) where date is null;
create unique index timetable_variants_date_key
  on public.timetable_variants (date, lesson_number, study_group) where date is not null;

create trigger timetable_variants_set_updated before insert or update on public.timetable_variants
  for each row execute function public.set_updated_fields();
create trigger timetable_variants_audit after insert or update or delete on public.timetable_variants
  for each row execute function public.write_audit_log();

alter table public.timetable_variants enable row level security;
revoke all on public.timetable_variants from anon;
create policy "timetable_variants: čtení" on public.timetable_variants
  for select to authenticated using (public.is_approved());
create policy "timetable_variants: správa" on public.timetable_variants
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- -----------------------------------------------------------------------------
-- Dopisování testů – rozhodnutí studenta (jen vlastní)
-- -----------------------------------------------------------------------------
create table public.exam_makeups (
  user_id     uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  exam_id     uuid not null references public.exams (id) on delete cascade,
  missed      boolean not null,
  updated_at  timestamptz not null default now(),
  primary key (user_id, exam_id)
);
alter table public.exam_makeups enable row level security;
revoke all on public.exam_makeups from anon;
create policy "exam_makeups: čtení vlastních" on public.exam_makeups
  for select to authenticated using (user_id = auth.uid());
create policy "exam_makeups: vytvoření" on public.exam_makeups
  for insert to authenticated with check (user_id = auth.uid() and public.is_approved());
create policy "exam_makeups: změna" on public.exam_makeups
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_approved());
create policy "exam_makeups: smazání" on public.exam_makeups
  for delete to authenticated using (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- Widget: navíc varianty hodin (stálé + jednotlivé dny v rozsahu)
-- -----------------------------------------------------------------------------
create or replace function public.widget_timetable(p_token_hash text, p_from date, p_to date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
  result jsonb;
begin
  if p_token_hash !~ '^[0-9a-f]{64}$' or p_to < p_from or p_to - p_from > 21 then
    return null;
  end if;

  select w.user_id into uid
  from public.widget_tokens w
  join public.profiles p on p.id = w.user_id and p.status = 'approved'
  where w.token_hash = p_token_hash;
  if uid is null then
    return null;
  end if;

  update public.widget_tokens set last_used_at = now() where user_id = uid;

  select jsonb_build_object(
    'group', (select p.preferences ->> 'studyGroup' from public.profiles p where p.id = uid),
    'settings', (
      select jsonb_build_object(
        'class_label', s.class_label,
        'cycle', s.timetable_cycle,
        'reference_monday', s.timetable_reference_monday,
        'reference_week', s.timetable_reference_week,
        'visible_from', s.timetable_visible_from,
        'visible_to', s.timetable_visible_to)
      from public.app_settings s limit 1),
    'periods', coalesce((
      select jsonb_agg(jsonb_build_object('lesson_number', lesson_number, 'start_time', start_time, 'end_time', end_time) order by lesson_number)
      from public.timetable_periods), '[]'::jsonb),
    'slots', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cycle_week', cycle_week, 'day_of_week', day_of_week, 'lesson_number', lesson_number,
        'subject_code', subject_code, 'subject_name', subject_name, 'teacher', teacher, 'room', room,
        'study_group', study_group))
      from public.timetable_slots), '[]'::jsonb),
    'overrides', coalesce((
      select jsonb_agg(to_jsonb(o) - 'created_at' - 'updated_at' - 'created_by' - 'updated_by')
      from public.timetable_overrides o
      where o.week_start between p_from - 6 and p_to), '[]'::jsonb),
    'day_overrides', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'date', d.date, 'kind', d.kind, 'title', d.title, 'room', d.room, 'teacher', d.teacher))
      from public.timetable_day_overrides d
      where d.date between p_from and p_to), '[]'::jsonb),
    'holidays', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'kind', e.kind, 'title', e.title, 'start_date', e.start_date, 'end_date', e.end_date))
      from public.events e
      where e.status = 'published' and e.kind = 'holiday' and e.start_date <= p_to and e.end_date >= p_from), '[]'::jsonb),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
        'cycle_week', v.cycle_week, 'day_of_week', v.day_of_week, 'date', v.date, 'lesson_number', v.lesson_number,
        'study_group', v.study_group, 'subject_code', v.subject_code, 'variant', v.variant))
      from public.timetable_variants v
      where v.date is null or v.date between p_from and p_to), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

revoke all on function public.widget_timetable(text, date, date) from public;
grant execute on function public.widget_timetable(text, date, date) to anon, authenticated;
