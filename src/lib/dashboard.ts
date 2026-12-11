/**
 * Nástěnka 2027: dlaždice sekcí a karty s přehledem. Uživatel si může
 * dlaždice i karty skrýt a seřadit (ukládá se k účtu v preferences.dashboard).
 */

export const DASHBOARD_TILES = [
  { key: "rozvrh", href: "/rozvrh", label: "Rozvrh" },
  { key: "znamky", href: "/znamky", label: "Známky" },
  { key: "absence", href: "/absence", label: "Absence" },
  { key: "uceni", href: "/uceni", label: "Učení" },
  { key: "ukoly", href: "/ukoly", label: "Úkoly" },
  { key: "testy", href: "/testy", label: "Testy" },
  { key: "materialy", href: "/materialy", label: "Materiály" },
  { key: "poznamky", href: "/poznamky", label: "Poznámky" },
  { key: "predmety", href: "/predmety", label: "Předměty" },
  { key: "kalendar", href: "/kalendar", label: "Kalendář" },
  { key: "jidelna", href: "/jidelna", label: "Jídelna" },
  { key: "oznameni", href: "/oznameni", label: "Oznámení" },
] as const;

export const DASHBOARD_CARDS = [
  { key: "today", label: "Dnes v rozvrhu" },
  { key: "tests", label: "Nejbližší testy" },
  { key: "tasks", label: "Úkoly" },
  { key: "grades", label: "Známky" },
  { key: "study", label: "Čas učení" },
  { key: "canteen", label: "Jídelna" },
  { key: "events", label: "Akce a termíny" },
  { key: "news", label: "Oznámení" },
  { key: "materials", label: "Nové materiály" },
] as const;

export type TileKey = (typeof DASHBOARD_TILES)[number]["key"];
export type CardKey = (typeof DASHBOARD_CARDS)[number]["key"];

export interface DashboardPrefs {
  tiles?: string[];
  cards?: string[];
}

const TILE_KEYS = DASHBOARD_TILES.map((t) => t.key) as string[];
const CARD_KEYS = DASHBOARD_CARDS.map((c) => c.key) as string[];

/** Viditelné položky v pořadí podle uživatele; bez nastavení všechno ve výchozím pořadí. */
function resolve<K extends string>(saved: string[] | undefined, all: string[]): K[] {
  if (!saved) return all as K[];
  return [...new Set(saved.filter((k) => all.includes(k)))] as K[];
}

export function dashboardLayout(prefs: DashboardPrefs | null | undefined) {
  return {
    tiles: resolve<TileKey>(prefs?.tiles, TILE_KEYS),
    cards: resolve<CardKey>(prefs?.cards, CARD_KEYS),
  };
}

export const DASHBOARD_KEYS = { tiles: TILE_KEYS, cards: CARD_KEYS };
