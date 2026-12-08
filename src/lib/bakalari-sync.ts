import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { bakalariAccounts, ensureBakalariWeekWith, runBakalariSyncWith, type SyncResult } from "@/lib/bakalari-engine";

export { bakalariAccounts, type SyncResult };

/** Synchronizace přímo z webu – jen když jsou přihlašovací údaje ve Vercelu. */
export function bakalariConfigured() {
  return bakalariAccounts().length > 0 && !!(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Naplánuje synchronizaci po odeslání stránky (když je načase). */
export function scheduleBakalariSync() {
  if (!bakalariConfigured()) return;
  after(async () => {
    try {
      await runBakalariSync();
    } catch (e) {
      console.error("[bakalari]", e);
    }
  });
}

export function runBakalariSync(opts: { force?: boolean } = {}): Promise<SyncResult> {
  return runBakalariSyncWith(createAdminClient(), opts);
}

/** Týden mimo automaticky synchronizované – načte se při otevření (nejvýš jednou za pár hodin). */
export function ensureBakalariWeek(monday: string): Promise<void> {
  if (!bakalariConfigured()) return Promise.resolve();
  return ensureBakalariWeekWith(createAdminClient(), monday);
}
