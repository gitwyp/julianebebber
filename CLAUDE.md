# Hinweise für Claude

- Antworten auf Deutsch, wenige Schritte auf einmal. Shell-Befehle als fertigen Copy-Block, möglichst ein Befehl.
- Am Ende jeder Antwort, die Code ändert, steht der Befehl zum Aktualisieren des Servers (`git pull --ff-only origin main` im Projektordner).
- **Dieses Repository ist öffentlich.** Keine Kontonamen, Serverpfade, Schlüssel, E-Mail-Adressen, Kundennamen oder Lerninhalte einchecken.
- Hosting: all-inkl, Apache. In der SSH-Konsole ist `php` = 7.4, deshalb `php85` (bzw. passende Version) schreiben.
- Die `.htaccess` im Hauptordner gehört dem Server (Passwortschutz) und darf nie ins Repository.
- Auf dem Server nichts selbst löschen; KAS-Einstellungen nur nach Rückfrage. `daten/` enthält die Inhalte der Nutzer.
- Nie nach Passwörtern, Tokens oder privaten Schlüsseln fragen.
