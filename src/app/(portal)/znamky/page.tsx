import { ChevronRight, GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { GradeChip } from "@/components/grades/grade-chip";
import {
  LinkForm,
  MarkGradesSeen,
  RefreshButton,
  UnlinkButton,
} from "@/components/grades/grades-controls";
import { requireUser } from "@/lib/auth";
import { getGradesLink, getMyGrades, type GradeItem } from "@/lib/data/grades";
import { gradesConfigured, scheduleGradesSync } from "@/lib/grades-sync";
import { formatDate, formatDateTime } from "@/lib/dates";

export const metadata = { title: "Známky" };

export default async function GradesPage() {
  const user = await requireUser();
  if (!gradesConfigured()) {
    return (
      <>
        <PageHeader title="Známky" />
        <Card>
          <EmptyState
            icon={GraduationCap}
            title="Už brzy"
            description="Známky z Bakalářů."
          />
        </Card>
      </>
    );
  }

  const link = await getGradesLink(user.id);
  if (!link?.active) {
    return (
      <>
        <PageHeader title="Známky" />
        <Card className="px-5 py-10 sm:px-8">
          <div className="mb-6 text-center">
            <div className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl bg-accent/25 text-ink">
              <GraduationCap className="size-7" strokeWidth={1.6} aria-hidden />
            </div>
            <h2 className="text-lg font-semibold text-ink">
              {link ? "Propoj Bakaláře znovu" : "Propoj své Bakaláře"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {link?.last_error ??
                "Známky a průměry se načtou samy a dáme ti vědět o nové."}
            </p>
          </div>
          <LinkForm relink={!!link} />
        </Card>
      </>
    );
  }

  scheduleGradesSync(user.id);
  const { subjects, grades } = await getMyGrades();
  const unseen = grades.filter((g) => !g.seen).length;
  const bySubject = new Map<string, GradeItem[]>();
  for (const g of grades)
    bySubject.set(g.subject_id, [...(bySubject.get(g.subject_id) ?? []), g]);
  const name = (id: string) =>
    subjects.find((s) => s.subject_id === id)?.name ||
    subjects.find((s) => s.subject_id === id)?.abbr ||
    "";

  return (
    <>
      <PageHeader
        title="Známky"
        description={
          link.last_error
            ? link.last_error
            : link.synced_at
              ? `Aktualizováno ${formatDateTime(link.synced_at)}`
              : undefined
        }
        actions={
          <>
            <RefreshButton />
            <UnlinkButton />
          </>
        }
      />
      <MarkGradesSeen count={unseen} />

      {grades.length === 0 ? (
        <Card>
          <EmptyState icon={GraduationCap} title="Zatím žádné známky" />
        </Card>
      ) : (
        <div className="space-y-6">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 font-display text-[1.05rem] font-semibold text-ink">
              Nejnovější
            </h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {grades.slice(0, 6).map((g) => (
                <li
                  key={g.id}
                  className="flex items-center gap-3 rounded-xl bg-bg/70 px-3 py-2.5"
                >
                  <GradeChip
                    mark={g.mark_text}
                    weight={g.weight}
                    isNew={!g.seen}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">
                      {name(g.subject_id)}
                    </span>
                    <span className="block truncate text-sm text-muted">
                      {g.caption || g.theme || "—"}
                    </span>
                  </span>
                  {g.mark_date && (
                    <span className="shrink-0 text-sm text-muted">
                      {formatDate(g.mark_date, "d. M.")}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          <ul className="grid gap-4 md:grid-cols-2">
            {subjects
              .filter((s) => bySubject.has(s.subject_id) || s.average)
              .map((s) => {
                const list = bySubject.get(s.subject_id) ?? [];
                return (
                  <li key={s.subject_id}>
                    <Card className="h-full p-4 sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="min-w-0 font-display text-[1.05rem] leading-snug font-semibold text-ink">
                          {s.name || s.abbr}
                        </h2>
                        {s.average && (
                          <span className="shrink-0 text-right">
                            <span className="block font-display text-2xl leading-none font-bold text-ink tabular-nums">
                              {s.average}
                            </span>
                            <span className="text-[11px] text-muted">
                              průměr
                            </span>
                          </span>
                        )}
                      </div>
                      {list.length > 0 && (
                        <>
                          <ul
                            className="mt-3 flex flex-wrap gap-1.5"
                            aria-label={`Známky – ${s.name}`}
                          >
                            {list.map((g) => (
                              <li
                                key={g.id}
                                title={[
                                  g.caption,
                                  g.mark_date && formatDate(g.mark_date),
                                  g.weight ? `váha ${g.weight}` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              >
                                <GradeChip
                                  mark={g.mark_text}
                                  weight={g.weight}
                                  size="sm"
                                  isNew={!g.seen}
                                />
                              </li>
                            ))}
                          </ul>
                          <details className="group mt-3">
                            <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-sm font-medium text-muted hover:text-ink [&::-webkit-details-marker]:hidden">
                              <ChevronRight
                                className="size-4 transition-transform group-open:rotate-90"
                                aria-hidden
                              />
                              Podrobnosti
                            </summary>
                            <ul className="mt-2 divide-y divide-line">
                              {list.map((g) => (
                                <li
                                  key={g.id}
                                  className="flex items-center gap-3 py-2"
                                >
                                  <GradeChip
                                    mark={g.mark_text}
                                    weight={g.weight}
                                    size="sm"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-ink">
                                      {g.caption || g.theme || "—"}
                                    </span>
                                    <span className="block text-xs text-muted">
                                      {[
                                        g.mark_date && formatDate(g.mark_date),
                                        g.weight ? `váha ${g.weight}` : "",
                                        g.points,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </details>
                        </>
                      )}
                    </Card>
                  </li>
                );
              })}
          </ul>
        </div>
      )}
    </>
  );
}
