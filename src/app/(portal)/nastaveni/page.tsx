import { headers } from "next/headers";
import { FlaskConical } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { BETA_HOP_HEADER } from "@/lib/beta-route";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { SettingsForms } from "./settings-forms";
import { WidgetSetup } from "./widget-setup";
import { PushSettings } from "./push-settings";
import { CalendarSetup } from "./calendar-setup";

export const metadata = { title: "Nastavení" };

export default async function SettingsPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: widget }, { data: push }, { data: calendar }] = await Promise.all([
    supabase.from("widget_tokens").select("created_at, last_used_at").eq("user_id", user.id).maybeSingle(),
    supabase.from("push_subscriptions").select("endpoint, topics").eq("user_id", user.id),
    // Tabulka přibyla migrací 13 – bez ní se karta ukáže jako nepropojená
    supabase.from("calendar_tokens").select("created_at, last_used_at").eq("user_id", user.id).maybeSingle(),
  ]);
  // Testovací verze otevřená přes weilhub.cz – možnost vrátit se k běžné
  const viaMain = (await headers()).has(BETA_HOP_HEADER);
  return (
    <>
      <PageHeader title="Nastavení" />
      {viaMain && (
        <section className="mb-6 flex flex-col gap-3 rounded-card border border-line bg-card p-4 sm:flex-row sm:items-center">
          <FlaskConical className="size-5 shrink-0 text-muted max-sm:hidden" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-slate-ink">
            <span className="block font-semibold text-ink">Máš nový vzhled WeilHubu</span>
            Jako tester můžeš kdykoli přepnout na starý vzhled a zase zpět. Volba se pamatuje.
          </p>
          <a
            href="/beta-vypnout"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-line px-4 text-sm font-semibold text-ink hover:bg-bg"
          >
            Přepnout na starý vzhled
          </a>
        </section>
      )}
      <SettingsForms preferences={user.profile.preferences ?? {}} email={user.email ?? ""} />
      <PushSettings subscriptions={push ?? []} />
      <CalendarSetup status={calendar ? { createdAt: calendar.created_at, lastUsedAt: calendar.last_used_at } : null} />
      <WidgetSetup status={widget ? { createdAt: widget.created_at, lastUsedAt: widget.last_used_at } : null} />
    </>
  );
}
