/**
 * 5. pád (oslovení) českých křestních jmen pro pozdrav na nástěnce.
 * Jen pravidla, u kterých si jsme jistí; jména, kde si jistí nejsme
 * (cizí tvary, ženská jména na souhlásku apod.), zůstávají beze změny.
 */

/** Jména, která se neskloňují nebo by pravidla zkazila. */
const KEEP = new Set(
  ["ester", "dagmar", "miriam", "karin", "ingrid", "carmen", "rút", "ruth", "nikol", "elizabet", "beatrix", "agnes", "dolores", "iris", "doris", "lilit"].map(
    (n) => n.normalize("NFC"),
  ),
);

const SOFT = /[žščřcjďťňxsz]$/;
const VOWEL = /[aáeéěiíyýoóuúů]/;

/** Dosadí koncovku a zachová velikost písmen původního jména. */
function withSuffix(name: string, cut: number, suffix: string) {
  const stem = name.slice(0, name.length - cut);
  const upper = name === name.toUpperCase() && name !== name.toLowerCase();
  return stem + (upper ? suffix.toUpperCase() : suffix);
}

export function vocative(name: string): string {
  const n = name.trim().normalize("NFC");
  const low = n.toLowerCase();
  if (low.length < 2 || KEEP.has(low) || !/^\p{L}+$/u.test(low)) return n;

  // -a → -o (Alena → Aleno, Jana → Jano)
  if (low.endsWith("a")) return withSuffix(n, 1, "o");
  // Ostatní samohlásky se nemění (Hugo, Marie, Viki, Emmi, Tynuše)
  if (VOWEL.test(low.at(-1)!)) return n;

  // -ek s pohyblivým e: Vašek → Vašku, Marek → Marku, Zdeněk → Zdeňku
  if (/[^aeiouyáéíóúůěý]ek$/.test(low)) return withSuffix(n, 2, "ku");
  if (/[dtn]ěk$/.test(low)) {
    const soft = { d: "ď", t: "ť", n: "ň" }[low.at(-3) as "d" | "t" | "n"];
    return withSuffix(n, 3, `${soft}ku`);
  }
  // -el: Pavel → Pavle, Karel → Karle; po samohlásce Daniel → Danieli
  if (/[aeiouy]el$/.test(low)) return withSuffix(n, 0, "i");
  if (/[^aeiouyáéíóúůěý]el$/.test(low)) return withSuffix(n, 2, "le");
  // -k, -g, -h, -ch → -u (Dominik → Dominiku, Vojtěch → Vojtěchu)
  if (/(k|g|h)$/.test(low)) return withSuffix(n, 0, "u");
  // Měkké souhlásky a -s/-x/-z → -i (Tadeáš → Tadeáši, Matěj → Matěji, Denis → Denisi)
  if (SOFT.test(low)) return withSuffix(n, 0, "i");
  // Souhláska + r → -ře (Petr → Petře, Alexandr → Alexandře)
  if (/[^aeiouyáéíóúůěý]r$/.test(low)) return withSuffix(n, 1, "ře");
  // Ostatní tvrdé souhlásky → -e (Štěpán → Štěpáne, Adam → Adame, Josef → Josefe)
  if (/[bdfklmnprtv]$/.test(low)) return withSuffix(n, 0, "e");
  return n;
}
