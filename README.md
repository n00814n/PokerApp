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
