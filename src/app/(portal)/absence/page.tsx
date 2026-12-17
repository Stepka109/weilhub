import Link from "next/link";
import { CalendarX2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { RefreshButton } from "@/components/grades/grades-controls";
import { requireUser } from "@/lib/auth";
import { getGradesLink, getMyAbsence } from "@/lib/data/grades";
import { gradesConfigured, scheduleGradesSync } from "@/lib/grades-sync";
import { formatDate, formatDateTime } from "@/lib/dates";
import { ABSENCE_LIMIT, type AbsenceDay } from "@/lib/absence";

export const metadata = { title: "Absence" };

const KINDS: { key: keyof Omit<AbsenceDay, "date">; label: string; cls: string }[] = [
  { key: "ok", label: "Omluvené", cls: "bg-mint text-mint-ink" },
  { key: "unsolved", label: "Čeká na omluvu", cls: "bg-yellow text-yellow-ink" },
  { key: "missed", label: "Neomluvené", cls: "bg-rose text-rose-ink" },
  { key: "late", label: "Pozdní příchody", cls: "bg-orange text-orange-ink" },
  { key: "soon", label: "Dřívější odchody", cls: "bg-lavender text-lavender-ink" },
  { key: "school", label: "Školní akce", cls: "bg-sky text-sky-ink" },
];

const pct = (r: number) => `${Math.round(r * 1000) / 10} %`.replace(".", ",");

export default async function AbsencePage() {
  const user = await requireUser();
  if (!gradesConfigured()) {
    return (
      <>
        <PageHeader title="Absence" />
        <Card>
          <EmptyState icon={CalendarX2} title="Už brzy" description="Absence z Bakalářů." />
        </Card>
      </>
    );
  }

  const link = await getGradesLink(user.id);
  if (!link?.active) {
    return (
      <>
        <PageHeader title="Absence" />
        <Card>
          <EmptyState
            icon={CalendarX2}
            title="Propoj své Bakaláře"
            description="Absence se načte spolu se známkami."
            action={
              <Link
                href="/znamky"
                className="inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-on-primary"
              >
                Propojit v Známkách
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  scheduleGradesSync(user.id);
  const snap = await getMyAbsence();
  const header = (
    <PageHeader
      title="Absence"
      description={
        link.last_error
          ? link.last_error
          : snap
            ? `Aktualizováno ${formatDateTime(snap.updated_at)}`
            : undefined
      }
      actions={<RefreshButton />}
    />
  );

  if (!snap) {
    return (
      <>
        {header}
        <Card>
          <EmptyState icon={CalendarX2} title="Absence se načítá" description="Zkus to za chvíli znovu." />
        </Card>
      </>
    );
  }

  const { totals, subjects, days } = snap.data;
  // Pevná hranice WeilHubu (ne ta z Bakalářů)
  const threshold: number | null = ABSENCE_LIMIT;
  const stats = KINDS.filter((k) => k.key === "ok" || k.key === "unsolved" || k.key === "missed" || totals[k.key] > 0);
  const maxRatio = Math.max(threshold ?? 0, ...subjects.map((s) => s.ratio), 0.01);

  return (
    <>
      {header}

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2 rounded-card bg-ink p-4 text-on-primary sm:col-span-1">
          <p className="text-sm opacity-80">Zameškáno celkem</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">
            {totals.hours} <span className="text-base font-semibold">h</span>
          </p>
        </div>
        {stats.map((k) => (
          <div key={k.key} className="rounded-card border border-line bg-card p-4">
            <p className="flex items-center gap-2 text-sm text-muted">
              <span className={`size-2.5 rounded-full ${k.cls.split(" ")[0]}`} aria-hidden />
              {k.label}
            </p>
            <p className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">{totals[k.key]}</p>
          </div>
        ))}
      </div>

      {subjects.length > 0 && (
        <section aria-labelledby="abs-predmety" className="mb-8">
          <div className="mb-3 flex items-end justify-between gap-3 border-b-2 border-ink pb-2">
            <h2 id="abs-predmety" className="font-display text-lg font-bold text-ink">
              Podle předmětů
            </h2>
            {threshold !== null && <span className="text-sm text-muted">Hranice {pct(threshold)}</span>}
          </div>
          <ul className="space-y-2">
            {subjects.map((s) => {
              const over = threshold !== null && s.ratio >= threshold;
              const near = !over && threshold !== null && s.ratio >= threshold * 0.8;
              return (
                <li key={s.name} className="rounded-card border border-line bg-card px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="min-w-0 truncate font-semibold text-ink">{s.name}</p>
                    <p className="shrink-0 text-sm tabular-nums">
                      <span className={over ? "font-bold text-rose-ink" : near ? "font-bold text-orange-ink" : "font-semibold text-ink"}>
                        {pct(s.ratio)}
                      </span>
                      <span className="text-muted">
                        {" "}
                        · {s.missed} z {s.lessons} h
                      </span>
                    </p>
                  </div>
                  <div className="relative mt-2 h-2 overflow-hidden rounded-full bg-slate-soft">
                    <div
                      className={`h-full rounded-full ${over ? "bg-rose-ink" : near ? "bg-orange-ink" : "bg-accent"}`}
                      style={{ width: `${Math.min(100, (s.ratio / maxRatio) * 100)}%` }}
                    />
                    {threshold !== null && (
                      <div
                        className="absolute inset-y-0 w-0.5 bg-ink/60"
                        style={{ left: `${(threshold / maxRatio) * 100}%` }}
                        aria-hidden
                      />
                    )}
                  </div>
                  {(s.late > 0 || s.soon > 0 || s.school > 0) && (
                    <p className="mt-1.5 text-xs text-muted">
                      {[
                        s.late > 0 && `pozdě ${s.late}×`,
                        s.soon > 0 && `dřív odchod ${s.soon}×`,
                        s.school > 0 && `školní akce ${s.school} h`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="abs-dny">
        <h2 id="abs-dny" className="mb-3 border-b-2 border-ink pb-2 font-display text-lg font-bold text-ink">
          Po dnech
        </h2>
        {days.length === 0 ? (
          <Card>
            <EmptyState icon={CalendarX2} title="Žádná absence" description="Zatím žádné zameškané hodiny." />
          </Card>
        ) : (
          <ul className="space-y-2">
            {days.map((d) => (
              <li
                key={d.date}
                className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-card px-4 py-3"
              >
                <span className="font-semibold text-ink capitalize tabular-nums">{formatDate(d.date, "EEEEEE d. M. yyyy")}</span>
                <span className="flex flex-wrap gap-1.5">
                  {KINDS.filter((k) => d[k.key] > 0).map((k) => (
                    <span key={k.key} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${k.cls}`}>
                      {k.label} {d[k.key]}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
