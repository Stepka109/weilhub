import Link from "next/link";
import { connection } from "next/server";
import { Snowflake } from "lucide-react";
import { Wordmark } from "@/components/brand/logo";
import { getSessionUser } from "@/lib/auth";

export const metadata = { title: "Veselé Vánoce", robots: { index: false } };

/** Vánoční „zavření“ (viz lib/closure): přání a odkaz pro správce. */
export default async function ClosedPage() {
  await connection();
  const user = await getSessionUser().catch(() => null);
  const isAdmin = user?.profile?.role === "admin";

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-bg px-6 py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 text-accent/25">
        <Snowflake className="absolute top-[12%] left-[10%] size-10" />
        <Snowflake className="absolute top-[22%] right-[14%] size-6" />
        <Snowflake className="absolute bottom-[18%] left-[18%] size-7" />
        <Snowflake className="absolute right-[10%] bottom-[12%] size-12" />
      </div>
      <div className="relative flex max-w-xl flex-col items-center text-center">
        <Wordmark className="h-10 text-ink sm:h-12" />
        <h1 className="mt-10 font-display text-2xl leading-snug font-bold text-balance text-ink sm:text-3xl">
          Užijte si vánoční prázdniny a&nbsp;šťastný nový rok 2027!
        </h1>
        <p className="mt-4 text-base leading-relaxed text-slate-ink sm:text-lg">
          WeilHub je dočasně nedostupný. Pracujeme na jeho přepracování a&nbsp;modernizaci – nová verze bude
          k&nbsp;dispozici od 1.&nbsp;ledna 2027.
        </p>
        {isAdmin ? (
          <a
            href="/zavreno/pokracovat"
            className="mt-8 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover"
          >
            Pokračovat do aplikace
          </a>
        ) : (
          !user && (
            <Link href="/prihlaseni" className="mt-10 text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
              Přihlášení pro správce
            </Link>
          )
        )}
      </div>
    </main>
  );
}
