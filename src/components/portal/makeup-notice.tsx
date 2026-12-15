"use client";

import Link from "next/link";
import { CircleHelp, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setExamMakeup } from "@/lib/actions/makeup";
import { formatDate, formatTime } from "@/lib/dates";
import type { MakeupState } from "@/lib/makeup";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";

/** Kdy test dopisuje: „út 16. 12. · 3. hodina (9:55–10:40) · N108“ */
export function makeupWhen(s: Extract<MakeupState, { kind: "makeup" }>) {
  if (!s.lesson) return "nejbližší hodina zatím není v rozvrhu";
  const l = s.lesson;
  return [`${formatDate(l.date, "EEEEEE d. M.")}`, `${l.lesson}. hodina (${formatTime(l.start)}–${formatTime(l.end)})`, l.room]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Testy, které student dopisuje, a otázky „psal jsi ho?“ (při absenci jen
 * část dne). Vidí jen on sám – data jsou z jeho absence v Bakalářích.
 */
export function MakeupNotice({ states, className }: { states: MakeupState[]; className?: string }) {
  if (!states.length) return null;
  return (
    <ul className={cn("space-y-3", className)} aria-label="Dopisování testů">
      {states.map((s) => (
        <MakeupItem key={s.exam.id} state={s} />
      ))}
    </ul>
  );
}

function MakeupItem({ state: s }: { state: MakeupState }) {
  const { pending, run } = useAction();
  const examLabel = `${s.exam.title} (${s.exam.subject.abbreviation || s.exam.subject.name}, ${formatDate(s.exam.exam_date, "d. M.")})`;

  if (s.kind === "ask") {
    return (
      <li className="flex flex-col gap-3 rounded-card border border-line bg-card p-4 sm:flex-row sm:items-center">
        <CircleHelp className="size-5 shrink-0 text-muted max-sm:hidden" aria-hidden />
        <p className="min-w-0 flex-1 text-sm text-slate-ink">
          <span className="block font-semibold text-ink">Test {examLabel} – máš ho napsaný?</span>
          V Bakalářích máš ten den absenci {s.absent} z {s.lessons} hodin.
        </p>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" loading={pending} onClick={() => run(() => setExamMakeup(s.exam.id, "missed"))}>
            Ne, dopisuju
          </Button>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => setExamMakeup(s.exam.id, "written"))}>
            Ano, mám
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex flex-col gap-3 rounded-card border border-[#7c4ddc]/30 bg-[#7c4ddc]/8 p-4 sm:flex-row sm:items-center">
      <span className="tt-mark-letter max-sm:hidden" data-kind="makeup" aria-hidden>
        D
      </span>
      <p className="min-w-0 flex-1 text-sm text-slate-ink">
        <span className="block text-xs font-bold tracking-wide text-[#6b3fd0] uppercase dark:text-[#b9a0f5]">Dopisuješ test</span>
        <Link href={`/testy#test-${s.exam.id}`} className="block font-semibold text-ink hover:underline">
          {examLabel}
        </Link>
        {makeupWhen(s)}
      </p>
      <div className="flex shrink-0 gap-2">
        {s.confirmed ? (
          <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => setExamMakeup(s.exam.id, "reset"))}>
            Zrušit
          </Button>
        ) : (
          <Button size="sm" variant="ghost" loading={pending} onClick={() => run(() => setExamMakeup(s.exam.id, "written"))}>
            <PenLine aria-hidden /> Už mám napsaný
          </Button>
        )}
      </div>
    </li>
  );
}
