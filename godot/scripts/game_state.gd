class_name GameState
extends RefCounted
## Simulation d'une partie solo, portage de tickBoard() de server/game.js.
## Positions en unités de cases : le centre de la case (x, y) est (x + 0.5, y + 0.5).

signal message_changed(text: String)

var gold := Logic.START_GOLD
var lives := Logic.START_LIVES
var wave := 0
var wave_active := false
var game_over := false
var message := ""

var towers: Array[Dictionary] = []
var enemies: Array[Dictionary] = []
var shots: Array[Dictionary] = []

var path: Array[Vector2i] = Logic.build_path()
var waypoints: Array[Vector2] = []
var _path_set := {}
var _spawn_queue: Array[String] = []
var _spawn_timer := 0.0
var _next_id := 1


func _init() -> void:
	for cell in path:
		_path_set[cell] = true
		waypoints.append(Vector2(cell) + Vector2(0.5, 0.5))


func _say(text: String) -> void:
	message = text
	message_changed.emit(text)


func is_path(cell: Vector2i) -> bool:
	return _path_set.has(cell)


func in_bounds(cell: Vector2i) -> bool:
	return cell.x >= 0 and cell.y >= 0 and cell.x < Logic.COLS and cell.y < Logic.ROWS


func tower_at(cell: Vector2i) -> Dictionary:
	for t in towers:
		if t.cell == cell:
			return t
	return {}


func place_tower(type: String, cell: Vector2i) -> bool:
	if game_over:
		return false
	if not Logic.TOWER_TYPES.has(type):
		_say("Type de tour inconnu.")
		return false
	if not in_bounds(cell) or is_path(cell):
		_say("Impossible de construire sur le chemin.")
		return false
	if not tower_at(cell).is_empty():
		_say("Il y a déjà une tour ici.")
		return false
	var cost: int = Logic.TOWER_TYPES[type].cost
	if gold < cost:
		_say("Pas assez d'or : la tour %s coûte %d." % [Logic.TOWER_TYPES[type].name, cost])
		return false
	gold -= cost
	towers.append({
		"id": _next_id, "type": type, "level": 1, "cell": cell,
		"pos": Vector2(cell) + Vector2(0.5, 0.5), "cooldown": 0.0, "invested": cost,
	})
	_next_id += 1
	_say("Tour %s construite." % Logic.TOWER_TYPES[type].name)
	return true


func upgrade_tower(cell: Vector2i) -> bool:
	var tower := tower_at(cell)
	if tower.is_empty() or game_over:
		return false
	var cost := Logic.upgrade_cost(tower.type, tower.level)
	if cost < 0:
		_say("Tour déjà au niveau maximum (%d)." % Logic.MAX_TOWER_LEVEL)
		return false
	if gold < cost:
		_say("Pas assez d'or : l'amélioration coûte %d." % cost)
		return false
	gold -= cost
	tower.invested += cost
	tower.level += 1
	_say("Tour améliorée au niveau %d !" % tower.level)
	return true


func sell_tower(cell: Vector2i) -> bool:
	var tower := tower_at(cell)
	if tower.is_empty() or game_over:
		return false
	var refund := Logic.sell_value(tower.invested)
	towers.erase(tower)
	gold += refund
	_say("Tour revendue pour %d or." % refund)
	return true


func start_wave() -> bool:
	if game_over:
		return false
	if wave_active:
		_say("Une vague est déjà en cours.")
		return false
	wave += 1
	_spawn_queue = Logic.wave_composition(wave)
	_spawn_timer = 0.0
	wave_active = true
	_say("Vague %d !" % wave)
	return true


func tick(dt: float) -> void:
	if game_over:
		_update_shots(dt)
		return

	if not _spawn_queue.is_empty():
		_spawn_timer -= dt
		if _spawn_timer <= 0.0:
			_spawn_timer = Logic.SPAWN_INTERVAL
			_spawn(_spawn_queue.pop_front())

	for enemy in enemies:
		_move_enemy(enemy, dt)

	var survivors: Array[Dictionary] = []
	for enemy in enemies:
		if enemy.target >= waypoints.size():
			lives -= enemy.damage
		else:
			survivors.append(enemy)
	enemies = survivors

	for tower in towers:
		_fire(tower, dt)

	survivors = []
	for enemy in enemies:
		if enemy.hp <= 0:
			gold += enemy.reward
		else:
			survivors.append(enemy)
	enemies = survivors

	_update_shots(dt)

	if lives <= 0:
		lives = 0
		game_over = true
		wave_active = false
		_say("Partie terminée à la vague %d." % wave)
	elif wave_active and _spawn_queue.is_empty() and enemies.is_empty():
		wave_active = false
		var bonus := Logic.wave_bonus(wave)
		gold += bonus
		_say("Vague %d terminée ! Bonus : %d or." % [wave, bonus])


func _spawn(type: String) -> void:
	var base: Dictionary = Logic.ENEMY_TYPES[type]
	var hp := Logic.enemy_hp(type, maxi(wave, 1))
	enemies.append({
		"id": _next_id, "type": type, "hp": hp, "max_hp": hp,
		"speed": base.speed, "reward": base.reward, "damage": base.damage,
		"radius": base.radius, "color": base.color,
		"pos": waypoints[0] - Vector2(1, 0), "target": 0, "progress": 0.0,
		"slow_timer": 0.0, "slow_factor": 1.0,
	})
	_next_id += 1


func _move_enemy(enemy: Dictionary, dt: float) -> void:
	if enemy.target >= waypoints.size():
		return
	var wp: Vector2 = waypoints[enemy.target]
	var dist: float = enemy.pos.distance_to(wp)
	var slowed: bool = enemy.slow_timer > 0.0
	if slowed:
		enemy.slow_timer -= dt
	var move: float = enemy.speed * (enemy.slow_factor if slowed else 1.0) * dt
	if dist <= move:
		enemy.pos = wp
		enemy.target += 1
		enemy.progress += dist
	else:
		enemy.pos += (wp - enemy.pos) / dist * move
		enemy.progress += move


func _fire(tower: Dictionary, dt: float) -> void:
	var spec := Logic.tower_stats(tower.type, tower.level)
	tower.cooldown -= dt
	if tower.cooldown > 0.0:
		return
	var target: Dictionary = {}
	for enemy in enemies:
		if enemy.hp > 0 and tower.pos.distance_to(enemy.pos) <= spec.range:
			if target.is_empty() or enemy.progress > target.progress:
				target = enemy
	if target.is_empty():
		return
	target.hp -= spec.damage
	if spec.has("slow_factor"):
		target.slow_factor = spec.slow_factor
		target.slow_timer = maxf(target.slow_timer, spec.slow_duration)
	shots.append({"from": tower.pos, "to": target.pos, "ttl": 0.12, "color": Logic.TOWER_TYPES[tower.type].color})
	tower.cooldown = 1.0 / spec.fire_rate


func _update_shots(dt: float) -> void:
	var kept: Array[Dictionary] = []
	for s in shots:
		s.ttl -= dt
		if s.ttl > 0.0:
			kept.append(s)
	shots = kept
