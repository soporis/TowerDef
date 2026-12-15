# Déployer TowerDef sur Debian + CasaOS

Objectif : le serveur de jeu tourne sur ton serveur Debian, accessible depuis ton téléphone Android (et ceux de tes adversaires), en HTTPS pour pouvoir installer la PWA.

## 1. Récupérer le projet sur le serveur

En SSH sur le serveur Debian :

```bash
cd /DATA/AppData   # ou le dossier que tu utilises pour tes applis CasaOS
git clone https://github.com/soporis/TowerDef.git
cd TowerDef
```

## 2. Lancer avec Docker

CasaOS installe Docker, donc rien d'autre à installer :

```bash
docker compose up -d --build
docker compose ps
curl http://localhost:3000/health
# {"ok":true,"game":"TowerDef",...}
```

Le conteneur redémarre tout seul (`restart: unless-stopped`), y compris après un redémarrage du serveur.

## 3. L'ajouter dans CasaOS (optionnel mais pratique)

CasaOS exige une **image avec tag** et ne sait pas construire depuis un `build:`. On construit donc d'abord l'image localement sur le serveur, avec le tag attendu par `docker-compose.casaos.yml` :

```bash
cd /DATA/AppData/TowerDef
docker build -t towerdef:latest .
```

Puis dans CasaOS : **App Store → Installation personnalisée → Importer**, et colle le contenu de **`docker-compose.casaos.yml`** tel quel (il référence `image: towerdef:latest`, sans `build:`). TowerDef apparaîtra comme une appli CasaOS, avec son port 3000, démarrable/arrêtable depuis l'interface. La seule variable d'environnement est `PORT=3000`, optionnelle.

Plus tard, une fois le fichier `.github/workflows/docker.yml` déposé manuellement dans le dépôt GitHub (l'intégration Muse n'a pas le droit d'ajouter un workflow) et la première image publiée, on pourra remplacer l'image par `ghcr.io/soporis/towerdef:latest` pour des mises à jour sans reconstruction locale. Tant que ce workflow n'est pas déposé, cette image GitHub n'existe pas : ne pas l'utiliser dans CasaOS.

À ce stade, le jeu est accessible sur ton réseau local : `http://IP-DU-SERVEUR:3000`. Tu peux déjà y jouer depuis ton téléphone en Wi-Fi.

## 4. HTTPS : nécessaire pour installer l'appli Android

L'installation PWA sur Android exige HTTPS (sauf localhost). Deux options :

### Option A — Nom de domaine + reverse proxy (recommandée)
1. Un sous-domaine, par exemple `towerdef.ton-domaine.fr`, ou un nom gratuit DuckDNS, pointant vers ton serveur.
2. Un reverse proxy qui gère le certificat Let's Encrypt automatiquement : **Nginx Proxy Manager** ou **Caddy**, tous deux installables depuis l'App Store CasaOS.
3. Dans le reverse proxy : `towerdef.ton-domaine.fr` → `http://localhost:3000`, certificat Let's Encrypt activé, et **désactiver la mise en tampon des réponses** pour le flux d'état du jeu (Server-Sent Events) : dans Nginx Proxy Manager, onglet Advanced, `proxy_buffering off;`.
4. Si le serveur est derrière ta box : rediriger les ports 80 et 443 vers le serveur.

### Option B — Tailscale
Installe Tailscale sur le serveur et le téléphone : le jeu est accessible via l'adresse Tailscale du serveur, sans ouvrir de port. Pratique pour jouer en famille, moins pour inviter des adversaires extérieurs.

## 5. Installer sur Android

Ouvre `https://towerdef.ton-domaine.fr` dans Chrome sur ton téléphone, puis **Installer l'application**. Icône sur l'écran d'accueil, plein écran, et tu partages simplement l'adresse + le code du salon à tes adversaires.

## Mettre à jour

```bash
cd /DATA/AppData/TowerDef
git pull
docker compose up -d --build
```

## Dépannage

- **Page blanche ou jeu figé** : vérifier `docker compose logs -f towerdef`.
- **État du jeu qui ne se met pas à jour derrière le reverse proxy** : c'est la mise en tampon des Server-Sent Events, voir `proxy_buffering off;` ci-dessus.
- **Port 3000 déjà pris** : changer le premier `3000` dans `docker-compose.yml` (par exemple `3010:3000`) et adapter le reverse proxy.
