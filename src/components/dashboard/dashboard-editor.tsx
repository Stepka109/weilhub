"use client";

import * as React from "react";
import { ArrowDown, ArrowUp, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTrigger } from "@/components/ui/dialog";
import { updatePreferences } from "@/lib/actions/student";
import { DASHBOARD_CARDS, DASHBOARD_TILES } from "@/lib/dashboard";
import { cn } from "@/lib/utils";

interface Item {
  key: string;
  label: string;
  on: boolean;
}

/** Viditelné nahoře v pořadí, skryté pod nimi ve výchozím pořadí. */
function initial(all: readonly { key: string; label: string }[], visible: string[]): Item[] {
  const on = visible.map((k) => all.find((a) => a.key === k)).filter((a): a is { key: string; label: string } => !!a);
  const off = all.filter((a) => !visible.includes(a.key));
  return [...on.map((a) => ({ ...a, on: true })), ...off.map((a) => ({ ...a, on: false }))];
}

function List({ title, items, onChange }: { title: string; items: Item[]; onChange: (items: Item[]) => void }) {
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-muted">{title}</legend>
      <ul className="divide-y divide-line rounded-2xl border border-line">
        {items.map((it, i) => (
          <li key={it.key} className="flex items-center gap-3 px-3 py-2">
            <label className="flex flex-1 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={it.on}
                onChange={(e) => onChange(items.map((x) => (x.key === it.key ? { ...x, on: e.target.checked } : x)))}
                className="size-[18px] cursor-pointer accent-[var(--wh-blue)]"
              />
              <span className={cn("font-medium", it.on ? "text-ink" : "text-muted")}>{it.label}</span>
            </label>
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-slate-soft hover:text-ink disabled:opacity-30" aria-label={`${it.label} výš`}>
              <ArrowUp className="size-4" />
            </button>
            <button type="button" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-slate-soft hover:text-ink disabled:opacity-30" aria-label={`${it.label} níž`}>
              <ArrowDown className="size-4" />
            </button>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

/** Tlačítko „Upravit“ na nástěnce: výběr a pořadí dlaždic a karet. */
export function DashboardEditor({ tiles, cards }: { tiles: string[]; cards: string[] }) {
  const [open, setOpen] = React.useState(false);
  const [t, setT] = React.useState(() => initial(DASHBOARD_TILES, tiles));
  const [c, setC] = React.useState(() => initial(DASHBOARD_CARDS, cards));
  const [pending, startTransition] = React.useTransition();

  function save(reset = false) {
    startTransition(async () => {
      const res = await updatePreferences({
        dashboard: reset ? null : { tiles: t.filter((x) => x.on).map((x) => x.key), cards: c.filter((x) => x.on).map((x) => x.key) },
      });
      if (!res.ok) return void toast.error(res.error);
      setOpen(false);
      if (reset) {
        setT(initial(DASHBOARD_TILES, DASHBOARD_TILES.map((x) => x.key)));
        setC(initial(DASHBOARD_CARDS, DASHBOARD_CARDS.map((x) => x.key)));
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setT(initial(DASHBOARD_TILES, tiles));
          setC(initial(DASHBOARD_CARDS, cards));
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <SlidersHorizontal aria-hidden /> Upravit
        </Button>
      </DialogTrigger>
      <DialogContent title="Upravit nástěnku" wide>
        <div className="grid gap-6 sm:grid-cols-2">
          <List title="Dlaždice" items={t} onChange={setT} />
          <List title="Karty" items={c} onChange={setC} />
        </div>
        <DialogFooter className="sm:justify-between">
          <Button variant="ghost" onClick={() => save(true)} disabled={pending}>
            Výchozí
          </Button>
          <Button onClick={() => save()} loading={pending}>
            Uložit
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
