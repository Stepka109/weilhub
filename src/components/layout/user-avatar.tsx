import { Crown } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { AVATARS_BUCKET, supabaseUrl } from "@/lib/supabase/config";

export function avatarUrl(path: string | null | undefined): string | null {
  if (!path || !/^[0-9a-f-]{36}\/[a-z0-9._-]+$/i.test(path)) return null;
  return `${supabaseUrl}/storage/v1/object/public/${AVATARS_BUCKET}/${path}`;
}

/** Korunka podporovatele projektu (jen ozdoba). */
export function SupporterCrown({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-grid size-5 place-items-center rounded-full bg-yellow text-yellow-ink ring-2 ring-card", className)}
      title="Podporovatel WeilHubu"
      aria-label="Podporovatel WeilHubu"
      role="img"
    >
      <Crown className="size-3" strokeWidth={2.4} aria-hidden fill="currentColor" />
    </span>
  );
}

export function UserAvatar({
  name,
  path,
  supporter,
  className,
}: {
  name: string;
  path?: string | null;
  /** Podporovatel projektu – korunka u avataru */
  supporter?: boolean;
  className?: string;
}) {
  const url = avatarUrl(path);
  return (
    <span
      className={cn(
        "relative inline-grid size-10 shrink-0 place-items-center rounded-full bg-light-blue font-display text-sm font-bold text-primary",
        supporter && "ring-2 ring-yellow-ink/60 ring-offset-2 ring-offset-bg",
        className,
      )}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar z veřejného bucketu, bez optimalizace
        <img src={url} alt="" className="absolute inset-0 size-full rounded-full object-cover" />
      ) : (
        <span aria-hidden>{initials(name) || "?"}</span>
      )}
      {supporter && <SupporterCrown className="absolute -top-1.5 -right-1.5 rotate-12" />}
    </span>
  );
}
