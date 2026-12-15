import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getMyGroup } from "@/lib/auth";
import { getTimetableWeek } from "@/lib/data/timetable";
import { nowMinutes, schoolWeek, shiftDate, todayIso } from "@/lib/dates";
import type { AbsenceSnapshot } from "@/lib/absence";
import {
  MAKEUP_LOOKBACK_DAYS,
  MAKEUP_SEARCH_WEEKS,
  absentHours,
  resolveMakeups,
  type MakeupExam,
  type MakeupState,
} from "@/lib/makeup";

/**
 * Testy, které student dopisuje (a otázky „psal jsi ho?“). Jen pro studenta
 * propojeného s Bakaláři – bez snímku absence je výsledek prázdný. Vše se
 * čte přes RLS: absence i rozhodnutí vidí jen jejich majitel.
 */
export const getMyMakeups = cache(async (): Promise<MakeupState[]> => {
  const supabase = await createClient();
  const today = todayIso();
  const from = shiftDate(today, -MAKEUP_LOOKBACK_DAYS);
  const [snapshot, examsRes, decisionsRes, group] = await Promise.all([
    supabase.from("absence_snapshots").select("data").maybeSingle(),
    supabase
      .from("exams")
      .select("id, title, exam_date, exam_time, study_group, subject:subjects!inner(name, abbreviation)")
      .eq("status", "published")
      .gte("exam_date", from)
      .lte("exam_date", today)
      .order("exam_date"),
    supabase.from("exam_makeups").select("exam_id, missed"),
    getMyGroup(),
  ]);
  const absence = (snapshot.data?.data as AbsenceSnapshot | undefined)?.days;
  if (!absence) return [];
  const exams = (examsRes.data ?? []) as unknown as MakeupExam[];
  const decisions = new Map<string, boolean>(
    ((decisionsRes.error ? [] : decisionsRes.data) ?? []).map((d: { exam_id: string; missed: boolean }) => [d.exam_id, d.missed]),
  );

  // Rozvrh se načítá, jen když je co řešit (absence v den testu nebo potvrzené dopisování)
  const byDate = new Map(absence.map((d) => [d.date, d]));
  const candidates = exams.filter((e) => decisions.get(e.id) === true || (decisions.get(e.id) !== false && absentHours(byDate.get(e.exam_date)) > 0));
  if (!candidates.length) return [];

  const firstMonday = schoolWeek(candidates[0].exam_date)[0];
  const lastMonday = shiftDate(schoolWeek(today)[0], 7 * MAKEUP_SEARCH_WEEKS);
  const mondays: string[] = [];
  for (let m = firstMonday; m <= lastMonday && mondays.length < 10; m = shiftDate(m, 7)) mondays.push(m);
  const weeks = await Promise.all(mondays.map((m) => getTimetableWeek(m, { group: group ?? "both" }).then((r) => r.week)));

  return resolveMakeups({ exams: candidates, weeks, absence, decisions, group, today, nowMin: nowMinutes() });
});
