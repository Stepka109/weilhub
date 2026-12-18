import { cn } from "@/lib/utils";

/*
 * Logo WeilHub 2027: nápis WEILHUB (Wordmark) a ikona aplikace
 * s písmenem W (AppIcon, také favikona a ikony na plochu).
 */
/*
 * Nápis WEILHUB (2027): vlastní geometrická písmena se „šablonovými“
 * mezerami (E ze tří čar, oddělená příčka H a bříška B). Nakreslené ručně,
 * žádný font. Tahy mají tloušťku 19 v mřížce 651 × 100.
 */
export const WORD_W = [
  "M0 0H20.9L47.57 100H26.67Z",
  "M26.67 100H47.57L74.45 42H53.55Z",
  "M53.55 42H74.45L101.33 100H80.43Z",
  "M80.43 100H101.33L128 0H107.1Z",
];
const WORD_EIL = "M144 9.5H220M144 50H209.36M144 90.5H220M245.5 0V100M280.5 0V90.5H345";
const WORD_HUB =
  "M370.5 0V100M441.5 0V100M387 50H425M476.5 0V57A33.5 33.5 0 0 0 543.5 57V0M578.5 0V100" +
  "M595 9.5H614.25A19.25 19.25 0 0 1 614.25 48H595M595 48H620.25A21.25 21.25 0 0 1 620.25 90.5H595";

/**
 * Nápis WEILHUB. „WEIL“ má barvu textu, „HUB“ ve světlém režimu hlavní
 * mátovou barvu, v tmavém režimu je celý nápis světlý (třída .wh-logo-hub).
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 651 100" className={cn("h-[1.05rem] w-auto", className)} aria-hidden>
      <g fill="currentColor">
        {WORD_W.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path d={WORD_EIL} fill="none" stroke="currentColor" strokeWidth={19} />
      <path d={WORD_HUB} className="wh-logo-hub" fill="none" stroke="currentColor" strokeWidth={19} />
    </svg>
  );
}

/** Barvy ikony aplikace: tmavá (varianta A) a světlá (varianta C). */
export const ICON_COLORS = {
  dark: { bg: "#0f2020", fg: "#ffffff" },
  light: { bg: "#eef3f2", fg: "#0f2020" },
} as const;

/**
 * Ikona aplikace: písmeno W z nápisu ve čtverci se zaoblenými rohy
 * (mřížka 246 × 246, W 128 × 100 uprostřed).
 */
export function AppIcon({ className, tone = "dark" }: { className?: string; tone?: keyof typeof ICON_COLORS }) {
  const c = ICON_COLORS[tone];
  return (
    <svg viewBox="0 0 246 246" className={cn("size-8 shrink-0", className)} aria-hidden>
      <rect width="246" height="246" rx="55" fill={c.bg} />
      <g transform="translate(59 73)" fill={c.fg}>
        {WORD_W.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center text-ink", className)}>
      <Wordmark className="logo-text" />
      <span className="sr-only">WeilHub</span>
    </span>
  );
}
