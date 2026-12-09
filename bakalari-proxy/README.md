# Prostředník pro Bakaláře

Server Bakalářů školy odmítá dotazy z Vercelu. `bakalari.php` běží na českém
hostingu (Wedos) a dotazy WeilHubu jen přeposílá na `znamky.skolahostivar.cz`.

1. V `bakalari.php` nahraď `SEM_VLOZ_KLIC` náhodným klíčem (aspoň 24 znaků, jen písmena a číslice).
2. Nahraj soubor do složky domény na hostingu (u Wedosu `www/domains/weilhub.cz/`).
3. Ve Vercelu nastav (Sensitive, Production) `BAKALARI_PROXY_URL=https://weilhub.cz/bakalari.php`
   a `BAKALARI_PROXY_KEY=<stejný klíč>` a udělej Redeploy.

Klíč nikdy nedávej do repozitáře.
