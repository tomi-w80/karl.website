// Dauerhafte Speicherung im Browser (IndexedDB). Zusätzlich liegt der jeweils letzte Stand
// sofort in localStorage, damit auch beim plötzlichen Schließen nichts verloren geht.
let db = null;
const DRAFT = 'notenatelier.entwurf';
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

export async function open() {
  if (db) return db;
  const r = indexedDB.open('karls-notenatelier', 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('songs', { keyPath: 'id' });
    r.result.createObjectStore('backups', { keyPath: 'key' }).createIndex('song', 'song');
  };
  db = await req(r);
  db.onversionchange = () => { db.close(); db = null; };
  db.onclose = () => { db = null; };
  navigator.storage?.persist?.().catch(() => {});
  return db;
}
const os = async (name, mode = 'readonly') => (await open()).transaction(name, mode).objectStore(name);
async function write(name, fn) {
  const t = (await open()).transaction(name, 'readwrite');
  fn(t.objectStore(name));
  await new Promise((ok, no) => { t.oncomplete = ok; t.onerror = () => no(t.error); t.onabort = () => no(t.error); });
}

export const list = async () => (await req((await os('songs')).getAll())).sort((a, b) => b.modified - a.modified);
export const get = async (id) => req((await os('songs')).get(id));
export const put = (song) => write('songs', (s) => s.put(song));
export async function remove(id) {
  await write('songs', (s) => s.delete(id));
  const own = await backups(id);
  await write('backups', (s) => own.forEach((b) => s.delete(b.key)));
  if (draft()?.id === id) clearDraft();
}

// Sicherungskopien: von Hand beliebig, automatische höchstens 10 je Lied
export const backups = async (id) => (await req((await os('backups')).index('song').getAll(id))).sort((a, b) => b.time - a.time);
export async function backup(song, auto = false) {
  const time = Date.now(), key = `${song.id}-${time}`;
  await write('backups', (s) => s.put({ key, song: song.id, time, auto, data: JSON.parse(JSON.stringify(song)) }));
  const old = (await backups(song.id)).filter((b) => b.auto).slice(10);
  if (old.length) await write('backups', (s) => old.forEach((b) => s.delete(b.key)));
}
export const removeBackup = (key) => write('backups', (s) => s.delete(key));

export function saveDraft(song) { try { localStorage.setItem(DRAFT, JSON.stringify(song)); return true; } catch { return false; } }
export function draft() { try { return JSON.parse(localStorage.getItem(DRAFT)); } catch { return null; } }
export function clearDraft() { try { localStorage.removeItem(DRAFT); } catch { /* egal */ } }

export function pref(key, value) {
  const k = 'notenatelier.' + key;
  try {
    if (value === undefined) return JSON.parse(localStorage.getItem(k));
    localStorage.setItem(k, JSON.stringify(value));
  } catch { return null; }
  return value;
}
