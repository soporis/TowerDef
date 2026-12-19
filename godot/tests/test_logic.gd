extends SceneTree
## Tests sans écran : godot --headless --path godot -s res://tests/test_logic.gd

var failures := 0


func check(cond: bool, label: String) -> void:
	if cond:
		print("  ok   ", label)
	else:
		failures += 1
		printerr("  FAIL ", label)


func _init() -> void:
	# Règles identiques à src/logic.js.
	check(Logic.wave_composition(1).size() == 8, "vague 1 : 8 fantassins")
	check(Logic.wave_composition(2).count("runner") == 4, "vague 2 : 4 coureurs")
	check(Logic.wave_composition(4).count("tank") == 2, "vague 4 : 2 blindés")
	check(Logic.wave_composition(10).count("boss") == 1, "vague 10 : un boss")
	check(Logic.wave_composition(9).count("boss") == 0, "vague 9 : pas de boss")
	check(Logic.enemy_hp("grunt", 1) == 40, "PV fantassin vague 1")
	check(Logic.enemy_hp("grunt", 6) == 76, "PV fantassin vague 6 (+18 %/vague)")
	check(Logic.wave_bonus(3) == 26, "bonus vague 3")
	check(Logic.upgrade_cost("basic", 1) == 50 and Logic.upgrade_cost("basic", 2) == 75, "coûts d'amélioration")
	check(Logic.upgrade_cost("basic", 3) == -1, "pas d'amélioration au niveau 3")
	check(Logic.tower_stats("frost", 3).slow_factor == 0.3, "givre niveau 3 ralentit plus")
	check(Logic.build_path().size() == 18 + 4 + 17 + 4 + 17, "longueur du chemin")

	# Simulation.
	var g := GameState.new()
	check(not g.place_tower("basic", Vector2i(0, 2)), "refus sur le chemin")
	check(g.place_tower("basic", Vector2i(3, 3)), "construction hors chemin")
	check(g.gold == 150, "or débité")
	check(not g.place_tower("rapid", Vector2i(3, 3)), "refus case occupée")
	check(g.upgrade_tower(Vector2i(3, 3)) and g.gold == 100, "amélioration niveau 2")
	check(g.sell_tower(Vector2i(3, 3)) and g.gold == 170, "revente à 70 %")

	# Une défense correcte tient la vague 1 et touche le bonus.
	g = GameState.new()
	for cell in [Vector2i(4, 3), Vector2i(8, 3), Vector2i(12, 3), Vector2i(16, 5)]:
		g.place_tower("basic", cell)
	g.start_wave()
	var t := 0.0
	while g.wave_active and t < 120.0:
		g.tick(0.05)
		t += 0.05
	check(not g.wave_active, "vague 1 terminée")
	check(g.lives == Logic.START_LIVES, "aucune vie perdue en vague 1")
	check(g.gold == 8 * 8 + Logic.wave_bonus(1), "récompenses + bonus versés")

	# Sans tour, la partie finit par être perdue.
	g = GameState.new()
	t = 0.0
	while not g.game_over and t < 600.0:
		if not g.wave_active:
			g.start_wave()
		g.tick(0.05)
		t += 0.05
	check(g.game_over and g.lives == 0, "partie perdue sans défense")

	print("%d échec(s)" % failures)
	quit(1 if failures > 0 else 0)
