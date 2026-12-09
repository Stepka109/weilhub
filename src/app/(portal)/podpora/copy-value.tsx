"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";

export function CopyValue({ value, label }: { value: string; label: string }) {
  const [done, setDone] = React.useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      toast.success(`${label} je zkopírované.`);
      setTimeout(() => setDone(false), 2000);
    } catch {
      toast.error("Kopírování se nepovedlo. Označ text a zkopíruj ho ručně.");
    }
  }
  return (
    <button
      type="button"
      onClick={copy}
      className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-card text-slate-ink transition-colors hover:text-primary"
      aria-label={`Zkopírovat: ${label}`}
    >
      {done ? <Check className="size-[18px]" /> : <Copy className="size-[18px]" />}
    </button>
  );
}
