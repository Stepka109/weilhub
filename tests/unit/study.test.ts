import { describe, expect, it } from "vitest";
import { formatClock, formatStudy, sessionMs, summarizeStudy, todayStudyMs } from "@/lib/study";

const now = Date.parse("2026-12-10T15:00:00Z"); // čtvrtek 16:00 v Praze

describe("stopky učení", () => {
  it("sečte dnešek, týden, celkem a předměty", () => {
    const s = summarizeStudy(
      [
        { id: "1", subject_id: "m", started_at: "2026-12-10T13:00:00Z", last_seen_at: "2026-12-10T14:00:00Z" },
        { id: "2", subject_id: null, started_at: "2026-12-10T14:30:00Z", last_seen_at: "2026-12-10T14:59:30Z" },
        { id: "3", subject_id: "m", started_at: "2026-12-07T10:00:00Z", last_seen_at: "2026-12-07T10:30:00Z" },
        { id: "4", subject_id: "c", started_at: "2026-12-04T10:00:00Z", last_seen_at: "2026-12-04T12:00:00Z" },
      ],
      now,
    );
    expect(s.running?.id).toBe("2");
    expect(s.todayMs).toBe(89.5 * 60_000);
    expect(s.weekMs).toBe(119.5 * 60_000);
    expect(s.totalMs).toBe(239.5 * 60_000);
    expect(s.weekBySubject).toEqual([
      { subject_id: "m", ms: 90 * 60_000 },
      { subject_id: null, ms: 29.5 * 60_000 },
    ]);
    expect(s.lastDays).toHaveLength(7);
    expect(s.lastDays.at(-1)).toEqual({ date: "2026-12-10", ms: 89.5 * 60_000 });
    expect(s.lastDays[0].date).toBe("2026-12-04");
    expect(todayStudyMs([{ id: "1", subject_id: null, started_at: "2026-12-10T13:00:00Z", last_seen_at: "2026-12-10T13:00:09Z" }], now)).toBe(9000);
  });

  it("jeden záznam nejvýš 12 hodin", () => {
    expect(sessionMs({ started_at: "2026-12-08T00:00:00Z", last_seen_at: "2026-12-09T00:00:00Z" })).toBe(12 * 3600_000);
  });

  it("formát času", () => {
    expect(formatStudy(0)).toBe("0 min");
    expect(formatStudy(25 * 60_000)).toBe("25 min");
    expect(formatStudy(85 * 60_000)).toBe("1 h 25 min");
    expect(formatStudy(120 * 60_000)).toBe("2 h");
    expect(formatClock(65_000)).toBe("0:01:05");
    expect(formatClock(3_909_000)).toBe("1:05:09");
  });
});
