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
