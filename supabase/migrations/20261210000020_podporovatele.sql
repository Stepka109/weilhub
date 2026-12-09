-- Podporovatelé projektu: administrátor zapisuje příspěvky (kdo, kolik, kdy).
-- Částky vidí jen administrátoři. U profilu se ukládá jen datum první
-- podpory (supporter_since) – podle něj se ukáže korunka a odznak.
-- Podporovatel nezíská žádnou výhodu ve funkcích, jen ozdobu.

alter table public.profiles
  add column if not exists supporter_since date;

comment on column public.profiles.supporter_since is
  'Datum prvního příspěvku na projekt (korunka u profilu). Nastavuje databáze podle tabulky donations.';

create table if not exists public.donations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  amount      numeric(10, 2) not null check (amount > 0 and amount < 1000000),
  donated_on  date not null default current_date,
  note        text check (note is null or char_length(note) <= 300),
  created_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at  timestamptz not null default now()
);

create index if not exists donations_user_idx on public.donations (user_id);

comment on table public.donations is 'Příspěvky na projekt. Vidí a spravuje jen administrátor.';

-- Datum první podpory u profilu podle příspěvků
create or replace function public.sync_supporter_since()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  foreach uid in array array[
    case when tg_op <> 'INSERT' then old.user_id end,
    case when tg_op <> 'DELETE' then new.user_id end
  ] loop
    if uid is not null then
      update public.profiles p
         set supporter_since = (select min(d.donated_on) from public.donations d where d.user_id = uid)
       where p.id = uid
         and p.supporter_since is distinct from (select min(d.donated_on) from public.donations d where d.user_id = uid);
    end if;
  end loop;
  return null;
end;
$$;

revoke all on function public.sync_supporter_since() from public;

drop trigger if exists donations_supporter on public.donations;
create trigger donations_supporter
  after insert or update or delete on public.donations
  for each row execute function public.sync_supporter_since();

drop trigger if exists donations_audit on public.donations;
create trigger donations_audit after insert or update or delete on public.donations
  for each row execute function public.write_audit_log();

alter table public.donations enable row level security;

drop policy if exists "donations: admin" on public.donations;
create policy "donations: admin" on public.donations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.donations to authenticated;
