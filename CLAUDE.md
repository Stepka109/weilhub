@AGENTS.md

# Pravidla pro Clauda (WeilHub)

## Nahrávání na web
Vercel nasazuje web automaticky z větve `main`. Do `main` nahrávej jen po
výslovném schválení Štěpána. Předtím vždy spusť `npm run check` a napiš,
co se mění.

## Databáze (Supabase)
Claude má přístup k databázi přes Supabase Management API (projekt
`odomiexahzuzpispaoyp`, dotazy na `/v1/projects/<ref>/database/query`).
- Čtení (select, `read_only: true`) smí kdykoli při hledání chyb.
- Cokoli, co databázi mění (migrace, update, delete, insert), spustí Claude
  až po výslovném schválení Štěpána – předtím napíše, co přesně spustí a proč.
- Migrace se spouštějí před nasazením kódu, který je potřebuje.
- Přístupové tokeny (Supabase, Vercel) nikdy nepatří do chatu ani do repozitáře.

## Klíčové slovo „novinky“
Když někdo napíše samotné slovo **novinky** (jako celou zprávu):

1. `git fetch origin main` a přečti značku v `.claude/novinky-posledni.txt`
   (hash posledního commitu z `main`, který už byl v novinkách vypsán).
   Pokud jsou v této konverzaci novinky vypsané později, než je značka,
   řiď se konverzací.
2. Vypiš rekapitulaci změn od značky: `git log <značka>..origin/main`,
   podle potřeby i diffy. Piš česky a srozumitelně (co je nového, co se
   opravilo), seskupené podle oblastí, bez hashů a technických detailů.
   Zvlášť zmiň, co je připravené, ale ještě čeká na schválení (není v `main`).
   Když nic nového není, napiš to jednou větou.
3. Zapiš hash aktuálního `origin/main` do `.claude/novinky-posledni.txt`
   a commitni do pracovní větve. Do `main` se značka dostane až s dalším
   schváleným nahráním – žádná výjimka ze schvalování.

Už vypsané změny podruhé neopakuj.
