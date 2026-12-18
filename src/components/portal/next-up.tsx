import Link from "next/link";
import { ArrowRight, ClipboardCheck, FileCheck } from "lucide-react";
import { AssignmentDialog } from "@/components/portal/assignment-dialog";
import type { AssignmentListItem, getExams } from "@/lib/data/portal";
import { dueInfo, formatDate, formatDue, formatTime } from "@/lib/dates";
type ExamItem = Awaited<ReturnType<typeof getExams>>[number];
type TaskItem = AssignmentListItem;

const NEXT_CARD =
  "group flex h-full min-w-0 items-center gap-3 rounded-card border border-line bg-card p-3 text-left transition-colors hover:border-ink/25";

/** Nejbližší test: datum v dlaždici, odkaz na test. */
export function NextExamCard({ exam, today, more }: { exam: ExamItem | null; today: string; more: number }) {
  if (!exam) {
    return (
      <Link href="/testy" className={NEXT_CARD}>
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-bg text-muted">
          <FileCheck className="size-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">Žádný test v plánu</span>
          <span className="block text-xs text-muted">Nové testy se objeví tady.</span>
        </span>
      </Link>
    );
  }
  const info = dueInfo(exam.exam_date, today);
  return (
    <Link href={`/testy#test-${exam.id}`} className={NEXT_CARD}>
      <span className="flex w-12 shrink-0 flex-col items-center rounded-xl border-2 border-rose-ink/70 py-1">
        <span className="text-[10px] leading-tight font-semibold text-rose-ink uppercase">
          {formatDate(exam.exam_date, "EEEEEE")}
        </span>
        <span className="font-display text-lg leading-tight font-bold text-ink">
          {formatDate(exam.exam_date, "d.")}
        </span>
        <span className="text-[10px] leading-tight text-muted">{formatDate(exam.exam_date, "LLL")}</span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold tracking-wide text-rose-ink uppercase">
          Nejbližší test · {info.label.toLowerCase()}
        </span>
        <span className="block truncate font-semibold text-ink">{exam.title}</span>
        <span className="block truncate text-xs text-muted">
          {exam.subject.name}
          {exam.exam_time ? ` · ${formatTime(exam.exam_time)}` : ""}
          {more > 0 ? ` · další: ${more}` : ""}
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

/** Nejbližší nesplněný úkol: otevře detail úkolu. */
export function NextTaskCard({ task, today }: { task: TaskItem | null; today: string }) {
  if (!task) {
    return (
      <Link href="/ukoly" className={NEXT_CARD}>
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-bg text-muted">
          <ClipboardCheck className="size-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-semibold text-ink">Žádný úkol</span>
          <span className="block text-xs text-muted">Všechno máš hotové.</span>
        </span>
      </Link>
    );
  }
  const info = dueInfo(task.due_date, today);
  return (
    <AssignmentDialog assignment={task} className={NEXT_CARD}>
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-mint text-mint-ink">
        <ClipboardCheck className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold tracking-wide text-mint-ink uppercase">
          Nejbližší úkol · {info.label.toLowerCase()}
        </span>
        <span className="block truncate font-semibold text-ink">{task.title}</span>
        <span className="block truncate text-xs text-muted">
          {task.subject.name} · odevzdat {formatDue(task.due_date, task.due_time)}
        </span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
    </AssignmentDialog>
  );
}
