"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import {
  setBakalariAutopublish,
  syncBakalariNow,
} from "@/lib/actions/admin/bakalari";
import { useAction } from "@/lib/use-action";

export interface BakalariStatus {
  /** Skupiny s přihlašovacími údaji v prostředí */
  accounts: string[];
  hasSecretKey: boolean;
  autopublish: boolean;
  finishedAt: string | null;
  finishedLabel: string | null;
  ok: boolean | null;
  message: string | null;
}

export function BakalariCard({ status }: { status: BakalariStatus }) {
  const sync = useAction();
  const toggle = useAction();
  const [autopublish, setAutopublish] = useState(status.autopublish);
  const ready = status.accounts.length > 0 && status.hasSecretKey;

  return (
    <Card>
      <CardHeader
        title="Bakaláři"
        description="Stálý rozvrh obou skupin, aktuální rozvrh (tento a další tři týdny) a domácí úkoly se přebírají z Bakalářů. Školní server odmítá dotazy z Vercelu, proto jdou přes prostředníka na českém hostingu (bakalari.weilhub.cz). Ruční změny ve WeilHubu mají přednost; výchozí rozvrh se ale přepisuje podle Bakalářů."
      />
      <CardBody className="space-y-4">
        {ready && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {(["S1", "S2"] as const).map((g) => (
              <Badge
                key={g}
                tone={status.accounts.includes(g) ? "mint" : "slate"}
              >
                Účet {g}: {status.accounts.includes(g) ? "nastaven" : "chybí"}
              </Badge>
            ))}
          </div>
        )}

        <div className="rounded-2xl bg-bg px-4 py-3 text-sm">
          {status.finishedAt ? (
            <>
              <p className="font-medium text-ink">
                Poslední synchronizace: {status.finishedLabel}{" "}
                <Badge tone={status.ok ? "mint" : "red"}>
                  {status.ok ? "v pořádku" : "chyba"}
                </Badge>
              </p>
              {status.message && (
                <p className="mt-1 text-muted">{status.message}</p>
              )}
            </>
          ) : (
            <p className="text-muted">Synchronizace ještě neproběhla.</p>
          )}
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-bg px-4 py-3">
          <span>
            <span className="block font-medium text-ink">
              Úkoly z Bakalářů zveřejňovat hned
            </span>
            <span className="block text-sm text-muted">
              Vypnuto = nový úkol se uloží jako koncept a zveřejníš ho v sekci
              Úkoly.
            </span>
          </span>
          <Switch
            checked={autopublish}
            disabled={toggle.pending}
            onCheckedChange={(v) => {
              setAutopublish(v);
              void toggle
                .run(() => setBakalariAutopublish(v))
                .then((r) => !r.ok && setAutopublish(!v));
            }}
          />
        </label>

        {ready && (
          <Button
            variant="secondary"
            size="sm"
            disabled={sync.pending}
            onClick={() => void sync.run(() => syncBakalariNow())}
          >
            <RefreshCw className={sync.pending ? "animate-spin" : undefined} />
            {sync.pending ? "Načítám z Bakalářů…" : "Synchronizovat teď"}
          </Button>
        )}
      </CardBody>
    </Card>
  );
}
