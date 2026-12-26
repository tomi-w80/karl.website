# Karls Notenatelier

Musik schreiben im Browser: https://apps.karl-warnecke.de/notenatelier/

Reine ES-Module ohne Pakete und ohne Bauschritt. `npm start` im Hauptordner startet die Vorschau,
`npm test` prüft Liedmodell, Handschrift, MIDI, PDF und die Offline-Dateiliste.

| Datei | Aufgabe |
| --- | --- |
| `js/app.js` | Oberfläche: Zeiger, Werkzeuge, Dialoge, Wiedergabe |
| `js/model.js` | Lied als JSON: Takte, Stimmen, Abschnitte, Taktart, Tonart |
| `js/layout.js` | Notensatz, erzeugt Zeichenbefehle für Bildschirm (`svg.js`) und PDF (`pdf.js`) |
| `js/ink.js`, `js/net.js` | kleines neuronales Netz für einzelne Zeichen (159 KB, läuft auf dem Gerät) |
| `js/recognize.js` | teilt Striche in Zeichen auf, findet Notenkopf, Hals, Balken und Akkorde |
| `js/audio.js` | Instrumente aus `klang/`, Mischer, WAV-Export |
| `js/store.js` | Lieder und Sicherungskopien in IndexedDB, letzter Stand sofort in Local Storage |
| `sw.js` | Offline-Betrieb. Bei Änderungen `CACHE` hochzählen, neue Dateien eintragen |

Die Lieder liegen nur im Browser und hängen an der Adresse der Seite. Zieht die App einmal um,
müssen alle vorher „Alle Lieder sichern“ benutzen und die Datei an der neuen Adresse öffnen.

## Quellen

- Notenzeichen: Bravura, Steinberg Media Technologies, SIL Open Font License 1.1
- Klavier: Salamander Grand Piano, Alexander Holm, CC BY 3.0 (gekürzt und als MP3 gespeichert)
- Weitere Instrumente: FluidR3 GM, Frank Wen, CC BY 3.0 in der Fassung von midi-js-soundfonts (gekürzt)
- Schriften: Hanken Grotesk und Old Standard, SIL Open Font License 1.1
- Handschrifterkennung: selbst trainiert mit dem Datensatz HOMUS (J. Calvo-Zaragoza, J. Oncina, 2014).
  Im Projekt liegen nur die Gewichte des Netzes, nicht die Zeichnungen.
