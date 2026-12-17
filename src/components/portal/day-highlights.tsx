import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { DayHighlight, HighlightKind } from "@/lib/day-highlights";
import { cn } from "@/lib/utils";

/** Barva, písmeno a štítek pro každý druh (testy oranžově jako v rozvrhu). */
const TONE: Record<HighlightKind, { box: string; letter: string; label: string; char: string }> = {
  test: {
    box: "border-[#ff8a00]/35 bg-[#ff8a00]/10 hover:border-[#ff8a00]/60",
    letter: "bg-[#ff8a00]",
    label: "text-[#b85f00] dark:text-[#ffb35c]",
    char: "T",
  },
  assignment: {
    box: "border-[#2f7de1]/30 bg-[#2f7de1]/8 hover:border-[#2f7de1]/55",
    letter: "bg-[#2f7de1]",
    label: "text-[#1f5fb3] dark:text-[#8dbbf5]",
    char: "Ú",
  },
  cancelled: {
    box: "border-[#e0313c]/30 bg-[#e0313c]/8 hover:border-[#e0313c]/55",
    letter: "bg-[#e0313c]",
    label: "text-[#b8222c] dark:text-[#f59aa0]",
    char: "O",
  },
  changed: {
    box: "border-[#e0a800]/40 bg-[#ffc93c]/14 hover:border-[#e0a800]/65",
    letter: "bg-[#e0a800]",
    label: "text-[#8a6500] dark:text-[#f5d36e]",
    char: "S",
  },
  room: {
    box: "border-[#e0a800]/40 bg-[#ffc93c]/14 hover:border-[#e0a800]/65",
    letter: "bg-[#e0a800]",
    label: "text-[#8a6500] dark:text-[#f5d36e]",
    char: "M",
  },
  event: {
    box: "border-[#16a37b]/30 bg-[#16a37b]/8 hover:border-[#16a37b]/55",
    letter: "bg-[#16a37b]",
    label: "text-[#0f7a5c] dark:text-[#7fe0c2]",
    char: "A",
  },
  holiday: {
    box: "border-[#16a37b]/30 bg-[#16a37b]/8 hover:border-[#16a37b]/55",
    letter: "bg-[#16a37b]",
    label: "text-[#0f7a5c] dark:text-[#7fe0c2]",
    char: "V",
  },
  deadline: {
    box: "border-[#d6336c]/30 bg-[#d6336c]/8 hover:border-[#d6336c]/55",
    letter: "bg-[#d6336c]",
    label: "text-[#a8244f] dark:text-[#f59abb]",
    char: "!",
  },
};

/**
 * Horní pruh nástěnky: co se ten den děje (testy, úkoly, odpadlé hodiny,
 * suplování, akce). Když se nic neděje, nezobrazí se nic.
 */
export function DayHighlights({ items, dayLabel }: { items: DayHighlight[]; dayLabel: string }) {
  if (!items.length) return null;
  return (
    <ul className={cn("grid gap-3", items.length > 1 && "lg:grid-cols-2")} aria-label={`Důležité – ${dayLabel}`}>
      {items.map((h, i) => {
        const t = TONE[h.kind];
        // Štítek podle dne: „Dnes píšeš test“, „Zítra odpadá…“
        const label = dayLabel === "Dnes" ? h.label : `${dayLabel} · ${h.label}`;
        return (
          <li key={h.key} className={cn(items.length % 2 === 1 && i === 0 && "lg:col-span-2")}>
            <Link
              href={h.href}
              className={cn("group flex h-full items-center gap-3 rounded-card border p-4 transition-colors", t.box)}
            >
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-md text-xs font-extrabold text-white shadow-sm",
                  t.letter,
                )}
                aria-hidden
              >
                {t.char}
              </span>
              <span className="min-w-0 flex-1 text-sm text-slate-ink">
                <span className={cn("block text-xs font-bold tracking-wide uppercase", t.label)}>{label}</span>
                <span className="block truncate font-semibold text-ink">{h.title}</span>
                {h.detail && <span className="block truncate">{h.detail}</span>}
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                aria-hidden
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
