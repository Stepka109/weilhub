/**
 * Čas učení (měří se sám v sekci Materiály) – čisté výpočty bez databáze.
 * Dny a týdny se počítají v českém čase (todayIso).
 */
import { schoolWeek, shiftDate, todayIso } from "./dates";

export interface StudySession {
  id: string;
  subject_id: string | null;
  started_at: string;
  last_seen_at: string;
}

/** Stejné hodnoty jako v databázi: záznam se prodlužuje, jen když navazuje, nejvýš 12 h. */
export const MAX_SESSION_MS = 12 * 3600_000;
export const PING_MS = 30_000;
export const GAP_MS = 90_000;

export function sessionMs(s: Pick<StudySession, "started_at" | "last_seen_at">): number {
  return Math.max(0, Math.min(Date.parse(s.last_seen_at) - Date.parse(s.started_at), MAX_SESSION_MS));
}

/** Běží teď? (poslední „jsem tu“ před méně než 90 s) */
export function sessionRunning(s: Pick<StudySession, "last_seen_at">, now: number): boolean {
  return now - Date.parse(s.last_seen_at) < GAP_MS;
}

export interface StudySummary {
  running: StudySession | null;
  todayMs: number;
  weekMs: number;
  totalMs: number;
  /** Tento týden podle předmětu (null = bez předmětu), nejvíc nahoře */
  weekBySubject: { subject_id: string | null; ms: number }[];
  /** Posledních 7 dní (nejstarší první) */
  lastDays: { date: string; ms: number }[];
}

export function summarizeStudy(sessions: StudySession[], now: number = Date.now()): StudySummary {
  const today = todayIso(new Date(now));
  const monday = schoolWeek(today)[0];
  const days = Array.from({ length: 7 }, (_, i) => shiftDate(today, i - 6));
  const perDay = new Map<string, number>();
  const perSubject = new Map<string | null, number>();
  let todayMs = 0;
  let weekMs = 0;
  let totalMs = 0;
  for (const s of sessions) {
    const ms = sessionMs(s);
    const day = todayIso(new Date(s.started_at));
    totalMs += ms;
    if (day === today) todayMs += ms;
    if (day >= monday && day <= today) {
      weekMs += ms;
      perSubject.set(s.subject_id, (perSubject.get(s.subject_id) ?? 0) + ms);
    }
    perDay.set(day, (perDay.get(day) ?? 0) + ms);
  }
  return {
    running: sessions.find((s) => sessionRunning(s, now)) ?? null,
    todayMs,
    weekMs,
    totalMs,
    weekBySubject: [...perSubject].map(([subject_id, ms]) => ({ subject_id, ms })).sort((a, b) => b.ms - a.ms),
    lastDays: days.map((date) => ({ date, ms: perDay.get(date) ?? 0 })),
  };
}

/** „1 h 25 min“, „12 min“, „0 min“ */
export function formatStudy(ms: number): string {
  const min = Math.floor(ms / 60_000);
  const h = Math.floor(min / 60);
  if (h === 0) return `${min} min`;
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

/** Stopky na sekundy „0:05:09“ */
export function formatClock(ms: number): string {
  const sec = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(sec / 3600)}:${pad(Math.floor((sec % 3600) / 60))}:${pad(sec % 60)}`;
}

/** Dnešní čas učení (pro odznak stopek). */
export function todayStudyMs(sessions: StudySession[], now: number = Date.now()): number {
  const today = todayIso(new Date(now));
  return sessions.filter((s) => todayIso(new Date(s.started_at)) === today).reduce((a, s) => a + sessionMs(s), 0);
}
