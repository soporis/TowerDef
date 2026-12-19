# TowerDef — version Godot (APK Android)

Portage du tower defense sur le moteur **Godot 4.5**, en mode solo, pour obtenir une vraie application Android (APK) qui fonctionne sans serveur ni connexion.

![Capture](../docs/godot-capture.png)

## Contenu

- Même carte (chemin en S, 18 × 12 cases), mêmes règles que la version web (`src/logic.js`) :
  4 tours (base, rapide, givre qui ralentit, lourde), 4 ennemis (fantassin, coureur, blindé, boss toutes les 10 vagues),
  PV +18 % par vague, bonus de fin de vague, amélioration jusqu'au niveau 3, revente à 70 %.
- Commandes tactiles : choisir une tour à droite, toucher une case libre pour construire,
  toucher une tour pour l'améliorer ou la vendre.
- Vitesse x1 / x2, record de vague sauvegardé sur le téléphone.

## Fichiers

```
godot/
├── project.godot
├── export_presets.cfg     # Préréglage d'export Android (com.soporis.towerdef)
├── scenes/main.tscn
├── scripts/
│   ├── logic.gd           # Règles pures (portage de src/logic.js)
│   ├── game_state.gd      # Simulation d'une partie (portage de server/game.js)
│   └── main.gd            # Dessin, toucher et interface
└── tests/test_logic.gd
```

## Obtenir l'APK

**Automatiquement** : le workflow GitHub Actions « APK Android (Godot) » compile l'APK à chaque push sur `main`
(onglet *Actions* → dernier run → artefact `TowerDef-apk`). Pousser un tag `v0.1.0` publie aussi l'APK dans une *Release*.

Sur le téléphone : télécharger l'APK, autoriser l'installation depuis cette source, puis installer.
C'est un APK signé avec une clé de debug, parfait pour l'installer soi-même ; pour le Play Store il faudra une clé de release.

**À la main** : ouvrir le dossier `godot/` dans Godot 4.5, installer les modèles d'export Android
(*Éditeur → Gérer les modèles d'export*), renseigner le SDK Android dans les paramètres de l'éditeur, puis *Projet → Exporter → Android*.

## Tests

```bash
godot --headless --path godot --import
godot --headless --path godot -s res://tests/test_logic.gd
```

## Suite possible

Le multijoueur (coop / versus) de la version web n'est pas encore porté : il faudrait soit parler au serveur Node existant
(HTTP + SSE), soit utiliser le réseau intégré de Godot.
