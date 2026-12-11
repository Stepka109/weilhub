import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface GradeItem {
  id: string;
  subject_id: string;
  mark_text: string;
  caption: string;
  theme: string;
  weight: number | null;
  points: string;
  mark_date: string | null;
  seen: boolean;
}
export interface GradeSubject {
  subject_id: string;
  abbr: string;
  name: string;
  average: string;
  position: number;
}
export interface GradesLink {
  active: boolean;
  synced_at: string | null;
  last_error: string | null;
}

/** Stav propojení (token se nikdy nečte). */
export async function getGradesLink(
  userId: string,
): Promise<GradesLink | null> {
  const db = createAdminClient();
  if (!db) return null;
  const { data } = await db
    .from("bakalari_links")
    .select("active, synced_at, last_error")
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? null;
}

/** Vlastní známky přes klienta uživatele – databáze (RLS) vydá jen jeho. */
export async function getMyGrades(
  limit?: number,
): Promise<{ subjects: GradeSubject[]; grades: GradeItem[] }> {
  const supabase = await createClient();
  let q = supabase
    .from("grades")
    .select(
      "id, subject_id, mark_text, caption, theme, weight, points, mark_date, seen",
    )
    .order("mark_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (limit) q = q.limit(limit);
  const [{ data: grades }, { data: subjects }] = await Promise.all([
    q,
    supabase
      .from("grade_subjects")
      .select("subject_id, abbr, name, average, position")
      .order("position"),
  ]);
  return {
    subjects: (subjects ?? []) as GradeSubject[],
    grades: ((grades ?? []) as GradeItem[]).map((g) => ({
      ...g,
      weight: g.weight === null ? null : Number(g.weight),
    })),
  };
}

/** Poslední stav absence – databáze (RLS) vydá jen vlastní. */
export async function getMyAbsence(): Promise<{ data: import("@/lib/absence").AbsenceSnapshot; updated_at: string } | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("absence_snapshots").select("data, updated_at").maybeSingle();
  return data?.data && Object.keys(data.data).length ? (data as { data: import("@/lib/absence").AbsenceSnapshot; updated_at: string }) : null;
}

/** Vlastní záznamy času učení (RLS vydá jen vlastní). */
export async function getMyStudySessions(): Promise<import("@/lib/study").StudySession[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("study_sessions")
    .select("id, subject_id, started_at, last_seen_at")
    .order("started_at", { ascending: false })
    .limit(5000);
  return (data ?? []) as import("@/lib/study").StudySession[];
}
