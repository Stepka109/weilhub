import { PageHeader } from "@/components/ui/misc";
import { requireAdmin } from "@/lib/auth";
import { getDonations } from "@/lib/data/admin";
import { todayIso } from "@/lib/dates";
import { DonationsManager } from "./donations-manager";

export const metadata = { title: "Podporovatelé" };

export default async function AdminSupportersPage() {
  await requireAdmin();
  const { donations, users, error } = await getDonations();
  return (
    <>
      <PageHeader
        title="Podporovatelé"
        description="Podporovatelé mají korunku u avataru. Částky vidí jen admini."
      />
      {error && (
        <p className="mb-6 rounded-2xl bg-rose px-4 py-3 text-sm text-rose-ink">
          {error}
        </p>
      )}
      <DonationsManager
        donations={donations}
        users={users}
        today={todayIso()}
      />
    </>
  );
}
