/**
 * Absence z Bakalářů (API v3, /api/3/absence/student) → snímek WeilHubu.
 * Čisté funkce bez sítě a databáze, aby šly otestovat.
 */
import { bakDate } from "./bakalari";

export interface BakAbsence {
  PercentageThreshold?: number | null;
  Absences?:
    | { Date?: string | null; Unsolved?: number | null; Ok?: number | null; Missed?: number | null; Late?: number | null; Soon?: number | null; School?: number | null; DistanceTeaching?: number | null }[]
    | null;
  AbsencesPerSubject?:
    | { SubjectName?: string | null; LessonsCount?: number | null; Base?: number | null; Late?: number | null; Soon?: number | null; School?: number | null; DistanceTeaching?: number | null }[]
    | null;
}

export interface AbsenceDay {
  date: string;
  /** Neomluvené čekající na omluvu */
  unsolved: number;
  /** Omluvené */
  ok: number;
  /** Neomluvené */
  missed: number;
  late: number;
  soon: number;
  school: number;
}

export interface AbsenceSubject {
  name: string;
  lessons: number;
  missed: number;
  late: number;
  soon: number;
  school: number;
  /** Podíl zameškaných hodin 0–1 */
  ratio: number;
}

/**
 * Hranice absence v předmětu, kterou WeilHub ukazuje (30 %). Platí místo
 * hranice z Bakalářů; nad ní hrozí, že student nebude klasifikován.
 */
export const ABSENCE_LIMIT = 0.3;

export interface AbsenceSnapshot {
  /** Hranice podílu zameškaných hodin (0–1), nad kterou hrozí neklasifikace */
  threshold: number | null;
  days: AbsenceDay[];
  subjects: AbsenceSubject[];
  totals: { ok: number; missed: number; unsolved: number; late: number; soon: number; school: number; hours: number };
}

const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
const clean = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

export function parseAbsence(json: BakAbsence): AbsenceSnapshot {
  const days: AbsenceDay[] = [];
  for (const d of json.Absences ?? []) {
    const date = bakDate(d.Date);
    if (!date) continue;
    const day = { date, unsolved: n(d.Unsolved), ok: n(d.Ok), missed: n(d.Missed), late: n(d.Late), soon: n(d.Soon), school: n(d.School) };
    if (day.unsolved + day.ok + day.missed + day.late + day.soon + day.school > 0) days.push(day);
  }
  days.sort((a, b) => b.date.localeCompare(a.date));

  const subjects: AbsenceSubject[] = (json.AbsencesPerSubject ?? [])
    .map((s) => {
      const lessons = n(s.LessonsCount);
      const missed = n(s.Base);
      return { name: clean(s.SubjectName), lessons, missed, late: n(s.Late), soon: n(s.Soon), school: n(s.School), ratio: lessons ? missed / lessons : 0 };
    })
    .filter((s) => s.name && s.lessons > 0)
    .sort((a, b) => b.ratio - a.ratio || a.name.localeCompare(b.name, "cs"));

  const t = json.PercentageThreshold;
  const threshold = typeof t === "number" && t > 0 ? (t > 1 ? t / 100 : t) : null;
  const sum = (k: keyof AbsenceDay) => days.reduce((acc, d) => acc + (d[k] as number), 0);
  const totals = { ok: sum("ok"), missed: sum("missed"), unsolved: sum("unsolved"), late: sum("late"), soon: sum("soon"), school: sum("school"), hours: 0 };
  totals.hours = totals.ok + totals.missed + totals.unsolved;
  return { threshold, days, subjects, totals };
}
