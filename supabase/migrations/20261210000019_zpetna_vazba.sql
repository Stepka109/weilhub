-- Zpětná vazba: chyby, nápady a připomínky od uživatelů.
-- Napsat smí každý schválený uživatel (jen za sebe), číst, označit
-- jako vyřízené a mazat jen administrátoři. Údaje o odesílateli doplní
-- databáze sama (nejdou podvrhnout).
create table if not exists public.feedback (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete set null default auth.uid(),
  author_name   text not null default '',
  author_email  text,
  author_role   text,
  kind          text not null default 'feedback' check (kind in ('bug', 'idea', 'feedback')),
  message       text not null check (char_length(btrim(message)) between 3 and 5000),
  page          text check (page is null or char_length(page) <= 300),
  user_agent    text check (user_agent is null or char_length(user_agent) <= 400),
  resolved      boolean not null default false,
  created_at    timestamptz not null default now()
);

create index if not exists feedback_created_idx on public.feedback (created_at desc);

comment on table public.feedback is 'Zpětná vazba od uživatelů (chyby, nápady). Vidí jen administrátoři.';

-- Odesílatel podle přihlášeného účtu, ne podle toho, co pošle klient
create or replace function public.feedback_fill_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;
  select p.display_name, p.role::text into new.author_name, new.author_role
    from public.profiles p where p.id = new.user_id;
  select u.email into new.author_email from auth.users u where u.id = new.user_id;
  new.author_name := coalesce(new.author_name, '');
  new.resolved := false;
  new.created_at := now();
  return new;
end;
$$;

revoke all on function public.feedback_fill_author() from public;

drop trigger if exists feedback_fill_author on public.feedback;
create trigger feedback_fill_author
  before insert on public.feedback
  for each row execute function public.feedback_fill_author();

alter table public.feedback enable row level security;

drop policy if exists "feedback: odeslání" on public.feedback;
create policy "feedback: odeslání" on public.feedback
  for insert to authenticated
  with check (public.is_approved() and user_id = auth.uid());

drop policy if exists "feedback: admin čte" on public.feedback;
create policy "feedback: admin čte" on public.feedback
  for select to authenticated using (public.is_admin());

drop policy if exists "feedback: admin upravuje" on public.feedback;
create policy "feedback: admin upravuje" on public.feedback
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "feedback: admin maže" on public.feedback;
create policy "feedback: admin maže" on public.feedback
  for delete to authenticated using (public.is_admin());

grant select, insert, update, delete on public.feedback to authenticated;
