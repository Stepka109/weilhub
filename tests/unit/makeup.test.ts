import { describe, expect, it } from "vitest";
import { applyVariants, buildTimetableWeek, cellCode, cellName, markMatchesCell, placeMarks, rowCells, type LessonVariant } from "@/lib/timetable";
import { dayLessons } from "@/lib/widget";
import { makeupMarks, resolveMakeups, type MakeupExam } from "@/lib/makeup";
import type { AbsenceDay } from "@/lib/absence";

const cfg = { cycle: ["A", "E", "B", "F"], referenceMonday: "2026-09-14", referenceWeek: "B" };
const periods = [1, 2, 3, 4].map((n) => ({ lesson_number: n, start_time: `0${7 + n}:00:00`, end_time: `0${7 + n}:45:00` }));
const slot = (cycle: string, day: number, lesson: number, code: string, name = code) => ({
  cycle_week: cycle, day_of_week: day, lesson_number: lesson, subject_code: code, subject_name: name, teacher: "T", room: "N108",
});
// Úterý 3. hodina a čtvrtek 1. hodina čeština ve všech týdnech, k tomu matematika
const slots = ["A", "E", "B", "F"].flatMap((c) => [
  slot(c, 2, 3, "CJL", "Český jazyk a literatura"),
  slot(c, 4, 1, "CJL", "Český jazyk a literatura"),
  slot(c, 1, 1, "MAT"),
  slot(c, 2, 1, "MAT"),
  slot(c, 2, 2, "MAT"),
  slot(c, 3, 2, "MAT"),
  slot(c, 5, 2, "MAT"),
]);
const week = (monday: string, overrides: Parameters<typeof buildTimetableWeek>[0]["overrides"] = []) =>
  buildTimetableWeek({ monday, config: cfg, periods, slots, overrides, dayOverrides: [], group: "S1" });

describe("čeština ČJ-L / ČJ-M", () => {
  const v = (o: Partial<LessonVariant>): LessonVariant => ({
    cycle_week: null, day_of_week: null, date: null, lesson_number: 3, study_group: "all", subject_code: "CJL", variant: "ČJ-L", ...o,
  });

  it("stálá varianta platí každý daný týden cyklu, výjimka na den má přednost", () => {
    const variants = [
      v({ cycle_week: "B", day_of_week: 2 }),
      v({ cycle_week: "B", day_of_week: 4, lesson_number: 1, variant: "ČJ-M" }),
      v({ date: "2026-10-15", lesson_number: 1, variant: null }),
    ];
    const b = applyVariants(week("2026-10-12"), variants); // týden B
    const tue = rowCells(b.days[1]).find((c) => c.lesson === 3)!;
    expect(cellCode(tue)).toBe("ČJ-L");
    expect(cellName(tue)).toBe("Český jazyk – literatura");
    expect(tue.code).toBe("CJL"); // kód pro testy a úkoly zůstává
    expect(tue.variant?.source).toBe("permanent");
    // Čtvrtek: stálá ČJ-M, ale ten den výjimka „nerozlišovat“
    expect(cellCode(rowCells(b.days[3]).find((c) => c.lesson === 1)!)).toBe("CJL");

    const f = applyVariants(week("2026-10-19"), variants); // týden F – stálá B neplatí
    expect(cellCode(rowCells(f.days[1]).find((c) => c.lesson === 3)!)).toBe("CJL");
    const next = applyVariants(week("2026-11-09"), variants); // zase týden B
    expect(cellCode(rowCells(next.days[3]).find((c) => c.lesson === 1)!)).toBe("ČJ-M");
  });

  it("varianta se neukáže u jiného předmětu ani u odpadlé hodiny; widget ji převezme", () => {
    const variants = [v({ date: "2026-10-13" }), v({ date: "2026-10-13", lesson_number: 1 })];
    const cancelled = week("2026-10-12", [
      { id: "x", week_start: "2026-10-12", day_of_week: 2, lesson_number: 3, kind: "cancelled", subject_code: null, subject_name: null, title: null, teacher: null, room: null, note: null },
    ]);
    applyVariants(cancelled, variants);
    expect(rowCells(cancelled.days[1]).every((c) => !c.variant)).toBe(true);

    const w = applyVariants(week("2026-10-12"), variants);
    expect(dayLessons(w.days[1], w).map((l) => l.code)).toEqual(["MAT", "MAT", "ČJ-L"]);
    // Test z češtiny se k hodině ČJ-L pořád přiřadí
    const tue = rowCells(w.days[1]).find((c) => c.lesson === 3)!;
    expect(markMatchesCell({ subjectAbbr: "CJL", subjectName: "Český jazyk" }, tue)).toBe(true);
  });
});

describe("dopisování testu po absenci", () => {
  const exam: MakeupExam = {
    id: "e1", title: "Diktát", exam_date: "2026-10-13", exam_time: null, study_group: null,
    subject: { name: "Český jazyk", abbreviation: "ČJ" },
  };
  const day = (date: string, ok: number): AbsenceDay => ({ date, ok, unsolved: 0, missed: 0, late: 0, soon: 0, school: 0 });
  const weeks = [week("2026-10-12"), week("2026-10-19")];
  const base = { exams: [exam], weeks, decisions: new Map<string, boolean>(), group: "S1" as const, today: "2026-10-14", nowMin: 600 };

  it("chyběl celý den → dopisuje v nejbližší hodině předmětu", () => {
    const [s] = resolveMakeups({ ...base, absence: [day("2026-10-13", 3)] });
    expect(s).toMatchObject({ kind: "makeup", lesson: { date: "2026-10-15", lesson: 1, start: "08:00:00", room: "N108" } });
    // Odznak D v rozvrhu přesně u té hodiny
    const placed = placeMarks(weeks[0], makeupMarks([s]));
    expect([...placed.keys()]).toEqual(["2026-10-15:1:all"]);
  });

  it("chyběl i v den další hodiny → až v následující (další týden)", () => {
    const [s] = resolveMakeups({ ...base, absence: [day("2026-10-13", 3), day("2026-10-15", 1)] });
    expect(s).toMatchObject({ kind: "makeup", lesson: { date: "2026-10-20", lesson: 3 } });
  });

  it("chyběl jen část dne → zeptá se; potvrzení a zamítnutí se respektují", () => {
    const absence = [day("2026-10-13", 1)];
    expect(resolveMakeups({ ...base, absence })).toEqual([{ kind: "ask", exam, absent: 1, lessons: 3 }]);
    const yes = resolveMakeups({ ...base, absence, decisions: new Map([["e1", true]]) });
    expect(yes[0]).toMatchObject({ kind: "makeup", confirmed: true, lesson: { date: "2026-10-15" } });
    expect(resolveMakeups({ ...base, absence: [day("2026-10-13", 3)], decisions: new Map([["e1", false]]) })).toEqual([]);
    expect(resolveMakeups({ ...base, absence: [] })).toEqual([]);
  });

  it("po skončení hodiny na dopsání se už neukazuje; test jiné skupiny se neřeší", () => {
    const absence = [day("2026-10-13", 3)];
    expect(resolveMakeups({ ...base, absence, today: "2026-10-15", nowMin: 8 * 60 + 30 })).toHaveLength(1);
    expect(resolveMakeups({ ...base, absence, today: "2026-10-15", nowMin: 8 * 60 + 45 })).toEqual([]);
    expect(resolveMakeups({ ...base, absence, exams: [{ ...exam, study_group: "S2" }] })).toEqual([]);
  });

  it("při suplování se dopisuje až v další hodině s vlastním vyučujícím", () => {
    const supl = { id: "s", week_start: "2026-10-12", day_of_week: 4, lesson_number: 1, kind: "changed" as const,
      subject_code: "CJL", subject_name: "Český jazyk a literatura", title: null, teacher: "Suplující", room: "N108", note: null };
    const w = [week("2026-10-12", [supl]), week("2026-10-19")];
    const [s] = resolveMakeups({ ...base, weeks: w, absence: [day("2026-10-13", 3)] });
    expect(s).toMatchObject({ kind: "makeup", lesson: { date: "2026-10-20", lesson: 3 } });
    // Jen jiná místnost (stejný učitel) dopisování nepřesouvá
    const room = { ...supl, kind: "changed" as const, teacher: "T", room: "S113" };
    const [r] = resolveMakeups({ ...base, weeks: [week("2026-10-12", [room]), week("2026-10-19")], absence: [day("2026-10-13", 3)] });
    expect(r).toMatchObject({ lesson: { date: "2026-10-15", lesson: 1 } });
    expect([...placeMarks(w[1], makeupMarks([s])).keys()]).toEqual(["2026-10-20:3:all"]);
  });
});
