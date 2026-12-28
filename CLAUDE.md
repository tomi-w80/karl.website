# karl.website – Hinweise für Claude

Homepage für Karls Apps unter https://apps.karl-warnecke.de. Statische Seite,
gebaut mit Node ohne Abhängigkeiten. Sprache auf der Seite und im Chat: Deutsch.

## Pull Requests mergen

Thomas (der Betreiber) hat ausdrücklich erlaubt, dass Claude Pull Requests nach
`main` selbst mergt, damit Karl sich dafür nicht bei GitHub einloggen muss:

- Merge nur, wenn alle Prüfungen auf dem aktuellen Stand des PR grün sind
  (`test` und `image`) und es keinen Merge-Konflikt gibt.
- Ist eine Prüfung rot: nicht mergen, Fehler beheben oder Bescheid sagen.
- Merge-Methode: normaler Merge-Commit.
- Nach dem Merge baut GitHub Actions `ghcr.io/tomi-w80/karl.website:latest`,
  Watchtower aktualisiert den Container auf dem Server automatisch.

## Wichtige Befehle

- `npm test` – baut die Seite und prüft Seiten, Links und Apps
- `node build.mjs --strict` – bricht ab, solange Angaben mit „TODO“ beginnen
  oder Dateien fehlen (so baut auch das Docker-Image)
- `npm start` – lokale Vorschau mit sauberen Adressen

## Aufbau

- `content/site.json` – Impressum, Datenschutz, Avatar, Sprechblase (`news`)
- `content/apps.json` – nur die Apps, die auf der Seite erscheinen sollen
  (bewusst ausgewählt, nicht automatisch alle Repos)
- `content/songs.json` – Karls eigene Lieder für die Seite `/lieder`, Dateien in `src/media/lieder/`
- `src/media/apps/<id>/` – Icon, Screenshots, Promovideo je App
- `build.mjs` – erzeugt `dist/` (Startseite, Lieder, Impressum, Datenschutz, 404)
- Karls Notenatelier liegt im Repo `tomi-w80/karl.notenatelier` und läuft in einem eigenen
  Container. Der nginx-Proxy leitet `/notenatelier/` dorthin; hier gibt es nur Karte, Bilder und Video.
- `deploy/` – Docker Compose (Port 8089) und Beispiele für den nginx-Proxy

## Regeln

- Kein Tracking, keine Cookies, keine externen Schriften oder Skripte.
  Die Datenschutzerklärung muss zu dem passen, was die Seite und die Apps tun.
- Neue App: in jeder App prüfen, ob sie Daten an einen Server schickt, und
  das in `privacyNote` der App beschreiben.
- Higgsfield-Credits nur nach Rückfrage ausgeben.
