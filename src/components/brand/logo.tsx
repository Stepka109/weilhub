import { cn } from "@/lib/utils";

/*
 * Logo WeilHub 2027: nápis WEILHUB (Wordmark). Symbol knihy (LogoMark)
 * zůstává pro ikonu aplikace a nastavení.
 */
export const BOOK =
  "M88.08 0H26.754C17.876 0 7.947 7.831 7.947 18.31v77.696a3.974 3.974 0 0 0 3.972 3.974s58.666.021 63.357.021a3.974 3.974 0 0 0 3.974-3.974c0-3.581 3.522-8.995 8.83-8.995a3.974 3.974 0 0 0 3.973-3.974V3.974A3.974 3.974 0 0 0 88.08 0M13.907 18.461h59.464V94.04l-59.464-.021zm72.186 62.75c-.846.121-1.654.322-2.428.585V10.265a1.987 1.987 0 0 0-1.986-1.987H24.834a1.987 1.987 0 0 0 0 3.974h54.857v71.673a16 16 0 0 0-2.509 2.375V16.556a1.906 1.906 0 0 0-1.906-1.905H14.564c1.858-5.099 7.344-8.691 12.19-8.691h59.339z";

/*
 * Nápis WEILHUB (2027): vlastní geometrická písmena se „šablonovými“
 * mezerami (E ze tří čar, oddělená příčka H a bříška B). Nakreslené ručně,
 * žádný font. Tahy mají tloušťku 19 v mřížce 651 × 100.
 */
const WORD_W = [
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

/** Symbol (kniha). Přechod barev je stejný jako v návrhu loga. */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg
      viewBox="4 -3 92 106"
      className={cn("size-8 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id="wh-logo-gradient" gradientTransform="rotate(25)" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" style={{ stopColor: "var(--wh-logo-from, #050922)" }} />
          <stop offset="100%" stopColor="#6EE6C7" />
        </linearGradient>
      </defs>
      <path d={BOOK} fill="url(#wh-logo-gradient)" />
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
