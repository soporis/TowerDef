class_name Logic
extends RefCounted
## Règles pures du jeu, reprises de src/logic.js et server/game.js de la version web.

const COLS := 18
const ROWS := 12
const MAX_TOWER_LEVEL := 3
const SELL_REFUND_RATE := 0.7
const START_GOLD := 200
const START_LIVES := 20
const SPAWN_INTERVAL := 0.8

const TOWER_TYPES := {
	"basic": {"name": "Base", "cost": 50, "range": 2.6, "damage": 12, "fire_rate": 2.0, "color": Color(0.31, 0.66, 0.87)},
	"rapid": {"name": "Rapide", "cost": 80, "range": 2.2, "damage": 6, "fire_rate": 5.0, "color": Color(0.36, 0.8, 0.45)},
	"frost": {"name": "Givre", "cost": 90, "range": 2.4, "damage": 4, "fire_rate": 2.0, "slow_factor": 0.5, "slow_duration": 1.5, "color": Color(0.6, 0.9, 1.0)},
	"heavy": {"name": "Lourde", "cost": 140, "range": 3.0, "damage": 45, "fire_rate": 0.7, "color": Color(0.85, 0.55, 0.25)},
}

# speed : vitesse en cases par seconde (celle de la simulation web).
const ENEMY_TYPES := {
	"grunt": {"name": "Fantassin", "hp": 40, "speed": 1.4, "reward": 8, "damage": 1, "radius": 0.32, "color": Color(0.89, 0.34, 0.18)},
	"runner": {"name": "Coureur", "hp": 26, "speed": 2.6, "reward": 10, "damage": 1, "radius": 0.27, "color": Color(0.95, 0.63, 0.24)},
	"tank": {"name": "Blindé", "hp": 220, "speed": 0.8, "reward": 25, "damage": 3, "radius": 0.42, "color": Color(0.56, 0.27, 0.68)},
	"boss": {"name": "Boss", "hp": 1200, "speed": 0.6, "reward": 150, "damage": 10, "radius": 0.55, "color": Color(0.75, 0.22, 0.17)},
}


## Chemin en S, en coordonnées de cases (même tracé que la version web).
static func build_path() -> Array[Vector2i]:
	var path: Array[Vector2i] = []
	for x in COLS:
		path.append(Vector2i(x, 2))
	for y in range(3, 7):
		path.append(Vector2i(COLS - 1, y))
	for x in range(COLS - 2, -1, -1):
		path.append(Vector2i(x, 6))
	for y in range(7, 11):
		path.append(Vector2i(0, y))
	for x in range(1, COLS):
		path.append(Vector2i(x, 10))
	return path


## Composition d'une vague : la difficulté monte, un boss toutes les 10 vagues.
static func wave_composition(wave: int) -> Array[String]:
	assert(wave >= 1, "Numéro de vague invalide")
	var enemies: Array[String] = []
	for i in 6 + wave * 2:
		enemies.append("grunt")
	if wave >= 2:
		for i in wave * 2:
			enemies.append("runner")
	if wave >= 4:
		for i in wave / 2:
			enemies.append("tank")
	if wave % 10 == 0:
		enemies.append("boss")
	return enemies


## Points de vie d'un ennemi, +18 % par vague.
static func enemy_hp(type: String, wave: int) -> int:
	return roundi(ENEMY_TYPES[type].hp * (1.0 + (wave - 1) * 0.18))


## Or gagné en fin de vague, en plus des récompenses par ennemi.
static func wave_bonus(wave: int) -> int:
	return 20 + wave * 2


## Coût pour passer au niveau suivant, -1 si la tour est au maximum.
static func upgrade_cost(type: String, level: int) -> int:
	if level >= MAX_TOWER_LEVEL:
		return -1
	return roundi(TOWER_TYPES[type].cost * (1.0 if level == 1 else 1.5))


static func tower_stats(type: String, level: int) -> Dictionary:
	var base: Dictionary = TOWER_TYPES[type]
	var stats := {
		"damage": roundi(base.damage * pow(1.6, level - 1)),
		"range": base.range + 0.2 * (level - 1),
		"fire_rate": base.fire_rate,
	}
	if base.has("slow_factor"):
		stats.slow_factor = maxf(0.25, base.slow_factor - 0.1 * (level - 1))
		stats.slow_duration = base.slow_duration + 0.5 * (level - 1)
	return stats


static func sell_value(invested: int) -> int:
	return floori(invested * SELL_REFUND_RATE)
