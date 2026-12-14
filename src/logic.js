// Règles pures du jeu, partagées entre le prototype navigateur,
// le futur serveur multijoueur et les tests.

export const TOWER_TYPES = {
  basic: { name: 'Tour de base', cost: 50, range: 2.6, damage: 12, fireRate: 2 },
  rapid: { name: 'Tour rapide', cost: 80, range: 2.2, damage: 6, fireRate: 5 },
  heavy: { name: 'Tour lourde', cost: 140, range: 3.0, damage: 45, fireRate: 0.7 },
  frost: { name: 'Tour de givre', cost: 90, range: 2.4, damage: 4, fireRate: 2, slowFactor: 0.5, slowDuration: 1.5 },
};

export const ENEMY_TYPES = {
  grunt: { name: 'Fantassin', hp: 40, speed: 1.0, reward: 8, damage: 1 },
  runner: { name: 'Coureur', hp: 26, speed: 1.9, reward: 10, damage: 1 },
  tank: { name: 'Blindé', hp: 220, speed: 0.55, reward: 25, damage: 3 },
  boss: { name: 'Boss', hp: 1200, speed: 0.4, reward: 150, damage: 10 },
};

/**
 * Composition d'une vague : liste de types d'ennemis à faire apparaître.
 * La difficulté monte avec le numéro de vague, un boss arrive toutes les 10 vagues.
 */
export function waveComposition(wave) {
  if (!Number.isInteger(wave) || wave < 1) {
    throw new Error(`Numéro de vague invalide : ${wave}`);
  }
  const enemies = [];
  const grunts = 6 + wave * 2;
  for (let i = 0; i < grunts; i++) enemies.push('grunt');
  if (wave >= 2) {
    const runners = wave * 2;
    for (let i = 0; i < runners; i++) enemies.push('runner');
  }
  if (wave >= 4) {
    const tanks = Math.floor(wave / 2);
    for (let i = 0; i < tanks; i++) enemies.push('tank');
  }
  if (wave % 10 === 0) enemies.push('boss');
  return enemies;
}

/** Points de vie d'un ennemi, augmentés à chaque vague. */
export function enemyHp(type, wave) {
  const base = ENEMY_TYPES[type];
  if (!base) throw new Error(`Type d'ennemi inconnu : ${type}`);
  return Math.round(base.hp * (1 + (wave - 1) * 0.18));
}

/** Or gagné en fin de vague, en plus des récompenses par ennemi. */
export function waveBonus(wave) {
  return 20 + wave * 2;
}
