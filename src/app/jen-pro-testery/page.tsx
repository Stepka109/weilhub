import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { connection } from "next/server";
import { ArrowRight, FlaskConical, LogOut } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { signOut } from "@/lib/actions/auth";
import { betaGateOn, canUseBeta } from "@/lib/beta";
import { BETA_HOP_HEADER } from "@/lib/beta-route";

export const metadata = { title: "Jen pro testery" };

/** Testovací verze: přihlášený uživatel, který není tester. */
export default async function BetaOnlyPage() {
  await connection();
  const user = await getSessionUser();
  if (!user) redirect("/prihlaseni");
  if (!betaGateOn() || canUseBeta(user.profile)) redirect("/");
  // Přišel přes weilhub.cz → vrátit na běžnou verzi tam, jinak odkaz na weilhub.cz
  const viaMain = (await headers()).has(BETA_HOP_HEADER);

  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-md rounded-card border border-line bg-card p-8 text-center shadow-card">
        <Logo className="justify-center" />
        <div className="mx-auto mt-8 grid size-16 place-items-center rounded-full bg-accent/30 text-ink">
          <FlaskConical className="size-7" aria-hidden />
        </div>
        <h1 className="mt-5 text-2xl font-bold text-ink">Tohle je testovací verze</h1>
        <p className="mt-2 text-muted">
          Nová verze WeilHubu je zatím jen pro vybrané testery. Brzy ji dostanou všichni – do té doby používej
          běžný WeilHub.
        </p>
        <div className="mt-8 flex flex-col items-center gap-3">
          <Button asChild>
            <a href={viaMain ? "/beta-vypnout" : "https://weilhub.cz"}>
              Přejít na WeilHub <ArrowRight aria-hidden />
            </a>
          </Button>
          <form action={signOut}>
            <Button type="submit" variant="ghost">
              <LogOut aria-hidden /> Odhlásit se
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
