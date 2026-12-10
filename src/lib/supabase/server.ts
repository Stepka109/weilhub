import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabasePublicKey, supabaseUrl } from "./config";
import { shareActive, shareClient } from "@/lib/share";

/**
 * Supabase klient pro Server Components, Server Actions a Route Handlery.
 * Pracuje s relací přihlášeného uživatele → všechny dotazy podléhají RLS.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const real = sessionClient(cookieStore);
  // Sdílený odkaz pro ukázku (jen náhled): práva sdíleného uživatele, jen čtení
  const share = await shareActive();
  if (share) {
    const client = await shareClient(share.userId);
    if (client) return client as unknown as typeof real;
  }
  return real;
}

function sessionClient(cookieStore: Awaited<ReturnType<typeof cookies>>) {

  return createServerClient(supabaseUrl, supabasePublicKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Volání ze Server Component – relaci obnovuje proxy.ts
        }
      },
    },
  });
}
