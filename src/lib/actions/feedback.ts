"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { getActionUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { FEEDBACK_MAX } from "@/lib/feedback";
import type { ActionResult } from "@/lib/types";

const sendSchema = z.object({
  kind: z.enum(["bug", "idea", "feedback"]),
  message: z
    .string()
    .trim()
    .min(3, "Napiš prosím aspoň pár slov.")
    .max(FEEDBACK_MAX, `Zpráva je příliš dlouhá (nejvýš ${FEEDBACK_MAX} znaků).`),
});

/** Odeslání chyby / nápadu / zpětné vazby – uvidí ji jen administrátoři. */
export async function sendFeedback(input: z.input<typeof sendSchema>): Promise<ActionResult> {
  const auth = await getActionUser();
  if ("error" in auth) return { ok: false, error: auth.error };
  const parsed = sendSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Zkontroluj zprávu." };

  const h = await headers();
  const supabase = await createClient();
  // Jméno, e-mail a roli odesílatele doplní databáze podle přihlášeného účtu
  const { error } = await supabase.from("feedback").insert({
    kind: parsed.data.kind,
    message: parsed.data.message,
    user_agent: (h.get("user-agent") ?? "").slice(0, 400) || null,
  });
  if (error) return { ok: false, error: "Zprávu se nepodařilo odeslat. Zkus to prosím znovu." };
  revalidatePath("/admin");
  return { ok: true, message: "Díky! Zpráva je odeslaná správcům." };
}

const id = z.uuid();

export async function setFeedbackResolved(feedbackId: string, resolved: boolean): Promise<ActionResult> {
  const auth = await getActionUser("admin");
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!id.safeParse(feedbackId).success) return { ok: false, error: "Neplatná zpráva." };
  const supabase = await createClient();
  const { error } = await supabase.from("feedback").update({ resolved }).eq("id", feedbackId);
  if (error) return { ok: false, error: "Stav zprávy se nepodařilo uložit." };
  revalidatePath("/admin");
  return { ok: true };
}

export async function deleteFeedback(feedbackId: string): Promise<ActionResult> {
  const auth = await getActionUser("admin");
  if ("error" in auth) return { ok: false, error: auth.error };
  if (!id.safeParse(feedbackId).success) return { ok: false, error: "Neplatná zpráva." };
  const supabase = await createClient();
  const { error } = await supabase.from("feedback").delete().eq("id", feedbackId);
  if (error) return { ok: false, error: "Zprávu se nepodařilo smazat." };
  revalidatePath("/admin");
  return { ok: true };
}
