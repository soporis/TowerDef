# Architecture multijoueur

## Objectif

Passer du prototype solo actuel à des parties multijoueur en temps réel, sans triche possible depuis le navigateur.

## Principe retenu : serveur autoritaire

Le serveur simule la partie (ennemis, tirs, or, vies). Les navigateurs n'envoient que des **intentions** (« placer une tour ici », « lancer la vague », « envoyer un coureur chez le joueur 2 ») et affichent l'état reçu. Un client modifié ne peut donc pas s'inventer de l'or ou des vies.

```
Navigateur joueur 1 ─┐
Navigateur joueur 2 ─┼─ POST + SSE ─ Serveur de jeu (Node.js, sans dépendance)
Navigateur joueur 3 ─┘                ├─ Salons (coop / versus)
                                      ├─ Simulation par partie (tick fixe)
                                      └─ Règles partagées : src/logic.js
```

## Étapes

1. **Serveur statique** (fait) : `server/index.js` sert le client, endpoint `/health`.
2. **Salons coopératifs** (fait) : création de salon avec code d'invitation, 1 à 4 joueurs, or et vies partagés.
3. **Simulation serveur** (fait) : `server/game.js` simule la partie, tick de 10 fois par seconde, état diffusé aux joueurs en Server-Sent Events, intentions reçues en POST — aucune dépendance externe. Un passage en WebSocket reste possible si la latence le demande.
4. **Intentions validées** (fait) : le serveur vérifie chaque action (joueur du salon, or suffisant, case libre, vague en cours) avant de l'appliquer.
5. **Reconnexion** : un joueur qui perd sa connexion retrouve sa partie en cours.
6. **Mode versus** : chaque joueur sa base, envoi de vagues aux adversaires.
7. **Comptes et classement** : seulement après que coop et versus sont amusants à jouer.

## Points de vigilance

- Latence : afficher localement une prédiction simple (animations), mais garder le serveur comme référence.
- Équilibrage versus : les envois d'ennemis doivent être limités par vague pour éviter l'écrasement immédiat.
- Parties longues : sauvegarder l'état d'une partie pour pouvoir la reprendre après un redémarrage du serveur.
