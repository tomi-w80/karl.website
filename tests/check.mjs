// Prüft die gebaute Homepage: alle Seiten da, alle lokalen Verweise vorhanden, keine kaputten Platzhalter.
//   node tests/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const DIST = path.join(ROOT, 'dist');
execFileSync(process.execPath, [path.join(ROOT, 'build.mjs')], { stdio: ['ignore', 'ignore', 'inherit'] });

const { apps } = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/apps.json'), 'utf8'));
const errors = [];
const pages = ['index.html', 'lieder.html', 'impressum.html', 'datenschutz.html', '404.html'];

for (const page of pages) {
  const file = path.join(DIST, page);
  if (!fs.existsSync(file)) {
    errors.push(`${page} fehlt`);
    continue;
  }
  const html = fs.readFileSync(file, 'utf8');
  if (/undefined|\[object Object\]|NaN/.test(html)) errors.push(`${page}: enthält undefined/NaN`);
  if (/\sstyle="|<script|<style/.test(html)) errors.push(`${page}: Inline-Style/Skript verstößt gegen die Content-Security-Policy`);
  if (!html.includes('href="/impressum"') || !html.includes('href="/datenschutz"'))
    errors.push(`${page}: Link zu Impressum oder Datenschutz fehlt`);
  for (const [, ref] of html.matchAll(/(?:src|href|poster)="(\/[^"#?]*)"/g)) {
    if (ref === '/' || ref === '/lieder' || ref === '/impressum' || ref === '/datenschutz') continue;
    if (!fs.existsSync(path.join(DIST, ref))) errors.push(`${page}: Verweis auf ${ref}, die Datei gibt es nicht`);
  }
}

const index = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
for (const app of apps) {
  if (!index.includes(`id="app-${app.id}"`)) errors.push(`App ${app.id} fehlt auf der Startseite`);
  if (!index.includes(`href="${app.url}"`)) errors.push(`App ${app.id}: Link ${app.url} fehlt`);
}
for (const [, id] of index.matchAll(/href="#([^"]+)"/g)) if (!index.includes(`id="${id}"`)) errors.push(`Startseite: Sprungziel #${id} gibt es nicht`);
const { songs } = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/songs.json'), 'utf8')), lieder = fs.readFileSync(path.join(DIST, 'lieder.html'), 'utf8');
for (const s of songs) if (!lieder.includes(`id="${s.id}"`) || !lieder.includes(`src="/${s.audio}"`) || (s.video && !lieder.includes(`src="/${s.video}"`))) errors.push(`Lied ${s.id} fehlt auf /lieder`);
for (const [, id] of lieder.matchAll(/href="\/#([^"]+)"/g)) if (!index.includes(`id="${id}"`)) errors.push(`Lieder: Sprungziel /#${id} gibt es nicht`);
const datenschutz = fs.readFileSync(path.join(DIST, 'datenschutz.html'), 'utf8');
for (const app of apps) if (!datenschutz.includes(app.name)) errors.push(`Datenschutz erwähnt App ${app.name} nicht`);

if (errors.length) {
  for (const e of errors) console.error('✗', e);
  process.exit(1);
}
console.log(`✓ ${pages.length} Seiten, ${apps.length} App(s) geprüft`);
