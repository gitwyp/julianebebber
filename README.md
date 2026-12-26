# Lernportal

Website zum Hochladen, Ordnen und Anzeigen eigenständiger HTML-Lernseiten.
Menü mit Hauptebene und bis zu 10 Unterebenen. PHP + SQLite, keine weiteren Abhängigkeiten.

## Einrichten (all-inkl, per SSH)

1. Im KAS für die Subdomain **PHP 8.1 oder neuer** einstellen.
2. Im Ordner der Subdomain ausführen. Die vorhandene `.htaccess` mit dem Passwortschutz bleibt unberührt:

   ```bash
   git init && git remote add origin https://github.com/gitwyp/julianebebber.git && git fetch origin main && git checkout -b main --track origin/main
   ```

3. Die Subdomain öffnen. Falls etwas fehlt (z. B. Schreibrechte für `daten/`), steht es auf der Seite.

**Update:** im selben Ordner `git pull --ff-only origin main`. Inhalte und Menü bleiben erhalten.

**Backup:** Den Ordner `daten/` herunterladen. Er enthält alle Lernseiten und das Menü und kommt nie ins Repository.

## Wichtig

Das Portal hat keine eigene Anmeldung: Wer die Seite öffnen kann, darf auch hochladen und löschen.
Es muss deshalb immer hinter einem Passwortschutz liegen.

## Tests

Laufen bei jedem Push auf GitHub (`.github/workflows/test.yml`) mit PHP und Apache.
