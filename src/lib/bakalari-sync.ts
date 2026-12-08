import "server-only";
import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate, shiftDate, todayIso, WEEKDAYS } from "@/lib/dates";
import { notify } from "@/lib/push";
import { cycleWeekFor, type CycleConfig, type Slot, type StudyGroup } from "@/lib/timetable";
import {
  BAKALARI_URL,
  buildHomeworks,
  buildOverrides,
  mergeDays,
  parseTimetable,
  syncWeeks,
  type BakHomework,
  type BakTimetable,
  type DayChange,
  type HomeworkRow,
  type LessonChange,
  type OverrideRow,
} from "@/lib/bakalari";

/**
 * Synchronizace s Bakaláři. Přihlašovací údaje jsou jen v proměnných
 * prostředí serveru (BAKALARI_S1_USERNAME / _PASSWORD, totéž pro S2).
 * Běží po odpovědi uživateli (after) nejvýš jednou za 20 minut, ručně
 * z administrace kdykoli. Ručně zadané nebo upravené záznamy nepřepisuje.
 */

const INTERVAL_MIN = 20;
const MAX_PUSH = 8;

interface Account {
  group: StudyGroup;
  username: string;
  password: string;
}

function accounts(): Account[] {
  return (["S1", "S2"] as const).flatMap((group) => {
    const username = process.env[`BAKALARI_${group}_USERNAME`]?.trim();
    const password = process.env[`BAKALARI_${group}_PASSWORD`];
    return username && password ? [{ group, username, password }] : [];
  });
}

/** Které skupiny mají v prostředí přihlašovací údaje. */
export function bakalariAccounts(): StudyGroup[] {
  return accounts().map((a) => a.group);
}

export function bakalariConfigured() {
  return accounts().length > 0 && !!(process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/* ------------------------------------------------------------ API */

class BakalariError extends Error {}

async function login(account: Account): Promise<string> {
  const res = await fetch(`${BAKALARI_URL}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: "ANDR", grant_type: "password", username: account.username, password: account.password }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 400 || res.status === 401) {
    throw new BakalariError(`Přihlášení účtu ${account.group} do Bakalářů se nezdařilo (špatné jméno nebo heslo?).`);
  }
  if (!res.ok) throw new BakalariError(`Bakaláři odpověděli chybou ${res.status} při přihlášení (${account.group}).`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new BakalariError(`Bakaláři nevrátili přihlašovací token (${account.group}).`);
  return json.access_token;
}

async function get<T>(token: string, path: string, group: StudyGroup): Promise<T> {
  const res = await fetch(`${BAKALARI_URL}/api/3/${path}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new BakalariError(`Bakaláři odpověděli chybou ${res.status} (${path.split("?")[0]}, ${group}).`);
  return (await res.json()) as T;
}

/* ------------------------------------------------------- spuštění */

export interface SyncResult {
  ok: boolean;
  skipped?: boolean;
  message: string;
}

/** Naplánuje synchronizaci po odeslání stránky (když je načase). */
export function scheduleBakalariSync() {
  if (!bakalariConfigured()) return;
  after(async () => {
    try {
      await runBakalariSync();
    } catch (e) {
      console.error("[bakalari]", e);
    }
  });
}

export async function runBakalariSync(opts: { force?: boolean } = {}): Promise<SyncResult> {
  const list = accounts();
  if (!list.length) return { ok: false, message: "Chybí přihlašovací údaje do Bakalářů (BAKALARI_S1_USERNAME / _PASSWORD)." };
  const db = createAdminClient();
  if (!db) return { ok: false, message: "Chybí servisní klíč Supabase (SUPABASE_SECRET_KEY)." };

  // Zámek: jen jeden běh najednou a nejvýš jednou za INTERVAL_MIN minut
  const now = new Date();
  const cutoff = new Date(now.getTime() - (opts.force ? 1 : INTERVAL_MIN) * 60_000).toISOString();
  const claim = await db
    .from("bakalari_sync")
    .update({ started_at: now.toISOString() })
    .eq("id", true)
    .or(`started_at.is.null,started_at.lt.${cutoff}`)
    .select("finished_at");
  if (claim.error) return { ok: false, message: "Stav synchronizace nejde uložit – proběhla migrace 15 (Bakaláři)?" };
  if (!claim.data?.length) return { ok: false, skipped: true, message: "Synchronizace právě proběhla, zkus to za chvíli." };
  const firstRun = !claim.data[0].finished_at;

  try {
    const stats = await sync(db, list, firstRun);
    const parts = [
      `změny v rozvrhu: ${stats.overridesTotal}`,
      stats.daysTotal ? `volné dny: ${stats.daysTotal}` : "",
      `nové úkoly: ${stats.homeworkNew}`,
      stats.homeworkUpdated ? `upravené úkoly: ${stats.homeworkUpdated}` : "",
      stats.unmatched.length ? `předměty bez páru na WeilHubu: ${stats.unmatched.join(", ")}` : "",
    ].filter(Boolean);
    const message = `Hotovo (${stats.accounts.join(" + ")}) – ${parts.join(", ")}.`;
    await db.from("bakalari_sync").update({ finished_at: new Date().toISOString(), ok: true, message, stats }).eq("id", true);
    return { ok: true, message };
  } catch (e) {
    const message = e instanceof BakalariError ? e.message : "Synchronizace s Bakaláři selhala (Bakaláři nejspíš neodpovídají).";
    if (!(e instanceof BakalariError)) console.error("[bakalari]", e);
    await db.from("bakalari_sync").update({ finished_at: new Date().toISOString(), ok: false, message }).eq("id", true);
    return { ok: false, message };
  }
}

/* ------------------------------------------------------------ běh */

interface Stats {
  accounts: StudyGroup[];
  overridesTotal: number;
  overridesInserted: number;
  overridesUpdated: number;
  overridesDeleted: number;
  daysTotal: number;
  homeworkNew: number;
  homeworkUpdated: number;
  homeworkLinked: number;
  unmatched: string[];
}

async function sync(db: SupabaseClient, list: Account[], firstRun: boolean): Promise<Stats> {
  const today = todayIso();
  const weeks = syncWeeks(today);

  const [settingsRes, periodsRes, slotsRes, catalogRes, subjectsRes] = await Promise.all([
    db.from("app_settings").select("timetable_cycle, timetable_reference_monday, timetable_reference_week, bakalari_autopublish").single(),
    db.from("timetable_periods").select("lesson_number, start_time"),
    db.from("timetable_slots").select("cycle_week, day_of_week, lesson_number, subject_code, subject_name, teacher, room, study_group"),
    db.from("timetable_subjects").select("code, name"),
    db.from("subjects").select("id, name, abbreviation, has_groups").eq("is_archived", false),
  ]);
  for (const r of [settingsRes, periodsRes, slotsRes, catalogRes, subjectsRes]) if (r.error) throw r.error;
  const s = settingsRes.data!;
  const config: CycleConfig = { cycle: s.timetable_cycle, referenceMonday: s.timetable_reference_monday, referenceWeek: s.timetable_reference_week };
  const slots = (slotsRes.data ?? []) as Slot[];

  // Stažení z Bakalářů – když selže kterýkoli účet, nic se nemění
  const lessonsBy: Partial<Record<StudyGroup, LessonChange[]>> = {};
  const homeworkBy: Partial<Record<StudyGroup, BakHomework[]>> = {};
  const days: DayChange[][] = [];
  for (const account of list) {
    const token = await login(account);
    const lessons: LessonChange[] = [];
    for (const monday of weeks) {
      const json = await get<BakTimetable>(token, `timetable/actual?date=${monday}`, account.group);
      const parsed = parseTimetable(json, periodsRes.data ?? []);
      lessons.push(...parsed.lessons);
      days.push(parsed.days);
    }
    lessonsBy[account.group] = lessons;
    const hw = await get<{ Homeworks?: BakHomework[] }>(
      token,
      `homeworks?from=${shiftDate(today, -30)}&to=${shiftDate(today, 120)}`,
      account.group,
    );
    homeworkBy[account.group] = hw.Homeworks ?? [];
  }

  // Co někdo ručně smazal, se už nevrací (ruční zásah má přednost)
  const ignored = await loadIgnored(db);
  const overrides = buildOverrides({ accounts: lessonsBy, slots, config, catalog: catalogRes.data ?? [] }).filter(
    (r) => !ignored.has(`override:${keyOf(r)}`),
  );
  const ov = await applyOverrides(db, weeks, overrides);
  const dayRows = mergeDays(days).filter((d) => d.date >= weeks[0] && d.date <= shiftDate(weeks[1], 4) && !ignored.has(`day:${d.date}`));
  await applyDays(db, weeks[0], shiftDate(weeks[1], 4), dayRows);

  const homework = buildHomeworks({ accounts: homeworkBy, subjects: subjectsRes.data ?? [], from: today });
  const hw = await applyHomework(
    db,
    homework.rows.filter((r) => !ignored.has(`assignment:${r.bakalari_id}`)),
    s.bakalari_autopublish !== false,
  );

  if (!firstRun) {
    let budget = MAX_PUSH;
    for (const row of hw.published) {
      if (budget-- <= 0) break;
      await pushHomework(db, row);
    }
    for (const group of groupChanges(ov.changed, slots, config, today)) {
      if (budget-- <= 0) break;
      await pushChange(db, group);
    }
  }

  return {
    accounts: list.map((a) => a.group),
    overridesTotal: overrides.length,
    overridesInserted: ov.inserted,
    overridesUpdated: ov.updated,
    overridesDeleted: ov.deleted,
    daysTotal: dayRows.length,
    homeworkNew: hw.inserted,
    homeworkUpdated: hw.updated,
    homeworkLinked: hw.linked,
    unmatched: homework.unmatched,
  };
}

/* ---------------------------------------------------- změny rozvrhu */

/** Klíče záznamů, které někdo ručně smazal („override:…“, „day:…“, „assignment:…“). */
async function loadIgnored(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from("bakalari_ignored").select("kind, key");
  // Bez migrace 16 se nic nevynechává
  if (error) return new Set();
  return new Set((data ?? []).map((r: { kind: string; key: string }) => `${r.kind}:${r.key}`));
}

const FIELDS = ["kind", "subject_code", "subject_name", "title", "teacher", "room", "note"] as const;
type ExistingOverride = OverrideRow & { id: string; source: string; updated_by: string | null };
const position = (r: Pick<OverrideRow, "week_start" | "day_of_week" | "lesson_number">) => `${r.week_start}|${r.day_of_week}|${r.lesson_number}`;
const keyOf = (r: OverrideRow) => `${position(r)}|${r.study_group}`;
/** Záznam, který spravuje synchronizace (z Bakalářů a nikdo ho ručně neupravil). */
const ownedBySync = (r: { source: string; updated_by: string | null }) => r.source === "bakalari" && !r.updated_by;

async function applyOverrides(db: SupabaseClient, weeks: string[], desired: OverrideRow[]) {
  const { data, error } = await db
    .from("timetable_overrides")
    .select("id, week_start, day_of_week, lesson_number, study_group, kind, subject_code, subject_name, title, teacher, room, note, source, updated_by")
    .in("week_start", weeks);
  if (error) throw error;
  const existing = (data ?? []) as ExistingOverride[];
  // Pozice s ručním záznamem synchronizace vynechá úplně
  const blocked = new Set(existing.filter((r) => !ownedBySync(r)).map(position));
  const owned = new Map(existing.filter(ownedBySync).map((r) => [keyOf(r), r]));
  const wanted = desired.filter((r) => !blocked.has(position(r)));
  const wantedKeys = new Set(wanted.map(keyOf));

  const toDelete = [...owned.values()].filter((r) => !wantedKeys.has(keyOf(r))).map((r) => r.id);
  if (toDelete.length) {
    const { error: e } = await db.from("timetable_overrides").delete().in("id", toDelete);
    if (e) throw e;
  }

  const changed: OverrideRow[] = [];
  let updated = 0;
  let inserted = 0;
  for (const row of wanted) {
    const prev = owned.get(keyOf(row));
    if (prev) {
      if (FIELDS.every((f) => (prev[f] ?? null) === (row[f] ?? null))) continue;
      const { error: e } = await db.from("timetable_overrides").update(pick(row)).eq("id", prev.id);
      if (e) throw e;
      updated++;
      if (prev.kind !== row.kind || prev.subject_code !== row.subject_code) changed.push(row);
    } else {
      const { error: e } = await db.from("timetable_overrides").insert({ ...row, source: "bakalari" });
      if (e) throw e;
      inserted++;
      changed.push(row);
    }
  }
  return { inserted, updated, deleted: toDelete.length, changed };
}

const pick = (row: OverrideRow) => Object.fromEntries(FIELDS.map((f) => [f, row[f]]));

async function applyDays(db: SupabaseClient, from: string, to: string, desired: DayChange[]) {
  const { data, error } = await db.from("timetable_day_overrides").select("id, date, title, source, updated_by").gte("date", from).lte("date", to);
  if (error) throw error;
  const existing = (data ?? []) as { id: string; date: string; title: string; source: string; updated_by: string | null }[];
  const byDate = new Map(existing.map((r) => [r.date, r]));
  const wanted = new Set(desired.map((d) => d.date));
  const stale = existing.filter((r) => ownedBySync(r) && !wanted.has(r.date)).map((r) => r.id);
  if (stale.length) {
    const { error: e } = await db.from("timetable_day_overrides").delete().in("id", stale);
    if (e) throw e;
  }
  for (const d of desired) {
    const prev = byDate.get(d.date);
    if (prev && !ownedBySync(prev)) continue;
    const { error: e } = prev
      ? prev.title === d.title
        ? { error: null }
        : await db.from("timetable_day_overrides").update({ title: d.title }).eq("id", prev.id)
      : await db.from("timetable_day_overrides").insert({ date: d.date, kind: "holiday", title: d.title, source: "bakalari" });
    if (e) throw e;
  }
}

/* ---------------------------------------------------------- úkoly */

const HW_FIELDS = ["subject_id", "title", "instructions", "assigned_on", "due_date", "due_time", "study_group"] as const;

async function applyHomework(db: SupabaseClient, rows: HomeworkRow[], autopublish: boolean) {
  const result = { inserted: 0, updated: 0, linked: 0, published: [] as (HomeworkRow & { id: string })[] };
  if (!rows.length) return result;
  const { data, error } = await db
    .from("assignments")
    .select("id, bakalari_id, updated_by, subject_id, title, instructions, assigned_on, due_date, due_time, study_group")
    .in("bakalari_id", rows.map((r) => r.bakalari_id));
  if (error) throw error;
  const byId = new Map(((data ?? []) as (HomeworkRow & { id: string; updated_by: string | null })[]).map((r) => [r.bakalari_id, r]));

  for (const row of rows) {
    const prev = byId.get(row.bakalari_id);
    if (prev) {
      const same = HW_FIELDS.every((f) => (f === "due_time" ? (prev.due_time ?? "").slice(0, 5) === (row.due_time ?? "") : (prev[f] ?? null) === (row[f] ?? null)));
      if (prev.updated_by || same) continue;
      const { error: e } = await db.from("assignments").update(Object.fromEntries(HW_FIELDS.map((f) => [f, row[f]]))).eq("id", prev.id);
      if (e) throw e;
      result.updated++;
      continue;
    }
    // Stejný úkol už někdo zadal ručně (předmět + termín) → jen propojit
    const { data: manual } = await db
      .from("assignments")
      .select("id")
      .is("bakalari_id", null)
      .eq("subject_id", row.subject_id)
      .eq("due_date", row.due_date)
      .limit(1);
    if (manual?.length) {
      const { error: e } = await db.from("assignments").update({ bakalari_id: row.bakalari_id }).eq("id", manual[0].id);
      if (e) throw e;
      result.linked++;
      continue;
    }
    const status = autopublish ? "published" : "draft";
    const { data: created, error: e } = await db.from("assignments").insert({ ...row, status }).select("id").single();
    if (e) throw e;
    result.inserted++;
    if (status === "published") result.published.push({ ...row, id: created.id });
  }
  return result;
}

/* ---------------------------------------------------- upozornění */

const short = (date: string) => formatDate(date, "EEEEEE d. M.");

async function pushHomework(db: SupabaseClient, row: HomeworkRow & { id: string }) {
  const { data: subject } = await db.from("subjects").select("name").eq("id", row.subject_id).maybeSingle();
  await notify(
    db,
    "assignments",
    { title: `Nový úkol: ${subject?.name ?? "Úkol"}`, body: `${row.title} · do ${short(row.due_date)}`, url: `/ukoly/${row.id}`, tag: `ukol-${row.id}` },
    row.study_group,
  );
}

interface ChangeGroup {
  row: OverrideRow;
  to: number;
  label: string;
}

/** Navazující stejné změny jedné skupiny v jednom dni = jedno upozornění. */
function groupChanges(rows: OverrideRow[], slots: Slot[], config: CycleConfig, today: string): ChangeGroup[] {
  const label = (r: OverrideRow) => {
    if (r.kind === "event") return r.title ?? "";
    if (r.kind !== "cancelled") return r.subject_code ?? "";
    const week = cycleWeekFor(r.week_start, config);
    const here = slots.filter((x) => x.cycle_week === week && x.day_of_week === r.day_of_week && x.lesson_number === r.lesson_number);
    return (here.find((x) => (x.study_group ?? "all") === r.study_group) ?? here.find((x) => (x.study_group ?? "all") === "all") ?? here[0])?.subject_code ?? "";
  };
  const out: ChangeGroup[] = [];
  for (const row of rows) {
    if (shiftDate(row.week_start, row.day_of_week - 1) < today) continue;
    const l = label(row);
    const last = out.at(-1);
    if (
      last &&
      last.row.week_start === row.week_start &&
      last.row.day_of_week === row.day_of_week &&
      last.row.study_group === row.study_group &&
      last.row.kind === row.kind &&
      last.label === l &&
      last.to + 1 === row.lesson_number
    ) {
      last.to = row.lesson_number;
      continue;
    }
    out.push({ row, to: row.lesson_number, label: l });
  }
  return out;
}

async function pushChange(db: SupabaseClient, { row, to, label }: ChangeGroup) {
  const date = shiftDate(row.week_start, row.day_of_week - 1);
  const lessons = to > row.lesson_number ? `${row.lesson_number}.–${to}. hodina` : `${row.lesson_number}. hodina`;
  const what = {
    cancelled: `${label ? `${label} ` : ""}odpadá`,
    changed: `změna: ${label}`,
    new: `navíc: ${label}`,
    event: `akce: ${label}`,
  }[row.kind];
  await notify(
    db,
    "timetable",
    {
      title: `Změna v rozvrhu${row.study_group === "all" ? "" : ` (skupina ${row.study_group})`}`,
      body: `${WEEKDAYS[row.day_of_week - 1]} ${formatDate(date, "d. M.")} · ${lessons}: ${what}`,
      url: `/rozvrh?tyden=${row.week_start}`,
      tag: `rozvrh-${date}-${row.lesson_number}-${row.study_group}`,
    },
    row.study_group === "all" ? null : row.study_group,
  );
}
