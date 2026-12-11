import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { supabasePublicKey, supabaseUrl } from "@/lib/supabase/config";
import { SHARE_COOKIE, shareConfig, shareTokenValid } from "@/lib/share-cookie";

export const SHARE_READONLY = "Tohle je jen ukázka – nic se tu nedá měnit.";

/** Jen čtecí funkce databáze. */
const READ_RPCS = new Set(["poll_results", "search_content", "study_leaderboard"]);
const ERR = { message: SHARE_READONLY, code: "share_readonly" };

/** Platí sdílený odkaz pro tento požadavek? */
export const shareActive = cache(async (): Promise<{ userId: string; until: number } | null> => {
  const cfg = shareConfig();
  if (!cfg) return null;
  const store = await cookies();
  return shareTokenValid(store.get(SHARE_COOKIE)?.value) ? { userId: cfg.userId, until: cfg.until } : null;
});

/* Relace sdíleného uživatele (v paměti serveru, obnovuje se přes refresh token). */
let session: { userId: string; access: string; refresh: string; expiresAt: number } | null = null;
let pending: Promise<string | null> | null = null;

async function accessToken(userId: string): Promise<string | null> {
  if (session && session.userId === userId && session.expiresAt - Date.now() > 120_000) return session.access;
  pending ??= mint(userId).finally(() => (pending = null));
  return pending;
}

async function mint(userId: string): Promise<string | null> {
  const anon = createSupabaseClient(supabaseUrl, supabasePublicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  if (session?.userId === userId) {
    const { data } = await anon.auth.refreshSession({ refresh_token: session.refresh });
    if (data.session) return store(userId, data.session);
  }
  const admin = createAdminClient();
  if (!admin) return null;
  const { data: u } = await admin.auth.admin.getUserById(userId);
  if (!u.user?.email) return null;
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
  if (error || !link.properties?.hashed_token) return null;
  const { data } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  return data.session ? store(userId, data.session) : null;
}

function store(userId: string, s: { access_token: string; refresh_token: string; expires_at?: number }) {
  session = { userId, access: s.access_token, refresh: s.refresh_token, expiresAt: (s.expires_at ?? 0) * 1000 };
  return s.access_token;
}

/** Objekt, který na cokoli vrátí sám sebe a jako promise skončí chybou „jen pro čtení“. */
function refused(): unknown {
  const target = () => undefined;
  const p: unknown = new Proxy(target, {
    get: (_t, key) =>
      key === "then"
        ? (ok?: (v: unknown) => unknown) => Promise.resolve({ data: null, error: ERR, count: null }).then(ok)
        : () => p,
    apply: () => p,
  });
  return p;
}

const WRITES = new Set(["insert", "upsert", "update", "delete"]);
const STORAGE_WRITES = new Set(["upload", "update", "remove", "move", "copy", "uploadToSignedUrl", "createSignedUploadUrl"]);

/** Supabase klient sdíleného uživatele: jeho práva (RLS), ale nic nezapíše. */
export async function shareClient(userId: string): Promise<SupabaseClient | null> {
  const access = await accessToken(userId);
  if (!access) return null;
  const client = createSupabaseClient(supabaseUrl, supabasePublicKey, {
    global: { headers: { Authorization: `Bearer ${access}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const guard = <T extends object>(obj: T, blocked: Set<string>): T =>
    new Proxy(obj, {
      get(t, key, recv) {
        if (typeof key === "string" && blocked.has(key)) return () => refused();
        const v = Reflect.get(t, key, recv);
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
  const auth = {
    getUser: () => client.auth.getUser(access),
    getClaims: () => client.auth.getClaims(access),
    signOut: async () => ({ error: null }),
  };
  return new Proxy(client, {
    get(t, key, recv) {
      if (key === "from") return (table: string) => guard(t.from(table), WRITES);
      if (key === "rpc")
        return (fn: string, args?: object, opts?: object) =>
          READ_RPCS.has(fn) ? t.rpc(fn, args, opts as never) : refused();
      if (key === "auth") return new Proxy(auth, { get: (a, k) => (k in a ? a[k as keyof typeof a] : () => refused()) });
      if (key === "storage")
        return { from: (bucket: string) => guard(t.storage.from(bucket), STORAGE_WRITES) };
      return Reflect.get(t, key, recv);
    },
  });
}
