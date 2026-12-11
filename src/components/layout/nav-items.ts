import {
  Bell,
  BookOpen,
  CalendarDays,
  CalendarRange,
  CalendarX2,
  Timer,
  ClipboardCheck,
  Crown,
  FileCheck,
  FolderOpen,
  GraduationCap,
  House,
  LayoutDashboard,
  Megaphone,
  NotebookPen,
  UtensilsCrossed,
  Settings,
  Users,
  Vote,
  type LucideIcon,
} from "lucide-react";
import type { IconAnimation } from "@/components/icons/animated-icon";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  anim: IconAnimation;
  /** Shoda i pro podstránky (např. /predmety/matematika) */
  prefix?: boolean;
}

export const PORTAL_NAV: NavItem[] = [
  { href: "/", label: "Domů", icon: House, anim: "bounce" },
  { href: "/testy", label: "Testy", icon: FileCheck, anim: "wiggle", prefix: true },
  { href: "/predmety", label: "Předměty", icon: BookOpen, anim: "pop", prefix: true },
  { href: "/materialy", label: "Materiály", icon: FolderOpen, anim: "bounce", prefix: true },
  { href: "/poznamky", label: "Poznámky", icon: NotebookPen, anim: "wiggle", prefix: true },
  { href: "/ukoly", label: "Úkoly", icon: ClipboardCheck, anim: "pop", prefix: true },
  { href: "/rozvrh", label: "Rozvrh", icon: CalendarDays, anim: "bounce", prefix: true },
  { href: "/kalendar", label: "Kalendář", icon: CalendarRange, anim: "pop", prefix: true },
  { href: "/oznameni", label: "Oznámení", icon: Bell, anim: "bell", prefix: true },
  { href: "/jidelna", label: "Jídelna", icon: UtensilsCrossed, anim: "wiggle", prefix: true },
  { href: "/znamky", label: "Známky", icon: GraduationCap, anim: "pop", prefix: true },
  { href: "/absence", label: "Absence", icon: CalendarX2, anim: "wiggle", prefix: true },
  { href: "/uceni", label: "Učení", icon: Timer, anim: "pop", prefix: true },
];

export const MOBILE_PRIMARY = ["/", "/testy", "/ukoly", "/rozvrh"];

export type AdminGroup = "obsah" | "trida" | "sprava";
export const ADMIN_GROUPS: { key: AdminGroup; label: string }[] = [
  { key: "obsah", label: "Obsah" },
  { key: "trida", label: "Třída" },
  { key: "sprava", label: "Správa" },
];

export const ADMIN_NAV: (NavItem & { adminOnly?: boolean; group?: AdminGroup })[] = [
  { href: "/admin", label: "Přehled", icon: LayoutDashboard, anim: "pop" },
  { href: "/admin/predmety", label: "Předměty", icon: BookOpen, anim: "pop", prefix: true, group: "obsah" },
  { href: "/admin/materialy", label: "Materiály", icon: FolderOpen, anim: "bounce", prefix: true, group: "obsah" },
  { href: "/admin/ukoly", label: "Úkoly", icon: ClipboardCheck, anim: "pop", prefix: true, group: "obsah" },
  { href: "/admin/testy", label: "Testy", icon: FileCheck, anim: "wiggle", prefix: true, group: "obsah" },
  { href: "/admin/poznamky", label: "Poznámky žáků", icon: NotebookPen, anim: "wiggle", prefix: true, group: "obsah" },
  { href: "/admin/rozvrh", label: "Rozvrh", icon: CalendarDays, anim: "bounce", prefix: true, group: "trida" },
  { href: "/admin/akce", label: "Akce a volné dny", icon: CalendarRange, anim: "pop", prefix: true, group: "trida" },
  { href: "/admin/oznameni", label: "Oznámení", icon: Megaphone, anim: "wiggle", prefix: true, group: "trida" },
  { href: "/admin/hlasovani", label: "Hlasování", icon: Vote, anim: "pop", prefix: true, group: "trida" },
  { href: "/admin/uzivatele", label: "Uživatelé", icon: Users, anim: "bounce", prefix: true, adminOnly: true, group: "sprava" },
  { href: "/admin/podporovatele", label: "Podporovatelé", icon: Crown, anim: "pop", prefix: true, adminOnly: true, group: "sprava" },
  { href: "/admin/nastaveni", label: "Nastavení", icon: Settings, anim: "spin", prefix: true, adminOnly: true, group: "sprava" },
];

export function isActive(pathname: string, item: Pick<NavItem, "href" | "prefix">) {
  if (item.href === "/" || item.href === "/admin") return pathname === item.href;
  return item.prefix ? pathname === item.href || pathname.startsWith(`${item.href}/`) : pathname === item.href;
}
