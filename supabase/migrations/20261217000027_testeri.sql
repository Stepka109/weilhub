-- =============================================================================
-- WeilHub – testeři nové verze
--
-- Nová verze (lednová aktualizace) běží zatím jen v náhledu na samostatné
-- adrese. Pustí dovnitř administrátory a uživatele, které admin označí jako
-- testery (beta_tester). Ostrý web to nijak neomezuje.
-- Příznak smí měnit jen administrátor (hlídá guard_profile_update).
-- =============================================================================

alter table public.profiles
  add column if not exists beta_tester boolean not null default false;

comment on column public.profiles.beta_tester is
  'Smí používat novou verzi WeilHubu v testovacím náhledu (nastavuje admin).';

grant update (beta_tester) on public.profiles to authenticated; -- kontroluje guard_profile_update

create or replace function public.guard_profile_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining_admins integer;
  -- auth.uid() je NULL pouze mimo uživatelskou relaci (SQL editor, service role);
  -- anonymní role nemá na tabulku profiles žádné oprávnění UPDATE.
  privileged boolean := auth.uid() is null or public.is_admin();
begin
  if new.id <> old.id then
    raise exception 'ID profilu nelze měnit.';
  end if;

  if (new.role is distinct from old.role or new.status is distinct from old.status
      or new.approved_at is distinct from old.approved_at
      or new.beta_tester is distinct from old.beta_tester) and not privileged then
    raise exception 'Nemáte oprávnění měnit roli nebo stav účtu.' using errcode = '42501';
  end if;

  if new.status = 'approved' and old.status <> 'approved' then
    new.approved_at := now();
  end if;

  if old.role = 'admin' and old.status = 'approved'
     and (new.role <> 'admin' or new.status <> 'approved') then
    select count(*) into remaining_admins from public.profiles
    where role = 'admin' and status = 'approved' and id <> old.id;
    if remaining_admins = 0 then
      raise exception 'Nelze odebrat posledního administrátora.' using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;

