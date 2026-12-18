import { describe, expect, it } from "vitest";
import { dayHighlights, type HighlightInput } from "@/lib/day-highlights";
import type { WidgetLesson } from "@/lib/widget";

const L = (lesson: number, start: string, end: string, status: WidgetLesson["status"], code: string, extra: Partial<WidgetLesson> = {}): WidgetLesson => ({
  lesson, lessonTo: lesson, start, end, status, code, name: code, teacher: "Novák", room: "N108", detail: "", group: "all", accent: "red", ...extra,
});
const date = "2026-12-17";
const base: HighlightInput = { date, nowMin: -1, lessons: [], dayOverride: null, exams: [], assignments: [], events: [] };

describe("dayHighlights – co se ten den děje", () => {
  it("prázdný den nic nevrací", () => expect(dayHighlights(base)).toEqual([]));

  it("řadí testy a úkoly před změny rozvrhu", () => {
    const out = dayHighlights({
      ...base,
      lessons: [L(1, "08:00", "08:45", "cancelled", "EKA"), L(3, "09:55", "10:40", "default", "MAT")],
      exams: [{ id: "e", title: "Rovnice", exam_date: date, exam_time: null, subject: { name: "Matematika", abbreviation: "MAT" } }],
      assignments: [{ id: "a", title: "Esej", due_date: date, due_time: "20:00:00", subject: { name: "Čeština", abbreviation: "ČJ" } }],
      events: [{ id: "n", title: "Exkurze", kind: "event", event_date: date, event_time: null }],
    });
    expect(out.map((h) => h.kind)).toEqual(["test", "assignment", "cancelled", "event"]);
    expect(out[0].detail).toContain("3. hodina (9:55)");
    expect(out[1].detail).toBe("Čeština · do 20:00");
  });

  it("ignoruje jiné dny a proběhlé hodiny", () => {
    const out = dayHighlights({
      ...base,
      nowMin: 9 * 60,
      lessons: [L(1, "08:00", "08:45", "cancelled", "EKA"), L(4, "10:50", "11:35", "changed", "ANG", { teacher: "Dvořák" })],
      exams: [{ id: "e", title: "X", exam_date: "2026-12-18", exam_time: null, subject: { name: "M", abbreviation: "M" } }],
    });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ kind: "changed", label: "Suplování", title: "4. hodina: ANG" });
  });

  it("v den akce třídy nevypisuje odpadlé hodiny", () => {
    const out = dayHighlights({
      ...base,
      lessons: [
        L(1, "08:00", "08:45", "cancelled", "EKA"),
        L(2, "08:50", "12:20", "event", "AKT", { name: "Akce třídy", lessonTo: 5 }),
        L(6, "12:25", "13:10", "cancelled", "MAT"),
        L(7, "13:15", "14:00", "changed", "DIP"),
      ],
    });
    expect(out.map((h) => h.kind)).toEqual(["changed", "event"]);
  });

  it("hodinu s dopisovaným testem neukazuje dvakrát", () => {
    const out = dayHighlights({ ...base, lessons: [L(6, "12:25", "13:10", "changed", "CHE")], makeupLessons: new Set([6]) });
    expect(out).toEqual([]);
  });

  it("celodenní volno", () => {
    const out = dayHighlights({ ...base, dayOverride: { id: "d", kind: "holiday", title: "Ředitelské volno", room: null, teacher: null, source: "calendar" } });
    expect(out[0]).toMatchObject({ kind: "holiday", label: "Volno" });
  });
});
