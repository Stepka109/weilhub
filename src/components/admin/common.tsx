import * as React from "react";
import { Archive, CircleDot, Eye } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { PublicationStatus } from "@/lib/types";

export const STATUS_LABEL: Record<PublicationStatus, string> = {
  draft: "Koncept",
  published: "Publikováno",
  archived: "Archivováno",
};

export function StatusBadge({ status }: { status: PublicationStatus }) {
  const tone = { draft: "yellow", published: "mint", archived: "slate" } as const;
  const Icon = { draft: CircleDot, published: Eye, archived: Archive }[status];
  return (
    <Badge tone={tone[status]}>
      <Icon aria-hidden />
      {STATUS_LABEL[status]}
    </Badge>
  );
}

/** Přehledná tabulka na desktopu, na mobilu se řádky skládají do karet. */
export function AdminTable({ head, children, className }: { head: string[]; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-card border border-line bg-card", className)}>
      <table className="w-full text-left text-sm">
        <thead className="hidden border-b border-line bg-bg/70 md:table-header-group">
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="px-4 py-3 text-xs font-semibold tracking-wide text-muted uppercase first:pl-6 last:pr-6 last:text-right">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/80">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <td className={cn("block px-5 py-1 align-middle md:table-cell md:px-4 md:py-3.5 md:first:pl-6 md:last:pr-6", className)}>
      {label && <span className="mr-2 text-xs text-muted md:hidden">{label}:</span>}
      {children}
    </td>
  );
}

export function Tr({ children }: { children: React.ReactNode }) {
  return <tr className="block py-3 transition-colors hover:bg-bg/60 md:table-row md:py-0">{children}</tr>;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-card border border-line bg-card p-4 sm:p-5">
      <div className="min-w-0">
        <p className="font-display text-[2rem] leading-none font-bold text-ink tabular-nums">{value}</p>
        <p className="mt-1.5 text-sm leading-tight text-muted">{label}</p>
      </div>
      <div className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone)}>
        <Icon className="size-[18px]" />
      </div>
    </div>
  );
}
