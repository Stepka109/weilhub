import { Trophy } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UserAvatar } from "@/components/layout/user-avatar";
import { formatDate, shiftDate } from "@/lib/dates";
import { formatStudy } from "@/lib/study";
import type { LeaderboardRow, StudyAward } from "@/lib/data/study";
import { cn } from "@/lib/utils";
import { LeaderboardJoinButton } from "./leaderboard-controls";

const MEDAL = ["bg-yellow text-yellow-ink", "bg-slate-soft text-slate-ink", "bg-orange text-orange-ink"];

/** Odznak vítěze týdne (pohár s počtem výher). */
export function TrophyBadge({ count, className }: { count: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full bg-yellow px-2 py-0.5 text-xs font-bold text-yellow-ink", className)}
      title={`Nejpilnější týdne: ${count}×`}
    >
      <Trophy className="size-3.5" fill="currentColor" aria-hidden />
      {count > 1 && <span className="tabular-nums">{count}×</span>}
      <span className="sr-only">Nejpilnější týdne {count}×</span>
    </span>
  );
}

export function StudyLeaderboard({
  rows,
  joined,
  awards,
  userId,
  week,
}: {
  rows: LeaderboardRow[];
  joined: boolean;
  awards: StudyAward[];
  userId: string;
  week: string;
}) {
  const wins = new Map<string, number>();
  for (const a of awards) wins.set(a.user_id, (wins.get(a.user_id) ?? 0) + 1);
  const lastWeek = awards.find((a) => a.week_start === shiftDate(week, -7));
  const lastWinner = lastWeek?.profile?.display_name ?? null;
  const myIndex = rows.findIndex((r) => r.user_id === userId);
  const gap = myIndex > 0 ? rows[0].ms - rows[myIndex].ms : 0;

  return (
    <section aria-labelledby="uceni-zebricek" className="mb-8">
      <div className="mb-3 flex items-end justify-between gap-3 border-b-2 border-ink pb-2">
        <h2 id="uceni-zebricek" className="font-display text-lg font-bold text-ink">
          Žebříček týdne
        </h2>
        <span className="text-sm text-muted">
          {formatDate(week, "d. M.")} – {formatDate(shiftDate(week, 6), "d. M.")}
        </span>
      </div>

      <Card className="mb-3 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-yellow text-yellow-ink">
          <Trophy className="size-5" fill="currentColor" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-ink">Kdo bude v neděli první, získá odznak Nejpilnější týdne na profil.</p>
          <p className="text-muted">
            {joined
              ? myIndex === 0
                ? "Teď vedeš, drž to!"
                : myIndex > 0
                  ? `Jsi ${myIndex + 1}. – na první místo ti chybí ${formatStudy(gap)}.`
                  : "Zatím tento týden nemáš žádný čas – otevři Materiály."
              : "V žebříčku jsou jen ti, kdo se zapojí. Ostatní vidí tvé jméno a čas za tento týden."}
            {lastWinner && ` Minulý týden vyhrál(a) ${lastWinner}.`}
          </p>
        </div>
        <LeaderboardJoinButton joined={joined} />
      </Card>

      {rows.length === 0 ? (
        <p className="px-1 text-sm text-muted">Tento týden zatím nikdo ze zapojených nic nenaměřil.</p>
      ) : (
        <ol className="space-y-2">
          {rows.map((r, i) => (
            <li
              key={r.user_id}
              className={cn(
                "flex items-center gap-3 rounded-card border bg-card px-3 py-2.5 sm:px-4",
                r.user_id === userId ? "border-ink" : "border-line",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-full font-display text-sm font-bold tabular-nums",
                  MEDAL[i] ?? "text-muted",
                )}
              >
                {i + 1}
              </span>
              <UserAvatar name={r.display_name} path={r.avatar_path} className="size-9" />
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="truncate font-semibold text-ink">
                  {r.display_name}
                  {r.user_id === userId && <span className="font-normal text-muted"> (ty)</span>}
                </span>
                <TrophyBadge count={wins.get(r.user_id) ?? 0} />
              </span>
              <span className="shrink-0 font-display font-bold text-ink tabular-nums">{formatStudy(r.ms)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
