"use client";

import * as React from "react";
import { Crown, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/form-controls";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/misc";
import { AdminTable, Td, Tr } from "@/components/admin/common";
import { UserAvatar } from "@/components/layout/user-avatar";
import { addDonation, deleteDonation } from "@/lib/actions/admin/donations";
import { formatDate } from "@/lib/dates";
import type { Donation } from "@/lib/data/admin";

const czk = (n: number) =>
  new Intl.NumberFormat("cs-CZ", {
    style: "currency",
    currency: "CZK",
    maximumFractionDigits: 2,
  }).format(n);

export function DonationsManager({
  donations,
  users,
  today,
}: {
  donations: Donation[];
  users: { id: string; display_name: string }[];
  today: string;
}) {
  const [form, setForm] = React.useState({
    user_id: "",
    amount: "",
    donated_on: today,
    note: "",
  });
  const [pending, startTransition] = React.useTransition();

  const total = donations.reduce((s, d) => s + d.amount, 0);
  const byUser = new Map<
    string,
    { name: string; avatar: string | null; total: number; count: number }
  >();
  for (const d of donations) {
    const prev = byUser.get(d.user_id) ?? {
      name: d.user?.display_name ?? "Smazaný uživatel",
      avatar: d.user?.avatar_path ?? null,
      total: 0,
      count: 0,
    };
    byUser.set(d.user_id, {
      ...prev,
      total: prev.total + d.amount,
      count: prev.count + 1,
    });
  }
  const supporters = [...byUser.entries()].sort(
    (a, b) => b[1].total - a[1].total,
  );

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await addDonation({
        user_id: form.user_id,
        amount: form.amount.replace(",", "."),
        donated_on: form.donated_on,
        note: form.note,
      });
      if (!res.ok) return void toast.error(res.error);
      toast.success(res.message ?? "Uloženo.");
      setForm({ user_id: "", amount: "", donated_on: today, note: "" });
    });
  }

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader
          title="Zapsat příspěvek"
          description="Po zapsání dostane uživatel korunku u avataru."
        />
        <form
          onSubmit={submit}
          className="grid gap-4 px-5 pt-4 pb-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-[2fr_1fr_1fr_2fr_auto] lg:items-end"
        >
          <Field label="Kdo přispěl" htmlFor="don-user" required>
            <Select
              id="don-user"
              value={form.user_id}
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}
              required
            >
              <option value="">Vyber uživatele…</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.display_name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Částka (Kč)" htmlFor="don-amount" required>
            <Input
              id="don-amount"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="100"
              required
            />
          </Field>
          <Field label="Datum" htmlFor="don-date" required>
            <Input
              id="don-date"
              type="date"
              value={form.donated_on}
              onChange={(e) => setForm({ ...form, donated_on: e.target.value })}
              required
            />
          </Field>
          <Field label="Poznámka" htmlFor="don-note">
            <Input
              id="don-note"
              value={form.note}
              maxLength={300}
              onChange={(e) => setForm({ ...form, note: e.target.value })}
              placeholder="Nepovinné"
            />
          </Field>
          <Button type="submit" loading={pending}>
            {!pending && <Plus aria-hidden />} Zapsat
          </Button>
        </form>
      </Card>

      <section aria-labelledby="podporovatele">
        <h2 id="podporovatele" className="mb-3 text-lg font-semibold text-ink">
          Podporovatelé ({supporters.length}) · celkem {czk(total)}
        </h2>
        {supporters.length === 0 ? (
          <Card>
            <EmptyState icon={Crown} title="Zatím nikdo nepřispěl" />
          </Card>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {supporters.map(([id, s]) => (
              <li
                key={id}
                className="flex items-center gap-3 rounded-card border border-line bg-card p-4"
              >
                <UserAvatar
                  name={s.name}
                  path={s.avatar}
                  supporter
                  className="size-10"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-ink">
                    {s.name}
                  </span>
                  <span className="block text-xs text-muted">
                    {s.count === 1
                      ? "1 příspěvek"
                      : s.count < 5
                        ? `${s.count} příspěvky`
                        : `${s.count} příspěvků`}
                  </span>
                </span>
                <span className="font-semibold text-ink tabular-nums">
                  {czk(s.total)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {donations.length > 0 && (
        <section aria-labelledby="prispevky">
          <h2 id="prispevky" className="mb-3 text-lg font-semibold text-ink">
            Všechny příspěvky
          </h2>
          <AdminTable head={["Kdo", "Částka", "Datum", "Poznámka", "Akce"]}>
            {donations.map((d) => (
              <Tr key={d.id}>
                <Td>
                  <span className="font-medium text-ink">
                    {d.user?.display_name ?? "Smazaný uživatel"}
                  </span>
                </Td>
                <Td
                  label="Částka"
                  className="font-semibold whitespace-nowrap text-ink tabular-nums"
                >
                  {czk(d.amount)}
                </Td>
                <Td label="Datum" className="whitespace-nowrap text-muted">
                  {formatDate(d.donated_on)}
                </Td>
                <Td label="Poznámka" className="text-muted">
                  {d.note || "—"}
                </Td>
                <Td className="md:text-right">
                  <ConfirmDialog
                    trigger={
                      <Button size="sm" variant="danger-soft">
                        <Trash2 aria-hidden /> Smazat
                      </Button>
                    }
                    title="Smazat příspěvek?"
                    description={`${czk(d.amount)} od ${d.user?.display_name ?? "smazaného uživatele"}. Pokud to byl jeho jediný příspěvek, zmizí mu i korunka.`}
                    confirmLabel="Smazat"
                    onConfirm={async () => {
                      const res = await deleteDonation(d.id);
                      if (!res.ok) toast.error(res.error);
                      else toast.success(res.message ?? "Smazáno.");
                    }}
                  />
                </Td>
              </Tr>
            ))}
          </AdminTable>
        </section>
      )}
    </div>
  );
}
