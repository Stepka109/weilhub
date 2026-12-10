"use client";

import * as React from "react";
import { useTransition } from "react";
import { Lock, RefreshCw, Unlink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  linkBakalari,
  markGradesSeen,
  refreshGrades,
  unlinkBakalari,
} from "@/lib/actions/grades";

export function LinkForm({ relink }: { relink?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = React.useState<string | null>(null);
  return (
    <form
      className="mx-auto w-full max-w-sm space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setError(null);
        start(async () => {
          const res = await linkBakalari({
            username: String(f.get("username") ?? ""),
            password: String(f.get("password") ?? ""),
          });
          if (!res.ok) setError(res.error);
          else toast.success(res.message ?? "Propojeno.");
        });
      }}
    >
      <div>
        <Label htmlFor="bak-user">Uživatelské jméno do Bakalářů</Label>
        <Input
          id="bak-user"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
      </div>
      <div>
        <Label htmlFor="bak-pass">Heslo</Label>
        <Input
          id="bak-pass"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      {error && (
        <p
          className="rounded-xl bg-rose px-3 py-2 text-sm text-rose-ink"
          role="alert"
        >
          {error}
        </p>
      )}
      <Button type="submit" className="w-full" loading={pending}>
        {relink ? "Propojit znovu" : "Propojit"}
      </Button>
      <p className="flex gap-2 text-xs leading-relaxed text-muted">
        <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        Heslo neukládáme. Uloží se jen zašifrovaný přístup, který kdykoli
        zrušíš. Známky vidíš jen ty.
      </p>
    </form>
  );
}

export function RefreshButton() {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      loading={pending}
      onClick={() =>
        start(async () => {
          const res = await refreshGrades();
          if (!res.ok) toast.error(res.error);
          else toast.success(res.message ?? "Hotovo.");
        })
      }
    >
      {!pending && <RefreshCw aria-hidden />}
      Obnovit
    </Button>
  );
}

export function UnlinkButton() {
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" size="sm">
          <Unlink aria-hidden /> Odpojit
        </Button>
      }
      title="Odpojit Bakaláře?"
      description="Smaže se uložený přístup i načtené známky. Propojit můžeš kdykoli znovu."
      confirmLabel="Odpojit"
      onConfirm={async () => {
        const res = await unlinkBakalari();
        if (!res.ok) toast.error(res.error);
        else toast.success(res.message ?? "Odpojeno.");
      }}
    />
  );
}

/** Po zobrazení označí nové známky jako viděné (tečka „nová“ zůstane do další návštěvy). */
export function MarkGradesSeen({ count }: { count: number }) {
  React.useEffect(() => {
    if (count > 0) void markGradesSeen();
  }, [count]);
  return null;
}
