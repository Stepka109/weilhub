"use server";

import { z } from "zod";
import { dbErrorMessage, idSchema, invalid, revalidateAll, withRole } from "./helpers";
import type { ActionResult } from "@/lib/types";

const donationSchema = z.object({
  user_id: z.uuid("Vyber uživatele."),
  amount: z.coerce.number("Zadej částku.").positive("Částka musí být větší než 0.").max(999999, "Částka je příliš vysoká."),
  donated_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Zadej datum."),
  note: z.string().trim().max(300, "Poznámka je příliš dlouhá.").optional(),
});

/** Zápis příspěvku (jen administrátor). */
export async function addDonation(input: z.input<typeof donationSchema>): Promise<ActionResult> {
  const parsed = donationSchema.safeParse(input);
  if (!parsed.success) return invalid(parsed.error);
  return withRole("admin", async ({ supabase }) => {
    const { error } = await supabase.from("donations").insert({ ...parsed.data, note: parsed.data.note || null });
    if (error) return { ok: false, error: dbErrorMessage(error, "Příspěvek se nepodařilo uložit.") };
    revalidateAll();
    return { ok: true, message: "Příspěvek je zapsaný." };
  });
}

export async function deleteDonation(id: string): Promise<ActionResult> {
  if (!idSchema.safeParse(id).success) return { ok: false, error: "Neplatný záznam." };
  return withRole("admin", async ({ supabase }) => {
    const { error } = await supabase.from("donations").delete().eq("id", id);
    if (error) return { ok: false, error: dbErrorMessage(error, "Příspěvek se nepodařilo smazat.") };
    revalidateAll();
    return { ok: true, message: "Příspěvek je smazaný." };
  });
}
