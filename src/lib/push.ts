import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import type { PushTopic } from "./push-topics";
import { notify, pushConfigured, type PushPayload } from "./push-send";

export { notify, pushConfigured, sendToSubscription, type PushPayload } from "./push-send";

/**
 * Push upozornění (Web Push). Odesílá se po zveřejnění obsahu – až po
 * odeslání odpovědi uživateli (after), takže uložení se nezdrží.
 * Bez klíčů VAPID v prostředí se nic neodesílá.
 */
export type { PushTopic };

/** Upozornění odešle až po odpovědi (neblokuje uložení). */
export function notifyLater(supabase: SupabaseClient, topic: PushTopic, payload: PushPayload, group: "S1" | "S2" | null = null) {
  if (!pushConfigured()) return;
  after(() => notify(supabase, topic, payload, group));
}
