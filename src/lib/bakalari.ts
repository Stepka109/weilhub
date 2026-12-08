/**
 * Bakaláři (API v3) → WeilHub. Čisté funkce bez sítě a databáze, aby šly
 * otestovat: z aktuálního rozvrhu obou skupin spočítají změny hodin
 * a celodenní záznamy, z domácích úkolů záznamy pro sekci Úkoly.
 */
import { cycleWeekFor, markMatchesCell, type CycleConfig, type OverrideKind, type Slot, type SlotGroup, type StudyGroup } from "./timetable";
import { schoolWeek, shiftDate } from "./dates";

export const BAKALARI_URL = "https://znamky.skolahostivar.cz";

/* --------------------------------------------------------- odpověď API */

interface Ref {
  Id?: string | null;
  Abbrev?: string | null;
  Name?: string | null;
}

interface BakChange {
  ChangeType?: string | null;
  Description?: string | null;
  TypeAbbrev?: string | null;
  TypeName?: string | null;
}

interface BakAtom {
  HourId?: number | null;
  SubjectId?: string | null;
  TeacherId?: string | null;
  RoomId?: string | null;
  Theme?: string | null;
  Change?: BakChange | null;
}

interface BakDay {
  Date?: string | null;
  DayOfWeek?: number | null;
  DayType?: string | null;
  DayDescription?: string | null;
  Atoms?: BakAtom[] | null;
}

export interface BakTimetable {
  Hours?: { Id: number; Caption?: string | null; BeginTime?: string | null }[] | null;
  Days?: BakDay[] | null;
  Subjects?: Ref[] | null;
  Teachers?: Ref[] | null;
  Rooms?: Ref[] | null;
}

export interface BakHomework {
  ID?: string | null;
  DateStart?: string | null;
  DateEnd?: string | null;
  Content?: string | null;
  Subject?: Ref | null;
  Teacher?: Ref | null;
  Attachments?: { Name?: string | null }[] | null;
}

/* ------------------------------------------------------------- pomocné */

const clean = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim();
const cut = (v: string, n: number) => (v.length > n ? `${v.slice(0, n - 1).trimEnd()}…` : v);

/** „2026-12-07T00:00:00+01:00“ → „2026-12-07“ (datum podle školy, ne UTC) */
export function bakDate(v: string | null | undefined): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(v ?? "");
  return m ? m[1] : null;
}

/** „2026-12-07T14:30:00+01:00“ → „14:30“, půlnoc = bez času */
export function bakTime(v: string | null | undefined): string | null {
  const m = /T(\d{2}):(\d{2})/.exec(v ?? "");
  if (!m || (m[1] === "00" && m[2] === "00")) return null;
  return `${m[1]}:${m[2]}`;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();
const hhmm = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
};

/**
 * Pondělí (YYYY-MM-DD) synchronizovaných týdnů: tento a příští školní týden.
 * O víkendu už příští a přespříští.
 */
export function syncWeeks(today: string): string[] {
  const week = schoolWeek(today);
  const monday = today > week[4] ? shiftDate(week[0], 7) : week[0];
  return [monday, shiftDate(monday, 7)];
}

/* -------------------------------------------------------- změny hodin */

export interface LessonChange {
  date: string;
  lesson: number;
  kind: OverrideKind;
  subjectAbbr: string;
  subjectName: string;
  teacher: string;
  room: string;
  title: string;
  note: string;
}

export interface DayChange {
  date: string;
  title: string;
}

export interface ParsedTimetable {
  lessons: LessonChange[];
  days: DayChange[];
}

const EVENT_WORDS = /akce|exkurz|vylet|kurz|prednas|divadl|kino|soutez|olympi|projekt|veletrh|muze|galeri|sportovni|exk\b/i;
const DAY_TITLES: Record<string, string> = {
  Holiday: "Prázdniny",
  Celebration: "Státní svátek",
  DirectorDay: "Ředitelské volno",
};

/**
 * Aktuální rozvrh jednoho účtu → hodiny se změnou (podle příznaku Change
 * v Bakalářích) a volné dny. Hodiny se párují podle čísla hodiny, jinak
 * podle začátku hodiny.
 */
export function parseTimetable(json: BakTimetable, periods: { lesson_number: number; start_time: string }[]): ParsedTimetable {
  const byId = (list: Ref[] | null | undefined) => new Map((list ?? []).filter((r) => r.Id != null).map((r) => [String(r.Id), r]));
  const subjects = byId(json.Subjects);
  const teachers = byId(json.Teachers);
  const rooms = byId(json.Rooms);
  const hours = new Map<number, number>();
  for (const h of json.Hours ?? []) {
    const caption = Number.parseInt(clean(h.Caption), 10);
    if (Number.isInteger(caption) && caption >= 0 && caption <= 15) {
      hours.set(h.Id, caption);
      continue;
    }
    const begin = clean(h.BeginTime);
    const p = begin ? periods.find((x) => hhmm(x.start_time) === hhmm(begin)) : undefined;
    if (p) hours.set(h.Id, p.lesson_number);
  }

  const lessons: LessonChange[] = [];
  const days: DayChange[] = [];
  for (const day of json.Days ?? []) {
    const date = bakDate(day.Date);
    if (!date) continue;
    const type = clean(day.DayType);
    if (DAY_TITLES[type]) {
      days.push({ date, title: cut(clean(day.DayDescription) || DAY_TITLES[type], 120) });
      continue;
    }
    const seen = new Set<number>();
    for (const atom of day.Atoms ?? []) {
      const ch = atom.Change;
      const lesson = atom.HourId != null ? hours.get(atom.HourId) : undefined;
      if (!ch || lesson === undefined || seen.has(lesson)) continue;
      seen.add(lesson);
      const subject = atom.SubjectId ? subjects.get(String(atom.SubjectId)) : undefined;
      const description = clean(ch.Description) || clean(ch.TypeName);
      const type = clean(ch.ChangeType);
      const base = {
        date,
        lesson,
        subjectAbbr: clean(subject?.Abbrev),
        subjectName: clean(subject?.Name),
        teacher: clean(atom.TeacherId ? teachers.get(String(atom.TeacherId))?.Name : ""),
        room: clean(atom.RoomId ? rooms.get(String(atom.RoomId))?.Abbrev : ""),
        title: "",
        note: cut(description, 300),
      };
      if (!subject) {
        const text = norm([description, ch.TypeAbbrev, ch.TypeName, atom.Theme].map(clean).join(" "));
        const isEvent = EVENT_WORDS.test(text) || type === "Added";
        lessons.push(
          isEvent
            ? { ...base, kind: "event", title: cut(description || clean(atom.Theme) || "Akce třídy", 120), note: "" }
            : { ...base, kind: "cancelled" },
        );
      } else if (type === "Canceled" || type === "Removed") {
        lessons.push({ ...base, kind: "cancelled" });
      } else {
        // Suplování, změna místnosti, přidaná hodina – „nová“ se určí podle výchozího rozvrhu
        lessons.push({ ...base, kind: "changed" });
      }
    }
  }
  return { lessons, days };
}

/* ----------------------------------------- sloučení obou skupin → změny */

export interface OverrideRow {
  week_start: string;
  day_of_week: number;
  lesson_number: number;
  study_group: SlotGroup;
  kind: OverrideKind;
  subject_code: string | null;
  subject_name: string | null;
  title: string | null;
  teacher: string | null;
  room: string | null;
  note: string | null;
}

export interface TimetableCatalogSubject {
  code: string;
  name: string;
}

/** Zkratka předmětu z Bakalářů → kód předmětu v rozvrhu WeilHubu. */
export function subjectCode(change: Pick<LessonChange, "subjectAbbr" | "subjectName">, catalog: TimetableCatalogSubject[]): { code: string; name: string } {
  const hit = catalog.find((s) => markMatchesCell({ subjectAbbr: change.subjectAbbr, subjectName: change.subjectName }, s));
  if (hit) return { code: hit.code, name: hit.name };
  const code = norm(change.subjectAbbr).replace(/[^A-Z0-9]/g, "").slice(0, 10) || "?";
  return { code, name: cut(change.subjectName || change.subjectAbbr, 120) };
}

const changeKey = (c: LessonChange) =>
  c.kind === "cancelled" ? "cancelled" : [c.kind, c.subjectAbbr, c.teacher, c.room, c.title].join("¦");

/**
 * Změny ze dvou účtů (S1, S2) → řádky `timetable_overrides`. Stejná změna
 * u obou skupin = celá třída. Je-li nastavený jen jeden účet, změna hodiny
 * celé třídy platí pro celou třídu, změna hodiny skupiny jen pro skupinu.
 */
export function buildOverrides(input: {
  accounts: Partial<Record<StudyGroup, LessonChange[]>>;
  slots: Slot[];
  config: CycleConfig;
  catalog: TimetableCatalogSubject[];
}): OverrideRow[] {
  const groups = (Object.keys(input.accounts) as StudyGroup[]).filter((g) => input.accounts[g]);
  const positions = new Map<string, Partial<Record<StudyGroup, LessonChange>>>();
  for (const g of groups) {
    for (const c of input.accounts[g] ?? []) {
      const key = `${c.date}|${c.lesson}`;
      positions.set(key, { ...positions.get(key), [g]: c });
    }
  }

  const rows: OverrideRow[] = [];
  for (const [key, byGroup] of positions) {
    const [date, lessonStr] = key.split("|");
    const lesson = Number(lessonStr);
    const monday = schoolWeek(date)[0];
    const day = schoolWeek(date).indexOf(date) + 1;
    if (day < 1) continue;
    const cycleWeek = cycleWeekFor(monday, input.config);
    const here = input.slots.filter((s) => s.cycle_week === cycleWeek && s.day_of_week === day && s.lesson_number === lesson);
    const baseFor = (g: SlotGroup) => here.find((s) => (s.study_group ?? "all") === g);

    const targets: { group: SlotGroup; change: LessonChange; note: string }[] = [];
    const s1 = byGroup.S1;
    const s2 = byGroup.S2;
    if (groups.length === 2 && s1 && s2 && changeKey(s1) === changeKey(s2)) {
      targets.push({ group: "all", change: s1, note: s1.note === s2.note ? s1.note : "" });
    } else {
      for (const g of groups) {
        const c = byGroup[g];
        if (!c) continue;
        const group: SlotGroup = groups.length === 1 && !baseFor(g) && baseFor("all") ? "all" : g;
        targets.push({ group, change: c, note: c.note });
      }
    }

    for (const { group, change, note } of targets) {
      const hasBase = group === "all" ? here.length > 0 : !!(baseFor(group) ?? baseFor("all"));
      const subject = change.kind === "changed" ? subjectCode(change, input.catalog) : null;
      const kind: OverrideKind = change.kind === "changed" && !hasBase ? "new" : change.kind;
      // Odpadlá hodina, která podle výchozího rozvrhu ani není, se nezapisuje
      if (kind === "cancelled" && !hasBase) continue;
      rows.push({
        week_start: monday,
        day_of_week: day,
        lesson_number: lesson,
        study_group: group,
        kind,
        subject_code: subject?.code ?? null,
        subject_name: subject?.name ?? null,
        title: kind === "event" ? change.title : null,
        teacher: kind === "changed" || kind === "new" ? change.teacher || null : null,
        room: kind === "changed" || kind === "new" ? change.room || null : null,
        note: note || null,
      });
    }
  }
  return rows.sort((a, b) => a.week_start.localeCompare(b.week_start) || a.day_of_week - b.day_of_week || a.lesson_number - b.lesson_number);
}

/** Volné dny z obou účtů (sjednocení podle data). */
export function mergeDays(accounts: DayChange[][]): DayChange[] {
  const map = new Map<string, DayChange>();
  for (const list of accounts) for (const d of list) if (!map.has(d.date)) map.set(d.date, d);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/* -------------------------------------------------------- domácí úkoly */

export interface PortalSubject {
  id: string;
  name: string;
  abbreviation: string;
  has_groups: boolean;
}

export interface HomeworkRow {
  bakalari_id: string;
  subject_id: string;
  title: string;
  instructions: string;
  assigned_on: string;
  due_date: string;
  due_time: string | null;
  study_group: StudyGroup | null;
}

export interface HomeworkResult {
  rows: HomeworkRow[];
  /** Předměty z Bakalářů, které na WeilHubu nemají odpovídající předmět */
  unmatched: string[];
}

/** Název úkolu: první řádek zadání, nejvýš 100 znaků. */
export function homeworkTitle(content: string): string {
  const first = (content ?? "").split(/\r?\n/).map(clean).find(Boolean) ?? "";
  return cut(first || "Domácí úkol", 100);
}

/**
 * Úkoly z obou účtů → řádky `assignments`. Úkol, který vidí obě skupiny,
 * platí pro celou třídu; jinak u dělených předmětů jen pro skupinu účtu.
 * Úkoly s termínem před `from` se přeskočí.
 */
export function buildHomeworks(input: {
  accounts: Partial<Record<StudyGroup, BakHomework[]>>;
  subjects: PortalSubject[];
  from: string;
}): HomeworkResult {
  const seen = new Map<string, { hw: BakHomework; groups: StudyGroup[] }>();
  for (const g of Object.keys(input.accounts) as StudyGroup[]) {
    for (const hw of input.accounts[g] ?? []) {
      const id = clean(hw.ID);
      if (!id) continue;
      const prev = seen.get(id);
      seen.set(id, { hw: prev?.hw ?? hw, groups: [...(prev?.groups ?? []), g] });
    }
  }

  const rows: HomeworkRow[] = [];
  const unmatched = new Set<string>();
  for (const [id, { hw, groups }] of seen) {
    const due = bakDate(hw.DateEnd);
    if (!due || due < input.from) continue;
    const abbr = clean(hw.Subject?.Abbrev);
    const name = clean(hw.Subject?.Name);
    const subject = input.subjects.find((s) => markMatchesCell({ subjectAbbr: s.abbreviation, subjectName: s.name }, { code: abbr, name }));
    if (!subject) {
      unmatched.add(name || abbr || "?");
      continue;
    }
    const content = (hw.Content ?? "").replace(/\r\n/g, "\n").trim();
    const extra: string[] = [];
    const teacher = clean(hw.Teacher?.Name);
    if (teacher) extra.push(`Zadal(a): ${teacher}`);
    const files = (hw.Attachments ?? []).map((a) => clean(a.Name)).filter(Boolean);
    if (files.length) extra.push(`Přílohy najdeš v Bakalářích: ${files.join(", ")}`);
    // První řádek je název – v zadání se neopakuje (pokud nebyl zkrácený)
    const title = homeworkTitle(content);
    const lines = content.split("\n");
    const body = clean(lines[0]) === title ? lines.slice(1).join("\n").trim() : content;
    const instructions = [body, extra.join("\n")].filter(Boolean).join("\n\n").slice(0, 10000);
    const start = bakDate(hw.DateStart) ?? due;
    rows.push({
      bakalari_id: id.slice(0, 100),
      subject_id: subject.id,
      title,
      instructions,
      assigned_on: start <= due ? start : due,
      due_date: due,
      due_time: bakTime(hw.DateEnd),
      study_group: groups.length === 1 && subject.has_groups ? groups[0] : null,
    });
  }
  return { rows: rows.sort((a, b) => a.due_date.localeCompare(b.due_date)), unmatched: [...unmatched].sort() };
}
