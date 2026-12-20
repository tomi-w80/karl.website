# Karls Apps auf dem eigenen Server

Ziel: Die Homepage läuft unter **https://apps.karl-warnecke.de** hinter dem nginx-Proxy und aktualisiert sich selbst.

```
Änderung auf main ──► GitHub Actions: prüfen + Image bauen ──► ghcr.io/tomi-w80/website-karl:latest
                                                                  │
Server: Watchtower prüft alle 5 Minuten ◄─────────────────────────┘
        └─► startet den Container mit dem neuen Image neu
Internet ──► nginx-Proxy (HTTPS, Log mit gekürzter IP) ──► 127.0.0.1:8089 ──► Container website-karl
```

## Einmalige Einrichtung

### 1. DNS
Beim Domain-Anbieter von karl-warnecke.de einen **A-Record** (und ggf. AAAA) anlegen:
`apps.karl-warnecke.de` → IP-Adresse des Servers.

### 2. Image öffentlich machen
Nach dem ersten erfolgreichen GitHub-Actions-Lauf auf GitHub unter *Packages → website-karl →
Package settings* die Sichtbarkeit auf **Public** stellen. (Sonst braucht der Server `docker login ghcr.io`.)

### 3. Container starten

```sh
mkdir -p /root/docker/website-karl && cd /root/docker/website-karl
curl -fsSL -o docker-compose.yml https://raw.githubusercontent.com/tomi-w80/website-karl/main/deploy/docker-compose.yml
docker compose up -d
curl -s http://127.0.0.1:8089/healthz   # ok
```

Port 8089, damit es nicht mit dem Lebenssimulator (8088) kollidiert. Anderer Port: `APP_PORT=8090` in eine
`.env` neben der Compose-Datei. Läuft auf dem Server schon ein Watchtower mit
`WATCHTOWER_LABEL_ENABLE=true` (z. B. vom Lebenssimulator), kann der `watchtower`-Block in der Compose-Datei weg.

### 4. nginx-Proxy

Die Dateien liegen in `deploy/nginx-proxy/`. Reihenfolge beachten – erst das Zertifikat, dann die Seite
(sonst findet nginx die Zertifikatsdateien nicht):

```sh
# 1. einmalig pro Server: Logformat mit gekürzter IP-Adresse
cp anonym-log.conf /etc/nginx/conf.d/anonym-log.conf
# 2. Zertifikat holen (DNS muss schon auf den Server zeigen)
certbot certonly --nginx -d apps.karl-warnecke.de
# 3. die Seite einrichten
cp apps.karl-warnecke.de.conf /etc/nginx/sites-available/
ln -s /etc/nginx/sites-available/apps.karl-warnecke.de.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
# 4. Logfiles nach 7 Tagen löschen
cp logrotate-karl-apps /etc/logrotate.d/karl-apps
```

Gibt es kein `sites-available`, die Datei nach `/etc/nginx/conf.d/` legen.

**Nginx Proxy Manager statt nginx?** Proxy Host anlegen: Domain `apps.karl-warnecke.de`, Scheme `http`,
Forward Hostname/IP = IP des Docker-Servers (nicht `127.0.0.1`, das ist im NPM-Container er selbst),
Port `8089`, SSL mit Let's Encrypt und „Force SSL“. In der `.env` dann `APP_BIND=0.0.0.0` oder die
Server-IP setzen. Die IP-Kürzung muss dort über `/data/nginx/custom/http_top.conf` (Inhalt von
`anonym-log.conf`) eingerichtet werden; ansonsten in der Datenschutzerklärung `ipAnonymized` auf `false` setzen.

### 5. Datenschutz passend halten

Die Datenschutzerklärung beschreibt, was der Server tut. Wenn du etwas änderst, `content/site.json →
privacy` anpassen:

- `logRetentionDays`: wie lange Logs bleiben (logrotate: `rotate 7` = 7 Tage)
- `ipAnonymized`: ob das Logformat `anonymized` verwendet wird
- Die Datenschutzerklärung gilt laut Text auch für die vorgestellten Apps. Für
  `lebenssimulator.warnecke.cloud` daher im Proxy ebenfalls `access_log … anonymized;` und logrotate
  mit 7 Tagen einrichten.

## Updates

Nichts zu tun: Änderung auf `main` → GitHub Actions baut das Image → Watchtower holt es innerhalb von 5 Minuten.
Sofort: `cd /root/docker/website-karl && docker compose pull && docker compose up -d`.
