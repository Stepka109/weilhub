import { PageHeader } from "@/components/ui/misc";
import { getAdminEvents } from "@/lib/data/admin";
import { EventsManager } from "./events-manager";

export const metadata = { title: "Akce a volné dny" };

export default async function AdminEventsPage() {
  const events = await getAdminEvents();
  return (
    <>
      <PageHeader
        title="Akce a volné dny"
        description="Volné dny se propíšou do rozvrhu i kalendáře."
      />
      <EventsManager events={events} />
    </>
  );
}
