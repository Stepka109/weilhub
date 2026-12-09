-- Rozvrh přesně podle aktuálního týdne v Bakalářích.
-- „Tichá“ změna = hodina se zobrazí podle Bakalářů (předmět, učitel,
-- učebna, případně žádná hodina), ale neoznačí se jako změna – Bakaláři
-- ji jako změnu neoznačili, jen se liší od stálého rozvrhu.
alter table public.timetable_overrides
  add column if not exists silent boolean not null default false;

comment on column public.timetable_overrides.silent is
  'Podle aktuálního rozvrhu Bakalářů, ale bez označení změny (Bakaláři ji jako změnu neoznačili).';
