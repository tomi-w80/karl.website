// Baut die Homepage aus content/*.json und src/ nach dist/ – ohne Pakete, nur Node.js.
//
//   node build.mjs            # bauen, offene TODOs nur melden
//   node build.mjs --strict   # bauen, bei offenen TODOs oder fehlenden Dateien abbrechen (Docker/CI)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'dist');
const strict = process.argv.includes('--strict');

const site = readJson('content/site.json');
const { apps } = readJson('content/apps.json');
const lieder = readJson('content/songs.json');

// ---------- Prüfungen ----------
const problems = [];
const todos = [];
findTodos(site, 'site.json', todos);
findTodos(apps, 'apps.json', todos);
findTodos(lieder, 'songs.json', todos);

const ids = new Set();
for (const app of apps) {
  for (const key of ['id', 'name', 'tagline', 'summary', 'url', 'icon', 'theme']) {
    if (!app[key]) problems.push(`apps.json: App "${app.id || app.name || '?'}" ohne Feld "${key}"`);
  }
  if (app.screenshotFormat && !['portrait', 'landscape'].includes(app.screenshotFormat))
    problems.push(`apps.json: ${app.id}.screenshotFormat muss "portrait" oder "landscape" sein`);
  if (!/^[a-z0-9-]+$/.test(app.id || '')) problems.push(`apps.json: id "${app.id}" darf nur a-z, 0-9 und - enthalten`);
  if (ids.has(app.id)) problems.push(`apps.json: id "${app.id}" kommt doppelt vor`);
  ids.add(app.id);
  for (const c of ['background', 'accent', 'text']) {
    if (!/^#[0-9a-f]{6}$/i.test(app.theme?.[c] || '')) problems.push(`apps.json: ${app.id}.theme.${c} muss eine Farbe wie #172b2c sein`);
  }
  for (const file of [app.icon, ...(app.screenshots || []).map((s) => s.src)]) {
    if (file && !exists(file)) problems.push(`Datei fehlt: src/${file}`);
  }
}
for (const s of lieder.songs) {
  if (!/^[a-z0-9-]+$/.test(s.id || '') || !s.title) problems.push(`songs.json: Lied "${s.id || s.title || '?'}" braucht id (a-z, 0-9, -) und title`);
  for (const file of [s.audio, s.cover, ...(s.video ? [s.video, s.poster] : [])]) if (!file || !exists(file)) problems.push(`songs.json: ${s.id}: Datei fehlt: src/${file}`);
}
if (!exists(site.developer.avatar)) problems.push(`Datei fehlt: src/${site.developer.avatar}`);

for (const t of todos) console.warn(`⚠ Noch auszufüllen: ${t}`);
for (const p of problems) console.error(`✗ ${p}`);
if (problems.length || (strict && todos.length)) {
  console.error(strict && todos.length ? '\nBuild abgebrochen: Impressum/Datenschutz sind noch nicht vollständig.' : '\nBuild abgebrochen.');
  process.exit(1);
}

// ---------- Hilfsfunktionen ----------
function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
}
function exists(rel) {
  return fs.existsSync(path.join(SRC, rel));
}
function findTodos(value, where, list) {
  if (typeof value === 'string') {
    if (/^TODO/.test(value)) list.push(`${where} → ${value}`);
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => findTodos(v, `${where}[${i}]`, list));
  } else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) if (!k.startsWith('_')) findTodos(v, `${where}.${k}`, list);
  }
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
const filled = (v) => typeof v === 'string' && v.trim() && !/^TODO/.test(v);
const host = (url) => { const u = new URL(url); return u.host + u.pathname.replace(/\/$/, ''); };
const YEAR = new Date().getFullYear();
const imp = site.impressum;
const email = filled(imp.email) ? imp.email : '';
// Neue Apps stehen in apps.json unten, ihr Video kommt deshalb zuerst
const promoApps = apps.filter((a) => a.promo).reverse();
const promoApp = promoApps[0];
// site.json → tour: Video über alle Apps, steht vor den Videos der einzelnen Apps
const promos = [...(site.tour?.video ? [{ id: 'tour', name: site.title, url: '#apps', promo: site.tour }] : []),
  // Weitere Videos einer App (morePromos) folgen direkt nach ihrem ersten
  ...promoApps.flatMap((a) => [a, ...(a.morePromos || []).map((promo, n) => ({ ...a, promo, nr: n + 2 }))])];

function layout({ title, description, body, page }) {
  const fullTitle = title ? `${title} – ${site.title}` : site.title;
  const nav =
    page === 'home'
      ? `<a href="#apps">Apps</a>${promos.length ? `<a href="#video">${promos.length > 1 ? 'Videos' : 'Video'}</a>` : ''}<a href="/lieder">Lieder</a><a href="#karl">Über mich</a>`
      : `<a href="/#apps">Apps</a><a href="/lieder"${page === 'lieder' ? ' aria-current="page"' : ''}>Lieder</a><a href="/#karl">Über mich</a>`;
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || site.description)}">
<meta name="theme-color" content="#f4f5ff">
<link rel="canonical" href="https://${site.domain}${page === 'home' ? '/' : `/${page}`}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || site.description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="https://${site.domain}/">
<meta property="og:image" content="https://${site.domain}/${apps[0]?.screenshots?.[0]?.src || site.developer.avatar}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/bricolage-grotesque-latin-standard-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/site.css">
<link rel="stylesheet" href="/assets/apps.css">
</head>
<body class="page-${page}">
<a class="skip" href="#inhalt">Zum Inhalt springen</a>
<header class="top">
  <a class="wordmark" href="/" aria-label="${esc(site.title)} – Startseite"><span class="wordmark-k" aria-hidden="true">K</span>${esc(site.title)}</a>
  <nav aria-label="Hauptmenü">${nav}</nav>
</header>
<main id="inhalt">
${body}
</main>
<footer class="foot">
  <p>© ${YEAR} ${esc(site.developer.fullName || site.developer.name)}</p>
  <nav aria-label="Rechtliches">
    <a href="/impressum">Impressum</a>
    <a href="/datenschutz">Datenschutz</a>
    ${site.links?.github ? `<a href="${esc(site.links.github)}" rel="noopener">GitHub</a>` : ''}
  </nav>
</footer>
</body>
</html>
`;
}

// ---------- Startseite ----------
function hero() {
  const d = site.developer;
  // Sprechblase: site.json → news, sonst die App mit Promovideo
  const bubble = site.news?.text
    ? `<a class="bubble" href="${esc(site.news.href || '#apps')}">${esc(site.news.text)}</a>`
    : promoApp
      ? `<a class="bubble" href="#video">Neu: ${esc(promoApp.name)} ${esc(promoApp.version || '')}</a>`
      : '';
  const first = apps[0];
  return `<section class="hero" aria-labelledby="hallo">
  <div class="hero-text">
    <h1 id="hallo">Hi, ich bin ${esc(d.name)}.</h1>
    <p class="lead">${esc(d.intro.replace(/^Hi, ich bin [^.]+\.\s*/, ''))}</p>
    <div class="actions">
      ${first ? `<a class="btn btn-go" href="${esc(first.url)}">${esc(first.name)} spielen</a>` : ''}
      <a class="btn btn-ghost" href="#apps">Alle Apps ansehen</a>
    </div>
  </div>
  <div class="hero-avatar">
    <img class="avatar" src="/${esc(d.avatar)}" alt="${esc(d.avatarAlt)}" width="420" height="420">
    ${bubble}
  </div>
</section>`;
}

const videoSection = () => promos.map(promoSection).join('\n');
function promoSection(promoApp, i) {
  const id = i ? `video-${promoApp.id}${promoApp.nr ? `-${promoApp.nr}` : ''}` : 'video';
  const p = promoApp.promo;
  const hasVideo = p.video && exists(p.video);
  const poster = p.poster && exists(p.poster) ? p.poster : '';
  const media = hasVideo
    ? `<video class="promo-video" controls preload="metadata" playsinline${poster ? ` poster="/${esc(poster)}"` : ''}>
        <source src="/${esc(p.video)}" type="video/mp4">
        <a href="/${esc(p.video)}">Video herunterladen</a>
      </video>`
    : `<div class="promo-soon">
        <div class="promo-soon-shots" aria-hidden="true">
          ${(promoApp.screenshots || []).map((s) => `<img src="/${esc(s.src)}" alt="" loading="lazy" width="390" height="844">`).join('')}
        </div>
        <p>Das Video zu ${esc(promoApp.version || 'der neuen Version')} ist gerade in Arbeit.<br>Bis dahin kannst du alles direkt selbst ausprobieren.</p>
        <a class="btn btn-go" href="${esc(promoApp.url)}">${esc(promoApp.name)} öffnen</a>
      </div>`;
  return `<section class="promo app-${esc(promoApp.id)}" id="${esc(id)}" aria-labelledby="${esc(id)}-titel">
  <div class="promo-head">
    <h2 id="${esc(id)}-titel">${esc(p.title)}</h2>
    <p>${esc(p.text)}${p.link ? ` <a href="${esc(p.link.href)}">${esc(p.link.text)}</a>` : ''}</p>
  </div>
  ${media}
</section>`;
}

function appCard(app) {
  // Hochformat (Handy) oder Querformat (z. B. Spiele im Landscape-Modus)
  const landscape = app.screenshotFormat === 'landscape';
  const [w, h] = landscape ? [844, 390] : [390, 844];
  const shots = (app.screenshots || [])
    .map((s) => `<li><img src="/${esc(s.src)}" alt="${esc(s.alt)}" loading="lazy" width="${w}" height="${h}"></li>`)
    .join('');
  return `<article class="app app-${esc(app.id)}" id="app-${esc(app.id)}" aria-labelledby="t-${esc(app.id)}">
  <div class="app-info">
    <div class="app-title">
      <img class="app-icon" src="/${esc(app.icon)}" alt="" width="72" height="72">
      <div>
        <h3 id="t-${esc(app.id)}">${esc(app.name)}</h3>
        ${app.version ? `<p class="app-version">${esc(app.version)}</p>` : ''}
      </div>
    </div>
    <p class="app-tagline">${esc(app.tagline)}</p>
    <p>${esc(app.summary)}</p>
    ${app.features?.length ? `<ul class="app-features">${app.features.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    ${app.platforms?.length ? `<ul class="app-platforms" aria-label="Plattformen">${app.platforms.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
    <div class="actions">
      <a class="btn btn-app" href="${esc(app.url)}">Im Browser öffnen</a>
      ${app.source ? `<a class="btn btn-app-ghost" href="${esc(app.source)}" rel="noopener">Quellcode</a>` : ''}
    </div>
    <details class="install">
      <summary>Auf dem Handy installieren</summary>
      <ol>
        <li>Öffne <a href="${esc(app.url)}">${esc(host(app.url))}</a> in Chrome.</li>
        <li>Tippe oben rechts auf ⋮ und dann auf <b>App installieren</b>.</li>
        <li>Die App liegt jetzt auf deinem Startbildschirm${app.offline === false ? '. Zum Spielen brauchst du Internet.' : ' und läuft auch ohne Internet.'}</li>
      </ol>
      <p>Auf dem iPhone: in Safari auf Teilen tippen, dann <b>Zum Home-Bildschirm</b>.</p>
    </details>
  </div>
  ${shots ? `<ul class="app-shots${landscape ? ' app-shots-landscape' : ''}" aria-label="Screenshots">${shots}</ul>` : ''}
</article>`;
}

function aboutSection() {
  const d = site.developer;
  return `<section class="about" id="karl" aria-labelledby="ueber">
  <img class="about-avatar" src="/${esc(d.avatar)}" alt="" width="160" height="160" loading="lazy">
  <div>
    <h2 id="ueber">Über mich</h2>
    ${d.about.map((p) => `<p>${esc(p)}</p>`).join('\n    ')}
    ${email ? `<p><a class="mail" href="mailto:${esc(email)}">${esc(email)}</a></p>` : ''}
  </div>
</section>`;
}

const home = layout({
  page: 'home',
  body: `${hero()}
${videoSection()}
<section class="apps" id="apps" aria-labelledby="apps-titel">
  <h2 id="apps-titel">Meine Apps</h2>
  ${apps.map(appCard).join('\n')}
  <p class="next-app">Die nächste App ist schon in Arbeit.</p>
</section>
${aboutSection()}`,
});

// ---------- Karls Lieder ----------
const songItem = (s) => `<article class="song${s.video ? ' song-film' : ''}" id="${esc(s.id)}" aria-labelledby="l-${esc(s.id)}">
  ${s.video ? `<video class="promo-video" controls preload="none" playsinline poster="/${esc(s.poster)}" src="/${esc(s.video)}" aria-label="Video zu ${esc(s.title)}"></video>` : `<img class="song-cover" src="/${esc(s.cover)}" alt="${esc(s.coverAlt)}" width="400" height="400">`}
  <div class="song-body">
    <h2 id="l-${esc(s.id)}">${esc(s.title)}</h2>
    <p>${esc(s.text)} Dauer ${esc(s.length)} Minuten.</p>
    <audio controls preload="none" src="/${esc(s.audio)}" aria-labelledby="l-${esc(s.id)}"></audio>
    ${s.lyrics?.length ? `<details class="song-lyrics"><summary>Liedtext</summary>${s.lyrics.map((v) => `<p>${v.map(esc).join('<br>')}</p>`).join('')}</details>` : ''}
    ${s.links?.length ? `<p class="song-links">${s.links.map((l) => `<a href="${esc(l.href)}">${esc(l.text)}</a>`).join('')}</p>` : ''}
    ${s.note ? `<p class="song-note">${esc(s.note)}</p>` : ''}
  </div>
</article>`;
const liederSeite = layout({
  page: 'lieder',
  title: lieder.title,
  description: 'Selbst komponierte Lieder von Karl zum Anhören und Ansehen, geschrieben im Notenatelier.',
  body: `<div class="songs">
<header class="songs-head">
<h1>${esc(lieder.title)}</h1>
<p class="lead">${esc(lieder.intro)}</p>
</header>
${lieder.songs.map(songItem).join('\n')}
${lieder.rights ? `<p class="songs-rights">${esc(lieder.rights)}</p>\n` : ''}</div>`,
});

// ---------- Impressum ----------
const todo = (v) => (filled(v) ? esc(v) : '<mark>fehlt noch</mark>');
const impressum = layout({
  page: 'impressum',
  title: 'Impressum',
  description: `Impressum von ${site.domain}`,
  body: `<article class="legal">
<h1>Impressum</h1>
<h2>${esc(imp.legalBasis || 'Angaben gemäß § 5 DDG')}</h2>
<p>${todo(imp.name)}<br>${todo(imp.street)}<br>${todo(imp.city)}${imp.country ? `<br>${esc(imp.country)}` : ''}</p>
<h2>Kontakt</h2>
<p>E-Mail: ${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : todo('')}${filled(imp.phone) ? `<br>Telefon: ${esc(imp.phone)}` : ''}${
  filled(imp.website) ? `<br>Website: <a href="${esc(imp.website)}">${esc(imp.website)}</a>` : ''
}</p>
${imp.project?.length ? `<h2>Über dieses Projekt</h2>\n${imp.project.map((p) => `<p>${esc(p)}</p>`).join('\n')}` : ''}
${
  filled(imp.contentResponsible)
    ? `<h2>Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV</h2><p>${esc(imp.contentResponsible)}</p>`
    : ''
}
<h2>Haftung für Links</h2>
<p>Diese Website enthält Links zu externen Websites, auf deren Inhalte wir keinen Einfluss haben. Für diese Inhalte ist der jeweilige Anbieter verantwortlich. Werden uns Rechtsverletzungen bekannt, entfernen wir solche Links umgehend.</p>
<h2>Urheberrecht</h2>
<p>Texte, Bilder, Lieder, Videos und Apps auf dieser Website hat ${esc(site.developer.fullName || site.developer.name)} erstellt, soweit nicht anders angegeben. Der Quellcode der Apps steht auf GitHub unter der dort genannten Lizenz.</p>
</article>`,
});

// ---------- Datenschutz ----------
const pv = site.privacy;
const days = Number(pv.logRetentionDays) || 7;
const datenschutz = layout({
  page: 'datenschutz',
  title: 'Datenschutz',
  description: `Datenschutzerklärung von ${site.domain}`,
  body: `<article class="legal">
<h1>Datenschutz</h1>
<p class="legal-lead">Kurz gesagt: Diese Website setzt keine Cookies, nutzt keine Analyse- oder Werbedienste und lädt nichts von fremden Servern. Schriften, Bilder und Videos liegen auf unserem eigenen Server.</p>

<h2>Verantwortlich</h2>
<p>${todo(imp.name)}<br>${todo(imp.street)}<br>${todo(imp.city)}<br>E-Mail: ${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : todo('')}</p>

<h2>Server und Logfiles</h2>
<p>${
    filled(pv.hostingProvider)
      ? `Die Website läuft auf einem Server bei ${esc(pv.hostingProvider)}. Mit dem Anbieter besteht ein Vertrag zur Auftragsverarbeitung nach Art. 28 DSGVO.`
      : 'Die Website läuft auf einem eigenen Server, den wir selbst betreiben.'
  } Die Verbindung ist per HTTPS verschlüsselt.</p>
<p>Bei jedem Aufruf speichert der Webserver automatisch:</p>
<ul>
  <li>deine IP-Adresse${pv.ipAnonymized ? ' – nur gekürzt (bei IPv4 ohne den letzten Zahlenblock, bei IPv6 nur die ersten 48 Bit), sodass sie dir nicht mehr zugeordnet werden kann' : ''},</li>
  <li>Datum und Uhrzeit des Aufrufs,</li>
  <li>die aufgerufene Seite und ob sie geladen werden konnte (Statuscode, übertragene Datenmenge),</li>
  <li>die Seite, von der du gekommen bist (Referrer),</li>
  <li>Browser und Betriebssystem (User-Agent).</li>
</ul>
<p>Das ist nötig, um die Seite auszuliefern, Fehler zu finden und Angriffe abzuwehren. Rechtsgrundlage ist unser berechtigtes Interesse an einem sicheren und funktionierenden Angebot (Art. 6 Abs. 1 lit. f DSGVO). Die Logfiles werden nach ${days} Tagen automatisch gelöscht und nicht an andere weitergegeben.</p>

<h2>Die Apps</h2>
<p>Die hier vorgestellten Apps betreiben wir ebenfalls selbst; für sie gilt diese Datenschutzerklärung entsprechend, auch für die Logfiles.</p>
<ul>
${apps
  .map(
    (a) =>
      `  <li><b>${esc(a.name)}</b> (${esc(host(a.url))}): ${esc(
        a.privacyNote ||
          'Spielstände und Einstellungen werden nur im Browser auf deinem Gerät gespeichert (Local Storage). Für den Offline-Modus legt die App ihre Dateien im Browser-Cache ab. Es gibt kein Konto, und nichts davon wird an den Server übertragen. Du kannst die Daten jederzeit löschen, indem du die Websitedaten im Browser löschst oder die App deinstallierst.',
      )}</li>`,
  )
  .join('\n')}
</ul>

<h2>E-Mail</h2>
<p>Wenn du uns eine E-Mail schreibst, verwenden wir deine Adresse und deine Nachricht nur, um dir zu antworten (Art. 6 Abs. 1 lit. b bzw. f DSGVO). Die E-Mail löschen wir, wenn die Sache erledigt ist und keine Aufbewahrungspflicht besteht.</p>

<h2>Links zu anderen Seiten</h2>
<p>Links zu GitHub oder anderen Websites sind normale Links. Erst wenn du einen anklickst, verbindet sich dein Browser mit dem anderen Anbieter; dann gilt dessen Datenschutzerklärung. GitHub ist ein Dienst der GitHub Inc. in den USA.</p>

<h2>Deine Rechte</h2>
<p>Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch gegen die Verarbeitung (Art. 21). Schreib uns dafür einfach eine E-Mail an ${email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : "die oben genannte Adresse"}.</p>
<p>Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren (Art. 77 DSGVO)${
    filled(pv.supervisoryAuthority) ? `, zuständig ist: ${esc(pv.supervisoryAuthority)}` : ''
  }.</p>

<p class="legal-date">Stand: ${esc(new Date(pv.lastUpdated).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
</article>`,
});

// ---------- 404 ----------
const notFound = layout({
  page: '404',
  title: 'Seite nicht gefunden',
  body: `<article class="legal notfound">
<h1>Diese Seite gibt es nicht.</h1>
<p>Vielleicht hat sich die Adresse geändert. Alle Apps findest du auf der Startseite.</p>
<p><a class="btn btn-go" href="/">Zur Startseite</a></p>
</article>`,
});

// ---------- App-Farben als CSS (keine Inline-Styles wegen Content-Security-Policy) ----------
const appsCss = apps
  .map(
    (a) =>
      `.app-${a.id}{--app-bg:${a.theme.background};--app-accent:${a.theme.accent};--app-text:${a.theme.text}}`,
  )
  .join('\n');

// ---------- Schreiben ----------
fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });
const write = (file, content) => fs.writeFileSync(path.join(OUT, file), content);
write('index.html', home);
write('lieder.html', liederSeite);
write('impressum.html', impressum);
write('datenschutz.html', datenschutz);
write('404.html', notFound);
write('assets/apps.css', appsCss + '\n');
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: https://${site.domain}/sitemap.xml\n`);
// Das Notenatelier läuft unter derselben Adresse, aber in einem eigenen Container
write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['', 'lieder', 'impressum', 'datenschutz', 'notenatelier/']
    .map((p) => `  <url><loc>https://${site.domain}/${p}</loc></url>`)
    .join('\n')}\n</urlset>\n`,
);
console.log(`✓ ${apps.length} App(s), gebaut nach dist/${todos.length ? ` – ${todos.length} TODO(s) offen` : ''}`);
