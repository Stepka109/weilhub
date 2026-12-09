<?php
/**
 * WeilHub – prostředník pro Bakaláře.
 *
 * Server Bakalářů školy odmítá dotazy z Vercelu (zahraniční datacentrum).
 * Tento soubor běží na českém hostingu a dotazy WeilHubu jen přepošle
 * na Bakaláře. Nic neukládá a pouští jen dotazy na API Bakalářů školy.
 *
 * Nastavení: níže vlož stejný klíč jako ve Vercelu (BAKALARI_PROXY_KEY).
 */

$KLIC = 'SEM_VLOZ_KLIC';

const BAKALARI = 'https://znamky.skolahostivar.cz';

header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

// 1) Jen WeilHub se správným klíčem
$key = $_SERVER['HTTP_X_WEILHUB_KEY'] ?? '';
if ($KLIC === 'SEM_VLOZ_KLIC' || strlen($KLIC) < 24 || !is_string($key) || !hash_equals($KLIC, $key)) {
    http_response_code(403);
    exit('Zakázáno');
}

// 2) Jen API Bakalářů (přihlášení a /api/3/...)
$path = $_GET['p'] ?? '';
if (!is_string($path) || !preg_match('#^/api(/login|/3/[A-Za-z0-9/_-]+)?(\?[A-Za-z0-9=&_.:%-]*)?$#', $path)) {
    http_response_code(400);
    exit('Neplatná cesta');
}

// 3) Přeposlání
$post = ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
$auth = $_SERVER['HTTP_X_BAK_AUTH'] ?? ($_SERVER['HTTP_AUTHORIZATION'] ?? ($_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? ''));
$headers = ['Accept: ' . ($_SERVER['HTTP_ACCEPT'] ?? 'application/json')];
if ($auth !== '') $headers[] = 'Authorization: ' . $auth;
if (!empty($_SERVER['CONTENT_TYPE'])) $headers[] = 'Content-Type: ' . $_SERVER['CONTENT_TYPE'];

$ch = curl_init(BAKALARI . $path);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => $headers,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 9,
    CURLOPT_USERAGENT => 'WeilHub',
]);
if ($post) {
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, file_get_contents('php://input'));
}
$body = curl_exec($ch);
if ($body === false) {
    http_response_code(502);
    exit('Bakaláři neodpovídají: ' . curl_error($ch));
}
$status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
$type = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
curl_close($ch);

http_response_code($status ?: 502);
if ($type) header('Content-Type: ' . $type);
echo $body;
