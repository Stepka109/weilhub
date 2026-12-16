import { GraduationCap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader, PillTabs } from "@/components/ui/misc";
import { GradeChip } from "@/components/grades/grade-chip";
import { GradeCalculator } from "@/components/grades/grade-calculator";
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

export default async function GradesPage({
  searchParams,
}: PageProps<"/znamky">) {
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
  const sp = await searchParams;
  const view =
    sp.zobrazeni === "predmety" || sp.zobrazeni === "kalkulacka"
      ? sp.zobrazeni
      : "nejnovejsi";
  const { subjects, grades } = await getMyGrades();
  const unseen = grades.filter((g) => !g.seen).length;
  const bySubject = new Map<string, GradeItem[]>();
  for (const g of grades)
    bySubject.set(g.subject_id, [...(bySubject.get(g.subject_id) ?? []), g]);
  const subjectName = (id: string) => {
    const s = subjects.find((x) => x.subject_id === id);
    return s?.name || s?.abbr || "";
  };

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
        <>
          <div className="mb-6 flex justify-center">
            <PillTabs
              label="Zobrazení známek"
              items={[
                {
                  href: "/znamky",
                  label: "Od nejnovějších",
                  active: view === "nejnovejsi",
                },
                {
                  href: "/znamky?zobrazeni=predmety",
                  label: "Podle předmětů",
                  active: view === "predmety",
                },
                {
                  href: "/znamky?zobrazeni=kalkulacka",
                  label: "Kalkulačka",
                  active: view === "kalkulacka",
                },
              ]}
            />
          </div>

          {view === "kalkulacka" ? (
            <GradeCalculator
              subjects={subjects
                .filter((s) => bySubject.has(s.subject_id))
                .map((s) => ({
                  id: s.subject_id,
                  name: s.name || s.abbr,
                  marks: bySubject
                    .get(s.subject_id)!
                    .map((g) => ({ mark: g.mark_text, weight: g.weight })),
                }))}
            />
          ) : view === "nejnovejsi" ? (
            <ul className="space-y-2">
              {grades.map((g) => (
                <li key={g.id}>
                  <GradeRow grade={g} title={subjectName(g.subject_id)} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="space-y-8">
              {subjects
                .filter((s) => bySubject.has(s.subject_id))
                .map((s) => (
                  <section
                    key={s.subject_id}
                    aria-labelledby={`p-${s.subject_id}`}
                  >
                    <div className="mb-3 flex items-center justify-between gap-3 border-b-2 border-ink pb-2">
                      <h2
                        id={`p-${s.subject_id}`}
                        className="min-w-0 truncate font-display text-lg font-bold text-ink"
                      >
                        {s.name || s.abbr}
                      </h2>
                      {s.average && (
                        <span className="shrink-0 rounded-full bg-accent/30 px-3 py-1 text-sm font-semibold text-ink">
                          Průměr{" "}
                          <span className="font-display text-base font-bold tabular-nums">
                            {s.average}
                          </span>
                        </span>
                      )}
                    </div>
                    <ul className="space-y-2">
                      {bySubject.get(s.subject_id)!.map((g) => (
                        <li key={g.id}>
                          <GradeRow
                            grade={g}
                            title={g.caption || g.theme || "Známka"}
                            sub={g.caption ? g.theme : ""}
                          />
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Řádek známky: známka vlevo, předmět/popis uprostřed, datum a váha vpravo (na mobilu pod sebou). */
function GradeRow({
  grade: g,
  title,
  sub,
}: {
  grade: GradeItem;
  title: string;
  sub?: string;
}) {
  const second = sub ?? g.caption;
  const third = sub === undefined ? g.theme : "";
  return (
    <div className="flex items-center gap-3 rounded-card border border-line bg-card px-3 py-3 sm:gap-4 sm:px-5">
      <GradeChip
        mark={g.mark_text}
        weight={g.weight}
        size="lg"
        isNew={!g.seen}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-ink">{title}</p>
        {second && <p className="truncate text-sm text-slate-ink">{second}</p>}
        {third && <p className="truncate text-xs text-muted">{third}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        {g.mark_date && (
          <span className="text-xs text-muted tabular-nums sm:text-sm">
            {formatDate(g.mark_date)}
          </span>
        )}
        {g.weight !== null && (
          <span className="rounded-md bg-slate-soft px-1.5 py-0.5 text-[11px] font-semibold text-slate-ink sm:text-xs">
            Váha {g.weight}
          </span>
        )}
        {g.points && (
          <span className="text-[11px] text-muted">{g.points} b.</span>
        )}
      </div>
    </div>
  );
}
