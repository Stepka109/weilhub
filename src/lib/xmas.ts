import { todayIso } from "@/lib/dates";

/** Vánoční vzhled: od 1. prosince do 6. ledna (Tři králové). */
export function isChristmasSeason(today: string = todayIso()): boolean {
  const md = today.slice(5);
  return md >= "12-01" || md <= "01-06";
}
