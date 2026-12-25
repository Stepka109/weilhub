import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { cycleWeekFor, type CycleConfig } from "@/lib/timetable";

const old: CycleConfig = { cycle: ["A", "E", "B", "F"], referenceMonday: "2026-09-14", referenceWeek: "B" };

describe("střídání týdnů od ledna 2027", () => {
  it("od 4. 1. 2027 jde E, B, F, A, E", () => {
    const cfg: CycleConfig = { ...old, referenceMonday: "2027-01-04", referenceWeek: "E" };
    expect(["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25", "2027-02-01"].map((m) => cycleWeekFor(m, cfg))).toEqual(["E", "B", "F", "A", "E"]);
  });

  it("písmeno z Bakalářů má přednost před výpočtem (minulé týdny zůstanou správně)", () => {
    const cfg: CycleConfig = { ...old, referenceMonday: "2027-01-04", referenceWeek: "E", weekLetters: { "2026-12-14": "F" } };
    expect(cycleWeekFor("2026-12-14", cfg)).toBe("F");
    expect(cycleWeekFor("2026-12-14", { ...cfg, weekLetters: undefined })).toBe("B");
  });

  it("synchronizace o prázdninách posune výchozí týden podle prvního týdne s písmenem", async () => {
    const { cycleFromBakalari } = await import("@/lib/bakalari-engine");
    const weeks = ["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11"];
    const next = cycleFromBakalari(old, ["A", "E", "B", "F"], [null, null, "E", "B"], weeks);
    expect(next).toMatchObject({ cycle: ["A", "E", "B", "F"], referenceMonday: "2027-01-04", referenceWeek: "E" });
  });
});
