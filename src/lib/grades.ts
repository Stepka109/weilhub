/**
 * Známky z Bakalářů (API v3, /api/3/marks) → řádky WeilHubu.
 * Čisté funkce bez sítě a databáze, aby šly otestovat.
 */
import { bakDate } from "./bakalari";

interface BakMark {
  Id?: string | null;
  MarkText?: string | null;
  Caption?: string | null;
  Theme?: string | null;
  Weight?: number | null;
  MarkDate?: string | null;
  EditDate?: string | null;
  IsPoints?: boolean | null;
  PointsText?: string | null;
  MaxPoints?: number | null;
  SubjectId?: string | null;
}

export interface BakMarks {
  Subjects?:
    | {
        Subject?: {
          Id?: string | null;
          Abbrev?: string | null;
          Name?: string | null;
        } | null;
        AverageText?: string | null;
        Marks?: BakMark[] | null;
      }[]
    | null;
}

export interface GradeSubjectRow {
  subject_id: string;
  abbr: string;
  name: string;
  average: string;
  position: number;
}

export interface GradeRow {
  id: string;
  subject_id: string;
  mark_text: string;
  caption: string;
  theme: string;
  weight: number | null;
  points: string;
  mark_date: string | null;
}

const clean = (v: string | null | undefined, n: number) =>
  (v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function parseMarks(json: BakMarks): {
  subjects: GradeSubjectRow[];
  grades: GradeRow[];
} {
  const subjects: GradeSubjectRow[] = [];
  const grades: GradeRow[] = [];
  (json.Subjects ?? []).forEach((s, i) => {
    const id = clean(s.Subject?.Id, 60);
    if (!id) return;
    subjects.push({
      subject_id: id,
      abbr: clean(s.Subject?.Abbrev, 30),
      name: clean(s.Subject?.Name, 120),
      average: clean(s.AverageText, 20),
      position: i,
    });
    for (const m of s.Marks ?? []) {
      const markId = clean(m.Id, 60);
      const text =
        clean(m.MarkText, 20) || (m.IsPoints ? clean(m.PointsText, 20) : "");
      if (!markId || !text) continue;
      grades.push({
        id: markId,
        subject_id: id,
        mark_text: text,
        caption: clean(m.Caption, 300),
        theme: clean(m.Theme, 500),
        weight:
          typeof m.Weight === "number" && Number.isFinite(m.Weight)
            ? m.Weight
            : null,
        points:
          m.IsPoints && m.MaxPoints
            ? clean(`${m.PointsText ?? ""}/${m.MaxPoints}`, 40)
            : "",
        mark_date: bakDate(m.MarkDate) ?? bakDate(m.EditDate),
      });
    }
  });
  return { subjects, grades };
}

/** Barva známky podle hodnoty (1 nejlepší … 5 nejhorší); ostatní (N, A, body…) neutrálně. */
export function gradeTone(mark: string): "1" | "2" | "3" | "4" | "5" | "other" {
  const m = /^([1-5])/.exec(mark.trim());
  return m ? (m[1] as "1" | "2" | "3" | "4" | "5") : "other";
}

/** Nové známky = takové, které v databázi ještě nebyly (při prvním propojení žádné). */
export function newGradeIds(
  existing: Set<string>,
  incoming: GradeRow[],
  firstSync: boolean,
): string[] {
  if (firstSync) return [];
  return incoming.filter((g) => !existing.has(g.id)).map((g) => g.id);
}

/* ------------------------------------------------- kalkulačka známek */

/** Známky, které jdou zadat v kalkulačce (1, 1-, 2 … 5). Mínus = o půl stupně hůř. */
export const CALC_MARKS = ["1", "1-", "2", "2-", "3", "3-", "4", "4-", "5"] as const;

/** Číselná hodnota známky („2-“ = 2,5); body, N, A apod. se do průměru nepočítají. */
export function markValue(mark: string): number | null {
  const m = /^\s*([1-5])\s*(-)?\s*$/.exec(mark);
  if (!m) return null;
  const v = Number(m[1]) + (m[2] ? 0.5 : 0);
  return Math.min(v, 5);
}

export interface CalcMark {
  mark: string;
  weight: number | null;
}

/** Vážený průměr (váha chybí = 1). Bez známek s hodnotou null. */
export function weightedAverage(marks: CalcMark[]): number | null {
  let sum = 0;
  let weights = 0;
  for (const m of marks) {
    const v = markValue(m.mark);
    if (v === null) continue;
    const w = m.weight && m.weight > 0 ? m.weight : 1;
    sum += v * w;
    weights += w;
  }
  return weights ? sum / weights : null;
}

/**
 * Jakou známku (nejhorší možnou) je potřeba dostat s danou váhou, aby průměr
 * byl nejvýš `target`. Výsledek: známka, „any“ (stačí i 5), nebo „impossible“
 * (nestačí ani 1).
 */
export function requiredMark(marks: CalcMark[], target: number, weight: number): string | "any" | "impossible" {
  const w = weight > 0 ? weight : 1;
  const fits = (mark: string) => {
    const avg = weightedAverage([...marks, { mark, weight: w }]);
    return avg !== null && avg <= target + 1e-9;
  };
  const worstFirst = [...CALC_MARKS].reverse();
  if (fits(worstFirst[0])) return "any";
  const found = worstFirst.find(fits);
  return found ?? "impossible";
}

/**
 * Nejvyšší průměr, se kterým student dostane danou známku na vysvědčení
 * (1,00–1,50 = 1; 1,51–2,50 = 2 …).
 */
export function finalGradeLimit(grade: number): number {
  return grade + 0.5;
}

/**
 * Kolik známek `mark` s váhou `weight` je potřeba přidat, aby průměr
 * byl nejvýš `target`. 0 = už teď stačí, null = touto známkou to nejde
 * (nebo by jich bylo víc než `max`).
 */
export function marksNeeded(marks: CalcMark[], target: number, mark: string, weight: number, max = 50): number | null {
  const w = weight > 0 ? weight : 1;
  const v = markValue(mark);
  if (v === null) return null;
  const now = weightedAverage(marks);
  if (now !== null && now <= target + 1e-9) return 0;
  if (v > target + 1e-9) return null;
  const added: CalcMark[] = [];
  for (let n = 1; n <= max; n++) {
    added.push({ mark, weight: w });
    const avg = weightedAverage([...marks, ...added]);
    if (avg !== null && avg <= target + 1e-9) return n;
  }
  return null;
}

/** Průměr k zobrazení: 1,67 */
export function formatAverage(v: number | null): string {
  return v === null ? "–" : v.toFixed(2).replace(".", ",");
}
