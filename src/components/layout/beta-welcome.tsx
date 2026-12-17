"use client";

import * as React from "react";
import { ArrowLeftRight, MessageSquareText, Sparkles } from "lucide-react";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { updatePreferences } from "@/lib/actions/student";

/**
 * Uvítání testera při prvním otevření nového vzhledu přes weilhub.cz.
 * Ukáže se jen jednou – po zavření se to uloží k účtu (betaWelcomeSeen).
 */
export function BetaWelcome({ seen }: { seen?: boolean }) {
  const [open, setOpen] = React.useState(!seen);
  if (seen) return null;

  function close(o: boolean) {
    setOpen(o);
    // Při chybě se okno po obnovení stránky jen ukáže znovu
    if (!o) void updatePreferences({ betaWelcomeSeen: true }).catch(() => undefined);
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      {open && (
        <DialogContent title="Vítej v novém WeilHubu!">
          <p className="text-sm text-slate-ink">
            Patříš mezi testery, kteří jako první zkouší nový vzhled a nové funkce. Ostatní je dostanou až v lednu.
          </p>
          <ul className="mt-4 space-y-2.5">
            <li className="flex gap-3 rounded-2xl bg-bg p-3 text-sm text-slate-ink">
              <Sparkles className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden />
              <span>Všechno funguje jako dřív, jen v novém kabátě a s pár novinkami.</span>
            </li>
            <li className="flex gap-3 rounded-2xl bg-bg p-3 text-sm text-slate-ink">
              <ArrowLeftRight className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden />
              <span>
                Ke starému vzhledu se můžeš kdykoli vrátit v menu účtu (vpravo nahoře) nebo v Nastavení – a zase zpět.
              </span>
            </li>
            <li className="flex gap-3 rounded-2xl bg-bg p-3 text-sm text-slate-ink">
              <MessageSquareText className="mt-0.5 size-[18px] shrink-0 text-primary" aria-hidden />
              <span>Když narazíš na chybu nebo tě něco napadne, napiš nám přes „Problém / nápad“.</span>
            </li>
          </ul>
          <DialogClose className="mt-5 h-10 w-full rounded-full bg-primary text-sm font-semibold text-on-primary transition-colors hover:bg-primary-hover">
            Jdu to vyzkoušet
          </DialogClose>
        </DialogContent>
      )}
    </Dialog>
  );
}
