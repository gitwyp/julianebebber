<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function antwort(array $daten, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($daten, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}

function menue(): array
{
    return array_map(fn ($p) => [
        'id'        => (int) $p['id'],
        'eltern'    => $p['eltern_id'] === null ? null : (int) $p['eltern_id'],
        'titel'     => $p['titel'],
        'datei'     => $p['datei'] !== null,
        'original'  => $p['original'],
        'version'   => $p['datei'] === null ? null : substr($p['datei'], 0, 8),
        'stand'     => $p['datei'] === null ? null : (int) $p['geaendert'],
    ], abfrage('SELECT * FROM punkte ORDER BY position, id')->fetchAll());
}

/** Änderungsdatum der HTML-Datei, wie es der Browser meldet; sonst der Zeitpunkt des Uploads. */
function dateiStand(): int
{
    $stand = (int) ($_POST['stand'] ?? 0);
    return $stand > 0 && $stand <= time() + 86400 ? $stand : time();
}

/** Legt Pfad und Menüpunkt an; mit Datei (Upload) oder ohne (leerer Menüpunkt). */
function anlegen(?array $neu, array &$alteDateien): int
{
    $pfad = json_decode((string) ($_POST['pfad'] ?? '[]'), true);
    if (!is_array($pfad)) {
        throw new PortalFehler('Die Menü-Angaben sind ungültig.');
    }
    $titel  = pruefeTitel($_POST['titel'] ?? null);
    $eltern = null;
    foreach ($pfad as $stufe) {
        $stufe  = pruefeTitel($stufe);
        $da     = findeKind($eltern, $stufe);
        $eltern = $da ? (int) $da['id'] : neuerPunkt($eltern, $stufe);
    }
    $da = findeKind($eltern, $titel);
    if ($neu === null) {
        if ($da) {
            throw new PortalFehler("„{$titel}“ gibt es an dieser Stelle schon.", 409);
        }
        return neuerPunkt($eltern, $titel);
    }
    if ($da && $da['datei'] !== null && ($_POST['ersetzen'] ?? '') !== '1') {
        throw new PortalFehler("„{$titel}“ gibt es an dieser Stelle schon.", 409, 'existiert');
    }
    $id = $da ? (int) $da['id'] : neuerPunkt($eltern, $titel);
    if ($da) {
        $alteDateien[] = $da['datei'];
    }
    abfrage('UPDATE punkte SET datei = ?, original = ?, geaendert = ? WHERE id = ?', [$neu[0], $neu[1], dateiStand(), $id]);
    return $id;
}

/** Titel, Ort, Reihenfolge und auf Wunsch die Datei eines Punktes ändern. */
function bearbeiten(?array $neu, array &$alteDateien): int
{
    $id     = (int) ($_POST['id'] ?? 0);
    $alt    = punkt($id);
    $titel  = pruefeTitel($_POST['titel'] ?? null);
    $eltern = ($_POST['eltern'] ?? '') === '' ? null : (int) $_POST['eltern'];
    $zweig  = zweig($id);

    if ($eltern !== null) {
        punkt($eltern);
        if (in_array($eltern, array_map('intval', array_column($zweig, 'id')), true)) {
            throw new PortalFehler('Ein Menüpunkt kann nicht in sich selbst verschoben werden.');
        }
    }
    if (ebene($eltern) + max(array_column($zweig, 'tiefe')) > MAX_EBENEN) {
        throw new PortalFehler('Dort wäre das Menü zu tief: möglich sind das Hauptmenü und ' . (MAX_EBENEN - 1) . ' Unterebenen.');
    }
    $gleich = findeKind($eltern, $titel);
    if ($gleich && (int) $gleich['id'] !== $id) {
        throw new PortalFehler("„{$titel}“ gibt es an dieser Stelle schon.", 409);
    }

    abfrage('UPDATE punkte SET titel = ?, eltern_id = ? WHERE id = ?', [$titel, $eltern, $id]);
    $reihe = array_values(array_diff(kinder($eltern), [$id]));
    array_splice($reihe, max(0, (int) ($_POST['position'] ?? count($reihe))), 0, [$id]);
    foreach ($reihe as $i => $kind) {
        abfrage('UPDATE punkte SET position = ? WHERE id = ?', [$i, $kind]);
    }
    if ($neu !== null) {
        $alteDateien[] = $alt['datei'];
        abfrage('UPDATE punkte SET datei = ?, original = ?, geaendert = ? WHERE id = ?', [$neu[0], $neu[1], dateiStand(), $id]);
    }
    return $id;
}

$neu = null;
$offen = false;
try {
    if ($p = serverProbleme()) {
        throw new PortalFehler(implode(' ', $p), 500);
    }
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        antwort(['punkte' => menue()]);
    }
    // Eigener Header: fremde Websites können ihn nicht mitschicken (Schutz vor untergeschobenen Anfragen).
    if ($_SERVER['REQUEST_METHOD'] !== 'POST' || ($_SERVER['HTTP_X_LERNPORTAL'] ?? '') !== '1') {
        throw new PortalFehler('Anfrage nicht erlaubt.', 403);
    }
    if (!$_POST && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        throw new PortalFehler('Die Datei ist zu groß. Der Server erlaubt höchstens ' . ini_get('post_max_size') . '.', 413);
    }

    $aktion = $_POST['aktion'] ?? '';
    $mitDatei = ($_FILES['datei']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
    if ($aktion === 'hochladen' || ($aktion === 'bearbeiten' && $mitDatei)) {
        $neu = speichereUpload($_FILES['datei'] ?? null);
    }

    $alteDateien = [];
    db()->exec('BEGIN IMMEDIATE');
    $offen = true;
    switch ($aktion) {
        case 'hochladen':
        case 'anlegen':
            $id = anlegen($neu, $alteDateien);
            break;
        case 'bearbeiten':
            $id = bearbeiten($neu, $alteDateien);
            break;
        case 'loeschen':
            $id = (int) ($_POST['id'] ?? 0);
            punkt($id);
            $alteDateien = array_column(zweig($id), 'datei');
            abfrage('DELETE FROM punkte WHERE id = ?', [$id]);
            break;
        default:
            throw new PortalFehler('Unbekannte Aktion.');
    }
    db()->exec('COMMIT');
    $offen = false;
    // Dateien erst entfernen, wenn die Änderung sicher gespeichert ist.
    array_map('loescheDatei', $alteDateien);
    antwort(['id' => $id, 'punkte' => menue()]);
} catch (Throwable $e) {
    if ($offen) {
        db()->exec('ROLLBACK');
        loescheDatei($neu[0] ?? null);
    }
    if ($e instanceof PortalFehler) {
        antwort(['fehler' => $e->getMessage(), 'art' => $e->art], $e->status);
    }
    error_log('Lernportal: ' . $e);
    antwort(['fehler' => 'Auf dem Server ist ein Fehler aufgetreten. Bitte noch einmal versuchen.'], 500);
}
