import type { SupabaseClient } from "@supabase/supabase-js";
import { bakFetch } from "./bakalari-engine";
import { parseAbsence, type BakAbsence } from "./absence";
import {
  newGradeIds,
  parseMarks,
  type BakMarks,
  type GradeRow,
} from "./grades";
import { sendToSubscription, pushConfigured } from "./push-send";
import { decryptToken, encryptToken } from "./token-crypto";

/**
 * Známky z Bakalářů pro každého studenta zvlášť. Heslo se použije jen
 * jednou při propojení a nikam se neuloží; dál se pracuje s rotujícím
 * refresh tokenem, uloženým zašifrovaně (token-crypto.ts).
 */

/** Jak často se známky obnovují na pozadí (kvůli upozorněním) a při otevření stránky. */
const BACKGROUND_MIN = 60;
const ON_OPEN_MIN = 10;

export class GradesError extends Error {
  constructor(
    message: string,
    readonly relink = false,
  ) {
    super(message);
  }
}

interface Tokens {
  access: string;
  refresh: string;
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  let res: Response;
  try {
    res = await bakFetch("/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: "ANDR", ...body }),
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    throw new GradesError("Bakaláři teď neodpovídají, zkus to za chvíli.");
  }
  if (res.status === 400 || res.status === 401) {
    throw new GradesError(
      body.grant_type === "password"
        ? "Špatné jméno nebo heslo do Bakalářů."
        : "Přihlášení do Bakalářů vypršelo, propoj účet znovu.",
      body.grant_type !== "password",
    );
  }
  if (res.status === 429)
    throw new GradesError("Příliš mnoho pokusů, zkus to za pár minut.");
  if (!res.ok)
    throw new GradesError(`Bakaláři odpověděli chybou ${res.status}.`);
  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
  };
  if (!json.access_token || !json.refresh_token)
    throw new GradesError("Bakaláři nevrátili přihlašovací údaje.");
  return { access: json.access_token, refresh: json.refresh_token };
}

/** Absence se načítá spolu se známkami; když selže, známky to nezastaví. */
async function syncAbsence(db: SupabaseClient, userId: string, access: string) {
  try {
    const res = await bakFetch("/api/3/absence/student", {
      headers: { Authorization: `Bearer ${access}`, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return;
    const data = parseAbsence((await res.json()) as BakAbsence);
    await db.from("absence_snapshots").upsert({ user_id: userId, data, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  } catch (e) {
    console.error("[absence]", e instanceof Error ? e.message : e);
  }
}

async function fetchMarks(access: string): Promise<BakMarks> {
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await bakFetch("/api/3/marks", {
      headers: {
        Authorization: `Bearer ${access}`,
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(12000),
    }).catch(() => null);
    if (res && (res.ok || res.status < 500)) break;
    await new Promise((r) => setTimeout(r, 800));
  }
  if (!res?.ok)
    throw new GradesError(
      `Známky se nepodařilo načíst${res ? ` (chyba ${res.status})` : ""}.`,
    );
  return (await res.json()) as BakMarks;
}

/* --------------------------------------------------------- uložení */

async function save(
  db: SupabaseClient,
  userId: string,
  json: BakMarks,
  firstSync: boolean,
) {
  const { subjects, grades } = parseMarks(json);
  const { data: existingRows } = await db
    .from("grades")
    .select("id")
    .eq("user_id", userId);
  const existing = new Set((existingRows ?? []).map((r) => r.id as string));
  const fresh = newGradeIds(existing, grades, firstSync || existing.size === 0);

  if (subjects.length) {
    await db.from("grade_subjects").upsert(
      subjects.map((s) => ({ user_id: userId, ...s })),
      { onConflict: "user_id,subject_id" },
    );
  }
  const keepSubjects = subjects.map((s) => s.subject_id);
  const stale = db.from("grade_subjects").delete().eq("user_id", userId);
  await (keepSubjects.length
    ? stale.not(
        "subject_id",
        "in",
        `(${keepSubjects.map((s) => `"${s}"`).join(",")})`,
      )
    : stale);

  if (grades.length) {
    // U nových známek při prvním propojení rovnou „viděno“ (nejsou nové)
    const rows = grades.map((g) => ({
      user_id: userId,
      ...g,
      ...(existing.has(g.id) ? {} : { seen: !fresh.includes(g.id) }),
    }));
    const known = rows.filter((r) => existing.has(r.id));
    const added = rows.filter((r) => !existing.has(r.id));
    if (known.length)
      await db.from("grades").upsert(known, { onConflict: "user_id,id" });
    if (added.length) await db.from("grades").insert(added);
  }
  const incoming = new Set(grades.map((g) => g.id));
  const removed = [...existing].filter((id) => !incoming.has(id));
  if (removed.length)
    await db.from("grades").delete().eq("user_id", userId).in("id", removed);

  return { fresh: grades.filter((g) => fresh.includes(g.id)), subjects };
}

async function notifyGrades(
  db: SupabaseClient,
  userId: string,
  fresh: GradeRow[],
  names: Map<string, string>,
) {
  if (!fresh.length || !pushConfigured()) return;
  const { data } = await db
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_id", userId)
    .contains("topics", ["grades"]);
  if (!data?.length) return;
  // Bez hodnoty známky – upozornění je vidět i na zamčeném displeji
  const payload =
    fresh.length === 1
      ? {
          title: "Nová známka",
          body: [names.get(fresh[0].subject_id), fresh[0].caption]
            .filter(Boolean)
            .join(" · "),
          url: "/znamky",
          tag: "znamky",
        }
      : {
          title: `Nové známky (${fresh.length})`,
          body: [
            ...new Set(
              fresh.map((g) => names.get(g.subject_id)).filter(Boolean),
            ),
          ].join(", "),
          url: "/znamky",
          tag: "znamky",
        };
  const dead: string[] = [];
  await Promise.allSettled(
    data.map(async (s) => {
      try {
        await sendToSubscription(s, payload);
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) dead.push(s.endpoint);
      }
    }),
  );
  if (dead.length)
    await db.from("push_subscriptions").delete().in("endpoint", dead);
}

/* ------------------------------------------------------- veřejné */

/** Propojení účtu: heslo se použije jen pro toto přihlášení. */
export async function linkGrades(
  db: SupabaseClient,
  userId: string,
  username: string,
  password: string,
) {
  const tokens = await tokenRequest({
    grant_type: "password",
    username,
    password,
  });
  const { error } = await db
    .from("bakalari_links")
    .upsert(
      {
        user_id: userId,
        token_enc: encryptToken(tokens.refresh),
        active: true,
        last_error: null,
        linked_at: new Date().toISOString(),
        sync_started_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
  if (error) {
    // Jen kód a text chyby (bez hodnot řádku) + délka tokenu, nikdy token sám
    console.error("[znamky] uložení propojení", error.code, error.message, "délka tokenu", tokens.refresh.length);
    throw new GradesError(`Propojení se nepodařilo uložit (${error.code || "?"}: ${error.message.slice(0, 120)}).`);
  }
  const json = await fetchMarks(tokens.access);
  await save(db, userId, json, true);
  await syncAbsence(db, userId, tokens.access);
  // Upozornění na nové známky zapnout na zařízeních, kde má upozornění zapnutá
  const { data: subs } = await db.from("push_subscriptions").select("endpoint, topics").eq("user_id", userId);
  for (const sub of subs ?? []) {
    if (!(sub.topics as string[]).includes("grades")) {
      await db.from("push_subscriptions").update({ topics: [...(sub.topics as string[]), "grades"] }).eq("endpoint", sub.endpoint);
    }
  }
  await db
    .from("bakalari_links")
    .update({ synced_at: new Date().toISOString(), sync_started_at: null })
    .eq("user_id", userId);
}

export async function unlinkGrades(db: SupabaseClient, userId: string) {
  await db.from("absence_snapshots").delete().eq("user_id", userId);
  await db.from("grades").delete().eq("user_id", userId);
  await db.from("grade_subjects").delete().eq("user_id", userId);
  await db.from("bakalari_links").delete().eq("user_id", userId);
}

/**
 * Obnoví známky jednoho uživatele. Souběžné běhy se vyloučí „zabráním“
 * řádku (sync_started_at) – refresh token se při každém použití mění.
 */
export async function syncGrades(
  db: SupabaseClient,
  userId: string,
  opts: { olderThanMin?: number } = {},
): Promise<void> {
  const now = Date.now();
  const { data: state } = await db
    .from("bakalari_links")
    .select("active, synced_at, sync_started_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!state?.active) return;
  if (
    state.sync_started_at &&
    now - Date.parse(state.sync_started_at) < 2 * 60_000
  )
    return;
  if (
    opts.olderThanMin &&
    state.synced_at &&
    now - Date.parse(state.synced_at) < opts.olderThanMin * 60_000
  )
    return;
  // Optimistický zámek: řádek se „zabere“ jen tehdy, když ho mezitím nezabral jiný běh
  const claim = db
    .from("bakalari_links")
    .update({ sync_started_at: new Date(now).toISOString() })
    .eq("user_id", userId);
  const { data } = await (
    state.sync_started_at
      ? claim.eq("sync_started_at", state.sync_started_at)
      : claim.is("sync_started_at", null)
  ).select("token_enc");
  const link = data?.[0];
  if (!link) return;

  try {
    const tokens = await tokenRequest({
      grant_type: "refresh_token",
      refresh_token: decryptToken(link.token_enc),
    });
    // Nový token uložit hned – starý už neplatí
    await db
      .from("bakalari_links")
      .update({ token_enc: encryptToken(tokens.refresh) })
      .eq("user_id", userId);
    const json = await fetchMarks(tokens.access);
    const { fresh, subjects } = await save(db, userId, json, false);
    await syncAbsence(db, userId, tokens.access);
    await db
      .from("bakalari_links")
      .update({
        synced_at: new Date().toISOString(),
        sync_started_at: null,
        last_error: null,
      })
      .eq("user_id", userId);
    await notifyGrades(
      db,
      userId,
      fresh,
      new Map(subjects.map((s) => [s.subject_id, s.name || s.abbr])),
    );
  } catch (e) {
    const err =
      e instanceof GradesError
        ? e
        : new GradesError("Obnovení známek se nepodařilo.");
    await db
      .from("bakalari_links")
      .update({
        sync_started_at: null,
        last_error: err.message.slice(0, 300),
        ...(err.relink
          ? { active: false }
          : { synced_at: new Date().toISOString() }),
      })
      .eq("user_id", userId);
    if (!(e instanceof GradesError)) console.error("[znamky]", e);
  }
}

/** Při otevření stránky: když jsou známky starší než pár minut. */
export function syncGradesOnOpen(db: SupabaseClient, userId: string) {
  return syncGrades(db, userId, { olderThanMin: ON_OPEN_MIN });
}

/** Na pozadí (kvůli upozorněním): pár uživatelů s nejstaršími známkami. */
export async function syncDueGrades(db: SupabaseClient, limit = 6) {
  const due = new Date(Date.now() - BACKGROUND_MIN * 60_000).toISOString();
  const { data } = await db
    .from("bakalari_links")
    .select("user_id")
    .eq("active", true)
    .or(`synced_at.is.null,synced_at.lt.${due}`)
    .order("synced_at", { ascending: true, nullsFirst: true })
    .limit(limit);
  for (const row of data ?? [])
    await syncGrades(db, row.user_id, { olderThanMin: BACKGROUND_MIN });
}
