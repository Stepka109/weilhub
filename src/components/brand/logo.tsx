import { cn } from "@/lib/utils";

/*
 * Logo WeilHub 2027: kniha s listy (přechod tmavě modrá → mátová)
 * a nápis WeilHub. Tvary jsou převzaté z návrhu loga (SVG).
 */
export const BOOK =
  "M88.08 0H26.754C17.876 0 7.947 7.831 7.947 18.31v77.696a3.974 3.974 0 0 0 3.972 3.974s58.666.021 63.357.021a3.974 3.974 0 0 0 3.974-3.974c0-3.581 3.522-8.995 8.83-8.995a3.974 3.974 0 0 0 3.973-3.974V3.974A3.974 3.974 0 0 0 88.08 0M13.907 18.461h59.464V94.04l-59.464-.021zm72.186 62.75c-.846.121-1.654.322-2.428.585V10.265a1.987 1.987 0 0 0-1.986-1.987H24.834a1.987 1.987 0 0 0 0 3.974h54.857v71.673a16 16 0 0 0-2.509 2.375V16.556a1.906 1.906 0 0 0-1.906-1.905H14.564c1.858-5.099 7.344-8.691 12.19-8.691h59.339z";

export const WORDMARK =
  "M0.22 4.05L2.62 13.73L3.98 13.73L6.19 6.64L8.33 13.73L9.72 13.73L12.15 4.05L10.67 4.05L8.90 11.14L6.89 4.05L5.50 4.05L3.46 11.14L1.74 4.05ZM18.83 10.49C18.84 10.33 18.86 10.18 18.86 10.00C18.86 7.52 17.54 6.15 15.72 6.15C13.90 6.15 12.60 7.52 12.60 10.00C12.60 12.60 14.04 13.920 15.81 13.92C17.14 13.92 17.96 13.17 18.37 12.61L17.49 11.84C17.15 12.33 16.59 12.71 15.86 12.71C14.88 12.71 14 12.03 13.85 10.49ZM15.74 7.35C16.73 7.35 17.46 8.08 17.61 9.49L13.85 9.49C13.99 8.12 14.71 7.35 15.74 7.35ZM20.72 6.33L20.72 13.73L22.05 13.73L22.05 6.33ZM21.38 3.50C20.93 3.50 20.62 3.82 20.62 4.30C20.62 4.76 20.93 5.10 21.38 5.10C21.83 5.10 22.15 4.76 22.15 4.30C22.15 3.82 21.83 3.50 21.38 3.50ZM24.18 3.84L24.18 13.73L25.51 13.73L25.51 3.39ZM27.71 4.05L27.71 13.73L29.13 13.73L29.13 9.45L33.57 9.45L33.57 13.73L35 13.73L35 4.05L33.57 4.05L33.57 8.12L29.13 8.12L29.13 4.05ZM37.14 6.33L37.14 11.21C37.14 13.08 38.18 13.92 39.68 13.92C40.67 13.92 41.45 13.54 42.01 12.81L42.01 13.73L43.27 13.73L43.27 6.33L41.94 6.33L41.94 11.34C41.52 12.33 40.88 12.66 40.10 12.66C39.16 12.66 38.47 12.17 38.47 10.99L38.47 6.33ZM45.40 3.85L45.40 13.73L46.66 13.73L46.66 12.80C47.14 13.44 47.88 13.92 48.89 13.92C50.95 13.92 51.72 11.96 51.72 10.04C51.72 8.12 50.95 6.15 48.89 6.15C47.92 6.15 47.21 6.59 46.73 7.18L46.73 3.39ZM48.58 7.36C49.98 7.36 50.44 8.64 50.44 10.02C50.44 11.42 49.98 12.68 48.57 12.68C47.68 12.68 47.11 12.21 46.73 11.48L46.73 8.57C47.11 7.88 47.68 7.36 48.58 7.36Z";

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

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-ink", className)}>
      <LogoMark />
      {!compact && (
        <svg viewBox="0 3 52 11.3" className="logo-text h-[1.15rem] w-auto" aria-hidden>
          <path d={WORDMARK} fill="currentColor" />
        </svg>
      )}
      <span className="sr-only">WeilHub</span>
    </span>
  );
}
