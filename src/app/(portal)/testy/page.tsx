import Link from "next/link";
import { BookOpen, Clock3, FileCheck, NotebookText } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState, PageHeader, PillTabs } from "@/components/ui/misc";
import { SubjectBadge } from "@/components/portal/shared";
import { getMyGroup } from "@/lib/auth";
import { GroupBadge } from "@/components/portal/group-badge";
import { getExams } from "@/lib/data/portal";
import { getMyMakeups } from "@/lib/data/makeup";
import { MakeupNotice } from "@/components/portal/makeup-notice";
import { dueInfo, formatDate, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";

export const metadata = { title: "Testy" };

export default async function ExamsPage({ searchParams }: PageProps<"/testy">) {
  const sp = await searchParams;
  const past = sp.zobrazit === "probehle";
  const [exams, makeups] = await Promise.all([
    getExams({ upcoming: !past, group: await getMyGroup() }),
    getMyMakeups().catch(() => []),
  ]);

  return (
    <>
      <PageHeader title="Testy" />
      <MakeupNotice states={makeups} className="mb-6" />
      <PillTabs
        label="Zobrazení testů"
        className="mb-6"
        items={[
          { href: "/testy", label: "Nadcházející", active: !past },
          { href: "/testy?zobrazit=probehle", label: "Proběhlé", active: past },
        ]}
      />
      {exams.length === 0 ? (
        <Card>
          <EmptyState
            icon={FileCheck}
            title={past ? "Žádné proběhlé testy" : "Žádné nadcházející testy"}
            description={past ? undefined : "Až správce přidá nový test, objeví se tady."}
          />
        </Card>
      ) : (
        <ol className="space-y-3">
          {exams.map((e) => {
            const info = dueInfo(e.exam_date);
            const soon = !past && info.days >= 0 && info.days <= 2;
            return (
              <li key={e.id} id={`test-${e.id}`} className="scroll-mt-28 target:*:ring-2 target:*:ring-accent">
                <Card className="flex gap-4 p-4 sm:gap-5 sm:p-5">
                  <div
                    className={cn(
                      "flex w-16 shrink-0 flex-col items-center self-start rounded-xl py-2.5 sm:w-20",
                      soon ? "bg-accent text-accent-ink" : "bg-bg text-ink",
                      past && "opacity-70",
                    )}
                  >
                    <span className={cn("text-[11px] capitalize", soon ? "text-accent-ink/80" : "text-muted")}>
                      {formatDate(e.exam_date, "EEEEEE")}
                    </span>
                    <span className="font-display text-2xl leading-tight font-bold">{formatDate(e.exam_date, "d.")}</span>
                    <span className={cn("text-[11px]", soon ? "text-accent-ink/80" : "text-muted")}>{formatDate(e.exam_date, "LLL")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-snug font-semibold text-ink">{e.title}</h2>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <SubjectBadge subject={e.subject} link />
                      <GroupBadge group={e.study_group} className="h-6" />
                      {!past && <Badge tone={soon ? "orange" : "slate"}>{info.label}</Badge>}
                      {e.exam_time && (
                        <Badge tone="outline">
                          <Clock3 aria-hidden /> {formatTime(e.exam_time)}
                        </Badge>
                      )}
                    </div>
                    {(e.scope || e.notes) && (
                      <div className="mt-3 space-y-2 rounded-xl bg-bg px-4 py-3 text-sm">
                        {e.scope && (
                          <p className="whitespace-pre-line text-slate-ink">
                            <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-ink">
                              <BookOpen className="size-3.5" aria-hidden /> Učivo:
                            </span>
                            {e.scope}
                          </p>
                        )}
                        {e.notes && (
                          <p className="whitespace-pre-line text-slate-ink">
                            <span className="mr-1.5 inline-flex items-center gap-1 font-semibold text-ink">
                              <NotebookText className="size-3.5" aria-hidden /> Pozn.:
                            </span>
                            {e.notes}
                          </p>
                        )}
                      </div>
                    )}
                    {e.materials.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {e.materials.map(({ material }) => (
                          <Link
                            key={material!.id}
                            href={`/materialy/${material!.id}`}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-medium text-ink transition-colors hover:border-ink/25 hover:bg-bg"
                          >
                            <BookOpen className="size-3.5 text-muted" aria-hidden />
                            {material!.title}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
