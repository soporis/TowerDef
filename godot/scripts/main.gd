extends Node2D
## Écran de jeu : dessine le plateau, gère les touchers et le panneau latéral.

const CELL := 56.0
const BOARD_ORIGIN := Vector2(8, 32)
const PANEL_X := 1032.0
const PANEL_WIDTH := 240.0
const SAVE_PATH := "user://towerdef.cfg"

const GRASS := Color(0.16, 0.27, 0.18)
const GRASS_ALT := Color(0.18, 0.3, 0.2)
const SAND := Color(0.76, 0.66, 0.45)
const SAND_EDGE := Color(0.62, 0.52, 0.34)

var game: GameState
var selected_type := "basic"
var selected_cell := Vector2i(-1, -1)
var speed := 1
var best_wave := 0

var _font: Font
var _gold_label: Label
var _lives_label: Label
var _wave_label: Label
var _best_label: Label
var _message_label: Label
var _wave_button: Button
var _speed_button: Button
var _upgrade_button: Button
var _sell_button: Button
var _tower_info: Label
var _tower_buttons := {}
var _game_over_box: Control
var _game_over_label: Label


func _ready() -> void:
	_font = ThemeDB.fallback_font
	_load_best()
	_build_ui()
	_new_game()


func _new_game() -> void:
	game = GameState.new()
	game.message_changed.connect(func(t: String) -> void: _message_label.text = t)
	selected_cell = Vector2i(-1, -1)
	_message_label.text = "Placez des tours puis lancez la vague."
	_game_over_box.visible = false
	_refresh_ui()


func _process(delta: float) -> void:
	var was_over := game.game_over
	# Pas fixes pour garder une simulation stable, même en vitesse x2.
	var steps := speed * 2
	for i in steps:
		game.tick(delta / 2.0)
	if game.game_over and not was_over:
		_on_game_over()
	_refresh_ui()
	queue_redraw()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed and event.button_index == MOUSE_BUTTON_LEFT:
		_tap(event.position)


func _tap(screen_pos: Vector2) -> void:
	var local := (screen_pos - BOARD_ORIGIN) / CELL
	var cell := Vector2i(floori(local.x), floori(local.y))
	if not game.in_bounds(cell):
		return
	if not game.tower_at(cell).is_empty():
		selected_cell = Vector2i(-1, -1) if selected_cell == cell else cell
	elif game.is_path(cell):
		selected_cell = Vector2i(-1, -1)
	elif selected_cell != Vector2i(-1, -1):
		# Premier toucher hors d'une tour : on désélectionne seulement.
		selected_cell = Vector2i(-1, -1)
	else:
		game.place_tower(selected_type, cell)
	_refresh_ui()


# --- Dessin -------------------------------------------------------------

func _cell_rect(cell: Vector2i) -> Rect2:
	return Rect2(BOARD_ORIGIN + Vector2(cell) * CELL, Vector2(CELL, CELL))


func _to_screen(p: Vector2) -> Vector2:
	return BOARD_ORIGIN + p * CELL


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, Vector2(1280, 720)), Color(0.08, 0.1, 0.12))
	for y in Logic.ROWS:
		for x in Logic.COLS:
			var cell := Vector2i(x, y)
			var rect := _cell_rect(cell)
			if game.is_path(cell):
				draw_rect(rect, SAND)
				draw_rect(rect, SAND_EDGE, false, 1.0)
			else:
				draw_rect(rect, GRASS if (x + y) % 2 == 0 else GRASS_ALT)

	# Entrée et base.
	var start := _to_screen(game.waypoints[0])
	var base := _to_screen(game.waypoints[-1])
	draw_circle(start, CELL * 0.3, Color(0.3, 0.3, 0.35))
	draw_rect(Rect2(base - Vector2(CELL, CELL) * 0.4, Vector2(CELL, CELL) * 0.8), Color(0.2, 0.45, 0.85))
	draw_string(_font, base + Vector2(-14, 6), "BASE", HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color.WHITE)

	# Portée de la tour sélectionnée.
	var sel := game.tower_at(selected_cell)
	if not sel.is_empty():
		var stats := Logic.tower_stats(sel.type, sel.level)
		var c := _to_screen(sel.pos)
		draw_circle(c, stats.range * CELL, Color(1, 1, 1, 0.08))
		draw_arc(c, stats.range * CELL, 0, TAU, 64, Color(1, 1, 1, 0.5), 2.0)

	for t in game.towers:
		_draw_tower(t, t.cell == selected_cell)

	for e in game.enemies:
		_draw_enemy(e)

	for s in game.shots:
		draw_line(_to_screen(s.from), _to_screen(s.to), s.color, 3.0)


func _draw_tower(t: Dictionary, selected: bool) -> void:
	var rect := _cell_rect(t.cell).grow(-5)
	var color: Color = Logic.TOWER_TYPES[t.type].color
	draw_rect(rect, Color(0.12, 0.12, 0.14))
	draw_rect(rect, Color.WHITE if selected else color.darkened(0.3), false, 2.0)
	var c := rect.get_center()
	draw_circle(c, CELL * 0.26, color)
	draw_circle(c, CELL * 0.12, color.darkened(0.4))
	for i in t.level:
		draw_circle(rect.position + Vector2(8 + i * 10, rect.size.y - 7), 3.5, Color(1, 0.85, 0.2))


func _draw_enemy(e: Dictionary) -> void:
	var c := _to_screen(e.pos)
	var r: float = e.radius * CELL
	var color: Color = e.color
	if e.slow_timer > 0.0:
		color = color.lerp(Color(0.6, 0.9, 1.0), 0.5)
	draw_circle(c, r, color)
	draw_arc(c, r, 0, TAU, 24, Color(0, 0, 0, 0.5), 1.5)
	var w := r * 2.0
	var ratio: float = clampf(float(e.hp) / e.max_hp, 0.0, 1.0)
	draw_rect(Rect2(c + Vector2(-r, -r - 8), Vector2(w, 4)), Color(0.2, 0, 0))
	draw_rect(Rect2(c + Vector2(-r, -r - 8), Vector2(w * ratio, 4)), Color(0.3, 0.9, 0.3))


# --- Interface ----------------------------------------------------------

func _build_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)

	var theme := Theme.new()
	theme.default_font_size = 18
	theme.set_stylebox("normal", "Button", _box(Color(0.2, 0.23, 0.28), Color(0.3, 0.34, 0.4)))
	theme.set_stylebox("hover", "Button", _box(Color(0.24, 0.28, 0.34), Color(0.4, 0.45, 0.52)))
	theme.set_stylebox("pressed", "Button", _box(Color(0.16, 0.3, 0.45), Color.WHITE))
	theme.set_stylebox("hover_pressed", "Button", _box(Color(0.16, 0.3, 0.45), Color.WHITE))
	theme.set_stylebox("disabled", "Button", _box(Color(0.14, 0.15, 0.18), Color(0.2, 0.22, 0.25)))
	theme.set_stylebox("focus", "Button", StyleBoxEmpty.new())
	theme.set_stylebox("panel", "PanelContainer", _box(Color(0.11, 0.13, 0.16), Color(0.22, 0.25, 0.3), 10))

	# Bandeau du haut : or, vies, vague.
	var top := HBoxContainer.new()
	top.theme = theme
	top.position = Vector2(12, 2)
	top.size = Vector2(1000, 28)
	top.add_theme_constant_override("separation", 28)
	layer.add_child(top)
	_gold_label = _label(top)
	_lives_label = _label(top)
	_wave_label = _label(top)
	_best_label = _label(top)

	var panel := PanelContainer.new()
	panel.theme = theme
	panel.position = Vector2(PANEL_X, 8)
	panel.size = Vector2(PANEL_WIDTH, 704)
	layer.add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 8)
	panel.add_child(box)

	var title := _label(box)
	title.text = "TowerDef"
	title.add_theme_font_size_override("font_size", 26)
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER

	var hint := _label(box)
	hint.text = "Tours (touchez une case) :"
	hint.add_theme_font_size_override("font_size", 14)

	var group := ButtonGroup.new()
	for type in Logic.TOWER_TYPES:
		var spec: Dictionary = Logic.TOWER_TYPES[type]
		var b := Button.new()
		b.toggle_mode = true
		b.button_group = group
		b.custom_minimum_size = Vector2(0, 48)
		b.text = "%s  (%d or)" % [spec.name, spec.cost]
		b.add_theme_color_override("font_color", spec.color)
		b.add_theme_color_override("font_pressed_color", Color.WHITE)
		b.button_pressed = type == selected_type
		b.pressed.connect(func() -> void: selected_type = type)
		box.add_child(b)
		_tower_buttons[type] = b

	box.add_child(HSeparator.new())
	_tower_info = _label(box)
	_tower_info.add_theme_font_size_override("font_size", 14)
	_tower_info.autowrap_mode = TextServer.AUTOWRAP_WORD
	var row := HBoxContainer.new()
	box.add_child(row)
	_upgrade_button = _button(row, "Améliorer", func() -> void: game.upgrade_tower(selected_cell))
	_sell_button = _button(row, "Vendre", func() -> void:
		game.sell_tower(selected_cell)
		selected_cell = Vector2i(-1, -1))
	_upgrade_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_sell_button.size_flags_horizontal = Control.SIZE_EXPAND_FILL

	box.add_child(HSeparator.new())
	_wave_button = _button(box, "Lancer la vague", func() -> void: game.start_wave())
	_wave_button.custom_minimum_size = Vector2(0, 60)
	_speed_button = _button(box, "Vitesse x1", func() -> void:
		speed = 2 if speed == 1 else 1
		_speed_button.text = "Vitesse x%d" % speed)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	box.add_child(spacer)
	_message_label = _label(box)
	_message_label.autowrap_mode = TextServer.AUTOWRAP_WORD
	_message_label.add_theme_font_size_override("font_size", 15)
	_message_label.custom_minimum_size = Vector2(0, 60)

	# Fenêtre de fin de partie.
	_game_over_box = PanelContainer.new()
	_game_over_box.theme = theme
	_game_over_box.position = Vector2(316, 250)
	_game_over_box.size = Vector2(400, 200)
	layer.add_child(_game_over_box)
	var over := VBoxContainer.new()
	over.alignment = BoxContainer.ALIGNMENT_CENTER
	_game_over_box.add_child(over)
	_game_over_label = _label(over)
	_game_over_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_game_over_label.add_theme_font_size_override("font_size", 24)
	var again := _button(over, "Rejouer", _new_game)
	again.custom_minimum_size = Vector2(0, 56)


func _box(bg: Color, border: Color, margin := 6) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = bg
	s.border_color = border
	s.set_border_width_all(2)
	s.set_corner_radius_all(8)
	s.set_content_margin_all(margin)
	return s


func _label(parent: Control) -> Label:
	var l := Label.new()
	parent.add_child(l)
	return l


func _button(parent: Control, text: String, action: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 48)
	b.pressed.connect(action)
	parent.add_child(b)
	return b


func _refresh_ui() -> void:
	_gold_label.text = "Or : %d" % game.gold
	_lives_label.text = "Vies : %d" % game.lives
	_wave_label.text = "Vague : %d" % game.wave
	_best_label.text = "Record : vague %d" % best_wave
	_wave_button.disabled = game.wave_active or game.game_over
	_wave_button.text = "Vague en cours…" if game.wave_active else "Lancer la vague %d" % (game.wave + 1)
	for type in _tower_buttons:
		_tower_buttons[type].disabled = game.gold < Logic.TOWER_TYPES[type].cost

	var tower := game.tower_at(selected_cell)
	if tower.is_empty():
		selected_cell = Vector2i(-1, -1)
		_tower_info.text = "Touchez une tour pour l'améliorer ou la vendre."
		_upgrade_button.disabled = true
		_sell_button.disabled = true
		_upgrade_button.text = "Améliorer"
		_sell_button.text = "Vendre"
		return
	var stats := Logic.tower_stats(tower.type, tower.level)
	var cost := Logic.upgrade_cost(tower.type, tower.level)
	_tower_info.text = "%s niv. %d : %d dégâts, portée %.1f" % [
		Logic.TOWER_TYPES[tower.type].name, tower.level, stats.damage, stats.range]
	_upgrade_button.disabled = cost < 0 or game.gold < cost or game.game_over
	_upgrade_button.text = "Max" if cost < 0 else "Amél. %d" % cost
	_sell_button.disabled = game.game_over
	_sell_button.text = "Vendre %d" % Logic.sell_value(tower.invested)


func _on_game_over() -> void:
	if game.wave > best_wave:
		best_wave = game.wave
		_save_best()
		_game_over_label.text = "Nouveau record !\nVague %d atteinte" % game.wave
	else:
		_game_over_label.text = "Partie terminée\nVague %d atteinte" % game.wave
	_game_over_box.visible = true


func _load_best() -> void:
	var cfg := ConfigFile.new()
	if cfg.load(SAVE_PATH) == OK:
		best_wave = cfg.get_value("score", "best_wave", 0)


func _save_best() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("score", "best_wave", best_wave)
	cfg.save(SAVE_PATH)
