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
