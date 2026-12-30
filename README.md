# Karls Apps – apps.karl-warnecke.de

Homepage für Karls Apps. Statische Website (HTML + CSS, keine Cookies, keine fremden Server, kein JavaScript),
gebaut aus zwei JSON-Dateien und ausgeliefert als Docker-Image hinter dem nginx-Proxy auf dem eigenen Server.

- **Betrieb auf dem Server:** [`deploy/README.md`](deploy/README.md)

## Was steht wo?

| Datei | Inhalt |
| --- | --- |
| `content/apps.json` | **Die Auswahl der Apps.** Nur was hier steht, erscheint auf der Homepage – in dieser Reihenfolge. |
| `content/site.json` | Texte über Karl, Avatar, Impressum- und Datenschutzangaben |
| `src/media/` | Avatar, App-Icons, Screenshots, Promovideos |
| `src/assets/` | Gestaltung (`site.css`) und Schrift (Bricolage Grotesque, liegt lokal – kein Google Fonts) |
| `build.mjs` | baut `dist/` aus `content/` und `src/` (nur Node.js, keine Pakete) |
| `tests/check.mjs` | prüft die gebauten Seiten |
| `tools/app-screenshots.cjs` | macht neue Handy-Screenshots vom Lebenssimulator |
| `deploy/` | nginx im Container, Docker Compose, Beispielkonfiguration für den nginx-Proxy |

## Lokal ansehen

```sh
npm start        # baut und startet die Vorschau auf http://localhost:8080
npm test         # prüft alle Seiten
```

## Impressum und Datenschutz

Impressum und Datenschutz stehen in `content/site.json` (`impressum`, `privacy`). Steht dort ein Wert,
der mit `TODO` beginnt, bricht der Docker-Build absichtlich ab – so geht keine Seite ohne gültiges
Impressum online. Ändert sich etwas am Server (z. B. ein gemieteter Server statt eigenem), dort anpassen.

## Eine App hinzufügen

Eintrag in `content/apps.json` ergänzen, Bilder nach `src/media/apps/<id>/` legen:

```jsonc
{
  "id": "meine-app",                  // nur a-z, 0-9 und -
  "name": "Meine App",
  "version": "Version 1",             // optional
  "tagline": "Ein Satz, worum es geht.",
  "summary": "Zwei, drei Sätze für die App-Karte.",
  "features": ["…", "…"],             // optional
  "platforms": ["Browser"],           // optional
  "url": "https://…",                 // wo die App läuft
  "offline": false,                   // optional: nur setzen, wenn die App immer Internet braucht
  "source": "https://github.com/…",   // optional
  "icon": "media/apps/meine-app/icon.png",
  "theme": { "background": "#123456", "accent": "#abcdef", "text": "#ffffff" },
  "screenshots": [{ "src": "media/apps/meine-app/screen-1.jpg", "alt": "Was man sieht" }],
  "privacyNote": "optional: was die App speichert (erscheint in der Datenschutzerklärung)",
  "promo": {                          // optional: eigener Video-Bereich, die unterste App in der Liste zuerst
    "title": "Was ist neu?",
    "text": "…",
    "video": "media/apps/meine-app/promo.mp4",
    "poster": "media/apps/meine-app/promo-poster.jpg"
  },
  "morePromos": [{ "title": "…", "text": "…", "video": "…", "poster": "…" }]   // optional: weitere Videos dieser App, darunter
}
```

Screenshots am besten 390 × 844 Pixel (oder doppelt so groß) im Hochformat.

## Karls Lieder

Die Seite `/lieder` entsteht aus `content/songs.json`. Neues Lied: MP3 (aus dem Notenatelier, etwa −15 LUFS)
und quadratisches Cover nach `src/media/lieder/` legen und in `songs` eintragen. `lyrics`, `links` und `note` sind optional.
Mit `video` und `poster` steht statt des Covers das Video da. Geänderte Tondateien und Videos brauchen einen neuen Namen (Cache).

**Rechte:** Die Lieder sind von Karl Warnecke. Kopieren und Veröffentlichen nur mit Erlaubnis. Noten, Texte, Tondateien, Cover
und Videos in `src/media/lieder/` sowie das Video `src/media/apps/notenatelier/promo-ausstieg.mp4` gehören nicht zur GPL dieses Projekts.

## Avatar und Promovideo

- **Avatar:** Bild nach `src/media/` legen (quadratisch, mindestens 800 × 800) und in `content/site.json`
  unter `developer.avatar` eintragen. Aktuell: `media/karl-avatar.webp` (800 × 800, auf den Kreis zugeschnitten).
- **Video über alle Apps:** steht unter `tour` in `content/site.json` und kommt vor den Videos der einzelnen Apps.
- **Promovideo:** MP4 (H.264) nach `src/media/apps/lebenssimulator/promo.mp4` legen, dazu ein Standbild
  `promo-poster.jpg`. Das aktuelle Video (Version 23): animierter Hintergrund und Musik von Higgsfield,
  Screens und Texte mit ffmpeg darübergelegt. Fehlt das Video, zeigt die Homepage stattdessen „Das Video ist gerade in Arbeit“.
  Video unter ca. 30 MB halten, sonst wird das Repository schwer.
