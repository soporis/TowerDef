# TowerDef

Jeu sur le principe d'un **tower defence multijoueur**.

Défendez votre base contre des vagues d'ennemis en plaçant des tours le long du chemin. Jouez en coopération pour tenir le plus longtemps possible, ou en versus pour envoyer des vagues à vos adversaires et être le dernier debout.

> État actuel : **multijoueur coopératif et versus jouables** — salons 1 à 4 joueurs avec code d'invitation, simulation autoritaire côté serveur. En coop, or et vies partagés ; en versus, chacun sa base, vagues automatiques et envoi d'ennemis aux adversaires contre du revenu.

## Lancer le jeu

Aucune dépendance à installer, Node.js 22 ou plus suffit :

```bash
npm start
# puis ouvrir http://localhost:3000
```

Un joueur crée un salon et partage son code (par exemple `A3F9C1`) ; les autres le rejoignent depuis leur navigateur. Tout le monde voit la même partie en temps réel et peut construire ou lancer la vague.

## Version Android native (Godot, APK)

Le dossier [`godot/`](godot/README.md) contient un portage solo du jeu sur le moteur Godot 4.5. Un workflow GitHub Actions compile automatiquement l'APK Android à installer sur le téléphone, sans serveur.

## Version Android (PWA installable)

TowerDef est une PWA : sur Android, ouvrez l'adresse du serveur dans Chrome, puis **Installer l'application** (bouton dans la page ou menu ⋮ de Chrome). Vous obtenez une icône TowerDef sur l'écran d'accueil, un lancement en plein écran paysage, et le même multijoueur que sur ordinateur, sans passer par le Play Store. Il faut que le serveur soit accessible depuis le téléphone (même réseau Wi-Fi, ou serveur hébergé en HTTPS — l'installation PWA exige HTTPS ou localhost).

Alternatives pour un vrai APK : emballer cette PWA avec Capacitor ou une Trusted Web Activity (Bubblewrap) pour publier sur le Play Store, en réutilisant exactement ce code.

## Comment jouer

- Créez ou rejoignez un salon avec son code.
- Choisissez un type de tour (base 50 or, rapide 80, givre 90 qui ralentit, lourde 140), puis cliquez sur une case libre pour la placer avec l'or commun.
- Cliquez sur **Lancer la vague** pour faire arriver les ennemis.
- Les tours tirent automatiquement sur l'ennemi le plus avancé à portée.
- Chaque ennemi éliminé rapporte de l'or. Chaque ennemi qui atteint la base fait perdre une vie.
- Les vagues deviennent plus fortes à chaque manche. Survivez le plus longtemps possible !

## Modes multijoueur prévus

### Coopération
2 à 4 joueurs défendent la même base, avec un trésor commun ou individuel, des rôles complémentaires (tours lourdes, tours de ralentissement, soutien) et des vagues synchronisées par le serveur.

### Versus
Chaque joueur défend sa propre base. L'or gagné peut servir à construire ses tours **ou** à envoyer des ennemis supplémentaires chez les adversaires. Dernier joueur en vie gagne.

## Structure du projet

```
TowerDef/
├── public/          # Prototype jouable dans le navigateur
│   ├── index.html
│   ├── style.css
│   └── game.js      # Client multijoueur : affiche l'état du serveur, envoie des intentions
├── server/
│   ├── index.js     # Serveur sans dépendance : salons, API, diffusion d'état (SSE)
│   └── game.js      # Simulation autoritaire d'une partie coopérative
├── src/
│   └── logic.js     # Règles pures et testables : tours, ennemis, vagues
├── test/
│   └── logic.test.js
└── docs/
    ├── gameplay.md
    └── architecture-multijoueur.md
```

## Tests

```bash
npm test
```

## Feuille de route

- [x] Prototype jouable : grille, chemin, tours, vagues, or et vies
- [x] Multijoueur coopératif : salons avec code, 1 à 4 joueurs, serveur autoritaire
- [x] Mode versus : chacun sa base, vagues automatiques toutes les 25 s, envoi d'ennemis aux adversaires (fantassin 15 or, coureur 25, blindé 60) qui augmente le revenu par vague, dernier survivant gagne
- [x] Règles de jeu isolées et testées (`src/logic.js`)
- [x] Plusieurs types de tours : base, rapide, lourde, givre qui ralentit (zone à venir)
- [ ] Plusieurs types d'ennemis (rapide, blindé, volant, boss)
- [x] Amélioration des tours jusqu'au niveau 3 (dégâts et portée augmentés, givre plus fort) et revente à 70 % de l'investissement
- [x] Version Android installable (PWA : icône, plein écran, service worker)
- [x] Version Android native en APK avec Godot (solo)
- [ ] Comptes joueurs, classement, parties classées
- [ ] Sons, animations et équilibrage

## Licence

À définir.
