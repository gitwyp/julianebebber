<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

try {
    $p = punkt((int) ($_GET['id'] ?? 0));
    $datei = SEITEN . '/' . basename((string) $p['datei']);
    if ($p['datei'] === null || !is_file($datei)) {
        throw new PortalFehler('Zu diesem Menüpunkt gibt es keine HTML-Datei.', 404);
    }
} catch (PortalFehler $e) {
    http_response_code($e->status);
    header('Content-Type: text/plain; charset=utf-8');
    exit($e->getMessage());
}

$marke = '"' . basename($datei, '.html') . '"';
header('Cache-Control: private, no-cache');
header('ETag: ' . $marke);
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $marke) {
    http_response_code(304);
    exit;
}
$inhalt = file_get_contents($datei);
// Bei älteren Zeichensätzen entscheidet die Angabe in der Datei selbst.
ini_set('default_charset', '');
header('Content-Type: text/html' . (preg_match('//u', $inhalt) ? '; charset=utf-8' : ''));
header('X-Content-Type-Options: nosniff');
echo $inhalt;
