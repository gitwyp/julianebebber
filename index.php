<?php
declare(strict_types=1);
require __DIR__ . '/lib.php';
$probleme = serverProbleme();
$v = fn (string $f): string => $f . '?v=' . filemtime(__DIR__ . '/' . $f);
$name = htmlspecialchars(PORTAL_NAME);
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
?>
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title><?= $name ?></title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23123c46'/%3E%3Cpath d='M9 9h14M13 16h10M17 23h6' stroke='%23ffc145' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E">
<link rel="stylesheet" href="<?= $v('style.css') ?>">
</head>
<?php if ($probleme): ?>
<body class="einrichtung">
<main>
  <h1>Fast fertig</h1>
  <p>Das Lernportal kann auf diesem Server noch nicht starten:</p>
  <ul><?php foreach ($probleme as $p): ?><li><?= htmlspecialchars($p) ?></li><?php endforeach ?></ul>
  <p>Danach diese Seite neu laden.</p>
</main>
</body>
<?php else: ?>
<body data-name="<?= $name ?>" data-max="<?= MAX_EBENEN ?>">
<aside id="seitenleiste">
  <a class="marke" href="#/"><?= $name ?></a>
  <div class="suche">
    <input type="search" id="suche" placeholder="Im Menü suchen" aria-label="Im Menü suchen" autocomplete="off">
  </div>
  <nav id="menue" aria-label="Hauptmenü"></nav>
  <div class="leistenfuss">
    <button type="button" class="haupt" id="btn-hochladen">HTML hochladen</button>
    <button type="button" class="still" id="btn-anlegen">Leeren Menüpunkt anlegen</button>
  </div>
</aside>
<div id="schleier"></div>
<main>
  <header class="kopf">
    <button type="button" class="symbol" id="btn-menue" aria-label="Menü ein- oder ausblenden" title="Menü ein- oder ausblenden" aria-controls="seitenleiste">
      <svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    </button>
    <nav id="pfad" aria-label="Sie sind hier"></nav>
    <div class="aktionen" id="aktionen" hidden>
      <button type="button" class="symbol" id="btn-vollbild" data-nur-datei><svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg><span>Vollbild</span></button>
      <a class="symbol" id="btn-tab" target="_blank" data-nur-datei><svg viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg><span>Neuer Tab</span></a>
      <button type="button" class="symbol" id="btn-bearbeiten"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg><span>Bearbeiten</span></button>
      <button type="button" class="symbol gefahr" id="btn-loeschen"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg><span>Löschen</span></button>
    </div>
  </header>
  <div id="buehne"></div>
</main>

<dialog id="dlg-neu" aria-labelledby="neu-titel">
  <form novalidate>
    <h2 id="neu-titel"></h2>
    <label class="feld" id="feld-datei">HTML-Datei
      <input type="file" name="datei" accept=".html,.htm,text/html">
    </label>
    <label class="feld">Menütitel
      <input type="text" name="titel" maxlength="<?= MAX_TITEL ?>" autocomplete="off">
    </label>
    <fieldset>
      <legend>Wo im Menü?</legend>
      <p class="hinweis">Vorhandenen Menüpunkt auswählen oder einen neuen Namen eintippen. Leer lassen für das Hauptmenü.</p>
      <div id="ebenen"></div>
      <button type="button" class="still" id="btn-ebene">Weitere Unterebene</button>
    </fieldset>
    <p class="vorschau" id="vorschau" aria-live="polite"></p>
    <p class="fehler" role="alert"></p>
    <div class="knoepfe">
      <button type="button" class="still" data-zu>Abbrechen</button>
      <button type="submit" class="haupt"></button>
    </div>
  </form>
</dialog>

<dialog id="dlg-bearbeiten" aria-labelledby="bearb-titel">
  <form novalidate>
    <h2 id="bearb-titel">Menüpunkt bearbeiten</h2>
    <label class="feld">Menütitel
      <input type="text" name="titel" maxlength="<?= MAX_TITEL ?>" autocomplete="off">
    </label>
    <label class="feld">Liegt unter <select name="eltern"></select></label>
    <label class="feld">Reihenfolge <select name="position"></select></label>
    <label class="feld"><span id="ersetzen-text"></span>
      <input type="file" name="datei" accept=".html,.htm,text/html">
    </label>
    <p class="fehler" role="alert"></p>
    <div class="knoepfe">
      <button type="button" class="still" data-zu>Abbrechen</button>
      <button type="submit" class="haupt">Speichern</button>
    </div>
  </form>
</dialog>

<dialog id="dlg-frage" aria-labelledby="frage-titel">
  <form method="dialog">
    <h2 id="frage-titel"></h2>
    <p id="frage-text"></p>
    <div class="knoepfe">
      <button value="nein" class="still" autofocus>Abbrechen</button>
      <button value="ja" class="haupt" id="frage-ja"></button>
    </div>
  </form>
</dialog>

<div id="meldung" role="status"></div>
<noscript>Bitte JavaScript einschalten.</noscript>
<script src="<?= $v('app.js') ?>"></script>
</body>
<?php endif ?>
</html>
