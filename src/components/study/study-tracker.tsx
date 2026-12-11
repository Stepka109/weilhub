"use client";

import * as React from "react";
import Link from "next/link";
import { Timer } from "lucide-react";
import { studyPing } from "@/lib/actions/study";
import { formatClock, PING_MS } from "@/lib/study";
import { cn } from "@/lib/utils";

/** Po této době bez pohybu, psaní nebo posouvání se měření zastaví. */
const IDLE_MS = 10 * 60_000;
const STORE_KEY = "wh-study-session";

/**
 * Měří čas učení v sekci Materiály: jen když je stránka vidět a člověk je
 * aktivní. Server dostává každých 30 s „jsem tu“; ukazuje se odznak se stopkami.
 */
export function StudyTracker({ subjectId, todayMs }: { subjectId: string | null; todayMs: number }) {
  // Dnešní čas ze serveru + to, co přibude tady (neresetuje se při odchodu)
  const [elapsed, setElapsed] = React.useState(todayMs);
  const [active, setActive] = React.useState(true);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    // Navázat na záznam z předchozí stránky (stejný předmět, do 90 s navazuje server)
    let session: string | null = null;
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE_KEY) ?? "null") as { id: string; subjectId: string | null } | null;
      if (saved && saved.subjectId === subjectId) session = saved.id;
    } catch {
      /* nic uloženého */
    }
    let lastInput = Date.now();
    let lastTick = Date.now();
    let busy = false;
    let stopped = false;

    const isActive = () => document.visibilityState === "visible" && Date.now() - lastInput < IDLE_MS;
    const ping = async () => {
      if (busy || stopped || !isActive()) return;
      busy = true;
      try {
        const res = await studyPing(session, subjectId);
        if (res.ok && res.data) {
          session = res.data.id;
          try {
            sessionStorage.setItem(STORE_KEY, JSON.stringify({ id: session, subjectId }));
          } catch {
            /* soukromý režim */
          }
        }
        else if (!res.ok) {
          stopped = true;
          setFailed(true);
        }
      } catch {
        /* bez sítě – zkusí se při dalším „jsem tu“ */
      } finally {
        busy = false;
      }
    };
    const onInput = () => {
      const wasIdle = !isActive();
      lastInput = Date.now();
      if (wasIdle) void ping();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") onInput();
    };

    void ping();
    const pingTimer = window.setInterval(ping, PING_MS);
    const tick = window.setInterval(() => {
      const now = Date.now();
      const on = isActive() && !stopped;
      if (on) setElapsed((e) => e + (now - lastTick));
      setActive(on);
      lastTick = now;
    }, 1000);
    const events = ["pointermove", "pointerdown", "keydown", "scroll", "touchstart", "wheel"] as const;
    for (const e of events) window.addEventListener(e, onInput, { passive: true });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(pingTimer);
      window.clearInterval(tick);
      for (const e of events) window.removeEventListener(e, onInput);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [subjectId]);

  if (failed) return null;
  return (
    <Link
      href="/uceni"
      title="Čas učení se měří sám, když tu jsi. Zastaví se po 10 minutách bez aktivity."
      className={cn(
        "fixed right-4 bottom-[calc(88px+var(--safe-bottom))] z-30 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3.5 py-2 text-sm font-semibold text-ink shadow-lg shadow-ink/10 transition-colors hover:border-line-strong lg:bottom-6",
      )}
    >
      <span className={cn("relative grid size-5 place-items-center", active ? "text-ink" : "text-muted")}>
        <Timer className="size-[18px]" aria-hidden />
        {active && <span className="absolute -top-0.5 -right-0.5 size-2 animate-pulse rounded-full bg-accent" aria-hidden />}
      </span>
      <span className="tabular-nums">{formatClock(elapsed)}</span>
      <span className="text-xs font-medium text-muted">{active ? "dnes" : "pozastaveno"}</span>
    </Link>
  );
}
