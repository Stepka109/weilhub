import { gradeTone } from "@/lib/grades";
import { cn } from "@/lib/utils";

const TONE = {
  "1": "bg-[#d5f5e3] text-[#0d6b3f] dark-grade-1",
  "2": "bg-[#e6f4d2] text-[#3f6512] dark-grade-2",
  "3": "bg-[#fff0c2] text-[#7a5600] dark-grade-3",
  "4": "bg-[#ffe1cc] text-[#a24a0b] dark-grade-4",
  "5": "bg-[#ffd9df] text-[#b42343] dark-grade-5",
  other: "bg-slate-soft text-slate-ink",
} as const;

/** Známka ve čtverečku – barva podle hodnoty, větší váha = tučnější rámeček. */
export function GradeChip({
  mark,
  weight,
  size = "md",
  isNew,
}: {
  mark: string;
  weight?: number | null;
  size?: "sm" | "md" | "lg";
  isNew?: boolean;
}) {
  const heavy = (weight ?? 1) >= 3;
  return (
    <span
      className={cn(
        "grade-chip relative inline-grid shrink-0 place-items-center font-display leading-none font-bold tabular-nums",
        TONE[gradeTone(mark)],
        {
          sm: "h-7 min-w-7 rounded-lg px-1 text-sm",
          md: "h-10 min-w-10 rounded-xl px-1.5 text-lg",
          lg: "h-12 min-w-12 rounded-xl px-2 text-xl",
        }[size],
        heavy && "ring-2 ring-current/35",
      )}
    >
      {mark}
      {isNew && (
        <span
          className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-card bg-accent"
          aria-label="nová"
        />
      )}
    </span>
  );
}
