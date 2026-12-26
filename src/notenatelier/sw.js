// Offline-Betrieb. Alles kommt zuerst aus dem Speicher, damit die App auch bei schlechtem Netz sofort startet.
// Beim Bauen setzt build.mjs für DEV eine Prüfsumme ein: Ändert sich eine Datei, lädt der Browser die neue Fassung
// im Hintergrund, und sie gilt ab dem nächsten Öffnen. Klänge und Schriften liegen getrennt und bleiben erhalten.
const CACHE = 'notenatelier-DEV';
const STILL = 'notenatelier-klang-1';
const CORE = ['./', 'app.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-180.png',
  'fonts/hanken.woff2', 'fonts/oldstandard-bold.woff2', 'fonts/oldstandard.woff2', 'js/app.js', 'js/audio.js', 'js/demo.js', 'js/glyphs.js', 'js/ink.js', 'js/keys.js', 'js/layout.js', 'js/midi.js', 'js/model.js', 'js/net.js', 'js/pdf.js', 'js/recognize.js', 'js/store.js', 'js/svg.js', 'js/ui.js'];
const SOUNDS = {
  piano: 'A0 A1 A2 A3 A4 A5 A6 A7 C1 C2 C3 C4 C5 C6 C7 C8 Ds1 Ds2 Ds3 Ds4 Ds5 Ds6 Ds7 Fs1 Fs2 Fs3 Fs4 Fs5 Fs6 Fs7',
  guitar: 'Bb2 Bb3 Bb4 Bb5 Db3 Db4 Db5 Db6 E2 E3 E4 E5 G2 G3 G4 G5',
  bass: 'A1 Ab4 B0 Bb3 C3 D2 E1 Eb4 F3 G2',
  violin: 'Bb3 Bb4 Bb5 Bb6 Db4 Db5 Db6 E4 E5 E6 E7 G3 G4 G5 G6',
  cello: 'A2 A3 A4 A5 C2 C3 C4 C5 Eb2 Eb3 Eb4 Eb5 Gb2 Gb3 Gb4',
  flute: 'Ab4 Ab5 Ab6 B3 B4 B5 C7 D4 D5 D6 F4 F5 F6',
  organ: 'A5 Ab3 B4 Bb2 C2 C7 D6 Db4 E5 Eb3 F2 G6 Gb4',
  trumpet: 'Bb3 Bb4 Bb5 D6 Db4 Db5 E3 E4 E5 G3 G4 G5',
  drums: 'A2 Ab2 B2 Bb2 C2 C3 D2 Db2 Db3 Eb2 Eb3 F2 Gb2',
};
const SOUND_FILES = Object.entries(SOUNDS).flatMap(([i, l]) => l.split(' ').map((n) => `klang/${i}_${n}.mp3`));

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('notenatelier-') && k !== CACHE && k !== STILL) await caches.delete(k);
    await self.clients.claim();
  })());
  // Alle Klänge im Hintergrund laden, damit auch neue Instrumente offline spielen. Nicht darauf warten.
  loadSounds();
});
let loading = null;
const loadSounds = () => (loading ??= (async () => {
  const c = await caches.open(STILL);
  for (const u of SOUND_FILES) if (!(await c.match(u))) await c.add(u).catch(() => {});
  loading = null;
})());
self.addEventListener('message', (e) => { if (e.data === 'klang') e.waitUntil(loadSounds()); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(new URL('./', location).pathname)) return;
  e.respondWith((async () => {
    const get = async (k) => (await caches.open(k)).match(e.request, { ignoreSearch: true });
    const old = (await get(CACHE)) || (await get(STILL));
    if (old) return old;
    const r = await fetch(e.request);
    if (r.status === 200 && url.pathname.includes('/klang/')) (await caches.open(STILL)).put(e.request, r.clone());
    return r;
  })());
});
