import { ArrowLeftRight } from "lucide-react";
import { PageHeader } from "@/components/ui/misc";
import { betaTarget } from "@/lib/beta-route";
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
  return (
    <>
      <PageHeader title="Nastavení" description="Předvolby zobrazení, upozornění, kalendář a widget na telefon a zabezpečení účtu." />
      {user.profile.beta_tester === true && betaTarget() !== null && (
        <section className="mb-6 flex flex-col gap-3 rounded-card border border-line/80 bg-card p-4 shadow-card sm:flex-row sm:items-center">
          <ArrowLeftRight className="size-5 shrink-0 text-primary max-sm:hidden" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-muted">
            <span className="block font-semibold text-ink">Máš teď starý vzhled WeilHubu</span>
            Jako tester můžeš kdykoli přepnout na nový vzhled a zase zpět.
          </p>
          <a
            href="/beta-zapnout"
            className="inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary hover:opacity-90"
          >
            Přepnout na nový vzhled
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
