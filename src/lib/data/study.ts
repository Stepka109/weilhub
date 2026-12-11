import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { StudySession } from "@/lib/study";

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
