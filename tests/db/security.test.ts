/**
 * Automatizované testy kritických bezpečnostních pravidel databáze.
 * Spouštějí skutečné migrace (supabase/migrations) v PGlite.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { asAnon, asSuperuser, asUser, createTestDb, createUser, setProfile, type Db } from "./harness";

let db: Db;
let adminId: string;
let editorId: string;
let studentId: string;
let pendingId: string;
const SUBJECT = "10000000-0000-4000-8000-000000000004";

async function count(sql: string, params: unknown[] = []) {
  const res = await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) q`, params);
  return res.rows[0].n;
}

beforeAll(async () => {
  db = await createTestDb({ seed: true });
  adminId = await createUser(db, "admin@test.cz", { invite_code: "DEMO-POZVANKA", display_name: "Admin" });
  await asSuperuser(db);
  await db.query("select public.bootstrap_first_admin('admin@test.cz')");
  editorId = await createUser(db, "editor@test.cz", { invite_code: "DEMO-POZVANKA" });
  await setProfile(db, editorId, "editor");
  studentId = await createUser(db, "student@test.cz", { invite_code: "DEMO-POZVANKA", display_name: "Jana" });
  await asSuperuser(db);
  await db.query("update public.app_settings set registration_requires_invite = false");
  pendingId = await createUser(db, "cekajici@test.cz");
  await db.query("update public.app_settings set registration_requires_invite = true");
}, 60_000);

describe("registrace a role", () => {
  it("registrace přes pozvánku vytvoří schváleného studenta, nikdy admina", async () => {
    await asSuperuser(db);
    const res = await db.query<{ role: string; status: string; display_name: string }>(
      "select role, status, display_name from public.profiles where id = $1",
      [studentId],
    );
    expect(res.rows[0]).toEqual({ role: "student", status: "approved", display_name: "Jana" });
  });

  it("registrace bez pozvánky je zablokovaná, pokud je pozvánka vyžadována", async () => {
    await expect(createUser(db, "cizi@test.cz")).rejects.toThrow(/pozvánku/);
  });

  it("registrace bez pozvánky (je-li povolena) čeká na schválení", async () => {
    await asSuperuser(db);
    const res = await db.query<{ status: string }>("select status from public.profiles where id = $1", [pendingId]);
    expect(res.rows[0].status).toBe("pending");
  });

  it("metadata registrace nemohou udělit roli admin", async () => {
    const id = await createUser(db, "hacker@test.cz", { invite_code: "DEMO-POZVANKA", role: "admin" });
    await asSuperuser(db);
    const res = await db.query<{ role: string }>("select role from public.profiles where id = $1", [id]);
    expect(res.rows[0].role).toBe("student");
  });

  it("student si nemůže změnit roli ani stav", async () => {
    await asUser(db, studentId);
    await expect(db.query("update public.profiles set role = 'admin' where id = $1", [studentId])).rejects.toThrow(
      /oprávnění/,
    );
    await expect(
      db.query("update public.profiles set status = 'approved' where id = $1", [pendingId]),
    ).resolves.toBeDefined(); // RLS – řádek není viditelný, nic se nezmění
    await asSuperuser(db);
    const res = await db.query<{ status: string }>("select status from public.profiles where id = $1", [pendingId]);
    expect(res.rows[0].status).toBe("pending");
  });

  it("student smí změnit své zobrazované jméno", async () => {
    await asUser(db, studentId);
    await db.query("update public.profiles set display_name = 'Jana N.' where id = $1", [studentId]);
    const res = await db.query<{ display_name: string }>("select display_name from public.profiles where id = $1", [
      studentId,
    ]);
    expect(res.rows[0].display_name).toBe("Jana N.");
  });

  it("nelze odebrat posledního administrátora", async () => {
    await asUser(db, adminId);
    await expect(db.query("update public.profiles set role = 'student' where id = $1", [adminId])).rejects.toThrow(
      /posledního administrátora/,
    );
  });

  it("bootstrap prvního admina nelze spustit podruhé ani z klienta", async () => {
    await asSuperuser(db);
    await expect(db.query("select public.bootstrap_first_admin('student@test.cz')")).rejects.toThrow(/již existuje/);
    await asUser(db, studentId);
    await expect(db.query("select public.bootstrap_first_admin('student@test.cz')")).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("viditelnost obsahu", () => {
  it("student nevidí koncepty materiálů", async () => {
    await asUser(db, studentId);
    expect(await count("select 1 from public.materials where status <> 'published'")).toBe(0);
    expect(await count("select 1 from public.materials")).toBe(2);
  });

  it("editor vidí i koncepty", async () => {
    await asUser(db, editorId);
    expect(await count("select 1 from public.materials")).toBe(3);
  });

  it("neschválený uživatel nevidí žádná studentská data", async () => {
    await asUser(db, pendingId);
    expect(await count("select 1 from public.materials")).toBe(0);
    expect(await count("select 1 from public.subjects")).toBe(0);
    expect(await count("select 1 from public.assignments")).toBe(0);
    expect(await count("select 1 from public.timetable_slots")).toBe(0);
    expect(await count("select 1 from public.timetable_overrides")).toBe(0);
  });

  it("nepřihlášený uživatel nemá k obsahu přístup", async () => {
    await asAnon(db);
    await expect(db.query("select * from public.materials")).rejects.toThrow(/permission denied/);
    const settings = await db.query("select portal_name from public.app_settings");
    expect(settings.rows).toHaveLength(1);
  });

  it("vyhledávání nevrací koncepty", async () => {
    await asUser(db, studentId);
    const res = await db.query<{ title: string }>("select title from public.search_content('koncept')");
    expect(res.rows).toHaveLength(0);
    const ok = await db.query<{ title: string }>("select title from public.search_content('ciselnymi')");
    expect(ok.rows.map((r) => r.title)).toContain("[DEMO] Převody mezi číselnými soustavami");
  });

  it("vyhledávání escapuje zástupné znaky LIKE", async () => {
    await asUser(db, studentId);
    const res = await db.query("select * from public.search_content('%')");
    expect(res.rows).toHaveLength(0);
  });
});

describe("zápis obsahu", () => {
  it("student nemůže vytvořit, upravit ani smazat materiál", async () => {
    await asUser(db, studentId);
    await expect(
      db.query("insert into public.materials (subject_id, title) values ($1, 'Hack')", [SUBJECT]),
    ).rejects.toThrow(/row-level security/);
    await db.query("update public.materials set title = 'Hack'");
    await db.query("delete from public.materials");
    await asSuperuser(db);
    expect(await count("select 1 from public.materials where title = 'Hack'")).toBe(0);
    expect(await count("select 1 from public.materials")).toBe(3);
  });

  it("editor může vytvořit a publikovat materiál; published_at se doplní", async () => {
    await asUser(db, editorId);
    const res = await db.query<{ id: string; published_at: string | null; created_by: string }>(
      "insert into public.materials (subject_id, title, status) values ($1, 'Nový zápis', 'published') returning id, published_at, created_by",
      [SUBJECT],
    );
    expect(res.rows[0].published_at).not.toBeNull();
    expect(res.rows[0].created_by).toBe(editorId);
    await asUser(db, studentId);
    expect(await count("select 1 from public.materials where title = 'Nový zápis'")).toBe(1);
  });

  it("tematický okruh musí patřit ke stejnému předmětu", async () => {
    await asUser(db, editorId);
    await expect(
      db.query(
        "insert into public.materials (subject_id, topic_id, title) values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'X')",
      ),
    ).rejects.toThrow(/nepatří/);
  });

  it("editor nemůže měnit role ani nastavení portálu", async () => {
    await asUser(db, editorId);
    await expect(db.query("update public.profiles set role = 'admin' where id = $1", [editorId])).rejects.toThrow(
      /oprávnění/,
    );
    await db.query("update public.app_settings set portal_name = 'Hack'");
    await asSuperuser(db);
    const res = await db.query<{ portal_name: string }>("select portal_name from public.app_settings");
    expect(res.rows[0].portal_name).toBe("WeilHub");
  });

  it("úpravy se zapisují do auditu, který čte jen admin", async () => {
    await asUser(db, studentId);
    expect(await count("select 1 from public.audit_logs")).toBe(0);
    await asUser(db, adminId);
    expect(await count("select 1 from public.audit_logs where entity = 'materials'")).toBeGreaterThan(0);
  });
});

describe("osobní stav úkolů", () => {
  it("dokončení úkolu je soukromé a unikátní pro dvojici uživatel + úkol", async () => {
    await asUser(db, studentId);
    const a = await db.query<{ id: string }>("select id from public.assignments limit 1");
    const id = a.rows[0].id;
    await db.query("insert into public.assignment_completions (assignment_id) values ($1)", [id]);
    await expect(
      db.query("insert into public.assignment_completions (assignment_id) values ($1)", [id]),
    ).rejects.toThrow(/duplicate key/);

    await asUser(db, editorId);
    expect(await count("select 1 from public.assignment_completions")).toBe(0);
  });

  it("nelze označit úkol jménem jiného uživatele", async () => {
    await asUser(db, studentId);
    const a = await db.query<{ id: string }>("select id from public.assignments limit 1 offset 1");
    await expect(
      db.query("insert into public.assignment_completions (user_id, assignment_id) values ($1, $2)", [
        editorId,
        a.rows[0].id,
      ]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("soubory v úložišti", () => {
  it("student smí číst jen soubory publikovaných materiálů", async () => {
    await asSuperuser(db);
    await db.exec(`
      insert into public.material_files (material_id, role, storage_path, file_name, mime_type, size_bytes) values
        ('30000000-0000-4000-8000-000000000001', 'main', 'materials/pub.pdf', 'pub.pdf', 'application/pdf', 100),
        ('30000000-0000-4000-8000-000000000003', 'main', 'materials/draft.pdf', 'draft.pdf', 'application/pdf', 100);
      insert into storage.objects (bucket_id, name) values ('materials', 'materials/pub.pdf'), ('materials', 'materials/draft.pdf');
    `);
    await asUser(db, studentId);
    const res = await db.query<{ name: string }>("select name from storage.objects where bucket_id = 'materials'");
    expect(res.rows.map((r) => r.name)).toEqual(["materials/pub.pdf"]);

    await asUser(db, pendingId);
    expect(await count("select 1 from storage.objects where bucket_id = 'materials'")).toBe(0);
  });

  it("student nemůže nahrávat do bucketu materiálů", async () => {
    await asUser(db, studentId);
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('materials', 'materials/x.pdf')"),
    ).rejects.toThrow(/row-level security/);
  });

  it("avatar lze nahrát pouze do vlastní složky", async () => {
    await asUser(db, studentId);
    await db.query("insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${studentId}/a.png`]);
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('avatars', $1)", [`${editorId}/a.png`]),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("rozvrh se střídáním týdnů", () => {
  it("import obsahuje rozvrh I1.M pro týdny A, E, B, F", async () => {
    await asUser(db, studentId);
    const res = await db.query<{ cycle_week: string; n: number }>(
      "select cycle_week, count(*)::int as n from public.timetable_slots where study_group <> 'S1' group by cycle_week order by cycle_week",
    );
    expect(res.rows).toEqual([
      { cycle_week: "A", n: 32 },
      { cycle_week: "B", n: 32 },
      { cycle_week: "E", n: 32 },
      { cycle_week: "F", n: 32 },
    ]);
    expect(await count("select 1 from public.timetable_subjects")).toBe(14);
  });

  it("dělené předměty patří S2 a skupina S1 má vlastní rozvrh", async () => {
    await asUser(db, studentId);
    const groups = await db.query<{ study_group: string; n: number }>(
      "select study_group, count(*)::int as n from public.timetable_slots group by study_group order by study_group = 'all' desc, study_group",
    );
    expect(groups.rows).toEqual([
      { study_group: "all", n: 72 },
      { study_group: "S1", n: 56 },
      { study_group: "S2", n: 56 },
    ]);
    // Pondělí 4. hodina (týden A): S1 má DIG v S310, S2 DIG v S205
    const mon = await db.query<{ study_group: string; room: string; teacher: string }>(
      "select study_group, room, teacher from public.timetable_slots where cycle_week = 'A' and day_of_week = 1 and lesson_number = 4 order by study_group",
    );
    expect(mon.rows).toEqual([
      { study_group: "S1", room: "S310", teacher: "Mgr. Lucia Studená" },
      { study_group: "S2", room: "S205", teacher: "Mgr. Lucia Studená" },
    ]);
    // Akce třídy platí pro všechny, zrušení hodiny S2 jen pro S2
    expect(await count("select 1 from public.timetable_overrides where kind = 'event' and study_group <> 'all'")).toBe(0);
    expect(await count("select 1 from public.timetable_overrides where week_start = '2026-08-31' and day_of_week = 5 and study_group = 'S2'")).toBe(4);
    expect(await count("select 1 from public.timetable_overrides where week_start = '2026-08-31' and day_of_week = 5 and study_group = 'all'")).toBe(2);
  });

  it("stejná hodina může mít zvlášť skupinu S1 i S2, ale ne dvakrát stejnou", async () => {
    await asUser(db, editorId);
    await db.query(
      "insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind, study_group) values ('2026-11-02', 1, 4, 'cancelled', 'S1')",
    );
    await db.query(
      "insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind, study_group) values ('2026-11-02', 1, 4, 'cancelled', 'S2')",
    );
    await expect(
      db.query("insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind, study_group) values ('2026-11-02', 1, 4, 'cancelled', 'S1')"),
    ).rejects.toThrow(/duplicate key/);
    await expect(
      db.query("insert into public.timetable_slots (cycle_week, day_of_week, lesson_number, subject_code, subject_name, study_group) values ('A', 1, 1, 'X', 'X', 'S3')"),
    ).rejects.toThrow(/check constraint/);
  });

  it("student nemůže měnit rozvrh, redaktor ano", async () => {
    await asUser(db, studentId);
    await expect(
      db.query("insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind) values ('2026-10-12', 1, 1, 'cancelled')"),
    ).rejects.toThrow(/row-level security/);
    await asUser(db, editorId);
    await db.query(
      "insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind) values ('2026-10-19', 1, 1, 'cancelled')",
    );
  });

  it("změna musí patřit k pondělí a být platná", async () => {
    await asUser(db, editorId);
    await expect(
      db.query("insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind) values ('2026-10-13', 1, 1, 'cancelled')"),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind) values ('2026-10-26', 1, 1, 'changed')"),
    ).rejects.toThrow(/check constraint/);
  });
});

describe("widget rozvrhu", () => {
  const HASH_A = "a".repeat(64);
  const HASH_P = "b".repeat(64);
  const call = async (hash: string) =>
    (await db.query<{ data: unknown }>("select public.widget_timetable($1, '2026-10-19', '2026-10-30') as data", [hash])).rows[0].data;

  it("student si může vytvořit jen vlastní klíč", async () => {
    await asUser(db, studentId);
    await db.query("insert into public.widget_tokens (token_hash) values ($1)", [HASH_A]);
    await expect(
      db.query("insert into public.widget_tokens (user_id, token_hash) values ($1, $2)", [editorId, "c".repeat(64)]),
    ).rejects.toThrow(/row-level security/);
    await asUser(db, editorId);
    expect(await count("select 1 from public.widget_tokens")).toBe(0);
  });

  it("platný klíč vydá rozvrh, neplatný ani anonymní čtení tabulky ne", async () => {
    await asAnon(db);
    const data = (await call(HASH_A)) as { slots: unknown[]; periods: unknown[]; settings: { cycle: string[] } };
    expect(data.slots.length).toBeGreaterThan(100);
    expect(data.settings.cycle).toEqual(["A", "E", "B", "F"]);
    expect(await call("f".repeat(64))).toBeNull();
    expect(await call("neplatny")).toBeNull();
    await expect(db.query("select * from public.widget_tokens")).rejects.toThrow(/permission denied/);
  });

  it("neschválený uživatel widget nepoužije", async () => {
    await asSuperuser(db);
    await db.query("insert into public.widget_tokens (user_id, token_hash) values ($1, $2)", [pendingId, HASH_P]);
    await asAnon(db);
    expect(await call(HASH_P)).toBeNull();
  });
});

describe("události a termíny v oznámeních", () => {
  it("událost a termín musí mít datum, běžné oznámení ne", async () => {
    await asUser(db, editorId);
    await db.query(
      "insert into public.announcements (title, kind, event_date, event_time, status) values ('Hospitace', 'event', '2026-11-27', '10:00', 'published')",
    );
    await db.query("insert into public.announcements (title, status) values ('Info', 'published')");
    await expect(
      db.query("insert into public.announcements (title, kind, status) values ('Bez data', 'deadline', 'published')"),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("insert into public.announcements (title, kind, event_date) values ('Špatný typ', 'party', '2026-11-27')"),
    ).rejects.toThrow(/check constraint/);
    await asUser(db, studentId);
    await expect(
      db.query("insert into public.announcements (title, kind, event_date) values ('Student', 'event', '2026-11-27')"),
    ).rejects.toThrow(/row-level security/);
    expect(await count("select 1 from public.announcements where kind = 'event' and status = 'published'")).toBeGreaterThanOrEqual(1);
  });
});

describe("push upozornění", () => {
  const sub = (n: number) => [`https://push.example.com/${n}`, "p".repeat(40), "a".repeat(16)];

  it("student přihlásí jen sám sebe a vidí jen své odběry", async () => {
    await asUser(db, studentId);
    await db.query("select public.push_subscribe($1, $2, $3, array['tests','assignments'], 'test')", sub(1));
    await expect(
      db.query("insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ($1, $2, $3, $4)", [editorId, ...sub(9)]),
    ).rejects.toThrow(/row-level security|permission denied/);
    expect(await count("select 1 from public.push_subscriptions")).toBe(1);
    await asUser(db, editorId);
    expect(await count("select 1 from public.push_subscriptions")).toBe(0);
  });

  it("příjemce vydá jen redaktorovi, podle druhu a skupiny", async () => {
    await asUser(db, studentId);
    await expect(db.query("select * from public.push_targets('tests')")).rejects.toThrow(/oprávnění/);
    await asUser(db, editorId);
    expect(await count("select * from public.push_targets('tests')")).toBe(1);
    expect(await count("select * from public.push_targets('timetable')")).toBe(0);
    // Student má skupinu S2 → test jen pro S1 mu nepřijde
    await asSuperuser(db);
    await db.query("update public.profiles set preferences = preferences || '{\"studyGroup\":\"S2\"}' where id = $1", [studentId]);
    await asUser(db, editorId);
    expect(await count("select * from public.push_targets('tests', 'S1')")).toBe(0);
    expect(await count("select * from public.push_targets('tests', 'S2')")).toBe(1);
    await db.query("select public.push_forget(array[$1])", [sub(1)[0]]);
    expect(await count("select * from public.push_targets('tests')")).toBe(0);
  });
});

describe("zápis z hodiny", () => {
  it("zapsat smí redaktor, student jen číst; prázdný zápis nejde", async () => {
    await asUser(db, editorId);
    await db.query("insert into public.lesson_notes (date, lesson_number, study_group, subject_code, content) values ('2026-11-23', 5, 'S2', 'HDW', 'Převody soustav, str. 12')");
    await expect(db.query("insert into public.lesson_notes (date, lesson_number, content) values ('2026-11-23', 6, '')")).rejects.toThrow(/check constraint/);
    await expect(db.query("insert into public.lesson_notes (date, lesson_number, content) values ('2026-11-22', 1, 'neděle')")).rejects.toThrow(/check constraint/);
    await asUser(db, studentId);
    expect(await count("select 1 from public.lesson_notes")).toBe(1);
    await expect(db.query("insert into public.lesson_notes (date, lesson_number, content) values ('2026-11-24', 1, 'x')")).rejects.toThrow(/row-level security/);
  });

  it("upozornění chodí i autorovi", async () => {
    await asUser(db, editorId);
    await db.query("select public.push_subscribe($1, $2, $3, array['tests'], 'editor')", ["https://push.example.com/editor", "p".repeat(40), "a".repeat(16)]);
    const res = await db.query<{ target_endpoint: string }>("select target_endpoint from public.push_targets('tests')");
    expect(res.rows.map((r) => r.target_endpoint)).toContain("https://push.example.com/editor");
  });
});

describe("hlasování a aktivita", () => {
  let pollId: string;
  let textPollId: string;

  it("anketu vytvoří redaktor, student hlasuje jen za sebe a podle pravidel", async () => {
    await asUser(db, editorId);
    pollId = (await db.query<{ id: string }>("insert into public.polls (question, kind, options, status) values ('Kam na výlet?', 'single', array['Praha','Brno','Ostrava'], 'published') returning id")).rows[0].id;
    textPollId = (await db.query<{ id: string }>("insert into public.polls (question, kind, status, anonymous) values ('Nápady?', 'text', 'published', true) returning id")).rows[0].id;
    await asUser(db, studentId);
    await expect(db.query("insert into public.polls (question, kind, options) values ('x', 'single', array['a','b'])")).rejects.toThrow(/row-level security/);
    // Výsledky před hlasováním student nevidí
    expect((await db.query<{ r: unknown }>("select public.poll_results($1) as r", [pollId])).rows[0].r).toBeNull();
    await expect(db.query("insert into public.poll_votes (poll_id, choices) values ($1, array[0,1]::smallint[])", [pollId])).rejects.toThrow(/jednu možnost/);
    await expect(db.query("insert into public.poll_votes (poll_id, choices) values ($1, array[7]::smallint[])", [pollId])).rejects.toThrow(/Neplatná/);
    await db.query("insert into public.poll_votes (poll_id, choices) values ($1, array[1]::smallint[])", [pollId]);
    await expect(db.query("insert into public.poll_votes (poll_id, user_id, choices) values ($1, $2, array[0]::smallint[])", [pollId, editorId])).rejects.toThrow(/row-level security/);
    const r = (await db.query<{ r: { voters: number; counts: number[] } }>("select public.poll_results($1) as r", [pollId])).rows[0].r;
    expect(r).toEqual({ voters: 1, counts: [0, 1, 0] });
    await db.query("insert into public.poll_votes (poll_id, answer) values ($1, '  Bowling  ')", [textPollId]);
    expect((await db.query<{ answer: string }>("select answer from public.poll_votes where poll_id = $1", [textPollId])).rows[0].answer).toBe("Bowling");
  });

  it("do uzavřené ankety hlasovat nejde", async () => {
    await asUser(db, editorId);
    await db.query("update public.polls set closes_at = now() - interval '1 minute' where id = $1", [pollId]);
    await asUser(db, studentId);
    await expect(db.query("update public.poll_votes set choices = array[0]::smallint[] where poll_id = $1", [pollId])).rejects.toThrow(/uzavřené/);
  });

  it("otevření materiálu se zapíše, přehled aktivity vidí jen redaktor", async () => {
    await asUser(db, studentId);
    const m = (await db.query<{ id: string }>("select id from public.materials where status = 'published' limit 1")).rows[0].id;
    await db.query("select public.record_material_view($1)", [m]);
    await db.query("select public.record_material_view($1)", [m]);
    expect((await db.query<{ views: number }>("select views from public.material_views where material_id = $1", [m])).rows[0].views).toBe(2);
    await expect(db.query("select public.activity_summary()")).rejects.toThrow(/oprávnění/);
    await asUser(db, editorId);
    const s = (await db.query<{ s: { people: number; materials: Record<string, number>; polls: Record<string, number> } }>("select public.activity_summary() as s")).rows[0].s;
    expect(s.materials[m]).toBe(1);
    expect(s.polls[pollId]).toBe(1);
    const people = await db.query<{ person: string; seen_at: string | null }>("select * from public.activity_people('material', $1)", [m]);
    expect(people.rows.find((p) => p.person === "Jana")?.seen_at).not.toBeNull();
    await expect(db.query("select * from public.activity_people('poll', $1)", [textPollId])).rejects.toThrow(/anonymní/);
  });
});

describe("kalendář přes soukromý odkaz", () => {
  const HASH_K = "d".repeat(64);
  const HASH_KP = "e".repeat(64);
  type Feed = { exams: { title: string; group: string | null }[]; assignments: { done: boolean }[] };
  const call = async (hash: string) =>
    (await db.query<{ data: Feed | null }>("select public.calendar_feed($1) as data", [hash])).rows[0].data;

  it("student si vytvoří jen vlastní odkaz, tabulka je soukromá", async () => {
    await asUser(db, studentId);
    await db.query("insert into public.calendar_tokens (token_hash) values ($1)", [HASH_K]);
    await expect(
      db.query("insert into public.calendar_tokens (user_id, token_hash) values ($1, $2)", [editorId, "9".repeat(64)]),
    ).rejects.toThrow(/row-level security/);
    await asAnon(db);
    await expect(db.query("select * from public.calendar_tokens")).rejects.toThrow(/permission denied/);
  });

  it("vydá jen zveřejněné testy a úkoly své skupiny, neplatný odkaz nic", async () => {
    await asSuperuser(db);
    await db.query("update public.profiles set preferences = coalesce(preferences, '{}'::jsonb) || '{\"studyGroup\":\"S2\"}' where id = $1", [studentId]);
    await asUser(db, editorId);
    for (const [title, group, status] of [
      ["Test pro S2", "S2", "published"],
      ["Test pro S1", "S1", "published"],
      ["Rozpracovaný test", null, "draft"],
    ] as const) {
      await db.query("insert into public.exams (subject_id, title, exam_date, study_group, status) values ($1, $2, current_date + 5, $3, $4)", [SUBJECT, title, group, status]);
    }
    await asAnon(db);
    const feed = (await call(HASH_K))!;
    const titles = feed.exams.map((e) => e.title);
    expect(titles).toContain("Test pro S2");
    expect(titles).not.toContain("Test pro S1");
    expect(titles).not.toContain("Rozpracovaný test");
    expect(await call("0".repeat(64))).toBeNull();
    expect(await call("neplatny")).toBeNull();
  });

  it("neschválený uživatel kalendář nedostane", async () => {
    await asSuperuser(db);
    await db.query("insert into public.calendar_tokens (user_id, token_hash) values ($1, $2)", [pendingId, HASH_KP]);
    await asAnon(db);
    expect(await call(HASH_KP)).toBeNull();
  });
});

describe("poznámkový blok", () => {
  let otherId: string;
  let privateId: string;
  let sharedId: string;

  it("poznámky jsou soukromé, sdílené vidí jen redaktor", async () => {
    otherId = await createUser(db, "spoluzak@test.cz", { invite_code: "DEMO-POZVANKA", display_name: "Petr" });
    await asUser(db, studentId);
    privateId = (await db.query<{ id: string }>("insert into public.notes (title, subject_id) values ('Moje tajná', $1) returning id", [SUBJECT])).rows[0].id;
    sharedId = (await db.query<{ id: string }>("insert into public.notes (title, shared) values ('Sdílená', true) returning id")).rows[0].id;
    expect((await db.query<{ shared_at: string | null }>("select shared_at from public.notes where id = $1", [sharedId])).rows[0].shared_at).not.toBeNull();

    // Spolužák nevidí nic a nemůže psát za jiného
    await asUser(db, otherId);
    expect(await count("select 1 from public.notes")).toBe(0);
    await expect(db.query("insert into public.notes (user_id, title) values ($1, 'cizí')", [studentId])).rejects.toThrow(/row-level security/);
    await db.query("update public.notes set title = 'hack' where id = $1", [sharedId]);

    // Redaktor vidí jen sdílenou, upravit ji nemůže
    await asUser(db, editorId);
    const seen = (await db.query<{ id: string }>("select id from public.notes")).rows.map((r) => r.id);
    expect(seen).toContain(sharedId);
    expect(seen).not.toContain(privateId);
    await db.query("update public.notes set title = 'přepsáno' where id = $1", [sharedId]);
    await asUser(db, studentId);
    expect((await db.query<{ title: string }>("select title from public.notes where id = $1", [sharedId])).rows[0].title).toBe("Sdílená");

    // Anonym ani tabulku nepřečte
    await asAnon(db);
    await expect(db.query("select * from public.notes")).rejects.toThrow(/permission denied/);
  });

  it("obrázky: jen do vlastní poznámky a složky, redaktor vidí jen u sdílené", async () => {
    await asUser(db, studentId);
    const path = (id: string) => `${studentId}/${id}.png`;
    await db.query(
      "insert into public.note_images (note_id, storage_path, file_name, mime_type, size_bytes) values ($1, $2, 'a.png', 'image/png', 10), ($3, $4, 'b.png', 'image/png', 10)",
      [privateId, path("11111111-1111-4111-8111-111111111111"), sharedId, path("22222222-2222-4222-8222-222222222222")],
    );
    await expect(
      db.query("insert into public.note_images (note_id, storage_path, file_name, mime_type, size_bytes) values ($1, $2, 'c.png', 'image/png', 10)", [
        privateId,
        `${otherId}/33333333-3333-4333-8333-333333333333.png`,
      ]),
    ).rejects.toThrow(/row-level security/);
    await asUser(db, otherId);
    await expect(
      db.query("insert into public.note_images (note_id, storage_path, file_name, mime_type, size_bytes) values ($1, $2, 'd.png', 'image/png', 10)", [
        sharedId,
        `${otherId}/44444444-4444-4444-8444-444444444444.png`,
      ]),
    ).rejects.toThrow(/row-level security/);
    await asUser(db, editorId);
    expect(await count("select 1 from public.note_images")).toBe(1);
    expect((await db.query<{ ok: boolean }>("select public.can_read_note_file($1) as ok", [path("22222222-2222-4222-8222-222222222222")])).rows[0].ok).toBe(true);
    expect((await db.query<{ ok: boolean }>("select public.can_read_note_file($1) as ok", [path("11111111-1111-4111-8111-111111111111")])).rows[0].ok).toBe(false);
  });
});

describe("Bakaláři", () => {
  it("stav synchronizace čte jen redakce, měnit ho smí jen server", async () => {
    const tryUpdate = async () => {
      try {
        return (await db.query("update public.bakalari_sync set ok = true")).affectedRows ?? 0;
      } catch {
        return 0;
      }
    };
    await asUser(db, studentId);
    expect(await count("select 1 from public.bakalari_sync")).toBe(0);
    expect(await tryUpdate()).toBe(0);
    await asUser(db, editorId);
    expect(await count("select 1 from public.bakalari_sync")).toBe(1);
    expect(await tryUpdate()).toBe(0);
    await asSuperuser(db);
    expect(await count("select 1 from public.bakalari_sync where ok is null")).toBe(1);
  });

  it("push upozornění smí odeslat servisní role, student ne", async () => {
    await asSuperuser(db);
    await db.exec("select set_config('request.jwt.claims', '{\"role\":\"service_role\"}', false); set role service_role;");
    expect(await count("select * from public.push_targets('tests')")).toBeGreaterThan(0);
    await db.exec("reset role; select set_config('request.jwt.claims', '', false);");
    await asUser(db, studentId);
    await expect(db.query("select * from public.push_targets('tests')")).rejects.toThrow(/oprávnění/);
  });

  it("záznamy rozvrhu mají zdroj, úkol z Bakalářů je jedinečný", async () => {
    await asUser(db, editorId);
    const ov = await db.query<{ source: string }>(
      "insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind) values ('2026-12-07', 1, 1, 'cancelled') returning source",
    );
    expect(ov.rows[0].source).toBe("manual");
    await expect(
      db.query("insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind, source) values ('2026-12-07', 1, 2, 'cancelled', 'jinde')"),
    ).rejects.toThrow(/check constraint/);
    await db.query(
      "insert into public.assignments (subject_id, title, due_date, bakalari_id) values ($1, 'A', '2027-01-10', 'BAK-1')",
      [SUBJECT],
    );
    await expect(
      db.query("insert into public.assignments (subject_id, title, due_date, bakalari_id) values ($1, 'B', '2027-01-10', 'BAK-1')", [SUBJECT]),
    ).rejects.toThrow(/duplicate key/);
  });

  it("ručně smazaný záznam z Bakalářů se zapamatuje, smazání synchronizací ne", async () => {
    await asSuperuser(db);
    await db.query(
      "insert into public.timetable_overrides (week_start, day_of_week, lesson_number, kind, source, study_group) values ('2026-12-14', 2, 3, 'cancelled', 'bakalari', 'S1'), ('2026-12-14', 2, 4, 'cancelled', 'bakalari', 'all')",
    );
    await db.query("insert into public.assignments (subject_id, title, due_date, bakalari_id) values ($1, 'C', '2027-01-11', 'BAK-2')", [SUBJECT]);
    // Synchronizace (bez přihlášeného uživatele) maže bez zapamatování
    await db.query("delete from public.timetable_overrides where week_start = '2026-12-14' and lesson_number = 4");
    expect(await count("select 1 from public.bakalari_ignored")).toBe(0);

    await asUser(db, editorId);
    await db.query("delete from public.timetable_overrides where week_start = '2026-12-14' and lesson_number = 3");
    await db.query("delete from public.assignments where bakalari_id = 'BAK-2'");
    await db.query("delete from public.timetable_overrides where week_start = '2026-12-07' and lesson_number = 1");
    const res = await db.query<{ kind: string; key: string }>("select kind, key from public.bakalari_ignored order by kind");
    expect(res.rows).toEqual([
      { kind: "assignment", key: "BAK-2" },
      { kind: "override", key: "2026-12-14|2|3|S1" },
    ]);
    await asUser(db, studentId);
    expect(await count("select 1 from public.bakalari_ignored")).toBe(0);
  });
});

describe("zpětná vazba", () => {
  it("student pošle zprávu za sebe, odesílatele doplní databáze", async () => {
    await asUser(db, studentId);
    await db.query("insert into public.feedback (kind, message, user_id, author_name) values ('bug', 'Nejde rozvrh', $1, 'Podvrh')", [adminId]);
    // Student zprávy nevidí (ani svoje)
    expect(await count("select 1 from public.feedback")).toBe(0);
    await asUser(db, adminId);
    const rows = await db.query<{ user_id: string; author_name: string; author_email: string; author_role: string }>(
      "select user_id, author_name, author_email, author_role from public.feedback",
    );
    expect(rows.rows).toEqual([{ user_id: studentId, author_name: "Jana N.", author_email: "student@test.cz", author_role: "student" }]);
  });

  it("editor zprávy nevidí, neschválený ani nepřihlášený nic nepošle", async () => {
    await asUser(db, editorId);
    expect(await count("select 1 from public.feedback")).toBe(0);
    await asUser(db, pendingId);
    await expect(db.query("insert into public.feedback (message) values ('Ahoj ahoj')")).rejects.toThrow();
    await asAnon(db);
    await expect(db.query("insert into public.feedback (message) values ('Ahoj ahoj')")).rejects.toThrow();
  });

  it("jen admin označí zprávu jako vyřízenou a smaže ji", async () => {
    await asUser(db, editorId);
    await db.query("update public.feedback set resolved = true");
    await db.query("delete from public.feedback");
    await asUser(db, adminId);
    expect(await count("select 1 from public.feedback where not resolved")).toBe(1);
    await db.query("update public.feedback set resolved = true");
    expect(await count("select 1 from public.feedback where resolved")).toBe(1);
    await db.query("delete from public.feedback");
    expect(await count("select 1 from public.feedback")).toBe(0);
  });
});

describe("podporovatelé", () => {
  it("jen admin zapisuje a vidí příspěvky; korunku (datum) doplní databáze", async () => {
    await asUser(db, studentId);
    await expect(db.query("insert into public.donations (user_id, amount) values ($1, 100)", [studentId])).rejects.toThrow();
    await expect(db.query("update public.profiles set supporter_since = '2026-01-01' where id = $1", [studentId])).rejects.toThrow();

    await asUser(db, adminId);
    await db.query("insert into public.donations (user_id, amount, donated_on) values ($1, 100, '2026-12-01'), ($1, 50, '2026-11-15')", [studentId]);
    await asUser(db, editorId);
    expect(await count("select 1 from public.donations")).toBe(0);
    const seen = await db.query<{ supporter_since: string }>("select supporter_since::text from public.profiles where id = $1", [studentId]);
    expect(seen.rows[0].supporter_since).toBe("2026-11-15");

    await asUser(db, adminId);
    await db.query("delete from public.donations where user_id = $1", [studentId]);
    const after = await db.query<{ supporter_since: string | null }>("select supporter_since from public.profiles where id = $1", [studentId]);
    expect(after.rows[0].supporter_since).toBeNull();
  });
});

describe("známky", () => {
  it("známky vidí jen jejich majitel – ani admin ne; zapisuje jen server", async () => {
    await asSuperuser(db);
    await db.query("insert into public.bakalari_links (user_id, token_enc) values ($1, 'v1:x')", [studentId]);
    await db.query("insert into public.grade_subjects (user_id, subject_id, name) values ($1, 'M', 'Matematika')", [studentId]);
    await db.query("insert into public.grades (user_id, id, subject_id, mark_text) values ($1, 'g1', 'M', '1')", [studentId]);

    await asUser(db, studentId);
    expect(await count("select 1 from public.grades")).toBe(1);
    expect(await count("select 1 from public.grade_subjects")).toBe(1);
    await db.query("update public.grades set seen = true where id = 'g1'");
    await db.query("update public.grades set mark_text = '5', subject_id = 'X' where id = 'g1'");
    const g = await db.query<{ mark_text: string; seen: boolean }>("select mark_text, seen from public.grades where id = 'g1'");
    expect(g.rows[0]).toEqual({ mark_text: "1", seen: true });
    await expect(db.query("insert into public.grades (user_id, id, subject_id, mark_text) values ($1, 'g2', 'M', '1')", [studentId])).rejects.toThrow();
    expect(await count("select 1 from public.bakalari_links")).toBe(0);

    for (const other of [adminId, editorId]) {
      await asUser(db, other);
      expect(await count("select 1 from public.grades")).toBe(0);
      expect(await count("select 1 from public.grade_subjects")).toBe(0);
      expect(await count("select 1 from public.bakalari_links")).toBe(0);
    }
    await asAnon(db);
    await expect(db.query("select * from public.grades")).rejects.toThrow();
  });

  it("absenci vidí jen její majitel – ani admin ne", async () => {
    await asSuperuser(db);
    await db.query("insert into public.absence_snapshots (user_id, data) values ($1, '{\"days\":[]}')", [studentId]);
    await asUser(db, studentId);
    expect(await count("select 1 from public.absence_snapshots")).toBe(1);
    await db.query("update public.absence_snapshots set data = '{}'");
    for (const other of [adminId, editorId]) {
      await asUser(db, other);
      expect(await count("select 1 from public.absence_snapshots")).toBe(0);
      await db.query("delete from public.absence_snapshots");
    }
    await asSuperuser(db);
    const r = await db.query<{ data: object }>("select data from public.absence_snapshots");
    expect(r.rows).toEqual([{ data: { days: [] } }]);
    await asAnon(db);
    await expect(db.query("select * from public.absence_snapshots")).rejects.toThrow();
  });

  it("čas učení: jen vlastní, časy určuje databáze, nenavazující záznam se neprodlouží", async () => {
    await asUser(db, studentId);
    const ins = await db.query<{ id: string }>(
      "insert into public.study_sessions (user_id, started_at, last_seen_at) values ($1, now() - interval '5 hours', now() + interval '5 hours') returning id",
      [studentId],
    );
    const id = ins.rows[0].id;
    const fresh = await db.query<{ ms: number }>("select extract(epoch from last_seen_at - started_at) as ms from public.study_sessions where id = $1", [id]);
    expect(Number(fresh.rows[0].ms)).toBe(0);
    await expect(db.query("insert into public.study_sessions (user_id) values ($1)", [adminId])).rejects.toThrow();
    await db.query("update public.study_sessions set user_id = $1 where id = $2", [adminId, id]);
    expect(await count("select 1 from public.study_sessions")).toBe(1);

    // Starý záznam (poslední „jsem tu“ před hodinou) už prodloužit nejde
    await asSuperuser(db);
    await db.query("alter table public.study_sessions disable trigger study_sessions_times");
    await db.query("update public.study_sessions set started_at = now() - interval '2 hours', last_seen_at = now() - interval '1 hour' where id = $1", [id]);
    await db.query("alter table public.study_sessions enable trigger study_sessions_times");
    await asUser(db, studentId);
    await db.query("update public.study_sessions set last_seen_at = now() where id = $1", [id]);
    const stale = await db.query<{ ok: boolean }>("select last_seen_at < now() - interval '50 minutes' as ok from public.study_sessions where id = $1", [id]);
    expect(stale.rows[0].ok).toBe(true);

    for (const other of [adminId, editorId]) {
      await asUser(db, other);
      expect(await count("select 1 from public.study_sessions")).toBe(0);
    }
    await asAnon(db);
    await expect(db.query("select * from public.study_sessions")).rejects.toThrow();
  });

  it("žebříček: všichni s časem, odznak za uplynulý týden udělí databáze", async () => {
    await asSuperuser(db);
    await db.query("delete from public.study_sessions");
    await db.query("alter table public.study_sessions disable trigger study_sessions_times");
    const week = "date_trunc('week', now() at time zone 'Europe/Prague')::date";
    // Tento týden 40 min, minulý týden 1 h
    await db.query(
      `insert into public.study_sessions (user_id, started_at, last_seen_at) values
        ($1, (${week} + 1)::timestamp at time zone 'Europe/Prague', (${week} + 1)::timestamp at time zone 'Europe/Prague' + interval '40 minutes'),
        ($1, (${week} - 5)::timestamp at time zone 'Europe/Prague', (${week} - 5)::timestamp at time zone 'Europe/Prague' + interval '1 hour')`,
      [studentId],
    );
    await db.query("alter table public.study_sessions enable trigger study_sessions_times");
    const board = () =>
      db
        .query<{ user_id: string; rank: number; ms: string | null }>(`select user_id, rank, ms from public.study_leaderboard(${week})`)
        .then((r) => r.rows.map((x) => ({ ...x, ms: x.ms === null ? null : Number(x.ms) })));

    // Ostatní vidí pořadí i čas
    await asUser(db, editorId);
    expect(await board()).toEqual([{ user_id: studentId, rank: 1, ms: 40 * 60_000 }]);
    await asUser(db, studentId);
    expect(await board()).toEqual([{ user_id: studentId, rank: 1, ms: 40 * 60_000 }]);
    await expect(db.query("insert into public.study_awards (week_start, user_id) values (current_date, $1)", [studentId])).rejects.toThrow();

    await asUser(db, editorId);
    await db.query("select public.study_finalize_awards()");
    const awards = await db.query<{ user_id: string }>("select user_id from public.study_awards");
    expect(awards.rows).toEqual([{ user_id: studentId }]);

    await asAnon(db);
    await expect(db.query(`select * from public.study_leaderboard(${week})`)).rejects.toThrow();
  });

  it("varianty hodin ČJ-L / ČJ-M: čtou schválení, mění jen redaktoři", async () => {
    await asUser(db, editorId);
    await db.query(
      "insert into public.timetable_variants (cycle_week, day_of_week, lesson_number, subject_code, variant) values ('A', 2, 3, 'CJL', 'ČJ-L')",
    );
    // Výjimka na jeden den smí být bez varianty (ten den nerozlišovat), stálá ne
    await db.query("insert into public.timetable_variants (date, lesson_number, subject_code, variant) values ('2027-01-05', 3, 'CJL', null)");
    await expect(
      db.query("insert into public.timetable_variants (cycle_week, day_of_week, lesson_number, subject_code, variant) values ('B', 2, 3, 'CJL', null)"),
    ).rejects.toThrow();
    await expect(
      db.query("insert into public.timetable_variants (cycle_week, day_of_week, lesson_number, subject_code, variant) values ('A', 2, 3, 'CJL', 'ČJ-M')"),
    ).rejects.toThrow();
    await expect(
      db.query("insert into public.timetable_variants (date, lesson_number, subject_code, variant) values ('2027-01-06', 3, 'CJL', 'XYZ')"),
    ).rejects.toThrow();

    await asUser(db, studentId);
    expect(await count("select 1 from public.timetable_variants")).toBe(2);
    await expect(
      db.query("insert into public.timetable_variants (date, lesson_number, subject_code, variant) values ('2027-01-07', 1, 'CJL', 'ČJ-M')"),
    ).rejects.toThrow();
    await db.query("delete from public.timetable_variants");
    await db.query("update public.timetable_variants set variant = 'ČJ-M'");
    await asSuperuser(db);
    const rows = await db.query<{ variant: string | null }>("select variant from public.timetable_variants order by variant nulls last");
    expect(rows.rows.map((r) => r.variant)).toEqual(["ČJ-L", null]);
    await asAnon(db);
    await expect(db.query("select * from public.timetable_variants")).rejects.toThrow();
  });

  it("dopisování testu: rozhodnutí vidí a mění jen jeho majitel", async () => {
    await asSuperuser(db);
    const exam = await db.query<{ id: string }>(
      "insert into public.exams (subject_id, title, exam_date, status) values ($1, 'Diktát', current_date - 2, 'published') returning id",
      [SUBJECT],
    );
    const examId = exam.rows[0].id;
    await asUser(db, studentId);
    await db.query("insert into public.exam_makeups (exam_id, missed) values ($1, true)", [examId]);
    await expect(db.query("insert into public.exam_makeups (user_id, exam_id, missed) values ($1, $2, true)", [editorId, examId])).rejects.toThrow();
    expect(await count("select 1 from public.exam_makeups")).toBe(1);
    for (const other of [adminId, editorId]) {
      await asUser(db, other);
      expect(await count("select 1 from public.exam_makeups")).toBe(0);
      await db.query("update public.exam_makeups set missed = false");
      await db.query("delete from public.exam_makeups");
    }
    await asSuperuser(db);
    const r = await db.query<{ user_id: string; missed: boolean }>("select user_id, missed from public.exam_makeups");
    expect(r.rows).toEqual([{ user_id: studentId, missed: true }]);
    await asUser(db, studentId);
    await db.query("update public.exam_makeups set missed = false");
    await db.query("delete from public.exam_makeups");
    expect(await count("select 1 from public.exam_makeups")).toBe(0);
    await asAnon(db);
    await expect(db.query("select * from public.exam_makeups")).rejects.toThrow();
  });

});

describe("testeři nové verze", () => {
  it("příznak testera smí nastavit jen admin, student si ho nedá sám", async () => {
    await asUser(db, studentId);
    await expect(db.query("update public.profiles set beta_tester = true where id = $1", [studentId])).rejects.toThrow();
    await asUser(db, editorId);
    await expect(db.query("update public.profiles set beta_tester = true where id = $1", [editorId])).rejects.toThrow();
    await asUser(db, adminId);
    await db.query("update public.profiles set beta_tester = true where id = $1", [studentId]);
    await asSuperuser(db);
    const r = await db.query<{ beta_tester: boolean }>("select beta_tester from public.profiles where id = $1", [studentId]);
    expect(r.rows[0].beta_tester).toBe(true);
  });
});
