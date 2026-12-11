import "server-only";
import { createClient } from "@/lib/supabase/server";
import { todayStudyMs, type StudySession } from "@/lib/study";

/** Vlastní záznamy času učení (RLS vydá jen vlastní). */
export async function getMyStudySessions(): Promise<StudySession[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("study_sessions")
    .select("id, subject_id, started_at, last_seen_at")
    .order("started_at", { ascending: false })
    .limit(5000);
  return (data ?? []) as StudySession[];
}

/** Dnešní čas učení (záznamy za posledních 36 h, dnešek se dopočítá). */
export async function getMyStudyTodayMs(): Promise<number> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  const { data } = await supabase
    .from("study_sessions")
    .select("id, subject_id, started_at, last_seen_at")
    .gte("started_at", since);
  return todayStudyMs((data ?? []) as StudySession[]);
}

export interface StudyAward {
  week_start: string;
  user_id: string;
  ms: number;
  profile: { display_name: string } | null;
}

export interface LeaderboardRow {
  user_id: string;
  display_name: string;
  avatar_path: string | null;
  ms: number;
}

/** Žebříček týdne (jen přihlášení), moje přihláška, odznaky třídy. */
export async function getStudyLeaderboard(userId: string, week: string) {
  const supabase = await createClient();
  // Udělit odznaky za uplynulé týdny (bez chyby, když to nejde – např. ukázka)
  await supabase.rpc("study_finalize_awards").then(
    () => undefined,
    () => undefined,
  );
  const [rows, member, awards] = await Promise.all([
    supabase.rpc("study_leaderboard", { p_week: week }),
    supabase.from("study_leaderboard_members").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("study_awards").select("week_start, user_id, ms, profile:profiles(display_name)").order("week_start", { ascending: false }).limit(200),
  ]);
  return {
    rows: ((rows.data ?? []) as LeaderboardRow[]).map((r) => ({ ...r, ms: Number(r.ms) })),
    joined: !!member.data,
    awards: (awards.data ?? []) as unknown as StudyAward[],
  };
}

/** Odznaky „Nejpilnější týdne“ jednoho uživatele (nejnovější první). */
export async function getStudyAwards(userId: string): Promise<{ week_start: string; ms: number }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("study_awards")
    .select("week_start, ms")
    .eq("user_id", userId)
    .order("week_start", { ascending: false });
  return (data ?? []) as { week_start: string; ms: number }[];
}
