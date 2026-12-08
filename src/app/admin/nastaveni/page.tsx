import { PageHeader } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data/portal";
import { createClient } from "@/lib/supabase/server";
import { bakalariAccounts } from "@/lib/bakalari-sync";
import { formatDateTime } from "@/lib/dates";
import { SettingsForm } from "./settings-form";
import { BakalariCard, type BakalariStatus } from "./bakalari-card";

export const metadata = { title: "Nastavení portálu" };

async function bakalariStatus(autopublish: boolean): Promise<BakalariStatus> {
  const supabase = await createClient();
  const { data } = await supabase.from("bakalari_sync").select("finished_at, ok, message").maybeSingle();
  return {
    accounts: bakalariAccounts(),
    hasSecretKey: !!(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY),
    autopublish,
    finishedAt: data?.finished_at ?? null,
    finishedLabel: data?.finished_at ? formatDateTime(data.finished_at) : null,
    ok: data?.ok ?? null,
    message: data?.message ?? null,
  };
}

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getSettings();
  if (!settings) {
    return <p className="text-rose-ink">Nastavení se nepodařilo načíst. Zkontrolujte, že proběhly databázové migrace.</p>;
  }
  const status = await bakalariStatus(settings.bakalari_autopublish !== false);
  return (
    <>
      <PageHeader title="Nastavení portálu" description="Obecné údaje, registrace, obsah a vzhled. Bezpečnostní klíče se nastavují pouze v proměnných prostředí serveru." />
      <div className="space-y-6">
        <SettingsForm settings={settings} />
        <BakalariCard status={status} />
      </div>
    </>
  );
}
