"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft, LayoutGrid } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AnimatedIcon } from "@/components/icons/animated-icon";
import { UserAvatar } from "@/components/layout/user-avatar";
import { ADMIN_GROUPS, ADMIN_NAV, isActive } from "@/components/layout/nav-items";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/lib/types";

/**
 * Administrace ve vzhledu 2027: stejná horní lišta jako portál, na počítači
 * sekce v levém sloupci (seskupené), na mobilu tlačítko „Sekce“ s mřížkou.
 */
export function AdminShell({
  user,
  children,
}: {
  user: { name: string; avatarPath: string | null; role: AppRole; supporter?: boolean };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // Mřížka sekcí je otevřená jen pro stránku, na které byla otevřena (po navigaci se zavře)
  const [openAt, setOpenAt] = React.useState<string | null>(null);
  const open = openAt === pathname;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenAt(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const items = ADMIN_NAV.filter((i) => !i.adminOnly || user.role === "admin");
  const overview = items.find((i) => !i.group)!;
  const groups = ADMIN_GROUPS.map((g) => ({ ...g, items: items.filter((i) => i.group === g.key) })).filter((g) => g.items.length);
  const current = items.filter((i) => i.href !== "/admin").find((i) => isActive(pathname, i)) ?? overview;

  return (
    <div className="min-h-dvh">
      <a href="#obsah" className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-card focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
        Přeskočit na obsah
      </a>

      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 pt-[var(--safe-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 sm:px-6 lg:px-8">
          <Link href="/admin" className="mr-1 flex items-center gap-2.5 rounded-xl" aria-label="Administrace – přehled">
            <Logo />
          </Link>
          <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-semibold tracking-wide text-card uppercase">Admin</span>

          {/* Mobil: aktuální sekce + mřížka všech sekcí */}
          <button
            type="button"
            onClick={() => setOpenAt(pathname)}
            aria-expanded={open}
            className="ml-2 inline-flex h-10 min-w-0 items-center gap-2 rounded-full border border-line bg-card px-3.5 text-sm font-semibold text-ink lg:hidden"
          >
            <LayoutGrid className="size-4 shrink-0 text-muted" aria-hidden />
            <span className="truncate">{current.label}</span>
          </button>

          <div className="ml-auto flex items-center gap-2">
            <Link
              href="/"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card px-3 text-sm font-medium text-ink transition-colors hover:border-ink/25 sm:px-4"
              aria-label="Zpět na portál"
            >
              <AnimatedIcon icon={ArrowLeft} animation="nudge" className="size-4" />
              <span className="max-sm:hidden">Portál</span>
            </Link>
            <span className="max-sm:hidden" title={`${user.name} · ${user.role === "admin" ? "Administrátor" : "Editor"}`}>
              <UserAvatar name={user.name} path={user.avatarPath} supporter={user.supporter} className="size-9" />
            </span>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1200px] gap-8 px-4 pt-6 pb-16 sm:px-6 lg:px-8 lg:pt-8">
        {/* Počítač: seskupené sekce v levém sloupci */}
        <nav aria-label="Navigace administrace" className="sticky top-24 hidden w-52 shrink-0 self-start lg:block">
          <NavLink item={overview} active={pathname === "/admin"} />
          {groups.map((g) => (
            <div key={g.key} className="mt-5">
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-muted uppercase">{g.label}</p>
              <ul className="space-y-0.5">
                {g.items.map((item) => (
                  <li key={item.href}>
                    <NavLink item={item} active={isActive(pathname, item)} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        <main id="obsah" className="min-w-0 flex-1">
          {children}
        </main>
      </div>

      {/* Mobil: mřížka všech sekcí */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Sekce administrace">
          <button type="button" className="absolute inset-0 bg-navy/35 animate-fade-in" aria-label="Zavřít" onClick={() => setOpenAt(null)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[28px] bg-card px-4 pt-3 pb-[calc(16px+var(--safe-bottom))] shadow-pop animate-slide-up">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-line" aria-hidden />
            {[{ key: "prehled", label: "", items: [overview] }, ...groups].map((g) => (
              <div key={g.key} className="mb-3">
                {g.label && <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{g.label}</p>}
                <div className="grid grid-cols-3 gap-2">
                  {g.items.map((item) => {
                    const active = item.href === "/admin" ? pathname === "/admin" : isActive(pathname, item);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-center text-[12px] leading-tight font-semibold",
                          active ? "border-ink bg-ink text-card" : "border-line bg-bg/60 text-ink active:bg-accent/30",
                        )}
                      >
                        <AnimatedIcon icon={item.icon} animation={item.anim} className="size-6" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NavLink({ item, active }: { item: (typeof ADMIN_NAV)[number]; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-10 items-center gap-3 rounded-xl px-3 text-[0.93rem] font-medium transition-colors duration-150",
        active ? "bg-ink text-card" : "text-slate-ink hover:bg-card hover:text-ink",
      )}
    >
      <AnimatedIcon icon={item.icon} animation={item.anim} className="size-[18px]" />
      {item.label}
    </Link>
  );
}
