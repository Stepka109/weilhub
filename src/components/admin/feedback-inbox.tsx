"use client";

import * as React from "react";
import { Bug, Check, Lightbulb, MessageSquareText, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { deleteFeedback, setFeedbackResolved } from "@/lib/actions/feedback";
import { formatDateTime } from "@/lib/dates";
import { FEEDBACK_LABEL, type FeedbackItem, type FeedbackKind } from "@/lib/feedback";
import { cn } from "@/lib/utils";

const ICON: Record<FeedbackKind, typeof Bug> = { bug: Bug, idea: Lightbulb, feedback: MessageSquareText };
const TONE: Record<FeedbackKind, string> = {
  bug: "bg-rose text-rose-ink",
  idea: "bg-yellow text-yellow-ink",
  feedback: "bg-light-blue text-primary",
};
const ROLE: Record<string, string> = { admin: "administrátor", editor: "editor", student: "student" };

/** Zprávy od uživatelů v přehledu administrace (jen pro administrátory). */
export function FeedbackInbox({ items }: { items: FeedbackItem[] }) {
  const [pending, startTransition] = React.useTransition();

  function toggle(item: FeedbackItem) {
    startTransition(async () => {
      const res = await setFeedbackResolved(item.id, !item.resolved);
      if (!res.ok) toast.error(res.error);
    });
  }

  if (!items.length) return <p className="px-5 py-4 text-sm text-muted sm:px-6">Zatím žádné zprávy.</p>;

  return (
    <ul className="max-h-[36rem] divide-y divide-line overflow-y-auto">
      {items.map((item) => {
        const Icon = ICON[item.kind] ?? MessageSquareText;
        return (
          <li key={item.id} className={cn("px-5 py-4 sm:px-6", item.resolved && "opacity-60")}>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold", TONE[item.kind])}>
                <Icon className="size-3.5" aria-hidden />
                {FEEDBACK_LABEL[item.kind] ?? item.kind}
              </span>
              {item.resolved && <span className="rounded-full bg-mint px-2 py-0.5 font-semibold text-mint-ink">Vyřízeno</span>}
              <span className="text-muted">{formatDateTime(item.created_at)}</span>
            </div>
            <p className="mt-2 text-sm whitespace-pre-wrap text-ink [overflow-wrap:anywhere]">{item.message}</p>
            <p className="mt-2 text-xs text-muted">
              Od: <span className="font-medium text-ink">{item.author_name || "Smazaný uživatel"}</span>
              {item.author_role && ` (${ROLE[item.author_role] ?? item.author_role})`}
              {item.author_email && (
                <>
                  {" · "}
                  <a href={`mailto:${item.author_email}`} className="text-primary hover:underline">
                    {item.author_email}
                  </a>
                </>
              )}
            </p>
            {item.user_agent && <p className="mt-0.5 truncate text-xs text-muted" title={item.user_agent}>Zařízení: {item.user_agent}</p>}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={pending} onClick={() => toggle(item)}>
                {item.resolved ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                {item.resolved ? "Vrátit mezi nevyřízené" : "Vyřízeno"}
              </Button>
              <ConfirmDialog
                trigger={
                  <Button size="sm" variant="danger-soft">
                    <Trash2 aria-hidden /> Smazat
                  </Button>
                }
                title="Smazat zprávu?"
                description="Zpráva se smaže natrvalo."
                confirmLabel="Smazat"
                onConfirm={async () => {
                  const res = await deleteFeedback(item.id);
                  if (!res.ok) toast.error(res.error);
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
