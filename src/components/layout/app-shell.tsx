"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  HeartHandshake,
  LayoutGrid,
  LogOut,
  MessageSquareText,
  Search,
  Settings,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AnimatedIcon } from "@/components/icons/animated-icon";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BetaWelcome } from "./beta-welcome";
import { SearchDialog } from "./search-dialog";
import { UserAvatar } from "./user-avatar";
import { MOBILE_PRIMARY, PORTAL_NAV, isActive } from "./nav-items";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";
import type { AppRole } from "@/lib/types";
import { WhatsNew } from "@/components/layout/whats-new";

interface ShellUser {
  name: string;
  avatarPath: string | null;
  role: AppRole;
  /** Poslední odkliknuté novinky (ikonka „i“ v liště) */
  newsSeen?: string;
  supporter?: boolean;
  /** Tester na weilhub.cz: přepnutí na starý vzhled */
  canSwitchLook?: boolean;
  /** Tester už viděl uvítání nového vzhledu */
  betaWelcomeSeen?: boolean;
}

const ROLE_LABEL: Record<AppRole, string> = {
  admin: "Administrátor",
  editor: "Editor",
  student: "Student",
};

/** Kulaté tlačítko v horní liště (jen ikona) */
const BAR_BUTTON =
  "group relative grid size-10 place-items-center rounded-full text-slate-ink transition-colors hover:bg-card hover:text-ink";

export function AppShell({
  user,
  unread,
  children,
}: {
  user: ShellUser;
  unread: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [moreOpenAt, setMoreOpenAt] = React.useState<string | null>(null);
  const moreOpen = moreOpenAt === pathname;
  const setMoreOpen = (o: boolean) => setMoreOpenAt(o ? pathname : null);
  const isStaff = user.role === "admin" || user.role === "editor";
  const current = PORTAL_NAV.find(
    (i) => i.href !== "/" && isActive(pathname, i),
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") setMoreOpenAt(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="min-h-dvh">
      <a
        href="#obsah"
        className="sr-only z-[60] rounded-full bg-ink px-4 py-2 text-card focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Přeskočit na obsah
      </a>

      {/* Horní lišta: logo, sekce, hledání, účet */}
      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 pt-[var(--safe-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-2 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="mr-1 rounded-xl"
            aria-label="WeilHub – domů"
          >
            <Logo className="[&_.logo-text]:max-[400px]:hidden" />
          </Link>

          {/* Přepínač sekcí (desktop) – na mobilu je spodní lišta */}
          <DropdownMenu>
            <DropdownMenuTrigger className="hidden h-10 items-center gap-2 rounded-full px-3.5 text-[0.95rem] font-semibold text-ink transition-colors hover:bg-card lg:flex">
              {current ? (
                <>
                  <current.icon
                    className="size-[18px] text-primary"
                    aria-hidden
                  />
                  {current.label}
                </>
              ) : (
                <>
                  <LayoutGrid
                    className="size-[18px] text-primary"
                    aria-hidden
                  />
                  Sekce
                </>
              )}
              <ChevronDown className="size-4 text-muted" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="start"
              className="grid w-[420px] grid-cols-2 gap-0.5 p-2"
            >
              {PORTAL_NAV.map((item) => (
                <DropdownMenuItem key={item.href} asChild>
                  <Link
                    href={item.href}
                    className={cn(
                      isActive(pathname, item) && "bg-light-blue text-ink",
                    )}
                  >
                    <item.icon /> {item.label}
                  </Link>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-auto flex h-10 items-center gap-2.5 rounded-full px-3 text-left text-sm text-muted transition-colors hover:bg-card md:w-64 md:border md:border-line md:bg-card"
            aria-label="Hledat (Ctrl+K)"
          >
            <Search
              className="size-[18px] text-slate-ink md:text-muted"
              aria-hidden
            />
            <span className="hidden flex-1 md:inline">Hledat…</span>
            <kbd className="hidden rounded-md border border-line px-1.5 py-0.5 font-sans text-[11px] text-muted md:inline">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-0.5">
            <WhatsNew seen={user.newsSeen} />
            {user.canSwitchLook && <BetaWelcome seen={user.betaWelcomeSeen} />}
            <Link
              href="/zpetna-vazba"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              aria-label="Problém nebo nápad"
              title="Problém nebo nápad"
            >
              <MessageSquareText className="size-5" aria-hidden />
            </Link>
            <Link
              href="/podpora"
              className={cn(BAR_BUTTON, "max-sm:hidden")}
              aria-label="Podpořit projekt"
              title="Podpořit projekt"
            >
              <HeartHandshake className="size-5" aria-hidden />
            </Link>
            <Link
              href="/oznameni"
              className={BAR_BUTTON}
              aria-label={
                unread > 0 ? `Oznámení, ${unread} nepřečtených` : "Oznámení"
              }
              title="Oznámení"
            >
              <AnimatedIcon icon={Bell} animation="bell" className="size-5" />
              {unread > 0 && (
                <span className="absolute top-0.5 right-0.5 grid min-w-[18px] place-items-center rounded-full bg-accent px-1 text-[11px] leading-[18px] font-bold text-accent-ink ring-2 ring-bg">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger
                className="ml-1 rounded-full p-0.5 transition-colors hover:bg-card"
                aria-label="Účet"
              >
                <UserAvatar
                  name={user.name}
                  path={user.avatarPath}
                  supporter={user.supporter}
                  className="size-9"
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                <DropdownMenuLabel>
                  <span className="block text-ink">{user.name}</span>
                  <span className="block text-xs font-normal text-muted">
                    {ROLE_LABEL[user.role]}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuItem asChild>
                  <Link href="/profil">
                    <UserRound /> Profil
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/nastaveni">
                    <Settings /> Nastavení
                  </Link>
                </DropdownMenuItem>
                {isStaff && (
                  <DropdownMenuItem asChild>
                    <Link href="/admin">
                      <ShieldCheck /> Administrace
                    </Link>
                  </DropdownMenuItem>
                )}
                {/* Na telefonu se tlačítka z lišty nevejdou – jsou tady */}
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link href="/zpetna-vazba">
                    <MessageSquareText /> Problém / nápad
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="sm:hidden">
                  <Link href="/podpora">
                    <HeartHandshake /> Podpořit projekt
                  </Link>
                </DropdownMenuItem>
                {user.canSwitchLook && (
                  <DropdownMenuItem asChild>
                    {/* Obyčejný odkaz: přepnutí řeší ostrý web, ne klientská navigace */}
                    <a href="/beta-vypnout">
                      <ArrowLeftRight /> Přepnout na starý vzhled
                    </a>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => void signOut()}>
                  <LogOut /> Odhlásit se
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main
        id="obsah"
        className="mx-auto max-w-[1200px] px-4 pt-5 pb-[calc(92px+var(--safe-bottom))] sm:px-6 lg:px-8 lg:pt-8 lg:pb-12"
      >
        {children}
      </main>

      {/* Spodní navigace – mobil: plovoucí kompaktní lišta, nezakrývá obsah (main má dole odsazení) */}
      <nav
        aria-label="Mobilní navigace"
        className="fixed inset-x-3 bottom-[calc(10px+var(--safe-bottom))] z-40 mx-auto max-w-md rounded-[22px] border border-line bg-card/95 shadow-pop backdrop-blur-md lg:hidden"
      >
        <ul className="grid h-[58px] grid-cols-5 px-1.5">
          {PORTAL_NAV.filter((i) => MOBILE_PRIMARY.includes(i.href)).map(
            (item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="flex h-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium"
                  >
                    <span
                      className={cn(
                        "grid h-7 w-12 place-items-center rounded-full transition-colors",
                        active ? "bg-ink text-card" : "text-slate-ink",
                      )}
                    >
                      <AnimatedIcon
                        icon={item.icon}
                        animation={item.anim}
                        className="size-[19px]"
                      />
                    </span>
                    <span
                      className={
                        active ? "font-semibold text-ink" : "text-muted"
                      }
                    >
                      {item.href === "/" ? "Domů" : item.label}
                    </span>
                  </Link>
                </li>
              );
            },
          )}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium"
            >
              <span
                className={cn(
                  "grid h-7 w-12 place-items-center rounded-full",
                  moreOpen ? "bg-ink text-card" : "text-slate-ink",
                )}
              >
                <AnimatedIcon
                  icon={LayoutGrid}
                  animation="pop"
                  className="size-[19px]"
                />
              </span>
              <span className="text-muted">Sekce</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Všechny sekce – mobil: mřížka bez posouvání do strany */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Sekce"
        >
          <button
            type="button"
            className="absolute inset-0 bg-navy/35 animate-fade-in"
            aria-label="Zavřít"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-[28px] bg-card px-4 pt-3 pb-[calc(16px+var(--safe-bottom))] shadow-pop animate-slide-up">
            <div
              className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-line"
              aria-hidden
            />
            <div className="grid grid-cols-4 gap-2">
              {PORTAL_NAV.map((item) => {
                const active = isActive(pathname, item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-center text-[12px] leading-tight font-semibold",
                      active
                        ? "border-ink bg-ink text-card"
                        : "border-line bg-bg/60 text-ink active:bg-accent/30",
                    )}
                  >
                    <AnimatedIcon
                      icon={item.icon}
                      animation={item.anim}
                      className="size-6"
                    />
                    {item.href === "/" ? "Domů" : item.label}
                  </Link>
                );
              })}
            </div>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
              {[
                { href: "/profil", label: "Profil", icon: UserRound },
                { href: "/nastaveni", label: "Nastavení", icon: Settings },
                ...(isStaff
                  ? [
                      {
                        href: "/admin",
                        label: "Administrace",
                        icon: ShieldCheck,
                      },
                    ]
                  : []),
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-3.5 text-sm font-medium text-ink active:bg-bg"
                >
                  <item.icon className="size-4 text-muted" aria-hidden />
                  {item.label}
                </Link>
              ))}
              <form action={signOut} className="contents">
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-rose-ink active:bg-rose"
                >
                  <LogOut className="size-4" aria-hidden />
                  Odhlásit
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
