import { getMyStudyTodayMs } from "@/lib/data/study";
import { StudyTracker } from "./study-tracker";

/** Stopky učení s dnešním časem ze serveru (navazují i po odchodu z Materiálů). */
export async function StudyBadge({ subjectId }: { subjectId: string | null }) {
  const todayMs = await getMyStudyTodayMs().catch(() => 0);
  return <StudyTracker subjectId={subjectId} todayMs={todayMs} />;
}
