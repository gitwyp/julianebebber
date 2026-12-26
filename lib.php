<?php
declare(strict_types=1);

const PORTAL_NAME = 'Lernportal';
const MAX_EBENEN  = 11;   // Hauptmenü + 10 Unterebenen
const MAX_TITEL   = 120;  // Zeichen
const DATEN       = __DIR__ . '/daten';
const SEITEN      = DATEN . '/seiten';

/** Fehler, dessen Text der Nutzer sehen soll. */
class PortalFehler extends RuntimeException
{
    public function __construct(string $text, public int $status = 400, public string $art = '')
    {
        parent::__construct($text);
    }
}

/** Prüft den Server und legt fehlende Ordner an. Liefert eine Liste verständlicher Probleme. */
function serverProbleme(): array
{
    $probleme = [];
    foreach (['pdo_sqlite', 'mbstring'] as $modul) {
        if (!extension_loaded($modul)) {
            $probleme[] = "Das PHP-Modul „{$modul}“ fehlt. Bitte im KAS eine andere PHP-Version wählen oder den Support fragen.";
        }
    }
    if (!is_dir(SEITEN)) {
        @mkdir(SEITEN, 0755, true);
    }
    foreach ([DATEN, SEITEN] as $ordner) {
        if (!is_dir($ordner) || !is_writable($ordner)) {
            $probleme[] = 'PHP darf nicht in den Ordner „' . substr($ordner, strlen(__DIR__) + 1)
                . '“ schreiben. Bitte im KAS die Besitzrechte des Ordners „daten“ (rekursiv) auf den PHP-Benutzer stellen.';
            break;
        }
    }
    $schutz = DATEN . '/.htaccess';
    if (!is_file($schutz) && @file_put_contents($schutz, "Require all denied\n") === false) {
        $probleme[] = 'Die Datei „daten/.htaccess“ fehlt. Bitte mit hochladen (im FTP-Programm versteckte Dateien anzeigen).';
    }
    return $probleme;
}

function db(): PDO
{
    static $db = null;
    if ($db === null) {
        $db = new PDO('sqlite:' . DATEN . '/portal.sqlite', null, null, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]);
        $db->exec('PRAGMA busy_timeout = 5000');
        $db->exec('PRAGMA foreign_keys = ON');
        $db->exec('CREATE TABLE IF NOT EXISTS punkte (
            id        INTEGER PRIMARY KEY AUTOINCREMENT,
            eltern_id INTEGER REFERENCES punkte(id) ON DELETE CASCADE,
            titel     TEXT    NOT NULL,
            position  INTEGER NOT NULL DEFAULT 0,
            datei     TEXT,
            original  TEXT,
            geaendert INTEGER NOT NULL
        )');
        $db->exec('CREATE INDEX IF NOT EXISTS punkte_eltern ON punkte(eltern_id, position)');
    }
    return $db;
}

function abfrage(string $sql, array $werte = []): PDOStatement
{
    $s = db()->prepare($sql);
    $s->execute($werte);
    return $s;
}

function punkt(int $id): array
{
    $p = abfrage('SELECT * FROM punkte WHERE id = ?', [$id])->fetch();
    if (!$p) {
        throw new PortalFehler('Diesen Menüpunkt gibt es nicht mehr. Bitte die Seite neu laden.', 404);
    }
    return $p;
}

/** IDs der Kinder in Anzeigereihenfolge. */
function kinder(?int $eltern): array
{
    return array_map('intval', abfrage(
        'SELECT id FROM punkte WHERE eltern_id IS ? ORDER BY position, id', [$eltern]
    )->fetchAll(PDO::FETCH_COLUMN));
}

/** Ebene eines Punktes; 1 = Hauptmenü, 0 = oberhalb des Hauptmenüs. */
function ebene(?int $id): int
{
    $n = 0;
    while ($id !== null) {
        $n++;
        $e  = punkt($id)['eltern_id'];
        $id = $e === null ? null : (int) $e;
    }
    return $n;
}

/** Der Punkt selbst und alles darunter, jeweils mit relativer Tiefe (1 = der Punkt selbst). */
function zweig(int $id): array
{
    return abfrage('WITH RECURSIVE z(id, datei, tiefe) AS (
            SELECT id, datei, 1 FROM punkte WHERE id = ?
            UNION ALL
            SELECT p.id, p.datei, z.tiefe + 1 FROM punkte p JOIN z ON p.eltern_id = z.id
        ) SELECT * FROM z', [$id])->fetchAll();
}

function findeKind(?int $eltern, string $titel): ?array
{
    $gesucht = mb_strtolower($titel);
    foreach (abfrage('SELECT * FROM punkte WHERE eltern_id IS ?', [$eltern])->fetchAll() as $p) {
        if (mb_strtolower($p['titel']) === $gesucht) {
            return $p;
        }
    }
    return null;
}

function neuerPunkt(?int $eltern, string $titel): int
{
    if (ebene($eltern) + 1 > MAX_EBENEN) {
        throw new PortalFehler('Tiefer geht es nicht: möglich sind das Hauptmenü und ' . (MAX_EBENEN - 1) . ' Unterebenen.');
    }
    abfrage('INSERT INTO punkte (eltern_id, titel, position, geaendert) VALUES (?, ?, ?, ?)',
        [$eltern, $titel, count(kinder($eltern)), time()]);
    return (int) db()->lastInsertId();
}

function pruefeTitel(mixed $titel): string
{
    $titel = is_string($titel) ? trim((string) preg_replace('/\s+/u', ' ', $titel)) : '';
    if ($titel === '') {
        throw new PortalFehler('Bitte einen Menütitel angeben.');
    }
    if (mb_strlen($titel) > MAX_TITEL) {
        throw new PortalFehler('Der Menütitel ist zu lang (höchstens ' . MAX_TITEL . ' Zeichen).');
    }
    return $titel;
}

/** Nimmt die hochgeladene Datei an. Liefert [gespeicherter Name, Originalname]. */
function speichereUpload(?array $f): array
{
    $code = $f['error'] ?? UPLOAD_ERR_NO_FILE;
    if (is_array($code)) {
        throw new PortalFehler('Bitte nur eine Datei auf einmal hochladen.');
    }
    if ($code === UPLOAD_ERR_NO_FILE) {
        throw new PortalFehler('Bitte eine HTML-Datei auswählen.');
    }
    if ($code === UPLOAD_ERR_INI_SIZE || $code === UPLOAD_ERR_FORM_SIZE) {
        throw new PortalFehler('Die Datei ist zu groß. Der Server erlaubt höchstens ' . ini_get('upload_max_filesize') . '.', 413);
    }
    if ($code !== UPLOAD_ERR_OK) {
        throw new PortalFehler("Der Upload ist fehlgeschlagen (Code {$code}). Bitte noch einmal versuchen.", 500);
    }
    if (!preg_match('/\.html?$/i', $f['name'])) {
        throw new PortalFehler('Es können nur HTML-Dateien (.html oder .htm) hochgeladen werden.');
    }
    if ($f['size'] === 0) {
        throw new PortalFehler('Die Datei ist leer.');
    }
    // Zufallsname: Der Originalname landet nie im Dateisystem.
    $name = bin2hex(random_bytes(12)) . '.html';
    if (!move_uploaded_file($f['tmp_name'], SEITEN . '/' . $name)) {
        throw new PortalFehler('Die Datei konnte nicht gespeichert werden. Bitte die Schreibrechte des Ordners „daten“ prüfen.', 500);
    }
    return [$name, mb_substr($f['name'], 0, 200)];
}

function loescheDatei(?string $name): void
{
    if ($name !== null && $name !== '') {
        @unlink(SEITEN . '/' . basename($name));
    }
}
