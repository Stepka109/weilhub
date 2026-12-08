"use server";

import { z } from "zod";
import { runBakalariSync } from "@/lib/bakalari-sync";
import type { ActionResult } from "@/lib/types";
import { dbErrorMessage, revalidateAll, withRole } from "./helpers";

/** Spustí synchronizaci s Bakaláři hned (jen administrátor). */
export async function syncBakalariNow(): Promise<ActionResult> {
  return withRole("admin", async () => {
    const res = await runBakalariSync({ force: true });
    if (!res.ok) return { ok: false, error: res.message };
    revalidateAll();
    return { ok: true, message: res.message };
  });
}

/** Úkoly z Bakalářů zveřejňovat hned, nebo ukládat jako koncept. */
export async function setBakalariAutopublish(value: boolean): Promise<ActionResult> {
  return withRole("admin", async ({ supabase }) => {
    const parsed = z.boolean().safeParse(value);
    if (!parsed.success) return { ok: false, error: "Neplatná hodnota." };
    const { error } = await supabase.from("app_settings").update({ bakalari_autopublish: parsed.data }).eq("id", true);
    if (error) return { ok: false, error: dbErrorMessage(error) };
    return { ok: true, message: parsed.data ? "Úkoly z Bakalářů se budou zveřejňovat hned." : "Úkoly z Bakalářů se uloží jako koncept." };
  });
}
