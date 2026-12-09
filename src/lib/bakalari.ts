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
  CycleIds?: string[] | null;
  GroupIds?: string[] | null;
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
  Cycles?: Ref[] | null;
  Hours?: { Id: number; Caption?: string | null; BeginTime?: string | null }[] | null;
  Days?: BakDay[] | null;
  Subjects?: Ref[] | null;
  Teachers?: Ref[] | null;
  Rooms?: Ref[] | null;
  Groups?: Ref[] | null;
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

/** Kolik týdnů dopředu se načítá automaticky (tento + 3 další = celý cyklus). */
export const AUTO_WEEKS = 4;

/**
 * Pondělí (YYYY-MM-DD) automaticky načítaných týdnů: tento a další tři.
 * O víkendu se začíná příštím týdnem.
 */
export function syncWeeks(today: string): string[] {
  const week = schoolWeek(today);
  const monday = today > week[4] ? shiftDate(week[0], 7) : week[0];
  return Array.from({ length: AUTO_WEEKS }, (_, i) => shiftDate(monday, 7 * i));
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
  /** Podle Bakalářů, ale neoznačit jako změnu (Bakaláři ji jako změnu nemají) */
  silent?: boolean;
}

export interface DayChange {
  date: string;
  title: string;
}

/** Hodina tak, jak je v aktuálním rozvrhu Bakalářů. */
export interface ActualLesson {
  date: string;
  lesson: number;
  kind: "lesson" | "cancelled" | "event";
  subjectAbbr: string;
  subjectName: string;
  teacher: string;
  room: string;
  title: string;
  note: string;
  /** Bakaláři ji označili jako změnu */
  changed: boolean;
}

export interface ParsedTimetable {
  /** Jen hodiny označené v Bakalářích jako změna */
  lessons: LessonChange[];
  /** Všechny hodiny týdne */
  actual: ActualLesson[];
  /** Pracovní dny, pro které Bakaláři poslali rozvrh */
  workDates: string[];
  days: DayChange[];
  /** Týden cyklu podle Bakalářů (zkratka, např. „B“), když ho lze poznat */
  cycle: string | null;
}

const EVENT_WORDS = /akce|exkurz|vylet|kurz|prednas|divadl|kino|soutez|olympi|projekt|veletrh|muze|galeri|sportovni|exk\b/i;
const DAY_TITLES: Record<string, string> = {
  Holiday: "Prázdniny",
  Celebration: "Státní svátek",
  DirectorDay: "Ředitelské volno",
};
const RANK: Record<ActualLesson["kind"], number> = { lesson: 0, event: 1, cancelled: 2 };

const byId = (list: Ref[] | null | undefined) => new Map((list ?? []).filter((r) => r.Id != null).map((r) => [String(r.Id), r]));

/** Číslo skupiny z názvu skupiny v Bakalářích („I1.M S1 - Skupina 1“ → 1), jinak null */
function groupNumber(ref: Ref | undefined): number | null {
  const text = norm([clean(ref?.Abbrev), clean(ref?.Name)].join(" "));
  const nums = new Set([...text.matchAll(/(?:^|[^A-Z0-9])(?:S|SK|SKUP|SKUPINA)\.?\s*(\d)(?![0-9])/g)].map((m) => Number(m[1])));
  return nums.size === 1 ? [...nums][0] : null;
}

/**
 * Bakaláři u účtu jedné skupiny občas pošlou i hodinu druhé skupiny (např. DIG
 * skupiny 2 v rozvrhu žáka skupiny 1). Taková hodina se přeskočí.
 */
function otherGroupAtom(atom: BakAtom, groups: Map<string, Ref>, group: StudyGroup | undefined): boolean {
  if (!group || !atom.GroupIds?.length) return false;
  const own = group === "S1" ? 1 : 2;
  const nums = atom.GroupIds.map((id) => groupNumber(groups.get(String(id))));
  return nums.every((n) => n !== null && n !== own);
}

/** Zkratka týdne cyklu: „A“, „B“… (jedno velké písmeno, jinak null) */
export function cycleLetter(ref: Ref | undefined): string | null {
  const v = norm(clean(ref?.Abbrev) || clean(ref?.Name)).replace(/[^A-Z]/g, "");
  return v.length >= 1 ? v[0] : null;
}

function hourMap(json: BakTimetable, periods: { lesson_number: number; start_time: string }[]) {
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
  return hours;
}

/**
 * Aktuální rozvrh jednoho účtu → všechny hodiny týdne (i se změnami) a volné
 * dny. Hodiny se párují podle čísla hodiny, jinak podle začátku hodiny.
 */
export function parseTimetable(json: BakTimetable, periods: { lesson_number: number; start_time: string }[], group?: StudyGroup): ParsedTimetable {
  const subjects = byId(json.Subjects);
  const groups = byId(json.Groups);
  const teachers = byId(json.Teachers);
  const rooms = byId(json.Rooms);
  const cycles = byId(json.Cycles);
  const hours = hourMap(json, periods);
  const cycleVotes = new Map<string, number>();

  const actual: ActualLesson[] = [];
  const days: DayChange[] = [];
  const workDates: string[] = [];
  for (const day of json.Days ?? []) {
    const date = bakDate(day.Date);
    if (!date) continue;
    const type = clean(day.DayType);
    if (DAY_TITLES[type]) {
      days.push({ date, title: cut(clean(day.DayDescription) || DAY_TITLES[type], 120) });
      continue;
    }
    const here = new Map<number, ActualLesson>();
    for (const atom of day.Atoms ?? []) {
      const lesson = atom.HourId != null ? hours.get(atom.HourId) : undefined;
      if (lesson === undefined || otherGroupAtom(atom, groups, group)) continue;
      for (const id of atom.CycleIds ?? []) {
        const letter = cycleLetter(cycles.get(String(id)));
        if (letter) cycleVotes.set(letter, (cycleVotes.get(letter) ?? 0) + 1);
      }
      const ch = atom.Change ?? null;
      const subject = atom.SubjectId ? subjects.get(String(atom.SubjectId)) : undefined;
      const description = clean(ch?.Description) || clean(ch?.TypeName);
      const type = clean(ch?.ChangeType);
      const base = {
        date,
        lesson,
        subjectAbbr: clean(subject?.Abbrev),
        subjectName: clean(subject?.Name),
        teacher: clean(atom.TeacherId ? teachers.get(String(atom.TeacherId))?.Name : ""),
        room: clean(atom.RoomId ? rooms.get(String(atom.RoomId))?.Abbrev : ""),
        title: "",
        note: cut(description, 300),
        changed: !!ch,
      };
      let item: ActualLesson;
      if (!subject) {
        if (!ch) continue;
        const text = norm([description, ch.TypeAbbrev, ch.TypeName, atom.Theme].map(clean).join(" "));
        const isEvent = EVENT_WORDS.test(text) || type === "Added";
        item = isEvent
          ? { ...base, kind: "event", title: cut(description || clean(atom.Theme) || "Akce třídy", 120), note: "" }
          : { ...base, kind: "cancelled" };
      } else if (type === "Canceled" || type === "Removed") {
        item = { ...base, kind: "cancelled" };
      } else {
        item = { ...base, kind: "lesson" };
      }
      // Víc záznamů v jedné hodině: přednost má vyučovaná hodina, pak akce
      const prev = here.get(lesson);
      if (!prev || RANK[item.kind] < RANK[prev.kind]) here.set(lesson, item);
    }
    if (here.size) workDates.push(date);
    actual.push(...[...here.values()].sort((a, b) => a.lesson - b.lesson));
  }

  const lessons: LessonChange[] = actual
    .filter((a) => a.changed)
    .map((a): LessonChange => ({
      date: a.date,
      lesson: a.lesson,
      kind: a.kind === "lesson" ? "changed" : a.kind,
      subjectAbbr: a.subjectAbbr,
      subjectName: a.subjectName,
      teacher: a.teacher,
      room: a.room,
      title: a.title,
      note: a.note,
    }));
  const cycle = [...cycleVotes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { lessons, actual, workDates, days, cycle };
}

/* ------------------------------------------- porovnání s výchozím rozvrhem */

/** Jméno učitele bez titulů a bez ohledu na pořadí slov. */
export function sameTeacher(a: string | null | undefined, b: string | null | undefined): boolean {
  const words = (v: string | null | undefined) =>
    norm(clean(v))
      .replace(/[.,]/g, " ")
      .split(" ")
      .filter((w) => w && !/^(MGR|ING|BC|PHDR|RNDR|PAEDDR|PHD|DR|MA|MBA|DIS|DIPL|AKAD|MGA|BCA|THDR|JUDR|MUDR|CSC|DOC|PROF)$/.test(w))
      .sort()
      .join(" ");
  const x = words(a);
  const y = words(b);
  return !x || !y || x === y;
}

const sameRoom = (a: string | null | undefined, b: string | null | undefined) => !clean(a) || norm(clean(a)) === norm(clean(b));

/**
 * Aktuální rozvrh jedné skupiny vs. výchozí rozvrh WeilHubu → změny, aby
 * výsledek odpovídal Bakalářům: hodina navíc, jiný předmět / učitel /
 * učebna, odpadlá hodina, akce. Dny bez dat z Bakalářů se nemění.
 */
export function diffWithBase(input: {
  group: StudyGroup;
  actual: ActualLesson[];
  workDates: string[];
  slots: Slot[];
  config: CycleConfig;
  catalog: TimetableCatalogSubject[];
}): LessonChange[] {
  const out: LessonChange[] = [];
  for (const date of input.workDates) {
    const week = schoolWeek(date);
    const day = week.indexOf(date) + 1;
    if (day < 1) continue;
    const cycleWeek = cycleWeekFor(week[0], input.config);
    const daySlots = input.slots.filter((s) => s.cycle_week === cycleWeek && s.day_of_week === day);
    const baseAt = (lesson: number) => {
      const here = daySlots.filter((s) => s.lesson_number === lesson);
      return here.find((s) => s.study_group === input.group) ?? here.find((s) => (s.study_group ?? "all") === "all") ?? null;
    };
    const actualAt = new Map(input.actual.filter((a) => a.date === date).map((a) => [a.lesson, a]));
    const lessons = new Set([...daySlots.map((s) => s.lesson_number), ...actualAt.keys()]);
    for (const lesson of [...lessons].sort((a, b) => a - b)) {
      const a = actualAt.get(lesson);
      const b = baseAt(lesson);
      const empty = { date, lesson, subjectAbbr: "", subjectName: "", teacher: "", room: "", title: "", note: "" };
      if (a?.kind === "event") {
        out.push({ ...empty, kind: "event", title: a.title });
      } else if (a?.kind === "cancelled") {
        if (b) out.push({ ...empty, kind: "cancelled", note: a.note });
      } else if (a) {
        if (!b) {
          out.push({ ...empty, kind: "changed", subjectAbbr: a.subjectAbbr, subjectName: a.subjectName, teacher: a.teacher, room: a.room, note: a.note, silent: !a.changed });
          continue;
        }
        const code = subjectCode(a, input.catalog).code;
        const subjectSame = code === b.subject_code || markMatchesCell({ subjectAbbr: a.subjectAbbr, subjectName: a.subjectName }, { code: b.subject_code, name: b.subject_name });
        const teacherSame = sameTeacher(a.teacher, b.teacher);
        const roomSame = sameRoom(a.room, b.room);
        if (subjectSame && teacherSame && roomSame) continue;
        out.push({
          ...empty,
          kind: "changed",
          subjectAbbr: subjectSame ? b.subject_code : a.subjectAbbr,
          subjectName: subjectSame ? b.subject_name : a.subjectName,
          teacher: teacherSame ? "" : a.teacher,
          room: roomSame ? "" : a.room,
          note: a.note,
          // Rozvrh přesně podle aktuálního týdne; jako změna jen to, co Bakaláři jako změnu označí
          silent: !a.changed,
        });
      } else if (b) {
        // V aktuálním rozvrhu Bakalářů tu hodina není → nezobrazit (bez označení „odpadá“)
        out.push({ ...empty, kind: "cancelled", silent: true });
      }
    }
  }
  return out;
}

/* ------------------------------------------------- stálý rozvrh (výchozí) */

export interface PermanentLesson {
  /** Zkratka týdne cyklu, null = každý týden */
  cycle: string | null;
  day: number;
  lesson: number;
  subjectAbbr: string;
  subjectName: string;
  teacher: string;
  room: string;
}

export interface ParsedPermanent {
  lessons: PermanentLesson[];
  /** Zkratky týdnů cyklu v pořadí, jak je posílají Bakaláři */
  cycles: string[];
  /** Pozice „týden|den|hodina“ (nebo „týden|den|*“), u kterých stálý rozvrh neznáme */
  unknown?: string[];
}

/**
 * Náhrada stálého rozvrhu, když ho Bakaláři nevydají: složí se z aktuálních
 * týdnů (4 týdny = celý cyklus) z hodin bez změny. Kde byla změna, akce nebo
 * volno, původní hodinu neznáme – tam zůstane dosavadní výchozí rozvrh.
 */
export function permanentFromWeeks(weeks: { monday: string; parsed: ParsedTimetable }[], config: CycleConfig): ParsedPermanent {
  const lessons: PermanentLesson[] = [];
  const unknown: string[] = [];
  const fromBakalari = weeks.every((w) => w.parsed.cycle);
  for (const { monday, parsed } of weeks) {
    const letter = (fromBakalari ? parsed.cycle : null) ?? cycleWeekFor(monday, config);
    const dates = schoolWeek(monday);
    dates.forEach((date, i) => {
      const day = i + 1;
      if (!parsed.workDates.includes(date)) {
        unknown.push(`${letter}|${day}|*`);
        return;
      }
      for (const a of parsed.actual.filter((x) => x.date === date)) {
        if (a.kind === "lesson" && !a.changed) {
          lessons.push({ cycle: letter, day, lesson: a.lesson, subjectAbbr: a.subjectAbbr, subjectName: a.subjectName, teacher: a.teacher, room: a.room });
        } else {
          unknown.push(`${letter}|${day}|${a.lesson}`);
        }
      }
    });
  }
  const cycles = fromBakalari ? [...new Set(weeks.map((w) => w.parsed.cycle!))] : [];
  return { lessons, cycles, unknown };
}

/** Stálý rozvrh jednoho účtu (odpověď /timetable/permanent). */
export function parsePermanent(json: BakTimetable, periods: { lesson_number: number; start_time: string }[], group?: StudyGroup): ParsedPermanent {
  const subjects = byId(json.Subjects);
  const groups = byId(json.Groups);
  const teachers = byId(json.Teachers);
  const rooms = byId(json.Rooms);
  const cycles = byId(json.Cycles);
  const hours = hourMap(json, periods);
  const lessons: PermanentLesson[] = [];
  for (const d of json.Days ?? []) {
    const day = Number(d.DayOfWeek);
    if (!(day >= 1 && day <= 5)) continue;
    for (const atom of d.Atoms ?? []) {
      const lesson = atom.HourId != null ? hours.get(atom.HourId) : undefined;
      const subject = atom.SubjectId ? subjects.get(String(atom.SubjectId)) : undefined;
      if (lesson === undefined || !subject || otherGroupAtom(atom, groups, group)) continue;
      const base = {
        day,
        lesson,
        subjectAbbr: clean(subject.Abbrev),
        subjectName: clean(subject.Name),
        teacher: clean(atom.TeacherId ? teachers.get(String(atom.TeacherId))?.Name : ""),
        room: clean(atom.RoomId ? rooms.get(String(atom.RoomId))?.Abbrev : ""),
      };
      const letters = (atom.CycleIds ?? []).map((id) => cycleLetter(cycles.get(String(id)))).filter((l): l is string => !!l);
      if (!letters.length) lessons.push({ ...base, cycle: null });
      for (const cycle of new Set(letters)) lessons.push({ ...base, cycle });
    }
  }
  const order = (json.Cycles ?? []).map((c) => cycleLetter(c)).filter((l): l is string => !!l);
  return { lessons, cycles: [...new Set(order)] };
}

/**
 * Stálý rozvrh obou skupin → výchozí rozvrh WeilHubu (timetable_slots).
 * Stejná hodina u obou skupin = celá třída, jinak hodina skupiny.
 * Se samotným jedním účtem platí všechno pro celou třídu.
 */
export function buildBaseSlots(input: {
  accounts: Partial<Record<StudyGroup, PermanentLesson[]>>;
  cycle: string[];
  catalog: TimetableCatalogSubject[];
}): Slot[] {
  const groups = (Object.keys(input.accounts) as StudyGroup[]).filter((g) => input.accounts[g]);
  const map = new Map<string, Partial<Record<StudyGroup, Slot>>>();
  for (const g of groups) {
    for (const l of input.accounts[g] ?? []) {
      const weeks = l.cycle ? (input.cycle.includes(l.cycle) ? [l.cycle] : []) : input.cycle;
      const subject = subjectCode(l, input.catalog);
      for (const w of weeks) {
        const key = `${w}|${l.day}|${l.lesson}`;
        const entry = map.get(key) ?? {};
        if (entry[g]) continue;
        entry[g] = {
          cycle_week: w,
          day_of_week: l.day,
          lesson_number: l.lesson,
          subject_code: subject.code,
          subject_name: subject.name,
          teacher: cut(l.teacher, 120) || null,
          room: cut(l.room, 40) || null,
        };
        map.set(key, entry);
      }
    }
  }
  const sig = (s: Slot) => [s.subject_code, s.teacher ?? "", s.room ?? ""].join("¦");
  const slots: Slot[] = [];
  for (const entry of map.values()) {
    const s1 = entry.S1;
    const s2 = entry.S2;
    if (groups.length < 2) {
      const only = s1 ?? s2;
      if (only) slots.push({ ...only, study_group: "all" });
    } else if (s1 && s2 && sig(s1) === sig(s2)) {
      slots.push({ ...s1, study_group: "all" });
    } else {
      if (s1) slots.push({ ...s1, study_group: "S1" });
      if (s2) slots.push({ ...s2, study_group: "S2" });
    }
  }
  return slots.sort(
    (a, b) => a.cycle_week.localeCompare(b.cycle_week) || a.day_of_week - b.day_of_week || a.lesson_number - b.lesson_number || (a.study_group ?? "").localeCompare(b.study_group ?? ""),
  );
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
  /** Podle Bakalářů, ale bez označení změny */
  silent: boolean;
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
  (c.kind === "cancelled" ? "cancelled" : [c.kind, c.subjectAbbr, c.teacher, c.room, c.title].join("¦")) + (c.silent ? "¦tichá" : "");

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
      // Krátký název akce (např. „EXK“) se ukáže velkým písmem jako v Bakalářích
      const eventCode = change.kind === "event" && /^[\p{L}\d]{1,6}$/u.test(change.title) ? change.title.toUpperCase() : null;
      const kind: OverrideKind = change.kind === "changed" && !hasBase ? "new" : change.kind;
      // Odpadlá hodina, která podle výchozího rozvrhu ani není, se nezapisuje
      if (kind === "cancelled" && !hasBase) continue;
      rows.push({
        week_start: monday,
        day_of_week: day,
        lesson_number: lesson,
        study_group: group,
        kind,
        subject_code: subject?.code ?? eventCode,
        subject_name: subject?.name ?? null,
        title: kind === "event" ? change.title : null,
        teacher: kind === "changed" || kind === "new" ? change.teacher || null : null,
        room: kind === "changed" || kind === "new" ? change.room || null : null,
        note: note || null,
        silent: !!change.silent,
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
    // Zadání doslova jako v Bakalářích; název = jeho první řádek
    const title = homeworkTitle(content);
    const instructions = [content, extra.join("\n")].filter(Boolean).join("\n\n").slice(0, 10000);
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
