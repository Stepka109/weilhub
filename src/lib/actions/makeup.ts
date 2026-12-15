"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/types";

/**
 * Student potvrdí, že test nepsal (dopisuje ho), nebo že ho psal (nic se
 * neukazuje). reset = vrátit automatické vyhodnocení podle Bakalářů.
 */
export async function setExamMakeup(examId: string, choice: "missed" | "written" | "reset"): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!z.uuid().safeParse(examId).success || !["missed", "written", "reset"].includes(choice)) {
    return { ok: false, error: "Neplatný test." };
  }
  const supabase = await createClient();
  const { error } =
    choice === "reset"
      ? await supabase.from("exam_makeups").delete().eq("user_id", auth.user.id).eq("exam_id", examId)
      : await supabase
          .from("exam_makeups")
          .upsert(
            { user_id: auth.user.id, exam_id: examId, missed: choice === "missed", updated_at: new Date().toISOString() },
            { onConflict: "user_id,exam_id" },
          );
  if (error) return { ok: false, error: "Nepodařilo se uložit." };
  for (const path of ["/", "/testy", "/rozvrh"]) revalidatePath(path);
  return {
    ok: true,
    message: choice === "missed" ? "Test dopisuješ v nejbližší hodině." : choice === "written" ? "Dobře, test máš napsaný." : "Hotovo.",
  };
}
