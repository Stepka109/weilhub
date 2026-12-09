import { GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";

export const metadata = { title: "Známky" };

export default async function GradesPage() {
  await requireUser();
  return (
    <>
      <PageHeader title="Známky" />
      <Card>
        <EmptyState icon={GraduationCap} title="Už brzy" description="Známky z Bakalářů." />
      </Card>
    </>
  );
}
