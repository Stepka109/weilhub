import type { SupabaseClient } from "@supabase/supabase-js";
import { formatDate, shiftDate, todayIso, WEEKDAYS } from "./dates";
import { notify } from "./push-send";
import { cycleWeekFor, type CycleConfig, type Slot, type StudyGroup } from "./timetable";
import {
  BAKALARI_URL,
  buildBaseSlots,
  buildHomeworks,
  buildOverrides,
  diffWithBase,
  mergeDays,
  parsePermanent,
  parseTimetable,
  permanentFromWeeks,
  syncWeeks,
  type BakHomework,
  type BakTimetable,
  type DayChange,
  type HomeworkRow,
  type LessonChange,
  type OverrideRow,
  type ParsedPermanent,
  type ParsedTimetable,
} from "./bakalari";

/**
 * Synchronizace s Bakaláři. Přihlašovací údaje jsou jen v proměnných
 * prostředí serveru (BAKALARI_S1_USERNAME / _PASSWORD, totéž pro S2).
 * Běží po odpovědi uživateli (after) nejvýš jednou za 20 minut, ručně
 * z administrace kdykoli. Ručně zadané nebo upravené záznamy nepřepisuje.
 */

const INTERVAL_MIN = 20;
const FAILED_INTERVAL_MIN = 180;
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


/* ------------------------------------------------------------ API */

class BakalariError extends Error {}

/**
 * Dotaz na Bakaláře. Server školy odmítá dotazy z Vercelu, proto když je
 * nastavený BAKALARI_PROXY_URL, jde dotaz přes prostředníka na českém
 * hostingu (bakalari-proxy/bakalari.php), zamčeného klíčem BAKALARI_PROXY_KEY.
 */
/** Cookies od hostingu prostředníka (např. přístup k náhledové adrese) – jen v paměti serveru. */
const proxyCookies = new Map<string, string>();

export async function bakFetch(path: string, init: RequestInit): Promise<Response> {
  const proxy = process.env.BAKALARI_PROXY_URL?.trim();
  const key = process.env.BAKALARI_PROXY_KEY?.trim();
  if (!proxy || !key) return fetch(`${BAKALARI_URL}${path}`, init);
  const headers = new Headers(init.headers);
  headers.set("X-WeilHub-Key", key);
  // Ochrana hostingu (WEDOS.protection) zastavuje klienty s krátkým / neznámým User-Agent
  headers.set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 WeilHub/1.0");
  headers.set("Accept-Language", "cs-CZ,cs;q=0.9");
  // Token jen ve vlastní hlavičce – s Authorization dotaz zastaví ochrana hostingu (WEDOS.protection)
  const auth = headers.get("Authorization");
  if (auth) headers.set("X-Bak-Auth", auth);
  headers.delete("Authorization");
  // Adresa prostředníka může mít vlastní parametry (např. náhledová adresa hostingu)
  const url = new URL(proxy);
  url.searchParams.set("p", path);
  if (proxyCookies.size) headers.set("Cookie", [...proxyCookies].map(([k, v]) => `${k}=${v}`).join("; "));
  const res = await fetch(url, { ...init, headers, redirect: "manual" });
  for (const line of res.headers.getSetCookie()) {
    const [pair] = line.split(";");
    const i = pair.indexOf("=");
    if (i > 0) proxyCookies.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
  // Přesměrování (např. po nastavení cookie) – zopakovat s cookies, nejvýš jednou
  if (res.status >= 300 && res.status < 400) {
    const retry = new Headers(headers);
    retry.set("Cookie", [...proxyCookies].map(([k, v]) => `${k}=${v}`).join("; "));
    return fetch(url, { ...init, headers: retry });
  }
  return res;
}

async function login(account: Account): Promise<string> {
  const res = await bakFetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: "ANDR", grant_type: "password", username: account.username, password: account.password }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (res.status === 401 && (await res.clone().text()).includes("You will be let in shortly")) {
    throw new BakalariError(`Přihlášení účtu ${account.group} zastavila ochrana hostingu (WEDOS.protection).`);
  }
  if (res.status === 429) {
    throw new BakalariError(`Příliš mnoho pokusů o přihlášení (${account.group}) – Bakaláři nebo hosting dočasně brzdí, zkus to později.`);
  }
  if (res.status === 400 || res.status === 401) {
    const detail = await errorDetail(res);
    throw new BakalariError(`Přihlášení účtu ${account.group} do Bakalářů se nezdařilo (chyba ${res.status}${detail ? `: ${detail}` : ""}).`);
  }
  if (!res.ok) throw new BakalariError(`Bakaláři odpověděli chybou ${res.status} při přihlášení (${account.group}).`);
  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new BakalariError(`Bakaláři nevrátili přihlašovací token (${account.group}).`);
  return json.access_token;
}

async function get<T>(token: string, path: string, group: StudyGroup): Promise<T> {
  let res: Response | null = null;
  // Bakaláři občas vrátí chybu 500 jen napoprvé – zkusí se to ještě jednou
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await bakFetch(`/api/3/${path}`, {
      // Dokumentace API v3 posílá Content-Type i u GET – některé servery ho vyžadují
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok || res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1000));
  }
  if (!res!.ok) {
    const detail = await errorDetail(res!);
    const probe = res!.status >= 500 && !probed ? await diagnose(token) : "";
    if (res!.status >= 500) probed = true;
    throw new BakalariError(`Bakaláři odpověděli chybou ${res!.status} (${path.split("?")[0]}, ${group})${detail ? `: ${detail}` : "."}${probe ? ` [${probe}]` : ""}`);
  }
  return (await res!.json()) as T;
}

let probed = false;

/** Při chybě serveru zjistí, které části API Bakalářů fungují (bez citlivých údajů). */
async function diagnose(token: string) {
  // /api funguje v prohlížeči (XML) – zkusí se, co přesně serveru vadí
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const probes: [string, string, Record<string, string>][] = [
    ["api json", "/api", { Accept: "application/json" }],
    ["api xml", "/api", { Accept: "application/xml" }],
    ["api bez hlavičky", "/api", {}],
    ["api prohlížeč", "/api", { "User-Agent": ua, Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" }],
    ["uživatel json", "/api/3/user", { Authorization: `Bearer ${token}`, Accept: "application/json" }],
    ["uživatel xml", "/api/3/user", { Authorization: `Bearer ${token}`, Accept: "application/xml" }],
    ["uživatel prohlížeč", "/api/3/user", { Authorization: `Bearer ${token}`, "User-Agent": ua }],
  ];
  const out: string[] = [];
  for (const [label, path, headers] of probes) {
    try {
      const res = await bakFetch(path, { headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
      out.push(`${label} ${res.status}`);
    } catch {
      out.push(`${label} nedostupné`);
    }
  }
  return out.join(", ");
}

/** Technický popis neočekávané chyby (bez citlivých údajů) – kvůli diagnostice. */
function errorText(e: unknown): string {
  if (!(e instanceof Error)) return typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message).slice(0, 200) : "neznámá chyba";
  const cause = e.cause instanceof Error ? ` – ${(e.cause as Error & { code?: string }).code ?? ""} ${e.cause.message}` : "";
  return `${e.name}: ${e.message}${cause}`.replace(/\s+/g, " ").slice(0, 300);
}

/** Krátký výtah z chybové odpovědi Bakalářů (pro diagnostiku). */
async function errorDetail(res: Response) {
  try {
    const text = await res.text();
    if (text.includes("You will be let in shortly")) return "dotaz zastavila ochrana hostingu (WEDOS.protection), k Bakalářům se nedostal";
    let msg = text;
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      msg = String(json.Message ?? json.message ?? json.error_description ?? json.error ?? json.ExceptionMessage ?? text);
    } catch {}
    return msg.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160);
  } catch {
    return "";
  }
}

/* ------------------------------------------------------- spuštění */

export interface SyncResult {
  ok: boolean;
  skipped?: boolean;
  message: string;
}

/**
 * Jádro synchronizace bez závislosti na Next.js – volá ho web (bakalari-sync.ts)
 * i skript pro počítač (bakalari-pc), protože server Bakalářů odmítá dotazy
 * z datových center (Vercel).
 */
export async function runBakalariSyncWith(db: SupabaseClient | null, opts: { force?: boolean; origin?: string } = {}): Promise<SyncResult> {
  const list = accounts();
  if (!list.length) return { ok: false, message: "Chybí přihlašovací údaje do Bakalářů (BAKALARI_S1_USERNAME / _PASSWORD)." };
  if (!db) return { ok: false, message: "Chybí servisní klíč Supabase (SUPABASE_SECRET_KEY)." };

  // Po chybě se automaticky zkouší jen jednou za FAILED_INTERVAL_MIN – ať se účty nezablokují častým přihlašováním
  if (!opts.force) {
    const { data: last } = await db.from("bakalari_sync").select("ok, finished_at").maybeSingle();
    if (last?.ok === false && last.finished_at && Date.now() - new Date(last.finished_at).getTime() < FAILED_INTERVAL_MIN * 60_000) {
      return { ok: false, skipped: true, message: "Poslední synchronizace selhala, další automatický pokus později." };
    }
  }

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
      stats.baseLessons ? `stálý rozvrh: ${stats.baseLessons} hodin${stats.baseChanged ? " (aktualizován)" : ""}` : "",
      stats.baseNote,
      `týdny: ${stats.weeks}`,
      `změny v rozvrhu: ${stats.overridesTotal}`,
      stats.daysTotal ? `volné dny: ${stats.daysTotal}` : "",
      `nové úkoly: ${stats.homeworkNew}`,
      stats.homeworkUpdated ? `upravené úkoly: ${stats.homeworkUpdated}` : "",
      stats.unmatched.length ? `předměty bez páru na WeilHubu: ${stats.unmatched.join(", ")}` : "",
    ].filter(Boolean);
    const message = `Hotovo (${stats.accounts.join(" + ")}${opts.origin ? `, ${opts.origin}` : ""}) – ${parts.join(", ")}.`;
    await db.from("bakalari_sync").update({ finished_at: new Date().toISOString(), ok: true, message, stats }).eq("id", true);
    return { ok: true, message };
  } catch (e) {
    const base = e instanceof BakalariError ? e.message : `Synchronizace s Bakaláři selhala: ${errorText(e)}`;
    const message = opts.origin ? `${base} (${opts.origin})` : base;
    if (!(e instanceof BakalariError)) console.error("[bakalari]", e);
    await db.from("bakalari_sync").update({ finished_at: new Date().toISOString(), ok: false, message }).eq("id", true);
    return { ok: false, message };
  }
}

/* ------------------------------------------------------------ běh */

interface Stats {
  accounts: StudyGroup[];
  baseLessons: number;
  baseChanged: number;
  baseNote: string;
  weeks: number;
  overridesTotal: number;
  daysTotal: number;
  homeworkNew: number;
  homeworkUpdated: number;
  homeworkLinked: number;
  unmatched: string[];
}

type Periods = { lesson_number: number; start_time: string }[];

interface Context {
  autopublish: boolean;
  config: CycleConfig;
  periods: Periods;
  slots: Slot[];
  catalog: { code: string; name: string }[];
}

async function loadContext(db: SupabaseClient): Promise<Context> {
  const [settingsRes, periodsRes, slotsRes, catalogRes] = await Promise.all([
    db.from("app_settings").select("timetable_cycle, timetable_reference_monday, timetable_reference_week, bakalari_autopublish").single(),
    db.from("timetable_periods").select("lesson_number, start_time"),
    db.from("timetable_slots").select("cycle_week, day_of_week, lesson_number, subject_code, subject_name, teacher, room, study_group"),
    db.from("timetable_subjects").select("code, name"),
  ]);
  for (const r of [settingsRes, periodsRes, slotsRes, catalogRes]) if (r.error) throw r.error;
  const s = settingsRes.data!;
  return {
    autopublish: s.bakalari_autopublish !== false,
    config: { cycle: s.timetable_cycle, referenceMonday: s.timetable_reference_monday, referenceWeek: s.timetable_reference_week },
    periods: periodsRes.data ?? [],
    slots: (slotsRes.data ?? []) as Slot[],
    catalog: catalogRes.data ?? [],
  };
}

type WeekData = Partial<Record<StudyGroup, Map<string, ParsedTimetable>>>;

async function fetchWeeks(token: string, group: StudyGroup, mondays: string[], periods: Periods) {
  const out = new Map<string, ParsedTimetable>();
  for (const monday of mondays) {
    out.set(monday, parseTimetable(await get<BakTimetable>(token, `timetable/actual?date=${monday}`, group), periods, group));
  }
  return out;
}

async function sync(db: SupabaseClient, list: Account[], firstRun: boolean): Promise<Stats> {
  const today = todayIso();
  const weeks = syncWeeks(today);
  let ctx = await loadContext(db);
  const { data: subjects, error: subjectsError } = await db.from("subjects").select("id, name, abbreviation, has_groups").eq("is_archived", false);
  if (subjectsError) throw subjectsError;

  // Stažení z Bakalářů – každý účet zvlášť, ať je vidět, který funguje
  const weekData: WeekData = {};
  const permanent: Partial<Record<StudyGroup, ParsedPermanent>> = {};
  const homeworkBy: Partial<Record<StudyGroup, BakHomework[]>> = {};
  let permanentFailed = false;
  const problems: string[] = [];
  let timetableOk = true;
  let homeworkOk = true;
  probed = false;
  for (const account of list) {
    const fail = (e: unknown) => {
      if (!(e instanceof BakalariError)) throw e;
      problems.push(e.message);
    };
    let token: string;
    try {
      token = await login(account);
    } catch (e) {
      fail(e);
      timetableOk = homeworkOk = false;
      continue;
    }
    try {
      weekData[account.group] = await fetchWeeks(token, account.group, weeks, ctx.periods);
    } catch (e) {
      fail(e);
      timetableOk = false;
    }
    // Stálý rozvrh některé Bakaláře nevydají (chyba 500) – pak se složí z aktuálních týdnů
    if (weekData[account.group]) {
      try {
        permanent[account.group] = parsePermanent(await get<BakTimetable>(token, "timetable/permanent", account.group), ctx.periods, account.group);
      } catch (e) {
        if (!(e instanceof BakalariError)) throw e;
        permanentFailed = true;
      }
    }
    try {
      const hw = await get<{ Homeworks?: BakHomework[] }>(token, `homeworks?from=${shiftDate(today, -30)}&to=${shiftDate(today, 120)}`, account.group);
      homeworkBy[account.group] = hw.Homeworks ?? [];
    } catch (e) {
      fail(e);
      homeworkOk = false;
    }
  }
  const okGroups = list.filter((a) => weekData[a.group] && homeworkBy[a.group]).map((a) => a.group);
  const summary = list.map((a) => `${a.group}: ${okGroups.includes(a.group) ? "v pořádku" : "chyba"}`).join(", ");

  // Bez dat od všech účtů se nic nemění (jinak by se špatně rozdělily skupiny)
  if (!timetableOk || !homeworkOk) {
    throw new BakalariError(`${summary}. ${problems.join(" | ")} Nic se nezměnilo.`);
  }

  // 1) Stálý rozvrh z Bakalářů = výchozí rozvrh WeilHubu (i střídání týdnů)
  if (permanentFailed || list.some((a) => !permanent[a.group]?.lessons.length)) {
    for (const a of list) {
      const data = weekData[a.group];
      permanent[a.group] = permanentFromWeeks(weeks.map((m) => ({ monday: m, parsed: data!.get(m)! })), ctx.config);
    }
  }
  const base = await applyPermanent(db, ctx, permanent, weekData, weeks);
  if (permanentFailed) base.note = [base.note, "stálý rozvrh složen z aktuálních týdnů (Bakaláři ho nevydali)"].filter(Boolean).join("; ");
  if (base.changed) ctx = await loadContext(db);

  // 2) Týdny podle aktuálního rozvrhu
  const ignored = await loadIgnored(db);
  const week = await applyWeekData(db, ctx, weekData, weeks, ignored);

  // 3) Domácí úkoly
  const homework = buildHomeworks({ accounts: homeworkBy, subjects: subjects ?? [], from: today });
  const hw = await applyHomework(
    db,
    homework.rows.filter((r) => !ignored.has(`assignment:${r.bakalari_id}`)),
    ctx.autopublish,
  );

  // Upozornění jen na běžné změny (ne při prvním načtení ani při výměně celého rozvrhu)
  if (!firstRun && !base.changed) {
    let budget = MAX_PUSH;
    for (const row of hw.published) {
      if (budget-- <= 0) break;
      await pushHomework(db, row);
    }
    const soon = week.changed.filter((r) => r.week_start <= weeks[1]);
    for (const group of groupChanges(soon, ctx.slots, ctx.config, today)) {
      if (budget-- <= 0) break;
      await pushChange(db, group);
    }
  }

  return {
    accounts: list.map((a) => a.group),
    baseLessons: base.total,
    baseChanged: base.changed,
    baseNote: base.note,
    weeks: weeks.length,
    overridesTotal: week.total,
    daysTotal: week.days,
    homeworkNew: hw.inserted,
    homeworkUpdated: hw.updated,
    homeworkLinked: hw.linked,
    unmatched: homework.unmatched,
  };
}

/* --------------------------------------------------- jeden týden na přání */

const WEEK_FRESH_MIN = 6 * 60;

/**
 * Týden mimo automaticky načítané (např. vybraný v kalendáři) se načte
 * z Bakalářů při otevření – nejvýš jednou za 6 hodin. Chyby se tiše
 * ignorují (zobrazí se výchozí rozvrh).
 */
export async function ensureBakalariWeekWith(db: SupabaseClient | null, monday: string): Promise<void> {
  if (!accounts().length || syncWeeks(todayIso()).includes(monday)) return;
  if (!db) return;
  try {
    const { data } = await db.from("bakalari_weeks").select("synced_at").eq("week_start", monday).maybeSingle();
    if (data && Date.now() - new Date(data.synced_at).getTime() < WEEK_FRESH_MIN * 60_000) return;
    const { error } = await db.from("bakalari_weeks").upsert({ week_start: monday, synced_at: new Date().toISOString() });
    if (error) return;
    const ctx = await loadContext(db);
    const weekData: WeekData = {};
    for (const account of accounts()) {
      const token = await login(account);
      weekData[account.group] = await fetchWeeks(token, account.group, [monday], ctx.periods);
    }
    await applyWeekData(db, ctx, weekData, [monday], await loadIgnored(db));
  } catch (e) {
    if (!(e instanceof BakalariError)) console.error("[bakalari week]", e);
  }
}

/* ------------------------------------------------- stálý (výchozí) rozvrh */

const LETTER = /^[A-Z]$/;
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Střídání týdnů podle Bakalářů: písmena týdnů ze stálého rozvrhu, pořadí
 * a výchozí týden podle aktuálních týdnů (jsou-li všechny různé).
 */
export function cycleFromBakalari(config: CycleConfig, bakCycles: string[], weekLetters: (string | null)[], weeks: string[]): CycleConfig {
  if (!bakCycles.length || !bakCycles.every((l) => LETTER.test(l))) return config;
  const known = weekLetters.filter((l): l is string => !!l);
  let next: CycleConfig = { ...config };
  if (known.length === weekLetters.length && new Set(known).size === known.length && sameSet(known.slice(0, bakCycles.length), bakCycles) && known.length >= bakCycles.length) {
    return { cycle: known.slice(0, bakCycles.length), referenceMonday: weeks[0], referenceWeek: known[0] };
  }
  if (!sameSet(bakCycles, config.cycle)) next = { ...next, cycle: bakCycles, referenceWeek: bakCycles.includes(config.referenceWeek) ? config.referenceWeek : bakCycles[0] };
  // Výchozí týden podle prvního týdne s písmenem (o prázdninách písmeno chybí)
  const first = weekLetters.findIndex((l) => !!l && next.cycle.includes(l));
  if (first >= 0 && cycleWeekFor(weeks[first], next) !== weekLetters[first]) {
    next = { ...next, referenceMonday: weeks[first], referenceWeek: weekLetters[first]! };
  }
  return next;
}

const SLOT_FIELDS = ["subject_code", "subject_name", "teacher", "room"] as const;
const slotKey = (s: Slot) => `${s.cycle_week}|${s.day_of_week}|${s.lesson_number}|${s.study_group ?? "all"}`;

async function applyPermanent(
  db: SupabaseClient,
  ctx: Context,
  permanent: Partial<Record<StudyGroup, ParsedPermanent>>,
  weekData: WeekData,
  weeks: string[],
): Promise<{ total: number; changed: number; note: string }> {
  const groups = Object.keys(permanent) as StudyGroup[];
  // Prázdný stálý rozvrh (výpadek, prázdniny) výchozí rozvrh nemaže
  if (!groups.length || groups.some((g) => !permanent[g]?.lessons.length)) return { total: 0, changed: 0, note: "stálý rozvrh z Bakalářů je prázdný – výchozí rozvrh beze změny" };

  const bakCycles = permanent[groups[0]]!.cycles;
  const lead = weekData[groups[0]];
  const config = cycleFromBakalari(ctx.config, bakCycles, weeks.map((m) => lead?.get(m)?.cycle ?? null), weeks);
  const cycleChanged = config.cycle.join() !== ctx.config.cycle.join() || config.referenceMonday !== ctx.config.referenceMonday || config.referenceWeek !== ctx.config.referenceWeek;

  let desired = buildBaseSlots({
    accounts: Object.fromEntries(groups.map((g) => [g, permanent[g]!.lessons])),
    cycle: config.cycle,
    catalog: ctx.catalog,
  });
  if (!desired.length) return { total: 0, changed: 0, note: "stálý rozvrh z Bakalářů nejde přiřadit k týdnům cyklu" };

  const { data, error } = await db.from("timetable_slots").select("id, cycle_week, day_of_week, lesson_number, subject_code, subject_name, teacher, room, study_group");
  if (error) throw error;
  // Pozice, kde stálý rozvrh neznáme, zůstanou beze změny
  const unknown = new Set(groups.flatMap((g) => permanent[g]?.unknown ?? []));
  const isUnknown = (s: Slot) => unknown.has(`${s.cycle_week}|${s.day_of_week}|${s.lesson_number}`) || unknown.has(`${s.cycle_week}|${s.day_of_week}|*`);
  const existing = ((data ?? []) as (Slot & { id: string })[]).filter((s) => !isUnknown(s));
  desired = desired.filter((s) => !isUnknown(s));
  const byKey = new Map(existing.map((s) => [slotKey(s), s]));
  const wanted = new Map(desired.map((s) => [slotKey(s), s]));
  const toDelete = existing.filter((s) => {
    const w = wanted.get(slotKey(s));
    return !w || SLOT_FIELDS.some((f) => (w[f] ?? null) !== (s[f] ?? null));
  });
  const toInsert = desired.filter((s) => {
    const e = byKey.get(slotKey(s));
    return !e || SLOT_FIELDS.some((f) => (e[f] ?? null) !== (s[f] ?? null));
  });
  if (!toDelete.length && !toInsert.length && !cycleChanged) return { total: desired.length, changed: 0, note: "" };

  // Záloha původního rozvrhu (jen poprvé) – bez ní se výchozí rozvrh nepřepíše
  const { data: state, error: stateError } = await db.from("bakalari_sync").select("slots_backup_at").eq("id", true).single();
  if (stateError) return { total: 0, changed: 0, note: "výchozí rozvrh beze změny – chybí migrace 17" };
  if (!state.slots_backup_at && existing.length) {
    const backup = existing.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== "id")));
    const { error: e } = await db
      .from("bakalari_sync")
      .update({ slots_backup: { slots: backup, cycle: ctx.config }, slots_backup_at: new Date().toISOString() })
      .eq("id", true);
    if (e) return { total: 0, changed: 0, note: "výchozí rozvrh beze změny – zálohu nejde uložit" };
  }

  if (cycleChanged) {
    const { error: e } = await db
      .from("app_settings")
      .update({ timetable_cycle: config.cycle, timetable_reference_monday: config.referenceMonday, timetable_reference_week: config.referenceWeek })
      .eq("id", true);
    if (e) throw e;
  }
  for (let i = 0; i < toDelete.length; i += 200) {
    const { error: e } = await db.from("timetable_slots").delete().in("id", toDelete.slice(i, i + 200).map((s) => s.id));
    if (e) throw e;
  }
  if (toInsert.length) {
    const { error: e } = await db.from("timetable_slots").insert(toInsert);
    if (e) throw e;
  }
  await db.from("bakalari_sync").update({ base_synced_at: new Date().toISOString() }).eq("id", true);
  return { total: desired.length, changed: toDelete.length + toInsert.length + (cycleChanged ? 1 : 0), note: "" };
}

/* ------------------------------------------------- týdny (aktuální rozvrh) */

async function applyWeekData(db: SupabaseClient, ctx: Context, weekData: WeekData, mondays: string[], ignored: Set<string>) {
  const groups = Object.keys(weekData) as StudyGroup[];
  const lessonsBy: Partial<Record<StudyGroup, LessonChange[]>> = {};
  for (const g of groups) {
    lessonsBy[g] = mondays.flatMap((m) => {
      const p = weekData[g]?.get(m);
      return p ? diffWithBase({ group: g, actual: p.actual, workDates: p.workDates, slots: ctx.slots, config: ctx.config, catalog: ctx.catalog }) : [];
    });
  }
  const overrides = buildOverrides({ accounts: lessonsBy, slots: ctx.slots, config: ctx.config, catalog: ctx.catalog }).filter(
    (r) => !ignored.has(`override:${keyOf(r)}`),
  );
  const ov = await applyOverrides(db, mondays, overrides);

  let days = 0;
  for (const monday of mondays) {
    const friday = shiftDate(monday, 4);
    const list = mergeDays(groups.map((g) => weekData[g]?.get(monday)?.days ?? [])).filter(
      (d) => d.date >= monday && d.date <= friday && !ignored.has(`day:${d.date}`),
    );
    days += list.length;
    await applyDays(db, monday, friday, list);
  }

  const lead = groups[0] ? weekData[groups[0]] : undefined;
  // Týden bez písmena (prázdniny) nepřepisuje písmeno, které už je uložené
  const now = new Date().toISOString();
  const rows = mondays.map((m) => {
    const letter = lead?.get(m)?.cycle ?? null;
    return { week_start: m, synced_at: now, cycle_week: letter && LETTER.test(letter) ? letter : null };
  });
  const withLetter = rows.filter((r) => r.cycle_week);
  const without = rows.filter((r) => !r.cycle_week).map(({ week_start, synced_at }) => ({ week_start, synced_at }));
  if (withLetter.length) await db.from("bakalari_weeks").upsert(withLetter);
  if (without.length) await db.from("bakalari_weeks").upsert(without);
  return { total: overrides.length, days, changed: ov.changed };
}

/* ---------------------------------------------------- změny rozvrhu */

/** Klíče záznamů, které někdo ručně smazal („override:…“, „day:…“, „assignment:…“). */
async function loadIgnored(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from("bakalari_ignored").select("kind, key");
  // Bez migrace 16 se nic nevynechává
  if (error) return new Set();
  return new Set((data ?? []).map((r: { kind: string; key: string }) => `${r.kind}:${r.key}`));
}

const FIELDS = ["kind", "subject_code", "subject_name", "title", "teacher", "room", "note", "silent"] as const;
type ExistingOverride = OverrideRow & { id: string; source: string; updated_by: string | null };
const position = (r: Pick<OverrideRow, "week_start" | "day_of_week" | "lesson_number">) => `${r.week_start}|${r.day_of_week}|${r.lesson_number}`;
const keyOf = (r: OverrideRow) => `${position(r)}|${r.study_group}`;
/** Záznam, který spravuje synchronizace (z Bakalářů a nikdo ho ručně neupravil). */
const ownedBySync = (r: { source: string; updated_by: string | null }) => r.source === "bakalari" && !r.updated_by;

async function applyOverrides(db: SupabaseClient, weeks: string[], desired: OverrideRow[]) {
  const { data, error } = await db
    .from("timetable_overrides")
    .select("id, week_start, day_of_week, lesson_number, study_group, kind, subject_code, subject_name, title, teacher, room, note, silent, source, updated_by")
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
      if (!row.silent && (prev.kind !== row.kind || prev.subject_code !== row.subject_code || prev.silent)) changed.push(row);
    } else {
      const { error: e } = await db.from("timetable_overrides").insert({ ...row, source: "bakalari" });
      if (e) throw e;
      inserted++;
      if (!row.silent) changed.push(row);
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
