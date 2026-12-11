-- Žebříček učení: jen kdo se sám přihlásí. Týden = pondělí–neděle (český čas).
-- Vítěz uplynulého týdne (aspoň 30 min) dostane odznak na profil.

create table public.study_leaderboard_members (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now()
);

alter table public.study_leaderboard_members enable row level security;
revoke all on public.study_leaderboard_members from anon;
grant select, insert, delete on public.study_leaderboard_members to authenticated;
create policy "zebricek: vlastní přihláška" on public.study_leaderboard_members for all to authenticated
  using (user_id = auth.uid() and public.is_approved())
  with check (user_id = auth.uid() and public.is_approved());

create table public.study_awards (
  week_start date primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  ms bigint not null check (ms >= 0),
  awarded_at timestamptz not null default now()
);
create index study_awards_user on public.study_awards (user_id);

alter table public.study_awards enable row level security;
revoke all on public.study_awards from anon;
revoke insert, update, delete on public.study_awards from authenticated;
grant select on public.study_awards to authenticated;
create policy "odznaky: vidí třída" on public.study_awards for select to authenticated using (public.is_approved());

-- Součty týdne (jen přihlášení do žebříčku); interní, volá se z funkcí níže
create or replace function public.study_week_totals(p_week date)
returns table (user_id uuid, ms bigint)
language sql stable security definer set search_path = '' as $$
  select s.user_id,
         sum(extract(epoch from least(s.last_seen_at - s.started_at, interval '12 hours')) * 1000)::bigint
  from public.study_sessions s
  -- Počítá se jen týden, kdy už byl člověk přihlášený (žádné odznaky zpětně)
  join public.study_leaderboard_members m on m.user_id = s.user_id and m.joined_at < (p_week + 7)::timestamp at time zone 'Europe/Prague'
  join public.profiles p on p.id = s.user_id and p.status = 'approved'
  where (s.started_at at time zone 'Europe/Prague')::date >= p_week
    and (s.started_at at time zone 'Europe/Prague')::date < p_week + 7
  group by s.user_id
$$;
revoke all on function public.study_week_totals(date) from public, anon, authenticated;

-- Žebříček týdne pro schválené uživatele (jméno, avatar, čas)
create or replace function public.study_leaderboard(p_week date)
returns table (user_id uuid, display_name text, avatar_path text, ms bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_approved() then
    raise exception 'Nemáte přístup.';
  end if;
  return query
    select t.user_id, p.display_name, p.avatar_path, t.ms
    from public.study_week_totals(p_week) t
    join public.profiles p on p.id = t.user_id
    order by t.ms desc, p.display_name
    limit 50;
end;
$$;

-- Udělí odznaky za uplynulé týdny (nejvýš 8 zpět), které ještě nemají vítěze
create or replace function public.study_finalize_awards()
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  this_week date := date_trunc('week', (now() at time zone 'Europe/Prague'))::date;
  w date;
begin
  if not public.is_approved() then
    return;
  end if;
  for w in select generate_series(this_week - 56, this_week - 7, interval '7 days')::date loop
    insert into public.study_awards (week_start, user_id, ms)
    select w, t.user_id, t.ms
    from public.study_week_totals(w) t
    where t.ms >= 30 * 60 * 1000
    order by t.ms desc, t.user_id
    limit 1
    on conflict (week_start) do nothing;
  end loop;
end;
$$;

revoke all on function public.study_leaderboard(date), public.study_finalize_awards() from public, anon;
grant execute on function public.study_leaderboard(date), public.study_finalize_awards() to authenticated;
