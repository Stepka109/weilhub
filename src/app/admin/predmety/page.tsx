import { PageHeader } from "@/components/ui/misc";
import { getAllSubjects } from "@/lib/data/admin";
import { SubjectsManager } from "./subjects-manager";

export const metadata = { title: "Předměty" };

export default async function AdminSubjectsPage({
  searchParams,
}: PageProps<"/admin/predmety">) {
  const [subjects, sp] = await Promise.all([getAllSubjects(), searchParams]);
  return (
    <>
      <PageHeader title="Předměty" />
      <SubjectsManager subjects={subjects} openNew={sp.novy === "1"} />
    </>
  );
}
