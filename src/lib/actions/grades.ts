"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getActionUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  GradesError,
  linkGrades,
  syncGrades,
  unlinkGrades,
} from "@/lib/grades-engine";
import { gradesConfigured } from "@/lib/grades-sync";
import type { ActionResult } from "@/lib/types";

const linkSchema = z.object({
  username: z.string().trim().min(1, "Vyplň uživatelské jméno.").max(100),
  password: z.string().min(1, "Vyplň heslo.").max(200),
});

/** Brzda proti zkoušení hesel: nejvýš 5 pokusů za 10 minut na účet (v paměti serveru). */
const attempts = new Map<string, number[]>();
function tooMany(userId: string) {
  const now = Date.now();
  const list = (attempts.get(userId) ?? []).filter(
    (t) => now - t < 10 * 60_000,
  );
  list.push(now);
  attempts.set(userId, list);
  return list.length > 5;
}

/** Propojení s Bakaláři. Heslo se použije jen k tomuto přihlášení a nikam se neukládá. */
export async function linkBakalari(
  input: z.input<typeof linkSchema>,
): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!gradesConfigured())
    return { ok: false, error: "Známky zatím nejsou zapnuté." };
  const parsed = linkSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Zkontroluj údaje.",
    };
  if (tooMany(auth.user.id))
    return { ok: false, error: "Příliš mnoho pokusů, zkus to za pár minut." };
  const db = createAdminClient()!;
  try {
    await linkGrades(
      db,
      auth.user.id,
      parsed.data.username,
      parsed.data.password,
    );
  } catch (e) {
    return {
      ok: false,
      error: e instanceof GradesError ? e.message : "Propojení se nepodařilo.",
    };
  }
  revalidatePath("/znamky");
  revalidatePath("/absence");
  revalidatePath("/");
  return { ok: true, message: "Propojeno." };
}

export async function unlinkBakalari(): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  const db = createAdminClient();
  if (!db) return { ok: false, error: "Známky zatím nejsou zapnuté." };
  await unlinkGrades(db, auth.user.id);
  revalidatePath("/znamky");
  revalidatePath("/absence");
  revalidatePath("/");
  return { ok: true, message: "Odpojeno – známky i přístup jsou smazané." };
}

export async function refreshGrades(): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!gradesConfigured())
    return { ok: false, error: "Známky zatím nejsou zapnuté." };
  const db = createAdminClient()!;
  await syncGrades(db, auth.user.id, { olderThanMin: 1 });
  const { data } = await db
    .from("bakalari_links")
    .select("last_error")
    .eq("user_id", auth.user.id)
    .maybeSingle();
  revalidatePath("/znamky");
  revalidatePath("/absence");
  return data?.last_error
    ? { ok: false, error: data.last_error }
    : { ok: true, message: "Známky jsou aktuální." };
}

/** Označí nové známky jako viděné (zvýraznění „Nová“ zmizí při další návštěvě). */
export async function markGradesSeen(): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  const supabase = await createClient();
  await supabase
    .from("grades")
    .update({ seen: true })
    .eq("user_id", auth.user.id)
    .eq("seen", false);
  return { ok: true };
}
