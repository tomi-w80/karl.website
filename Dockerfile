# Karls Apps – statische Homepage, gebaut mit Node.js, ausgeliefert von nginx (ohne Root-Rechte, Port 8080)
FROM node:22-alpine AS build
WORKDIR /site
COPY build.mjs ./
COPY content/ content/
COPY src/ src/
# --strict: bricht ab, solange Impressum/Datenschutz noch TODOs enthalten
RUN node build.mjs --strict

FROM nginxinc/nginx-unprivileged:1-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /site/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
