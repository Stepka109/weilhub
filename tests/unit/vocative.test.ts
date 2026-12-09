import { describe, expect, it } from "vitest";
import { vocative } from "@/lib/vocative";

describe("vocative", () => {
  it.each([
    ["Štěpán", "Štěpáne"],
    ["Hugo", "Hugo"],
    ["Metoděj", "Metoději"],
    ["Matěj", "Matěji"],
    ["Alena", "Aleno"],
    ["Dominik", "Dominiku"],
    ["Adam", "Adame"],
    ["Emmi", "Emmi"],
    ["Adrian", "Adriane"],
    ["Josef", "Josefe"],
    ["Tadeáš", "Tadeáši"],
    ["Viki", "Viki"],
    ["Teri", "Teri"],
    ["Tynuše", "Tynuše"],
    ["Eduard", "Eduarde"],
    ["radim", "radime"],
    ["Vašek", "Vašku"],
    ["Marek", "Marku"],
    ["Martin", "Martine"],
    ["Cyril", "Cyrile"],
    ["Daniel", "Danieli"],
    ["Pavel", "Pavle"],
    ["Denis", "Denisi"],
    ["Viktorie", "Viktorie"],
    ["Petr", "Petře"],
    ["Zdeněk", "Zdeňku"],
    ["Vojtěch", "Vojtěchu"],
    ["Ester", "Ester"],
    ["Viktor", "Viktore"],
  ])("%s → %s", (input, out) => expect(vocative(input)).toBe(out));
});
