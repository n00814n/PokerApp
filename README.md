# Poker-Kasse

Web-App zum Verwalten von Poker-Chips, Nachkäufen und zur Abrechnung offener Spielschulden mit möglichst wenigen Überweisungen.

Die ganze App steckt in einer Datei (`index.html`) und speichert ihre Daten lokal im Browser (localStorage).

**Live:** https://n00814n.github.io/PokerApp/

## Auf dem iPad installieren

1. Den Link oben in Safari öffnen.
2. Auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen.
3. Die App startet danach wie eine normale App vom Home-Bildschirm, auch ohne Internet.

## Daten sichern

Unter „Verlauf“ → „Daten sichern“ lässt sich ein Backup (JSON-Datei) speichern und wieder laden.
Wichtig: Die Home-Bildschirm-App hat auf dem iPad einen eigenen Speicher, getrennt vom Safari-Tab.

## Dateien

- `index.html`: die komplette App
- `sw.js`, `manifest.webmanifest`, `icons/`: Offline-Start und App-Icon
- `fx3d.js`: 3D-Effekte (gebündelt aus `src/fx3d.js`)

## 3D-Version (Test-Branch `claude/project-thread-6f9j22`)

Diese Version ergänzt echte 3D-Effekte mit [Three.js](https://threejs.org) und der Physik-Bibliothek [cannon-es](https://github.com/pmndrs/cannon-es):

- 3D-Chipstapel beim Zählen (Spielende, Ausstieg, Nachkauf): Chips fallen bei „+“ auf den Stapel und werden bei „−“ abgehoben.
- 3D-Stapel bei „Chips im Spiel“ und ein drehender 3D-Chip im Chip-Set.
- Chip-Regen mit echter Physik, wenn die Abrechnung aufgeht und beim Speichern.
- Echtes 3D-Metall: Titel „Poker-Kasse“ als Goldschrift mit Prägekante (wandernde Glanzlichter, reagiert nach einem Tipp auf das Neigen des iPads), Goldring und goldener Strichkranz auf den Chips, Chrom-Knöpfe für + und −.
- Casino-Lichtumgebung für Spiegelungen und Bloom: helle Glanzpunkte strahlen leicht über.
- Vorberechnetes Metall (`src/metal.js`): Gold- und Silberprofil für Knöpfe, goldenes Pik, Münzstapel und Zier-Chips werden beim Start einmal in 3D gerendert und als Bilder eingesetzt. Ein Glanzstreifen folgt dem Neigen des Geräts (das iPad fragt beim ersten Tippen einmal nach Erlaubnis) und läuft beim Antippen über die Tasten.

Die Effekte stecken in `fx3d.js` (gebündelt aus `src/`). Die Titel-Schrift `src/cinzel-title.json` erzeugt `npm run font`. Fehlt WebGL oder die Datei, zeigt die App automatisch die bisherigen flachen Chips.

Neu bauen nach Änderungen an `src/fx3d.js`:

```
npm install
npm run build
```
