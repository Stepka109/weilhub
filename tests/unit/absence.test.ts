import { describe, expect, it } from "vitest";
import { parseAbsence } from "@/lib/absence";

describe("absence", () => {
  it("spočítá dny, předměty a součty", () => {
    const a = parseAbsence({
      PercentageThreshold: 0.25,
      Absences: [
        { Date: "2026-11-02T00:00:00+01:00", Ok: 6, Missed: 0, Unsolved: 0, Late: 0, Soon: 0, School: 0 },
        { Date: "2026-12-01T00:00:00+01:00", Ok: 0, Missed: 1, Unsolved: 2, Late: 1, Soon: 0, School: 0 },
        { Date: "2026-12-03T00:00:00+01:00", Ok: 0, Missed: 0, Unsolved: 0, Late: 0, Soon: 0, School: 0 },
      ],
      AbsencesPerSubject: [
        { SubjectName: "Matematika", LessonsCount: 40, Base: 4 },
        { SubjectName: "Fyzika", LessonsCount: 20, Base: 6, Late: 1 },
        { SubjectName: "Nic", LessonsCount: 0, Base: 0 },
      ],
    });
    expect(a.days.map((d) => d.date)).toEqual(["2026-12-01", "2026-11-02"]);
    expect(a.totals).toMatchObject({ ok: 6, missed: 1, unsolved: 2, late: 1, hours: 9 });
    expect(a.subjects.map((s) => s.name)).toEqual(["Fyzika", "Matematika"]);
    expect(a.subjects[0].ratio).toBeCloseTo(0.3);
    expect(a.threshold).toBe(0.25);
    expect(parseAbsence({ PercentageThreshold: 25 }).threshold).toBe(0.25);
  });
});
