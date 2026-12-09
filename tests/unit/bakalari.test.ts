import { describe, expect, it } from "vitest";
import {
  bakDate,
  bakTime,
  buildHomeworks,
  buildOverrides,
  homeworkTitle,
  mergeDays,
  buildBaseSlots,
  diffWithBase,
  parsePermanent,
  parseTimetable,
  permanentFromWeeks,
  sameTeacher,
  syncWeeks,
  type BakTimetable,
} from "@/lib/bakalari";
import type { CycleConfig, Slot } from "@/lib/timetable";

// Týden od 7. 12. 2026 je podle cyklu A → E → B → F týden „B“
const config: CycleConfig = { cycle: ["A", "E", "B", "F"], referenceMonday: "2026-09-14", referenceWeek: "B" };
const periods = [
  { lesson_number: 0, start_time: "07:10" },
  { lesson_number: 1, start_time: "08:00" },
  { lesson_number: 2, start_time: "08:50" },
  { lesson_number: 3, start_time: "09:55" },
];
const slot = (day: number, lesson: number, code: string, group: Slot["study_group"] = "all"): Slot => ({
  cycle_week: "B",
  day_of_week: day,
  lesson_number: lesson,
  subject_code: code,
  subject_name: code,
  teacher: null,
  room: null,
  study_group: group,
});
const slots: Slot[] = [slot(1, 1, "MAT"), slot(1, 2, "WWW", "S2"), slot(1, 2, "ANG", "S1"), slot(1, 3, "CJL")];
const catalog = [
  { code: "MAT", name: "Matematika" },
  { code: "CJL", name: "Český jazyk a literatura" },
  { code: "ZSV", name: "Základy společenských věd" },
];

function timetable(atoms: { day: string; hour: number; subject?: string; teacher?: string; room?: string; change?: Record<string, string> }[], extraDays: object[] = []): BakTimetable {
  const dates = [...new Set(atoms.map((a) => a.day))];
  return {
    Hours: [
      { Id: 2, Caption: "0", BeginTime: "7:10" },
      { Id: 3, Caption: "1", BeginTime: "8:00" },
      { Id: 4, Caption: "2", BeginTime: "8:50" },
      { Id: 5, Caption: "", BeginTime: "9:55" },
    ],
    Subjects: [
      { Id: "s1", Abbrev: "M", Name: "Matematika" },
      { Id: "s2", Abbrev: "ZSV", Name: "Základy společenských věd" },
      { Id: "s3", Abbrev: "Čj", Name: "Český jazyk a literatura" },
    ],
    Teachers: [{ Id: "t1", Abbrev: "Ho", Name: "Mgr. Vojtěch Hořánek" }],
    Rooms: [{ Id: "r1", Abbrev: "S203", Name: "Učebna 203" }],
    Days: [
      ...dates.map((d) => ({
        Date: `${d}T00:00:00+01:00`,
        DayType: "WorkDay",
        Atoms: atoms
          .filter((a) => a.day === d)
          .map((a) => ({ HourId: a.hour, SubjectId: a.subject ?? null, TeacherId: a.teacher ?? null, RoomId: a.room ?? null, Change: a.change ?? null })),
      })),
      ...extraDays,
    ],
  };
}

describe("Bakaláři – pomocné funkce", () => {
  it("datum a čas bez posunu časové zóny", () => {
    expect(bakDate("2026-12-07T00:00:00+01:00")).toBe("2026-12-07");
    expect(bakTime("2026-12-07T14:30:00+01:00")).toBe("14:30");
    expect(bakTime("2026-12-07T00:00:00+01:00")).toBeNull();
  });

  it("načítá tento a další tři týdny, o víkendu od příštího", () => {
    expect(syncWeeks("2026-12-08")).toEqual(["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
    expect(syncWeeks("2026-12-12")[0]).toBe("2026-12-14");
  });

  it("učitel se porovná bez titulů a pořadí jmen", () => {
    expect(sameTeacher("Mgr. Věra Hampejsová", "Hampejsová Věra")).toBe(true);
    expect(sameTeacher("Mgr. Linda Bušová MA", "Mgr. Lucia Studená")).toBe(false);
    expect(sameTeacher("", "Kdokoli")).toBe(true);
  });

  it("název úkolu je první řádek zadání", () => {
    expect(homeworkTitle("\n  Pracovní list str. 12  \nCelý") ).toBe("Pracovní list str. 12");
    expect(homeworkTitle("x".repeat(150))).toHaveLength(100);
    expect(homeworkTitle("")).toBe("Domácí úkol");
  });
});

describe("Bakaláři – rozvrh", () => {
  it("bez stálého rozvrhu ho složí z aktuálních týdnů", () => {
    const parsed = parseTimetable(
      timetable([
        { day: "2026-12-07", hour: 3, subject: "s1", teacher: "t1", room: "r1" },
        { day: "2026-12-07", hour: 4, change: { ChangeType: "Canceled", Description: "Odpadá" } },
      ]),
      periods,
    );
    const result = permanentFromWeeks([{ monday: "2026-12-07", parsed }], config);
    expect(result.lessons).toEqual([
      expect.objectContaining({ cycle: "B", day: 1, lesson: 1, subjectAbbr: "M", room: "S203" }),
    ]);
    // Odpadlá hodina a dny bez výuky zůstanou podle dosavadního rozvrhu
    expect(result.unknown).toContain("B|1|2");
    expect(result.unknown).toContain("B|2|*");
  });


  it("hodinu druhé skupiny z účtu skupiny 1 přeskočí", () => {
    const json = timetable([]);
    json.Groups = [
      { Id: "g0", Abbrev: "I1.M", Name: "Celá třída" },
      { Id: "g1", Abbrev: "I1.M S1", Name: "Skupina 1" },
      { Id: "g2", Abbrev: "I1.M S2", Name: "Skupina 2" },
    ];
    json.Teachers = [...(json.Teachers ?? []), { Id: "t2", Abbrev: "Stu", Name: "Mgr. Lucia Studená" }];
    json.Rooms = [...(json.Rooms ?? []), { Id: "r2", Abbrev: "S205", Name: "" }];
    json.Days = [
      {
        Date: "2026-12-07T00:00:00+01:00",
        DayType: "WorkDay",
        Atoms: [
          { HourId: 3, SubjectId: "s1", TeacherId: "t2", RoomId: "r2", GroupIds: ["g2"] },
          { HourId: 3, SubjectId: "s1", TeacherId: "t1", RoomId: "r1", GroupIds: ["g1"] },
          { HourId: 4, SubjectId: "s2", TeacherId: "t1", RoomId: "r1", GroupIds: ["g0"] },
        ],
      },
    ];
    const s1 = parseTimetable(json, periods, "S1");
    expect(s1.actual).toEqual([
      expect.objectContaining({ lesson: 1, teacher: "Mgr. Vojtěch Hořánek", room: "S203" }),
      expect.objectContaining({ lesson: 2, subjectAbbr: "ZSV" }),
    ]);
    const s2 = parseTimetable(json, periods, "S2");
    expect(s2.actual[0]).toEqual(expect.objectContaining({ lesson: 1, teacher: "Mgr. Lucia Studená", room: "S205" }));
  });

  it("rozpozná odpadlou hodinu, suplování, akci a volný den", () => {
    const parsed = parseTimetable(
      timetable([
        { day: "2026-12-07", hour: 3, change: { ChangeType: "Canceled", Description: "Odpadlá hodina (M)" } },
        { day: "2026-12-07", hour: 5, subject: "s2", teacher: "t1", room: "r1", change: { ChangeType: "Substitution", Description: "Suplování" } },
        { day: "2026-12-08", hour: 3, change: { ChangeType: "Removed", Description: "Exkurze – Národní technické muzeum" } },
        { day: "2026-12-08", hour: 4, subject: "s1" },
      ], [{ Date: "2026-12-11T00:00:00+01:00", DayType: "DirectorDay", DayDescription: "", Atoms: [] }]),
      periods,
    );
    expect(parsed.lessons).toEqual([
      expect.objectContaining({ date: "2026-12-07", lesson: 1, kind: "cancelled", note: "Odpadlá hodina (M)" }),
      // Hodina bez čísla se dohledá podle začátku (9:55 = 3. hodina)
      expect.objectContaining({ date: "2026-12-07", lesson: 3, kind: "changed", subjectAbbr: "ZSV", teacher: "Mgr. Vojtěch Hořánek", room: "S203" }),
      expect.objectContaining({ date: "2026-12-08", lesson: 1, kind: "event", title: "Exkurze – Národní technické muzeum" }),
    ]);
    expect(parsed.days).toEqual([{ date: "2026-12-11", title: "Ředitelské volno" }]);
  });

  it("stejná změna u obou skupin platí pro celou třídu, jinak jen pro skupinu", () => {
    const cancel = { kind: "cancelled" as const, subjectAbbr: "", subjectName: "", teacher: "", room: "", title: "", note: "" };
    const rows = buildOverrides({
      accounts: {
        S1: [
          { ...cancel, date: "2026-12-07", lesson: 1, note: "Odpadá" },
          { ...cancel, date: "2026-12-07", lesson: 2 },
        ],
        S2: [{ ...cancel, date: "2026-12-07", lesson: 1, note: "Odpadá" }],
      },
      slots,
      config,
      catalog,
    });
    expect(rows).toEqual([
      expect.objectContaining({ week_start: "2026-12-07", day_of_week: 1, lesson_number: 1, study_group: "all", kind: "cancelled", note: "Odpadá" }),
      expect.objectContaining({ week_start: "2026-12-07", day_of_week: 1, lesson_number: 2, study_group: "S1", kind: "cancelled" }),
    ]);
  });

  it("suplování převede zkratku předmětu na kód rozvrhu; hodina navíc je „nová“", () => {
    const base = { teacher: "Mgr. Vojtěch Hořánek", room: "S203", title: "", note: "" };
    const rows = buildOverrides({
      accounts: {
        S1: [
          { ...base, date: "2026-12-07", lesson: 3, kind: "changed", subjectAbbr: "Čj", subjectName: "Český jazyk a literatura" },
          { ...base, date: "2026-12-08", lesson: 1, kind: "changed", subjectAbbr: "ZSV", subjectName: "Základy společenských věd" },
        ],
      },
      slots,
      config,
      catalog,
    });
    expect(rows).toEqual([
      expect.objectContaining({ day_of_week: 1, lesson_number: 3, study_group: "all", kind: "changed", subject_code: "CJL", room: "S203" }),
      expect.objectContaining({ day_of_week: 2, lesson_number: 1, study_group: "S1", kind: "new", subject_code: "ZSV" }),
    ]);
  });

  it("odpadlá hodina, která ve výchozím rozvrhu není, se nezapisuje", () => {
    const rows = buildOverrides({
      accounts: { S1: [{ date: "2026-12-09", lesson: 1, kind: "cancelled", subjectAbbr: "", subjectName: "", teacher: "", room: "", title: "", note: "" }] },
      slots,
      config,
      catalog,
    });
    expect(rows).toEqual([]);
  });

  it("volné dny z obou účtů bez duplicit", () => {
    expect(mergeDays([[{ date: "2026-12-11", title: "Ředitelské volno" }], [{ date: "2026-12-11", title: "Volno" }]])).toEqual([
      { date: "2026-12-11", title: "Ředitelské volno" },
    ]);
  });
});

describe("Bakaláři – domácí úkoly", () => {
  const subjects = [
    { id: "mat", name: "Matematika", abbreviation: "MAT", has_groups: false },
    { id: "ang", name: "Anglický jazyk", abbreviation: "ANG", has_groups: true },
  ];
  const hw = (id: string, subject: { Abbrev: string; Name: string }, end: string) => ({
    ID: id,
    DateStart: "2026-12-07T00:00:00+01:00",
    DateEnd: end,
    Content: "Pracovní list\nstr. 12–13",
    Subject: subject,
    Teacher: { Name: "Marcel Jílek" },
    Attachments: [{ Name: "list.pdf" }],
  });

  it("převezme úkoly, skupinu určí podle účtu jen u dělených předmětů", () => {
    const res = buildHomeworks({
      accounts: {
        S1: [
          hw("A1", { Abbrev: "M", Name: "Matematika" }, "2026-12-10T00:00:00+01:00"),
          hw("A2", { Abbrev: "Aj", Name: "Anglický jazyk" }, "2026-12-11T08:00:00+01:00"),
          hw("A3", { Abbrev: "Fy", Name: "Fyzika" }, "2026-12-11T00:00:00+01:00"),
          hw("OLD", { Abbrev: "M", Name: "Matematika" }, "2026-12-01T00:00:00+01:00"),
        ],
        S2: [hw("A1", { Abbrev: "M", Name: "Matematika" }, "2026-12-10T00:00:00+01:00")],
      },
      subjects,
      from: "2026-12-08",
    });
    expect(res.unmatched).toEqual(["Fyzika"]);
    expect(res.rows).toEqual([
      expect.objectContaining({ bakalari_id: "A1", subject_id: "mat", due_date: "2026-12-10", due_time: null, study_group: null, title: "Pracovní list" }),
      expect.objectContaining({ bakalari_id: "A2", subject_id: "ang", due_date: "2026-12-11", due_time: "08:00", study_group: "S1" }),
    ]);
    expect(res.rows[0].instructions).toBe("Pracovní list\nstr. 12–13\n\nZadal(a): Marcel Jílek\nPřílohy najdeš v Bakalářích: list.pdf");
  });
});

describe("Bakaláři – celý rozvrh", () => {
  it("aktuální týden vs. výchozí rozvrh: hodina navíc, jiná učebna, chybějící hodina, akce", () => {
    const parsed = parseTimetable(
      timetable([
        // Po 1. MAT v jiné učebně než ve výchozím, Bakaláři to jako změnu neoznačili – tichá změna
        { day: "2026-12-07", hour: 3, subject: "s1", room: "r1" },
        // Po 3. CJL v jiné učebně (Bakaláři: změna učebny)
        { day: "2026-12-07", hour: 5, subject: "s3", room: "r1", change: { ChangeType: "RoomChanged", Description: "Změna učebny" } },
        // Po 0. hodina navíc
        { day: "2026-12-07", hour: 2, subject: "s2", teacher: "t1" },
        // Út 1. akce
        { day: "2026-12-08", hour: 3, change: { ChangeType: "Removed", Description: "Exkurze" } },
      ]),
      periods,
    );
    expect(parsed.workDates).toEqual(["2026-12-07", "2026-12-08"]);
    const changes = diffWithBase({ group: "S1", actual: parsed.actual, workDates: parsed.workDates, slots, config, catalog });
    expect(changes).toEqual([
      // Hodina navíc bez označení změny v Bakalářích – zobrazí se, ale ne jako změna
      expect.objectContaining({ date: "2026-12-07", lesson: 0, kind: "changed", subjectAbbr: "ZSV", teacher: "Mgr. Vojtěch Hořánek", silent: true }),
      expect.objectContaining({ date: "2026-12-07", lesson: 1, kind: "changed", room: "S203", silent: true }),
      // Po 2. ANG (S1) v Bakalářích není – hodina se nezobrazí, bez „odpadá“
      expect.objectContaining({ date: "2026-12-07", lesson: 2, kind: "cancelled", silent: true }),
      // Změnu učebny označili Bakaláři – ukáže se jako změna
      expect.objectContaining({ date: "2026-12-07", lesson: 3, kind: "changed", subjectAbbr: "CJL", teacher: "", room: "S203", silent: false }),
      expect.objectContaining({ date: "2026-12-08", lesson: 1, kind: "event", title: "Exkurze" }),
    ]);
  });

  it("stálý rozvrh obou skupin → výchozí rozvrh s týdny cyklu a skupinami", () => {
    const perm = (extra: object[]) =>
      parsePermanent(
        {
          ...timetable([]),
          Cycles: [{ Id: "c1", Abbrev: "A", Name: "A" }, { Id: "c2", Abbrev: "B", Name: "B" }],
          Days: [
            {
              DayOfWeek: 1,
              Atoms: [
                { HourId: 3, SubjectId: "s1", TeacherId: "t1", RoomId: "r1", CycleIds: [] },
                ...extra,
              ],
            },
          ],
        } as BakTimetable,
        periods,
      );
    const s1 = perm([{ HourId: 4, SubjectId: "s2", TeacherId: "t1", RoomId: "r1", CycleIds: ["c1"] }]);
    const s2 = perm([{ HourId: 4, SubjectId: "s3", RoomId: "r1", CycleIds: ["c1"] }]);
    expect(s1.cycles).toEqual(["A", "B"]);
    const base = buildBaseSlots({ accounts: { S1: s1.lessons, S2: s2.lessons }, cycle: ["A", "B"], catalog });
    expect(base).toEqual([
      expect.objectContaining({ cycle_week: "A", day_of_week: 1, lesson_number: 1, subject_code: "MAT", study_group: "all" }),
      expect.objectContaining({ cycle_week: "A", day_of_week: 1, lesson_number: 2, subject_code: "ZSV", study_group: "S1" }),
      expect.objectContaining({ cycle_week: "A", day_of_week: 1, lesson_number: 2, subject_code: "CJL", study_group: "S2" }),
      expect.objectContaining({ cycle_week: "B", day_of_week: 1, lesson_number: 1, subject_code: "MAT", study_group: "all" }),
    ]);
  });
});
