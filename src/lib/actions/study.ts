"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

const uuid = z.uuid();

/**
 * „Jsem tu“ z prohlížeče (každých 30 s v sekci Materiály). Prodlouží
 * navazující záznam, jinak založí nový. Časy hlídá databáze (trigger).
 */
export async function studyPing(sessionId: string | null, subjectId: string | null): Promise<ActionResult<{ id: string }>> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (sessionId !== null && !uuid.safeParse(sessionId).success) sessionId = null;
  if (subjectId !== null && !uuid.safeParse(subjectId).success) subjectId = null;

  const supabase = await createClient();
  if (sessionId) {
    const { data } = await supabase
      .from("study_sessions")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", sessionId)
      .eq("user_id", auth.user.id)
      .select("id, subject_id, last_seen_at")
      .maybeSingle();
    // Navázáno, jen když databáze čas opravdu posunula a předmět sedí
    if (data && data.subject_id === subjectId && Date.now() - Date.parse(data.last_seen_at as string) < 15_000) {
      return { ok: true, data: { id: data.id as string } };
    }
  }
  const { data, error } = await supabase
    .from("study_sessions")
    .insert({ user_id: auth.user.id, subject_id: subjectId })
    .select("id")
    .single();
  if (error || !data) return { ok: false, error: "Čas učení se nepodařilo uložit." };
  return { ok: true, data: { id: data.id as string } };
}

/** Přihlášení / odhlášení ze žebříčku učení. */
export async function setLeaderboardJoined(joined: boolean): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  const supabase = await createClient();
  const { error } = joined
    ? await supabase
        .from("study_leaderboard_members")
        .upsert({ user_id: auth.user.id }, { onConflict: "user_id", ignoreDuplicates: true })
    : await supabase.from("study_leaderboard_members").delete().eq("user_id", auth.user.id);
  if (error) return { ok: false, error: "Nepodařilo se to uložit." };
  revalidatePath("/uceni");
  return { ok: true, message: joined ? "Jsi v žebříčku." : "Už nejsi v žebříčku." };
}
