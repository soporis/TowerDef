# TowerDef — image Docker pour CasaOS / Debian
# Étape 1 : générer les icônes PWA (elles ne sont pas versionnées en PNG)
FROM python:3-slim AS icons
RUN pip install --no-cache-dir pillow
WORKDIR /build
COPY scripts/generate-icons.py scripts/
COPY public/ public/
RUN python3 scripts/generate-icons.py

# Étape 2 : serveur de jeu, sans dépendance npm
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY server/ server/
COPY src/ src/
COPY public/ public/
COPY --from=icons /build/public/icons/ public/icons/
ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "server/index.js"]
