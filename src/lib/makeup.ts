/**
 * Dopisování testů po absenci (jen pro studenty propojené s Bakaláři).
 * Čisté funkce bez databáze: z absence po dnech, testů a rozvrhu zjistí,
 * které testy student nepsal a ve které nejbližší hodině předmětu je dopisuje.
 *
 * Bakaláři vydávají absenci jen jako počty hodin za den, ne po hodinách.
 * Chyběl-li student celý den, test dopisuje automaticky. Chyběl-li jen část
 * dne, WeilHub se ho zeptá (rozhodnutí si uloží v exam_makeups).
 */
import type { AbsenceDay } from "./absence";
import {
  markMatchesCell,
  minutes,
  rowCells,
  type Cell,
  type DayRow,
  type StudyGroup,
  type TimetableMark,
  type TimetableWeek,
} from "./timetable";

export interface MakeupExam {
  id: string;
  title: string;
  exam_date: string;
  exam_time: string | null;
  study_group: StudyGroup | null;
  subject: { name: string; abbreviation: string };
}

/** Hodina, ve které student test dopisuje. */
export interface MakeupLesson {
  date: string;
  lesson: number;
  start: string;
  end: string;
  room: string;
}

export type MakeupState =
  | { kind: "makeup"; exam: MakeupExam; lesson: MakeupLesson | null; confirmed: boolean }
  | { kind: "ask"; exam: MakeupExam; absent: number; lessons: number };

/** Jak dlouho po testu se hledá hodina na dopsání (týdny). */
export const MAKEUP_SEARCH_WEEKS = 4;
/** Testy starší než tolik dní se už neřeší. */
export const MAKEUP_LOOKBACK_DAYS = 28;

const normTeacher = (t: string | null | undefined) => (t ?? "").replace(/\s+/g, " ").trim().toLowerCase();
const teaching = (c: Cell) => c.status !== "empty" && c.status !== "event" && c.status !== "cancelled";
const forGroup = (c: Cell, group: StudyGroup | null) => !group || c.group === "all" || c.group === group;

/** Počet vyučovacích hodin studenta v daný den (podle rozvrhu jeho skupiny). */
export function dayLessonCount(row: DayRow, group: StudyGroup | null): number {
  if (row.outsidePeriod || row.dayOverride) return 0;
  return new Set(rowCells(row).filter((c) => teaching(c) && forGroup(c, group)).map((c) => c.lesson)).size;
}

/** Zameškané hodiny dne (omluvené, neomluvené, čekající na omluvu, kvůli škole). */
export function absentHours(day: AbsenceDay | undefined): number {
  return day ? day.ok + day.missed + day.unsolved + day.school : 0;
}

function sortedRows(weeks: TimetableWeek[]) {
  return weeks
    .flatMap((w) => w.days.map((row) => ({ row, week: w })))
    .sort((a, b) => a.row.date.localeCompare(b.row.date));
}

/**
 * Nejbližší hodina předmětu testu po dni testu (ten týden, nebo další).
 * Přeskočí dny, kdy student zase chyběl celý den, odpadlé hodiny, volno
 * a suplování – test se dopisuje u vlastního vyučujícího předmětu.
 */
export function findMakeupLesson(
  weeks: TimetableWeek[],
  exam: MakeupExam,
  group: StudyGroup | null,
  skipDay: (row: DayRow) => boolean = () => false,
): MakeupLesson | null {
  const examGroup = exam.study_group;
  const rows = sortedRows(weeks);
  const subjectCells = (row: DayRow) =>
    rowCells(row).filter(
      (c) =>
        teaching(c) &&
        forGroup(c, group) &&
        (!examGroup || c.group === "all" || c.group === examGroup) &&
        markMatchesCell({ subjectName: exam.subject.name, subjectAbbr: exam.subject.abbreviation }, c),
    );
  // Vlastní vyučující předmětu podle stálého rozvrhu (u suplování je jiný učitel)
  const regular = new Set(
    rows.flatMap(({ row }) => subjectCells(row).map((c) => normTeacher(c.base?.teacher))).filter(Boolean),
  );
  const ownTeacher = (c: Cell) => !regular.size || !normTeacher(c.teacher) || regular.has(normTeacher(c.teacher));
  for (const { row, week } of rows) {
    if (row.date <= exam.exam_date || row.outsidePeriod || row.dayOverride || skipDay(row)) continue;
    const cell = subjectCells(row)
      .filter(ownTeacher)
      .sort((a, b) => a.lesson - b.lesson)[0];
    if (!cell) continue;
    const period = week.lessons.find((l) => l.lesson_number === cell.lesson);
    if (!period) continue;
    return { date: row.date, lesson: cell.lesson, start: period.start_time, end: period.end_time, room: cell.room };
  }
  return null;
}

/**
 * Stav dopisování pro testy studenta. Vrací jen to, co je potřeba ukázat:
 * testy k dopsání, dokud neskončí hodina na dopsání, a otázky u testů,
 * kdy student chyběl jen část dne.
 *
 * @param decisions examId → true (nepsal, dopisuje) / false (psal, neukazovat)
 */
export function resolveMakeups(input: {
  exams: MakeupExam[];
  weeks: TimetableWeek[];
  absence: AbsenceDay[];
  decisions: Map<string, boolean>;
  group: StudyGroup | null;
  today: string;
  nowMin: number;
}): MakeupState[] {
  const { weeks, group, today, nowMin } = input;
  const byDate = new Map(input.absence.map((d) => [d.date, d]));
  const rowFor = (date: string) => weeks.flatMap((w) => w.days).find((r) => r.date === date) ?? null;
  const absentAllDay = (row: DayRow) => {
    const n = dayLessonCount(row, group);
    return n > 0 && absentHours(byDate.get(row.date)) >= n;
  };

  const out: MakeupState[] = [];
  for (const exam of input.exams) {
    if (exam.exam_date > today) continue;
    if (group && exam.study_group && exam.study_group !== group) continue;
    const decision = input.decisions.get(exam.id);
    if (decision === false) continue;
    const row = rowFor(exam.exam_date);
    const lessons = row ? dayLessonCount(row, group) : 0;
    const absent = absentHours(byDate.get(exam.exam_date));
    const allDay = lessons > 0 && absent >= lessons;

    if (decision === true || allDay) {
      const lesson = findMakeupLesson(weeks, exam, group, absentAllDay);
      const over = lesson && (lesson.date < today || (lesson.date === today && nowMin >= minutes(lesson.end)));
      if (!over) out.push({ kind: "makeup", exam, lesson, confirmed: decision === true });
    } else if (absent > 0 && lessons > 0) {
      out.push({ kind: "ask", exam, absent, lessons });
    }
  }
  return out.sort((a, b) => a.exam.exam_date.localeCompare(b.exam.exam_date));
}

/** Odznaky D (dopisuje) do rozvrhu – v hodině, kdy se test dopisuje. */
export function makeupMarks(states: MakeupState[]): TimetableMark[] {
  return states.flatMap((s) =>
    s.kind === "makeup" && s.lesson
      ? [
          {
            kind: "makeup" as const,
            id: s.exam.id,
            title: s.exam.title,
            date: s.lesson.date,
            lesson: s.lesson.lesson,
            subjectName: s.exam.subject.name,
            subjectAbbr: s.exam.subject.abbreviation,
            href: `/testy#test-${s.exam.id}`,
            group: s.exam.study_group,
          },
        ]
      : [],
  );
}
