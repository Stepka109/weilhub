import { Crown, HeartHandshake } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { supportInfo } from "@/lib/support";
import { CopyValue } from "./copy-value";

export const metadata = { title: "Podpořit projekt" };

export default async function SupportPage() {
  const user = await requireUser();
  const info = supportInfo();
  if (!info) {
    return (
      <>
        <PageHeader title="Podpořit projekt" />
        <Card>
          <EmptyState icon={HeartHandshake} title="Údaje pro podporu zatím nejsou nastavené" description="Brzy tu najdeš číslo účtu." />
        </Card>
      </>
    );
  }
  const rows: { label: string; value: string; copy?: string }[] = [
    { label: "Číslo účtu", value: info.account, copy: info.account.replace(/\s+/g, "") },
    ...(info.recipient ? [{ label: "Příjemce", value: info.recipient }] : []),
    ...(info.message ? [{ label: "Zpráva pro příjemce", value: info.message, copy: info.message }] : []),
  ];

  return (
    <>
      <PageHeader
        title="Podpořit projekt"
        description={info.text || "WeilHub děláme ve volném čase a doménu i hosting platíme z vlastních peněz. Pomůže každý příspěvek, i malý. Díky!"}
      />
      {user.profile.supporter_since ? (
        <p className="mb-4 flex max-w-xl items-start gap-3 rounded-2xl bg-yellow px-4 py-3 text-sm text-yellow-ink">
          <Crown className="mt-0.5 size-5 shrink-0" fill="currentColor" aria-hidden />
          <span>
            <strong>Děkujeme, že WeilHub podporuješ!</strong> Jako poděkování máš u svého avataru korunku.
          </span>
        </p>
      ) : (
        <p className="mb-4 max-w-xl text-sm text-muted">
          Kdo přispěje, dostane jako poděkování korunku u avataru. Je to jen ozdoba, všechno ostatní na WeilHubu je pro všechny stejné.
        </p>
      )}
      <Card className="max-w-xl p-5 sm:p-6">
        <dl className="divide-y divide-line">
          {rows.map((r) => (
            <div key={r.label} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <dt className="text-xs text-muted">{r.label}</dt>
                <dd className={r.label === "Číslo účtu" ? "mt-0.5 font-display text-2xl font-semibold text-ink tabular-nums" : "mt-0.5 font-medium break-all text-ink"}>
                  {r.value}
                </dd>
              </div>
              {r.copy && <CopyValue value={r.copy} label={r.label} />}
            </div>
          ))}
        </dl>
        <p className="mt-5 text-sm text-muted">Částku zvol podle sebe.</p>
      </Card>
    </>
  );
}
