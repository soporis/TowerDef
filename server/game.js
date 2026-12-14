// Simulation autoritaire d'une partie TowerDef, coopérative ou versus.
// Le serveur fait foi : les clients envoient des intentions, jamais l'état.

import { TOWER_TYPES, ENEMY_TYPES, waveComposition, enemyHp, waveBonus } from '../src/logic.js';

export const COLS = 18;
export const ROWS = 12;

// Chemin en S, en coordonnées de cases (même tracé que le prototype).
export const PATH = [];
for (let x = 0; x < COLS; x++) PATH.push([x, 2]);
for (let y = 3; y <= 6; y++) PATH.push([COLS - 1, y]);
for (let x = COLS - 2; x >= 0; x--) PATH.push([x, 6]);
for (let y = 7; y <= 10; y++) PATH.push([0, y]);
for (let x = 1; x < COLS; x++) PATH.push([x, 10]);

const pathSet = new Set(PATH.map(([x, y]) => `${x},${y}`));
const waypoints = PATH.map(([x, y]) => ({ x: x + 0.5, y: y + 0.5 }));

const ENEMY_STYLE = {
  grunt: { speed: 1.4, color: '#e4572e', radius: 0.32 },
  runner: { speed: 2.6, color: '#f2a03d', radius: 0.27 },
  tank: { speed: 0.8, color: '#8e44ad', radius: 0.42 },
  boss: { speed: 0.6, color: '#c0392b', radius: 0.55 },
};

// Versus : prix d'envoi d'un ennemi chez les adversaires, et revenu gagné par vague.
export const SENDABLE = {
  grunt: { cost: 15, income: 2 },
  runner: { cost: 25, income: 3 },
  tank: { cost: 60, income: 7 },
};
export const VERSUS_WAVE_INTERVAL = 25; // secondes entre deux vagues automatiques

let nextId = 1;

function newBoard() {
  return {
    gold: 200, lives: 20, wave: 0,
    towers: [], enemies: [], shots: [],
    spawnQueue: [], spawnTimer: 0, waveActive: false,
    income: 0, alive: true,
  };
}

function boardState(board) {
  return {
    gold: board.gold,
    lives: board.lives,
    wave: board.wave,
    waveActive: board.waveActive,
    income: board.income,
    alive: board.alive,
    towers: board.towers.map(({ id, type, cellX, cellY, x, y, owner }) => ({ id, type, cellX, cellY, x, y, owner })),
    enemies: board.enemies.map(({ id, type, x, y, hp, maxHp, color, radius }) => ({ id, type, x, y, hp, maxHp, color, radius })),
    shots: board.shots.map(({ x1, y1, x2, y2 }) => ({ x1, y1, x2, y2 })),
  };
}

export class GameRoom {
  constructor(id, mode = 'coop') {
    this.id = id;
    this.mode = mode === 'versus' ? 'versus' : 'coop';
    this.players = new Map(); // playerId -> { id, name }
    this.boards = new Map(); // versus : playerId -> plateau personnel
    this.board = newBoard(); // coop : plateau commun
    this.message = 'En attente de joueurs…';
    this.maxPlayers = 4;
    this.versusTimer = VERSUS_WAVE_INTERVAL;
    this.winner = null;
    // Accès directs au plateau coop, pratiques pour les tests et le débogage.
    for (const key of ['gold', 'lives', 'wave', 'towers', 'enemies', 'shots', 'spawnQueue', 'waveActive']) {
      Object.defineProperty(this, key, {
        get: () => this.board[key],
        set: (value) => { this.board[key] = value; },
      });
    }
  }

  addPlayer(name) {
    if (this.players.size >= this.maxPlayers) {
      return { ok: false, error: 'Salon complet (4 joueurs maximum).' };
    }
    const player = { id: `p${nextId++}`, name: String(name || 'Joueur').slice(0, 24) };
    this.players.set(player.id, player);
    if (this.mode === 'versus') this.boards.set(player.id, newBoard());
    this.message = `${player.name} a rejoint la partie.`;
    return { ok: true, player };
  }

  boardOf(playerId) {
    return this.mode === 'versus' ? this.boards.get(playerId) : this.board;
  }

  placeTower(playerId, x, y, type = 'basic') {
    const spec = TOWER_TYPES[type];
    if (!spec) return { ok: false, error: `Type de tour inconnu : ${type}` };
    if (!this.players.has(playerId)) return { ok: false, error: 'Joueur inconnu dans ce salon.' };
    const board = this.boardOf(playerId);
    if (!board.alive) return { ok: false, error: 'Vous êtes éliminé, vous ne pouvez plus construire.' };
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= COLS || y < 0 || y >= ROWS) {
      return { ok: false, error: 'Case hors de la grille.' };
    }
    if (pathSet.has(`${x},${y}`)) return { ok: false, error: 'Impossible de construire sur le chemin.' };
    if (board.towers.some((t) => t.cellX === x && t.cellY === y)) {
      return { ok: false, error: 'Il y a déjà une tour ici.' };
    }
    if (board.gold < spec.cost) return { ok: false, error: `Pas assez d'or : ${spec.name} coûte ${spec.cost}.` };
    board.gold -= spec.cost;
    board.towers.push({
      id: nextId++, type, cellX: x, cellY: y, x: x + 0.5, y: y + 0.5,
      cooldown: 0, owner: this.players.get(playerId).name,
    });
    return { ok: true };
  }

  startWave(playerId) {
    if (this.mode === 'versus') {
      return { ok: false, error: 'En versus, les vagues arrivent automatiquement.' };
    }
    if (!this.players.has(playerId)) return { ok: false, error: 'Joueur inconnu dans ce salon.' };
    if (this.lives <= 0) return { ok: false, error: 'Partie terminée.' };
    if (this.waveActive) return { ok: false, error: 'Une vague est déjà en cours.' };
    this.wave += 1;
    this.spawnQueue = waveComposition(this.wave);
    this.spawnTimer = 0;
    this.waveActive = true;
    this.message = `Vague ${this.wave} lancée par ${this.players.get(playerId).name} !`;
    return { ok: true };
  }

  sendEnemy(playerId, enemyType) {
    if (this.mode !== 'versus') return { ok: false, error: "L'envoi d'ennemis n'existe qu'en versus." };
    if (!this.players.has(playerId)) return { ok: false, error: 'Joueur inconnu dans ce salon.' };
    const offer = SENDABLE[enemyType];
    if (!offer) return { ok: false, error: `Ennemi non envoyable : ${enemyType}` };
    const board = this.boards.get(playerId);
    if (!board.alive) return { ok: false, error: 'Vous êtes éliminé.' };
    const opponents = [...this.boards.entries()].filter(([id, b]) => id !== playerId && b.alive);
    if (opponents.length === 0) return { ok: false, error: 'Aucun adversaire en vie à attaquer.' };
    if (board.gold < offer.cost) {
      return { ok: false, error: `Pas assez d'or : envoyer un ${ENEMY_TYPES[enemyType].name} coûte ${offer.cost}.` };
    }
    board.gold -= offer.cost;
    board.income += offer.income;
    for (const [, opponentBoard] of opponents) opponentBoard.spawnQueue.push(enemyType);
    this.message = `${this.players.get(playerId).name} envoie un ${ENEMY_TYPES[enemyType].name} à ses adversaires !`;
    return { ok: true };
  }

  tickBoard(board, dt) {
    if (board.spawnQueue.length > 0) {
      board.spawnTimer -= dt;
      if (board.spawnTimer <= 0) {
        board.spawnTimer = 0.8;
        const type = board.spawnQueue.shift();
        const base = ENEMY_TYPES[type];
        const style = ENEMY_STYLE[type];
        const hp = enemyHp(type, Math.max(board.wave, 1));
        board.enemies.push({
          id: nextId++, type, hp, maxHp: hp,
          speed: style.speed, color: style.color, radius: style.radius,
          reward: base.reward, damage: base.damage,
          x: waypoints[0].x - 1, y: waypoints[0].y, target: 0, progress: 0, slowTimer: 0, slowFactor: 1,
        });
      }
    }

    for (const enemy of board.enemies) {
      const wp = waypoints[enemy.target];
      if (!wp) continue;
      const dx = wp.x - enemy.x;
      const dy = wp.y - enemy.y;
      const dist = Math.hypot(dx, dy);
      const slowed = enemy.slowTimer > 0;
      if (slowed) enemy.slowTimer -= dt;
      const move = enemy.speed * (slowed ? enemy.slowFactor : 1) * dt;
      if (dist <= move) {
        enemy.x = wp.x; enemy.y = wp.y; enemy.target += 1; enemy.progress += dist;
      } else {
        enemy.x += (dx / dist) * move;
        enemy.y += (dy / dist) * move;
        enemy.progress += move;
      }
    }

    const arrived = board.enemies.filter((e) => e.target >= waypoints.length);
    for (const enemy of arrived) board.lives -= enemy.damage;
    board.enemies = board.enemies.filter((e) => e.target < waypoints.length);

    for (const tower of board.towers) {
      const spec = TOWER_TYPES[tower.type];
      tower.cooldown -= dt;
      if (tower.cooldown > 0) continue;
      const inRange = board.enemies
        .filter((e) => Math.hypot(e.x - tower.x, e.y - tower.y) <= spec.range)
        .sort((a, b) => b.progress - a.progress);
      if (inRange.length === 0) continue;
      const target = inRange[0];
      target.hp -= spec.damage;
      if (spec.slowFactor) {
        target.slowFactor = spec.slowFactor;
        target.slowTimer = Math.max(target.slowTimer, spec.slowDuration);
      }
      board.shots.push({ x1: tower.x, y1: tower.y, x2: target.x, y2: target.y, ttl: 0.12 });
      tower.cooldown = 1 / spec.fireRate;
    }

    const dead = board.enemies.filter((e) => e.hp <= 0);
    for (const enemy of dead) board.gold += enemy.reward;
    board.enemies = board.enemies.filter((e) => e.hp > 0);

    board.shots = board.shots.filter((s) => (s.ttl -= dt) > 0);
    if (board.lives <= 0) {
      board.lives = 0;
      board.alive = false;
    }
  }

  tick(dt) {
    if (this.mode === 'coop') {
      this.tickBoard(this.board, dt);
      if (this.waveActive && this.spawnQueue.length === 0 && this.enemies.length === 0) {
        this.waveActive = false;
        if (this.lives > 0) {
          const bonus = waveBonus(this.wave);
          this.gold += bonus;
          this.message = `Vague ${this.wave} terminée ! Bonus commun : ${bonus} or.`;
        }
      }
      if (this.lives <= 0) {
        this.message = `Partie terminée à la vague ${this.wave}. Créez un nouveau salon pour rejouer.`;
      }
      return;
    }

    // Versus : vagues automatiques synchronisées, revenu versé à chaque vague.
    const alivePlayers = [...this.boards.entries()].filter(([, b]) => b.alive);
    if (alivePlayers.length >= 2 && !this.winner) {
      this.versusTimer -= dt;
      if (this.versusTimer <= 0) {
        this.versusTimer = VERSUS_WAVE_INTERVAL;
        for (const [, board] of alivePlayers) {
          board.wave += 1;
          board.spawnQueue.push(...waveComposition(board.wave));
          board.gold += waveBonus(board.wave) + board.income;
        }
        this.message = `Vague ${alivePlayers[0][1].wave} pour tout le monde ! Revenus versés.`;
      }
    }
    for (const [playerId, board] of this.boards) {
      const wasAlive = board.alive;
      this.tickBoard(board, dt);
      if (wasAlive && !board.alive) {
        this.message = `${this.players.get(playerId).name} est éliminé !`;
      }
    }
    const survivors = [...this.boards.entries()].filter(([, b]) => b.alive);
    if (this.players.size >= 2 && survivors.length === 1 && !this.winner) {
      this.winner = this.players.get(survivors[0][0]).name;
      this.message = `🏆 ${this.winner} remporte la partie ! Créez un nouveau salon pour la revanche.`;
    }
  }

  state() {
    const base = {
      roomId: this.id,
      mode: this.mode,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name })),
      message: this.message,
      path: PATH,
      cols: COLS,
      rows: ROWS,
      towerTypes: TOWER_TYPES,
    };
    if (this.mode === 'coop') {
      return { ...base, ...boardState(this.board) };
    }
    return {
      ...base,
      winner: this.winner,
      nextWaveIn: Math.max(0, Math.ceil(this.versusTimer)),
      sendable: SENDABLE,
      boards: Object.fromEntries(
        [...this.boards.entries()].map(([playerId, board]) => [playerId, boardState(board)]),
      ),
    };
  }
}
