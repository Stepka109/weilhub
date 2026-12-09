"use client";

import * as React from "react";
import { Bug, Lightbulb, MessageSquareText, Send } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form-controls";
import { sendFeedback } from "@/lib/actions/feedback";
import { FEEDBACK_KINDS, FEEDBACK_MAX, type FeedbackKind } from "@/lib/feedback";
import { cn } from "@/lib/utils";

const ICON: Record<FeedbackKind, typeof Bug> = { bug: Bug, idea: Lightbulb, feedback: MessageSquareText };

export function FeedbackForm() {
  const [kind, setKind] = React.useState<FeedbackKind>("bug");
  const [message, setMessage] = React.useState("");
  const [sent, setSent] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await sendFeedback({ kind, message });
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Odesláno.");
      setMessage("");
      setSent(true);
    });
  }

  return (
    <Card className="max-w-3xl p-5 sm:p-6">
      <form onSubmit={submit} className="space-y-4">
        <h2 className="font-display text-lg font-bold text-ink">Našli jste chybu nebo máte nápad? Pošlete ji sem.</h2>

        <div role="radiogroup" aria-label="Typ zprávy" className="flex flex-wrap gap-2">
          {FEEDBACK_KINDS.map((k) => {
            const Icon = ICON[k.value];
            const active = kind === k.value;
            return (
              <button
                key={k.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setKind(k.value)}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
                  active ? "border-primary bg-primary text-on-primary" : "border-line bg-card text-muted hover:text-ink",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {k.label}
              </button>
            );
          })}
        </div>

        <label htmlFor="fb-message" className="sr-only">
          Zpráva
        </label>
        <Textarea
          id="fb-message"
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            setSent(false);
          }}
          maxLength={FEEDBACK_MAX}
          rows={10}
          className="min-h-64"
          placeholder={
            kind === "bug"
              ? "Co se stalo, kde (na jaké stránce) a co jsi čekal(a), že se stane?"
              : kind === "idea"
                ? "Co by se ti na WeilHubu hodilo?"
                : "Co se ti líbí, nebo co bychom měli zlepšit?"
          }
          required
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted">
            {message.length} / {FEEDBACK_MAX}
          </span>
          <Button type="submit" loading={pending} disabled={message.trim().length < 3}>
            {!pending && <Send aria-hidden />} Odeslat
          </Button>
        </div>
        {sent && (
          <p role="status" className="rounded-2xl bg-mint px-4 py-3 text-sm text-mint-ink">
            Díky! Zpráva dorazila správcům.
          </p>
        )}
      </form>
    </Card>
  );
}
