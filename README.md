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
- `fx3d.v4.js`: 3D-Effekte (gebündelt aus `src/fx3d.js`). Passt eine neue Fassung nicht mehr zur alten Seite, bekommt sie eine neue Nummer im Namen (`index.html`, `sw.js`, `package.json`).

## 3D-Version (Test-Branch `claude/project-thread-6f9j22`)

Diese Version ergänzt echte 3D-Effekte mit [Three.js](https://threejs.org) und der Physik-Bibliothek [cannon-es](https://github.com/pmndrs/cannon-es):

- 3D-Chipstapel beim Zählen (Spielende, Ausstieg, Nachkauf): Chips fallen bei „+“ auf den Stapel und werden bei „−“ abgehoben.
- 3D-Stapel bei „Chips im Spiel“ und ein drehender 3D-Chip im Chip-Set.
- Chip-Regen mit echter Physik, wenn die Abrechnung aufgeht und beim Speichern.
- Lebendiges Chrom: Titel, Pik, Gold-Tasten, Silber-Knöpfe, Summenrahmen und Münzen spiegeln alle dasselbe Fotostudio (`src/studio.js`) mit harter Horizontlinie und hellen Lichtleisten. Die Tasten berechnet ein Shader pro Pixel als polierte Barren mit geschliffener Fase und schrägen Lichtstreifen (`src/chrome.js`), die Beschriftung bleibt normales HTML in einer eigenen Ebene darüber.
- Bewegung (`src/tilt.js`): Neigen, Maus, Scrollen und Antippen laufen über eine gemeinsame gedämpfte Feder mit der vollen Bildrate des Displays. Steht alles still, wird nichts gezeichnet. iPhone und iPad fragen beim ersten Tippen einmal nach Erlaubnis. Bei „Bewegung reduzieren“ gibt es nur Standbilder.
- Goldring und goldener Strichkranz auf den Chips, Bloom: helle Glanzpunkte strahlen leicht über.

Die Effekte stecken in `fx3d.v4.js` (gebündelt aus `src/`). Die Titel-Schrift `src/cinzel-title.json` erzeugt `npm run font`. Fehlt WebGL oder die Datei, zeigt die App automatisch die bisherigen flachen Chips.

Neu bauen nach Änderungen an `src/fx3d.js`:

```
npm install
npm run build
```
