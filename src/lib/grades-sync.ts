import "server-only";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncDueGrades, syncGradesOnOpen } from "@/lib/grades-engine";
import { tokenCryptoConfigured } from "@/lib/token-crypto";

/** Známky jdou zapnout jen se šifrovacím klíčem a servisním klíčem Supabase. */
export function gradesConfigured() {
  return (
    tokenCryptoConfigured() &&
    !!(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

/**
 * Po odeslání stránky: obnoví známky přihlášeného uživatele (když jsou
 * starší než pár minut) a na pozadí pár dalších kvůli upozorněním.
 */
export function scheduleGradesSync(userId: string | null) {
  if (!gradesConfigured()) return;
  after(async () => {
    const db = createAdminClient();
    if (!db) return;
    try {
      if (userId) await syncGradesOnOpen(db, userId);
      await syncDueGrades(db, 4);
    } catch (e) {
      console.error("[znamky]", e);
    }
  });
}
