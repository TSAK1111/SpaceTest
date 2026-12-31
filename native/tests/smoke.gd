extends SceneTree

func _initialize()->void:
	call_deferred("_run")

func _run()->void:
	var game:Node=load("res://main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	assert(game.mode=="menu" and game.orbit==null and game.surface==null)
	game._show_orbit()
	await process_frame
	assert(game.mode=="orbit" and game.surface==null)
	assert(game.orbit.bodies.size()==11)
	game._scan()
	assert("earth" in game.saved.scans)
	game._show_menu()
	assert(game.orbit==null)
	game._start_expedition("earth")
	await process_frame
	assert(game.mode=="surface" and game.orbit==null)
	assert(game.surface.initialized and game.surface.earth)
	assert(game.surface.markers.size()>=4)
	var world:Node3D=game.surface
	assert(is_finite(world.height_at(-205,-108)))
	assert(absf(world.height_at(-205,-108)-184)<1)
	assert(world.roof_materials.size()>=3)
	assert(world.canopy_materials.size()>=3)
	assert(world.get_node_or_null("refuge")!=null)
	game._toggle_map()
	await process_frame
	assert(game.map_panel.visible)
	game._toggle_map()
	assert(not game.map_panel.visible)
	world.player.position=Vector3(-203.6,world.height_at(-203.6,-108.9)+.1,-108.9)
	await physics_frame
	await physics_frame
	world.interact()
	assert(world.inventory.amostras>=1)
	world.player.position=world.scooter.position+Vector3(0,0,1)
	await physics_frame
	world.interact()
	assert(world.riding)
	world.pedal=1
	for i in 20:await physics_frame
	world.drive_speed=0
	world.interact()
	assert(not world.riding)
	world.change_weather();world.change_weather();assert(world.weather==2)
	world.change_weather();assert(world.weather==3)
	game._show_menu()
	assert(game.surface==null)
	assert(game.saved.field_positions.has("earth"))
	game._start_expedition("mars")
	await process_frame
	assert(game.surface.initialized and game.surface.body_id=="mars")
	assert(game.surface.gravity==3.72)
	print("SMOKE PASS: independent menu/modes, orbiter, Earth terrain, architecture, map, collection, scooter, rain/snow, Mars.")
	quit()
