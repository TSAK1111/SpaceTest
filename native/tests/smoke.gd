extends SceneTree

func _initialize()->void:
	call_deferred("_run")

func _run()->void:
	var game:Node=load("res://main.tscn").instantiate()
	root.add_child(game)
	await process_frame
	assert(game.orbit.bodies.size()==11)
	game._scan()
	assert("earth" in game.saved.scans)
	game._land()
	await process_frame
	assert(game.surface.initialized)
	assert(game.surface.earth)
	assert(game.surface.markers.size()>=4)
	var world:Node3D=game.surface
	assert(is_finite(world.height_at(-205,-108)))
	assert(absf(world.height_at(-205,-108)-184)<1)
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
	game._show_orbit()
	game.orbit.selected=4
	game._land()
	await process_frame
	assert(game.surface.initialized and game.surface.body_id=="mars")
	assert(game.surface.gravity==3.72)
	print("SMOKE PASS: orbiter, Earth terrain, collection, scooter, weather, Mars.")
	quit()
