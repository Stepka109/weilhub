import { PageHeader } from "@/components/ui/misc";
import { getAdminExams, getAllSubjects, getMaterialOptions } from "@/lib/data/admin";
import { lessonPrefill } from "@/lib/lesson-prefill";
import { ExamsManager } from "./exams-manager";

export const metadata = { title: "Testy" };

export default async function AdminExamsPage({ searchParams }: PageProps<"/admin/testy">) {
  const [exams, subjects, materials, sp] = await Promise.all([getAdminExams(), getAllSubjects(), getMaterialOptions(), searchParams]);
  const prefill = lessonPrefill(sp, subjects);
  return (
    <>
      <PageHeader
        back={prefill?.back ? { href: prefill.back, label: "Rozvrh" } : undefined}
        title="Správa testů" description="Změna data se okamžitě projeví v kalendáři i na studentském dashboardu." />
      <ExamsManager
        exams={exams}
        subjects={subjects.filter((s) => !s.is_archived).map((s) => ({ id: s.id, name: s.name, has_groups: s.has_groups }))}
        materials={materials}
        openNew={sp.novy === "1"}
        prefill={prefill}
      />
    </>
  );
}
