-- Žebříček učení ukazuje i časy všech (pořadí, jméno, avatar, minuty za týden).
create or replace function public.study_leaderboard(p_week date)
returns table (user_id uuid, display_name text, avatar_path text, rank integer, ms bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_approved() then
    raise exception 'Nemáte přístup.';
  end if;
  return query
    select t.user_id, p.display_name, p.avatar_path,
           (row_number() over (order by t.ms desc, p.display_name))::integer,
           t.ms
    from public.study_week_totals(p_week) t
    join public.profiles p on p.id = t.user_id
    where t.ms >= 60 * 1000
    order by 4
    limit 50;
end;
$$;

revoke all on function public.study_leaderboard(date) from public, anon;
grant execute on function public.study_leaderboard(date) to authenticated;
