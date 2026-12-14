import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameRoom } from '../server/game.js';

test('deux joueurs rejoignent le même salon et partagent l\'or', () => {
  const room = new GameRoom('TEST01');
  const alice = room.addPlayer('Alice').player;
  const bob = room.addPlayer('Bob').player;
  assert.equal(room.state().players.length, 2);
  assert.ok(room.placeTower(alice.id, 5, 5).ok);
  assert.equal(room.state().gold, 150);
  assert.ok(room.placeTower(bob.id, 6, 5).ok);
  assert.equal(room.state().gold, 100);
  assert.equal(room.state().towers.length, 2);
});

test('le salon refuse un cinquième joueur', () => {
  const room = new GameRoom('TEST02');
  for (let i = 0; i < 4; i++) assert.ok(room.addPlayer(`J${i}`).ok);
  assert.equal(room.addPlayer('J5').ok, false);
});

test('construction refusée sur le chemin, sur une tour et sans or', () => {
  const room = new GameRoom('TEST03');
  const player = room.addPlayer('Solo').player;
  assert.equal(room.placeTower(player.id, 3, 2).ok, false); // chemin
  assert.ok(room.placeTower(player.id, 3, 3).ok);
  assert.equal(room.placeTower(player.id, 3, 3).ok, false); // déjà une tour
  room.gold = 10;
  assert.equal(room.placeTower(player.id, 4, 3).ok, false); // pas assez d'or
});

test('une vague complète se simule côté serveur', () => {
  const room = new GameRoom('TEST04');
  const player = room.addPlayer('Solo').player;
  // Tours le long du chemin pour tenir la première vague.
  for (const [x, y] of [[4, 1], [8, 3], [12, 1], [16, 4]]) room.placeTower(player.id, x, y);
  room.gold = 0;
  assert.ok(room.startWave(player.id).ok);
  assert.equal(room.startWave(player.id).ok, false); // déjà en cours
  for (let i = 0; i < 3000 && room.waveActive; i++) room.tick(0.1);
  assert.equal(room.waveActive, false);
  assert.equal(room.state().enemies.length, 0);
});

test('un joueur inconnu ne peut ni construire ni lancer de vague', () => {
  const room = new GameRoom('TEST05');
  room.addPlayer('Alice');
  assert.equal(room.placeTower('intrus', 3, 3).ok, false);
  assert.equal(room.startWave('intrus').ok, false);
});

test('les types de tours ont leurs coûts et le givre ralentit', () => {
  const room = new GameRoom('TEST06');
  const player = room.addPlayer('Alice').player;
  room.gold = 500;
  assert.ok(room.placeTower(player.id, 10, 1, 'rapid').ok);
  assert.ok(room.placeTower(player.id, 12, 1, 'heavy').ok);
  assert.ok(room.placeTower(player.id, 4, 1, 'frost').ok);
  assert.equal(room.state().gold, 500 - 80 - 140 - 90);
  assert.equal(room.placeTower(player.id, 8, 1, 'inconnue').ok, false);
  assert.deepEqual(room.state().towers.map((t) => t.type), ['rapid', 'heavy', 'frost']);
  assert.ok(room.startWave(player.id).ok);
  let slowed = false;
  for (let i = 0; i < 600 && room.waveActive; i++) {
    room.tick(0.1);
    if (room.enemies.some((e) => e.slowTimer > 0)) slowed = true;
  }
  assert.ok(slowed, 'un ennemi aurait dû être ralenti par la tour de givre');
});

test('versus : chacun son plateau, envoi d\'ennemis et revenu', () => {
  const room = new GameRoom('VS0001', 'versus');
  const alice = room.addPlayer('Alice').player;
  const bob = room.addPlayer('Bob').player;
  assert.ok(room.placeTower(alice.id, 4, 1).ok);
  assert.equal(room.state().boards[alice.id].gold, 150);
  assert.equal(room.state().boards[bob.id].gold, 200);
  assert.equal(room.state().boards[bob.id].towers.length, 0);
  // Alice envoie un coureur à Bob : coût 25, revenu +3 par vague.
  assert.ok(room.sendEnemy(alice.id, 'runner').ok);
  assert.equal(room.state().boards[alice.id].gold, 125);
  assert.equal(room.state().boards[alice.id].income, 3);
  assert.equal(room.boards.get(bob.id).spawnQueue.length, 1);
  // Pas de lancement manuel en versus.
  assert.equal(room.startWave(alice.id).ok, false);
});

test('versus : vagues automatiques, élimination et vainqueur', () => {
  const room = new GameRoom('VS0002', 'versus');
  const alice = room.addPlayer('Alice').player;
  const bob = room.addPlayer('Bob').player;
  room.versusTimer = 0.1;
  room.tick(0.1);
  assert.equal(room.state().boards[alice.id].wave, 1);
  assert.ok(room.boards.get(bob.id).spawnQueue.length > 0);
  // Bob, sans défense et presque sans vies, se fait éliminer.
  room.boards.get(bob.id).lives = 1;
  room.boards.get(alice.id).lives = 99;
  for (let i = 0; i < 3000 && !room.winner; i++) room.tick(0.1);
  assert.equal(room.state().boards[bob.id].alive, false);
  assert.equal(room.winner, 'Alice');
});

test('amélioration jusqu\'au niveau 3 et revente à 70 %', () => {
  const room = new GameRoom('UP0001');
  const player = room.addPlayer('Alice').player;
  room.gold = 1000;
  assert.ok(room.placeTower(player.id, 4, 1, 'basic').ok); // 50
  assert.ok(room.upgradeTower(player.id, 4, 1).ok); // +50, niveau 2
  assert.ok(room.upgradeTower(player.id, 4, 1).ok); // +75, niveau 3
  assert.equal(room.state().towers[0].level, 3);
  assert.equal(room.state().gold, 1000 - 50 - 50 - 75);
  assert.equal(room.upgradeTower(player.id, 4, 1).ok, false); // niveau max
  const sold = room.sellTower(player.id, 4, 1);
  assert.ok(sold.ok);
  assert.equal(sold.refund, Math.floor(175 * 0.7));
  assert.equal(room.state().towers.length, 0);
  assert.equal(room.sellTower(player.id, 4, 1).ok, false); // plus de tour
});
