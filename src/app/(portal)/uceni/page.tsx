import Link from "next/link";
import { FolderOpen, Timer } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { requireUser } from "@/lib/auth";
import { getMyStudySessions, getStudyLeaderboard } from "@/lib/data/study";
import { StudyLeaderboard } from "@/components/study/leaderboard";
import { AutoRefresh } from "@/components/study/auto-refresh";
import { getSubjects } from "@/lib/data/portal";
import { formatDate, schoolWeek, todayIso } from "@/lib/dates";
import { formatClock, formatStudy, summarizeStudy } from "@/lib/study";

export const metadata = { title: "Učení" };

export default async function StudyPage() {
  const user = await requireUser();
  const week = schoolWeek(todayIso())[0];
  const [sessions, subjects, board] = await Promise.all([
    getMyStudySessions(),
    getSubjects(),
    getStudyLeaderboard(week),
  ]);
  const s = summarizeStudy(sessions);
  const name = (id: string | null) => (id ? (subjects.find((x) => x.id === id)?.name ?? "Předmět") : "Bez předmětu");
  const maxDay = Math.max(...s.lastDays.map((d) => d.ms), 1);
  const maxSubject = Math.max(...s.weekBySubject.map((x) => x.ms), 1);

  return (
    <>
      <AutoRefresh />
      <PageHeader title="Učení" description="Čas se měří sám, když máš otevřené Materiály. Týdenní čas vidí třída v žebříčku." />

      {sessions.length === 0 ? (
        <Card>
          <EmptyState
            icon={Timer}
            title="Zatím žádný čas"
            description="Otevři si materiály a stopky se spustí samy. Po 10 minutách bez aktivity se zastaví."
            action={
              <Link
                href="/materialy"
                className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary"
              >
                <FolderOpen className="size-4" aria-hidden />
                Do materiálů
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <div className="mb-8 grid grid-cols-3 gap-3">
            <div className="rounded-card bg-primary p-4 text-on-primary">
              <p className="text-sm opacity-80">Dnes</p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums sm:text-3xl">{formatClock(s.todayMs)}</p>
            </div>
            <div className="rounded-card border border-line bg-card p-4">
              <p className="text-sm text-muted">Tento týden</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">{formatStudy(s.weekMs)}</p>
            </div>
            <div className="rounded-card border border-line bg-card p-4">
              <p className="text-sm text-muted">Celkem</p>
              <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums sm:text-3xl">{formatStudy(s.totalMs)}</p>
            </div>
          </div>

          <section aria-labelledby="uceni-dny" className="mb-8">
            <h2 id="uceni-dny" className="mb-3 border-b-2 border-ink pb-2 font-display text-lg font-bold text-ink">
              Posledních 7 dní
            </h2>
            <Card className="p-4 sm:p-5">
              <ul className="flex h-40 items-end gap-2 sm:gap-4">
                {s.lastDays.map((d) => (
                  <li key={d.date} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                    <span className="text-[11px] text-muted tabular-nums">{d.ms ? formatStudy(d.ms) : ""}</span>
                    <span
                      className={`w-full max-w-12 rounded-t-lg ${d.ms ? "bg-mint" : "bg-slate-soft"}`}
                      style={{ height: `${Math.max(4, (d.ms / maxDay) * 100)}%` }}
                      aria-hidden
                    />
                    <span className="text-xs font-semibold text-ink capitalize">{formatDate(d.date, "EEEEEE")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          {s.weekBySubject.length > 0 && (
            <section aria-labelledby="uceni-predmety">
              <h2 id="uceni-predmety" className="mb-3 border-b-2 border-ink pb-2 font-display text-lg font-bold text-ink">
                Tento týden podle předmětů
              </h2>
              <ul className="space-y-2">
                {s.weekBySubject.map((x) => (
                  <li key={x.subject_id ?? "-"} className="rounded-card border border-line bg-card px-4 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="min-w-0 truncate font-semibold text-ink">{name(x.subject_id)}</p>
                      <p className="shrink-0 text-sm font-semibold text-ink tabular-nums">{formatStudy(x.ms)}</p>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-soft">
                      <div className="h-full rounded-full bg-mint" style={{ width: `${(x.ms / maxSubject) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
      <div className="mt-8">
        <StudyLeaderboard {...board} userId={user.id} week={week} />
      </div>
    </>
  );
}
