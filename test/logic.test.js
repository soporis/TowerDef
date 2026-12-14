import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOWER_TYPES, waveComposition, enemyHp, waveBonus } from '../src/logic.js';

test('la première vague ne contient que des fantassins', () => {
  const wave = waveComposition(1);
  assert.ok(wave.length > 0);
  assert.ok(wave.every((type) => type === 'grunt'));
});

test('les coureurs et blindés apparaissent avec les vagues', () => {
  assert.ok(waveComposition(2).includes('runner'));
  assert.ok(waveComposition(4).includes('tank'));
});

test('un boss arrive toutes les 10 vagues', () => {
  assert.ok(waveComposition(10).includes('boss'));
  assert.ok(!waveComposition(9).includes('boss'));
});

test('les points de vie augmentent avec les vagues', () => {
  assert.ok(enemyHp('grunt', 5) > enemyHp('grunt', 1));
});

test('le bonus de vague augmente', () => {
  assert.ok(waveBonus(3) > waveBonus(1));
});

test('chaque tour a un coût positif', () => {
  for (const tower of Object.values(TOWER_TYPES)) {
    assert.ok(tower.cost > 0);
  }
});
