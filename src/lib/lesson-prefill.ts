import { markMatchesCell } from "./timetable";

/** Předvyplnění úkolu / testu z hodiny v rozvrhu (odkaz „Přidat úkol na tuto hodinu“). */
export interface LessonPrefill {
  subject_id: string;
  date: string;
  time: string;
  study_group: "" | "S1" | "S2";
  /** Kam se vrátit (jen do rozvrhu) */
  back: string | null;
}

type Params = Record<string, string | string[] | undefined>;

export function lessonPrefill(sp: Params, subjects: { id: string; name: string; abbreviation: string }[]): LessonPrefill | null {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const date = one("datum");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const cell = { code: one("predmet"), name: one("nazev") };
  const subject = cell.code || cell.name ? subjects.find((s) => markMatchesCell({ subjectName: s.name, subjectAbbr: s.abbreviation }, cell)) : undefined;
  const group = one("skupina");
  const back = one("zpet");
  return {
    subject_id: subject?.id ?? "",
    date,
    time: /^\d{1,2}:\d{2}$/.test(one("cas")) ? one("cas").padStart(5, "0") : "",
    study_group: group === "S1" || group === "S2" ? group : "",
    back: back.startsWith("/rozvrh") || back.startsWith("/admin/rozvrh") ? back : null,
  };
}
