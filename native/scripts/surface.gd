extends Node3D

const M = preload("res://scripts/mesh_tools.gd")
signal event(message: String)
var body_id: String = "earth"
var player: CharacterBody3D
var cam: Camera3D
var yaw: float = -PI/2
var pitch: float = -0.12
var move_input := Vector2.ZERO
var pedal: float = 0.0
var brake: bool = false
var running: bool = false
var jump_queued: bool = false
var riding: bool = false
var drive_speed: float = 0.0
var stamina: float = 100.0
var terrain_mat: ShaderMaterial
var water_mat: ShaderMaterial
var sky_mat: ShaderMaterial
var env: Environment
var sun: DirectionalLight3D
var weather: int = 0
var wetness: float = 0.0
var snow: float = 0.0
var night: bool = false
var particles: GPUParticles3D
var scooter: Node3D
var wheels: Array[MeshInstance3D] = []
var flashlight: SpotLight3D
var markers: Array = []
var world: Dictionary = {}
var discovered: Array = []
var collected: Array = []
var inventory: Dictionary = {"água":2,"ração":1,"amostras":0,"relatórios":0}
var selected_item: int = 0
var gravity: float = 9.81
var earth: bool = true
var near_data: PackedByteArray
var near_x: float = -320
var near_z: float = -384
var near_n: int = 257
var near_step: float = 2.0
var spawn := Vector3.ZERO
var initialized: bool = false
var phase: float = 0.0
var third_person: bool = false
var avatar: Node3D
var legs: Array[Node3D] = []
var rng := RandomNumberGenerator.new()
var terrain_noise := FastNoiseLite.new()
var station_pos: Vector3
var nearest_text: String = ""
var nearest: Dictionary = {}

func _ready()->void:
	earth=body_id=="earth"
	rng.seed=90721
	terrain_noise.seed=8942
	terrain_noise.frequency=0.022
	terrain_noise.fractal_octaves=4
	gravity={"moon":1.62,"mars":3.72,"mercury":3.7,"venus":8.87,"pluto":0.62}.get(body_id,9.81)
	_environment()
	terrain_mat=ShaderMaterial.new()
	terrain_mat.shader=preload("res://shaders/terrain.gdshader")
	for id in ["paving","meadow","granite","paving_normal"]:
		terrain_mat.set_shader_parameter(id,load("res://generated/"+id+".png"))
	terrain_mat.set_shader_parameter("earth",earth)
	if earth:
		world=JSON.parse_string(FileAccess.get_file_as_string("res://generated/world.json"))
		for r in world.regions:
			_terrain_region(r)
		spawn=Vector3(-205,0,-108)
		spawn.y=height_at(spawn.x,spawn.z)+0.2
		_water()
		_buildings()
		_forest()
		_make_scooter()
		_make_collectables()
	else:
		_rocky_terrain()
		spawn=Vector3(0,height_at(0,0)+0.2,0)
		_lunar_base()
	_make_player()
	_weather_particles()
	initialized=true

func _environment()->void:
	var w:=WorldEnvironment.new()
	env=Environment.new()
	env.background_mode=Environment.BG_SKY
	var sky:=Sky.new()
	sky_mat=ShaderMaterial.new()
	sky_mat.shader=preload("res://shaders/sky.gdshader")
	sky.sky_material=sky_mat
	env.sky=sky
	env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color=Color("c3def6")
	env.ambient_light_energy=0.60
	env.fog_enabled=earth
	env.fog_light_color=Color("b3d2cb")
	env.fog_density=0.0013
	w.environment=env
	add_child(w)
	sun=DirectionalLight3D.new()
	sun.rotation_degrees=Vector3(-38,-52,0)
	sun.light_color=Color("ffefd1")
	sun.light_energy=1.28
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=110
	add_child(sun)
	if not earth:
		var c:=Color("4b251b") if body_id=="mars" else Color("050917")
		sky_mat.set_shader_parameter("zenith",c)
		sky_mat.set_shader_parameter("horizon",c.lightened(0.28) if body_id=="mars" else c)
		sky_mat.set_shader_parameter("dark",0.9 if body_id!="mars" else 0.1)
		sky_mat.set_shader_parameter("clouds",0.0)
		env.ambient_light_energy=0.16

func _terrain_region(r:Dictionary)->void:
	var data:=FileAccess.get_file_as_bytes("res://generated/"+r.name+".bin")
	var n:=int(r.n)
	var step:=float(r.step)
	var x0:=float(r.x)
	var z0:=float(r.z)
	var near:bool=r.name=="near"
	if near:
		near_data=data
		near_n=n
		near_step=step
		near_x=x0
		near_z=z0
	var verts:=PackedVector3Array()
	var norms:=PackedVector3Array()
	var colors:=PackedColorArray()
	var uvs:=PackedVector2Array()
	var indices:=PackedInt32Array()
	verts.resize(n*n);norms.resize(n*n);colors.resize(n*n);uvs.resize(n*n)
	for j in n:
		for i in n:
			var k:=j*n+i
			var o:=k*12
			var y:=data.decode_float(o)
			var hx:=data.decode_float((j*n+mini(i+1,n-1))*12)-data.decode_float((j*n+maxi(i-1,0))*12)
			var hz:=data.decode_float((mini(j+1,n-1)*n+i)*12)-data.decode_float((maxi(j-1,0)*n+i)*12)
			verts[k]=Vector3(x0+i*step,y,z0+j*step)
			norms[k]=Vector3(-hx/(step*2),1,-hz/(step*2)).normalized()
			colors[k]=Color(data[o+4]/255.0,data[o+5]/255.0,data[o+6]/255.0,data[o+7]/255.0)
			uvs[k]=Vector2(verts[k].x,verts[k].z)/2
			if i<n-1 and j<n-1:
				if not near and verts[k].x>=-320 and verts[k].x<192 and verts[k].z>=-384 and verts[k].z<128:
					continue
				indices.append_array(PackedInt32Array([k,k+1,k+n,k+1,k+n+1,k+n]))
	var a:Array=[]
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX]=verts
	a[Mesh.ARRAY_NORMAL]=norms
	a[Mesh.ARRAY_COLOR]=colors
	a[Mesh.ARRAY_TEX_UV]=uvs
	a[Mesh.ARRAY_INDEX]=indices
	var mesh:=ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,a)
	var inst:=M.mesh(self,mesh,Vector3.ZERO,terrain_mat)
	if near:
		inst.create_trimesh_collision()

func height_at(x:float,z:float)->float:
	if not earth:
		return _rock_height(x,z)
	var px:=clampf((x-near_x)/near_step,0,near_n-1.001)
	var pz:=clampf((z-near_z)/near_step,0,near_n-1.001)
	var i:=int(px);var j:=int(pz)
	var f:=px-i;var g:=pz-j
	var a:=near_data.decode_float((j*near_n+i)*12)
	var b:=near_data.decode_float((j*near_n+i+1)*12)
	var c:=near_data.decode_float(((j+1)*near_n+i)*12)
	var d:=near_data.decode_float(((j+1)*near_n+i+1)*12)
	if f+g<=1.0:
		return a+(b-a)*f+(c-a)*g
	return d+(c-d)*(1-f)+(b-d)*(1-g)

func _field(x:float,z:float,channel:int)->float:
	var i:=clampi(roundi((x-near_x)/near_step),0,near_n-1)
	var j:=clampi(roundi((z-near_z)/near_step),0,near_n-1)
	return near_data[(j*near_n+i)*12+channel]/255.0

func _rock_height(x:float,z:float)->float:
	var base:=terrain_noise.get_noise_2d(x,z)*13.0
	var d:=Vector2(x-46,z+32).length()
	return base-8*exp(-pow(d/16.0,2))+3.2*exp(-pow((d-23)/6.0,2))

func _rocky_terrain()->void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var base:Color={"mars":Color("a3633f"),"venus":Color("9b7350"),"mercury":Color("77716b"),"moon":Color("96928c"),"pluto":Color("94837b")}.get(body_id,Color.GRAY)
	for j in range(-64,64):
		for i in range(-64,64):
			for p in [Vector2(i,j),Vector2(i+1,j),Vector2(i,j+1),Vector2(i+1,j),Vector2(i+1,j+1),Vector2(i,j+1)]:
				var x:float=p.x*3
				var z:float=p.y*3
				var shade:=0.7+terrain_noise.get_noise_2d(x*3,z*3)*0.4
				st.set_color(base*shade)
				st.set_uv(Vector2(x,z)/3)
				st.add_vertex(Vector3(x,height_at(x,z),z))
	st.generate_normals()
	st.index()
	var n:=M.mesh(self,st.commit(),Vector3.ZERO,terrain_mat)
	n.create_trimesh_collision()

func _water()->void:
	water_mat=ShaderMaterial.new()
	water_mat.shader=preload("res://shaders/water.gdshader")
	var p:=PlaneMesh.new()
	p.size=Vector2(240,2400)
	M.mesh(self,p,Vector3(53,0.8,0),water_mat)

func _house(x:float,z:float,label:String,wall_color:Color,style:int)->void:
	var y:=height_at(x,z)
	var root:=Node3D.new()
	root.position=Vector3(x,y,z)
	add_child(root)
	var timber:=M.material(Color("9b7956"),.86,"timber")
	var wall:=M.material(wall_color,.92,"plaster" if style==2 else "timber")
	var stone:=M.material(Color("858174"),.9,"masonry")
	var roof:=M.material(Color("4e595f"),.8,"slate")
	var metal:=M.material(Color("aab9ba"),.55,"metal")
	var glass:=M.material(Color("72a9bd"),.18)
	var dark:=M.material(Color("192b31"))
	M.box(root,Vector3(0,.15,0),Vector3(9,.4,7),stone,true)
	M.box(root,Vector3(0,1.75,-3.4),Vector3(9,3.3,.3),wall,true)
	for s in [-1,1]:
		M.box(root,Vector3(s*4.35,1.75,0),Vector3(.3,3.3,6.8),wall,true)
		M.box(root,Vector3(s*2.75,1.75,3.4),Vector3(3.1,3.3,.3),wall,true)
		M.box(root,Vector3(s*2.7,1.8,3.58),Vector3(2.2,1.67,.08),dark)
		M.box(root,Vector3(s*2.7,1.8,3.65),Vector3(1.87,1.42,.06),glass)
		M.box(root,Vector3(s*2.7,1.8,3.71),Vector3(.08,1.48,.08),timber)
		M.box(root,Vector3(s*2.7,1.8,3.71),Vector3(1.91,.08,.08),timber)
		M.box(root,Vector3(s*2.7,.98,3.72),Vector3(2.45,.1,.35),stone)
		var rs:=M.box(root,Vector3(s*2.25,4.32,0),Vector3(5.5,.26,7.9),roof)
		rs.rotation.z=deg_to_rad(-s*25.0)
		M.box(root,Vector3(s*4.40,1.65,3.6),Vector3(.22,3.45,.22),timber)
	M.box(root,Vector3(0,2.95,3.4),Vector3(2.5,.9,.3),wall,true)
	M.box(root,Vector3(0,3.46,3.77),Vector3(9,.2,.3),timber)
	M.box(root,Vector3(0,.15,4.9),Vector3(5,.3,2.5),timber,true)
	M.box(root,Vector3(0,.08,6.2),Vector3(2.8,.17,1),stone,true)
	for s in [-1,1]:
		M.box(root,Vector3(s*2.4,.76,5.0),Vector3(.12,1.1,.12),timber)
		M.box(root,Vector3(s*2.4,1.25,5),Vector3(.15,.14,2.4),timber)
	M.box(root,Vector3(-2.8,.85,-1.8),Vector3(1.9,1.1,.9),timber,true)
	M.box(root,Vector3(-2.8,1.48,-1.8),Vector3(2.0,.13,1.1),metal)
	M.box(root,Vector3(2.65,0.75,-2),Vector3(1.9,.7,1.2),timber,true)
	M.box(root,Vector3(2.65,1.15,-2),Vector3(1.9,.15,1.2),M.material(Color("c6d2c8")))
	M.box(root,Vector3(3.2,3.2,-1.8),Vector3(.7,2.6,.7),stone)
	M.text_label(root,Vector3(0,5.9,0),label,Color("f6e9c5"))
	if style==2:
		var dish:=M.sphere(root,Vector3(0,5.2,-1),1.5,metal,20)
		dish.scale=Vector3(1,.25,1)
		dish.rotation.z=.35
	var mark_pos:=Vector3(x,height_at(x,z+5.8),z+5.8)
	markers.append({"id":label,"label":label,"kind":"station" if style==2 else "visit","pos":mark_pos})
	if style==2:station_pos=mark_pos

func _buildings()->void:
	_house(-215,-120,"Refúgio Aurora",Color("d0ae86"),0)
	_house(-153,-68,"Guarda-florestal",Color("bb9873"),1)
	_house(-17,-235,"Estação do lago",Color("c5d3d2"),2)
	_house(-244,-163,"Observatório da crista",Color("dad2b8"),2)

func _instances(mesh:Mesh,mat:Material,transforms:Array[Transform3D])->void:
	if transforms.is_empty():return
	mesh.surface_set_material(0,mat)
	var mm:=MultiMesh.new()
	mm.transform_format=MultiMesh.TRANSFORM_3D
	mm.mesh=mesh
	mm.instance_count=transforms.size()
	for i in transforms.size():mm.set_instance_transform(i,transforms[i])
	var n:=MultiMeshInstance3D.new()
	n.multimesh=mm
	add_child(n)

func _forest()->void:
	var trunks:Array[Transform3D]=[]
	var leaves:Array[Transform3D]=[]
	var crown2:Array[Transform3D]=[]
	var rocks:Array[Transform3D]=[]
	var flowers:Array[Transform3D]=[]
	for i in 5200:
		var x:=rng.randf_range(-315,188)
		var z:=rng.randf_range(-380,124)
		var y:=height_at(x,z)
		if y<2 or _field(x,z,7)>.04 or _field(x,z,8)<.44:continue
		var safe:=true
		for site in [Vector2(-215,-120),Vector2(-153,-68),Vector2(-17,-235),Vector2(-244,-163)]:
			if site.distance_to(Vector2(x,z))<13:safe=false
		if not safe:continue
		var h:=rng.randf_range(4.0,9.5)
		var p:=Vector3(x,y,z)
		var r:=rng.randf_range(.13,.25)
		trunks.append(Transform3D(Basis.IDENTITY.scaled(Vector3(r*2,h,r*2)),p+Vector3.UP*h*.5))
		for k in 3:
			var width:=h*(.32-k*.065)
			leaves.append(Transform3D(Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU).scaled(Vector3(width,h*.58,width)),p+Vector3.UP*h*(.44+k*.2)))
		if rng.randf()<.22:
			crown2.append(Transform3D(Basis.IDENTITY.scaled(Vector3(h*.28,h*.37,h*.28)),p+Vector3.UP*h*.92))
		if trunks.size()>=1250:break
	for i in 950:
		var x:=rng.randf_range(-313,185);var z:=rng.randf_range(-378,123)
		var y:=height_at(x,z)
		if y<2 or _field(x,z,7)>.06:continue
		var s:=rng.randf_range(.18,1.15)
		rocks.append(Transform3D(Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU).scaled(Vector3(s,s*.55,s*.83)),Vector3(x,y+s*.17,z)))
	for i in 750:
		var x:=rng.randf_range(-250,-145);var z:=rng.randf_range(-160,-65)
		if _field(x,z,7)>.08 or _field(x,z,10)<.1:continue
		flowers.append(Transform3D(Basis.IDENTITY.scaled(Vector3(.13,.22,.13)),Vector3(x,height_at(x,z)+.16,z)))
	var c:=CylinderMesh.new();c.top_radius=.42;c.bottom_radius=.50;c.height=1;c.radial_segments=7
	_instances(c,M.material(Color("66503a"),.95,"timber"),trunks)
	var f:=CylinderMesh.new();f.top_radius=0;f.bottom_radius=.5;f.height=1;f.radial_segments=9
	_instances(f,M.material(Color("244c35")),leaves)
	var s:=SphereMesh.new();s.radius=.5;s.height=1;s.radial_segments=8;s.rings=5
	_instances(s,M.material(Color("466c3e")),crown2)
	var rock:=SphereMesh.new();rock.radius=.5;rock.height=1;rock.radial_segments=7;rock.rings=4
	_instances(rock,M.material(Color("8b897e"),.9,"granite"),rocks)
	var blossom:=SphereMesh.new();blossom.radius=.5;blossom.height=1;blossom.radial_segments=5;blossom.rings=3
	_instances(blossom,M.material(Color("f3d584")),flowers)

func _make_scooter()->void:
	scooter=Node3D.new()
	scooter.position=Vector3(-207,height_at(-207,-103)+.12,-103)
	scooter.rotation.y=-PI/2
	add_child(scooter)
	var paint:=M.material(Color("a1c9a4"),.29)
	var rubber:=M.material(Color("262a2d"),.98)
	var black:=M.material(Color("282f31"))
	var steel:=M.material(Color("bccbcb"),.25,"metal")
	var seat:=M.material(Color("493c31"),.82)
	for z in [-.72,.72]:
		var wheel:=M.cylinder(scooter,Vector3(0,.34,z),.34,.34,.16,rubber,22)
		wheel.rotation.z=PI/2
		wheels.append(wheel)
		M.cylinder(scooter,Vector3(0,.34,z),.18,.18,.18,steel,18).rotation.z=PI/2
	var chassis:=M.sphere(scooter,Vector3(0,.64,.32),.53,paint,24)
	chassis.scale=Vector3(.62,.7,1.3)
	M.box(scooter,Vector3(0,.4,-.12),Vector3(.44,.14,.8),paint)
	M.box(scooter,Vector3(0,1.02,.38),Vector3(.46,.15,.65),seat)
	var front:=M.sphere(scooter,Vector3(0,.78,-.5),.43,paint,24);front.scale=Vector3(.65,1.04,.38)
	M.cylinder(scooter,Vector3(0,.76,-.72),.07,.07,.87,steel).rotation.x=.13
	M.cylinder(scooter,Vector3(0,1.32,-.76),.045,.045,.69,black).rotation.z=PI/2
	var lamp:=M.material(Color("fff2c4"),.24)
	lamp.emission_enabled=true;lamp.emission=Color("fff0b6");lamp.emission_energy_multiplier=.55
	M.sphere(scooter,Vector3(0,1.18,-.84),.16,lamp,18).scale=Vector3(1,1,.5)
	M.text_label(scooter,Vector3(0,1.8,0),"Lambretta",Color("c7f5ce"),32)

func _make_collectables()->void:
	var spots: Array = [Vector2(-203.6,-108.9),Vector2(-238,-147),Vector2(-156,-59),Vector2(-105,-75),Vector2(-25,-225),Vector2(-45,-191)]
	for i in spots.size():
		var p:Vector2=spots[i]
		var id:="earth_sample_"+str(i)
		if id in collected:continue
		_sample(id,Vector3(p.x,height_at(p.x,p.y),p.y))

func _sample(id:String,pos:Vector3)->void:
	var r:=Node3D.new()
	r.position=pos
	add_child(r)
	var mat:=M.material(Color("68c9b7"),.22)
	mat.emission_enabled=true;mat.emission=Color("4ed4b4");mat.emission_energy_multiplier=.35
	M.sphere(r,Vector3.UP*.3,.28,mat,8).scale=Vector3(.7,1.2,.8)
	M.text_label(r,Vector3.UP*.9,"Amostra",Color("dcfff1"),30)
	markers.append({"id":id,"label":"Amostra mineral","kind":"sample","pos":pos,"node":r})

func _lunar_base()->void:
	_house(13,-14,"Base de pesquisa",Color("c9d3dc"),2)
	for i in 6:
		var id:=body_id+"_sample_"+str(i)
		if id in collected:continue
		var x:=float(i*9-24);var z:=-18.0+sin(i*2.0)*14
		_sample(id,Vector3(x,height_at(x,z),z))

func _make_player()->void:
	player=CharacterBody3D.new()
	player.position=spawn
	player.floor_snap_length=.55
	player.floor_max_angle=deg_to_rad(49)
	add_child(player)
	var c:=CollisionShape3D.new()
	var shape:=CapsuleShape3D.new()
	shape.radius=.32;shape.height=1.65
	c.position.y=.85
	c.shape=shape
	player.add_child(c)
	avatar=Node3D.new()
	player.add_child(avatar)
	var suit:=M.material(Color("c9bca2") if not earth else Color("506c62"))
	var pants:=M.material(Color("38484e"))
	M.box(avatar,Vector3(0,1.12,0),Vector3(.49,.65,.28),suit)
	M.sphere(avatar,Vector3(0,1.61,0),.23,M.material(Color("d3b79a")) if earth else M.material(Color("91adc0"),.2),20)
	M.box(avatar,Vector3(0,1.13,.23),Vector3(.44,.52,.30),pants)
	for side in [-1,1]:
		var leg:=Node3D.new();leg.position=Vector3(side*.14,.79,0);avatar.add_child(leg);legs.append(leg)
		M.box(leg,Vector3(0,-.35,0),Vector3(.19,.69,.21),pants)
		M.box(leg,Vector3(0,-.70,-.07),Vector3(.21,.18,.34),M.material(Color("2d3536")))
		M.box(avatar,Vector3(side*.35,1.05,0),Vector3(.16,.57,.19),suit)
	avatar.visible=false
	cam=Camera3D.new()
	cam.position=Vector3(0,1.65,0)
	cam.far=2400;cam.near=.05;cam.fov=72
	player.add_child(cam);cam.current=true
	flashlight=SpotLight3D.new()
	flashlight.spot_range=22;flashlight.spot_angle=35
	flashlight.light_energy=2.5;flashlight.light_color=Color("fff0d0")
	flashlight.visible=false
	cam.add_child(flashlight)
	player.rotation.y=yaw
	cam.rotation.x=pitch

func _weather_particles()->void:
	particles=GPUParticles3D.new()
	particles.amount=920
	particles.lifetime=1.6
	particles.local_coords=true
	particles.visibility_aabb=AABB(Vector3(-16,-8,-16),Vector3(32,28,32))
	var pm:=ParticleProcessMaterial.new()
	pm.emission_shape=ParticleProcessMaterial.EMISSION_SHAPE_BOX
	pm.emission_box_extents=Vector3(16,6,16)
	pm.direction=Vector3(.12,-1,.04)
	pm.spread=6
	pm.initial_velocity_min=10
	pm.initial_velocity_max=13
	pm.gravity=Vector3(0,-5,0)
	particles.process_material=pm
	var m:=BoxMesh.new();m.size=Vector3(.035,.48,.035)
	var mat:=M.material(Color("b9d6e9"))
	mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_color.a=.65
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	m.material=mat
	particles.draw_pass_1=m
	add_child(particles)
	particles.emitting=false

func change_weather()->void:
	if not earth:return
	weather=(weather+1)%5
	var names:=["Limpo","Nublado","Chuva","Neve","Neblina"]
	particles.emitting=weather==2 or weather==3
	var pm:=particles.process_material as ParticleProcessMaterial
	var mesh:=particles.draw_pass_1 as BoxMesh
	if weather==3:
		pm.initial_velocity_min=1;pm.initial_velocity_max=2.4;pm.gravity=Vector3(0,-.7,0)
		mesh.size=Vector3(.09,.09,.09)
	else:
		pm.initial_velocity_min=10;pm.initial_velocity_max=13;pm.gravity=Vector3(0,-5,0)
		mesh.size=Vector3(.035,.48,.035)
	event.emit("Clima: "+names[weather])

func toggle_night()->void:
	night=not night
	event.emit("Noite" if night else "Dia")

func interact()->void:
	if riding:
		if absf(drive_speed)>1.0:
			event.emit("Pare a lambreta antes de descer.")
			return
		riding=false
		player.position+=Vector3.RIGHT.rotated(Vector3.UP,yaw)*.85
		third_person=false
		event.emit("A pé")
		return
	if earth and player.position.distance_to(scooter.position)<3.1:
		riding=true
		drive_speed=0
		yaw=scooter.rotation.y
		third_person=true
		event.emit("Lambretta: acelere, freie e use as setas.")
		return
	if nearest.is_empty():
		event.emit("Aproxime-se de um ponto de pesquisa.")
		return
	match nearest.kind:
		"sample":
			collected.append(nearest.id)
			inventory["amostras"]+=1
			(nearest.node as Node3D).queue_free()
			markers.erase(nearest)
			event.emit("Amostra identificada · +1 na mochila")
			nearest={}
		"station":
			if not nearest.id in discovered:discovered.append(nearest.id)
			if inventory.amostras>0:
				inventory.relatórios+=inventory.amostras
				inventory.amostras=0
				event.emit("Análise concluída · relatórios "+str(inventory.relatórios))
			else:event.emit("Estação ativa. Traga amostras minerais.")
		"visit":
			if not nearest.id in discovered:discovered.append(nearest.id)
			event.emit("Local registrado: "+nearest.label)

func use_item()->void:
	match selected_item:
		0:
			if inventory["água"]>0:
				inventory["água"]-=1;stamina=minf(100,stamina+45);event.emit("Água consumida")
			else:event.emit("Sem água")
		1:
			if inventory["ração"]>0:
				inventory["ração"]-=1;stamina=100;event.emit("Ração consumida")
			else:event.emit("Sem ração")
		2:
			flashlight.visible=not flashlight.visible
			event.emit("Lanterna ligada" if flashlight.visible else "Lanterna desligada")
		3:event.emit("Amostras: %d · Relatórios: %d"%[inventory.amostras,inventory.relatórios])

func drag(relative:Vector2)->void:
	if not riding:yaw-=relative.x*.004
	pitch=clampf(pitch-relative.y*.0035,-1.15,1.05)

func reset_player()->void:
	riding=false;drive_speed=0;third_person=false
	player.position=spawn;player.velocity=Vector3.ZERO
	yaw=-PI/2;pitch=-.12

func _physics_process(dt:float)->void:
	if not initialized:return
	var forward:=Vector3(0,0,-1).rotated(Vector3.UP,yaw)
	var right:=Vector3.RIGHT.rotated(Vector3.UP,yaw)
	if riding:
		var traction:=1.0-wetness*.20-snow*.28
		var force:=clampf(pedal-move_input.y,-1,1)
		var target:=force*(15.0 if force>=0 else 4.0)*traction
		if brake:target=0
		drive_speed=move_toward(drive_speed,target,(13 if brake else 4.6)*traction*dt)
		yaw-=move_input.x*dt*1.75*clampf(absf(drive_speed)/3.0,.28,1.0)*signf(drive_speed if absf(drive_speed)>.1 else 1)
		forward=Vector3(0,0,-1).rotated(Vector3.UP,yaw)
		var next:=player.position+forward*drive_speed*dt
		var ground:=height_at(next.x,next.z)
		if ground<1.1 or absf(ground-height_at(player.position.x,player.position.z))>maxf(.6,absf(drive_speed*dt)*.54):
			drive_speed=move_toward(drive_speed,0,20*dt)
		player.velocity=forward*drive_speed
		player.velocity.y=-4
		player.move_and_slide()
		scooter.position=player.position; scooter.position.y=height_at(player.position.x,player.position.z)+.07
		scooter.rotation.y=yaw
	else:
		var direction:Vector3=(right*move_input.x-forward*move_input.y).limit_length(1)
		var sprint:=running and stamina>1 and direction.length()>.05
		var v:=5.5 if sprint else 3.15
		if sprint:stamina=maxf(0,stamina-dt*9)
		else:stamina=minf(100,stamina+dt*4)
		player.velocity.x=move_toward(player.velocity.x,direction.x*v,dt*14)
		player.velocity.z=move_toward(player.velocity.z,direction.z*v,dt*14)
		if not player.is_on_floor():player.velocity.y-=gravity*dt
		elif jump_queued:player.velocity.y=sqrt(2*gravity*1.25)
		else:player.velocity.y=-.2
		jump_queued=false
		player.move_and_slide()
	if earth and (player.position.x<near_x+2 or player.position.x>190 or player.position.z<near_z+2 or player.position.z>126):
		reset_player()
	elif not earth and Vector2(player.position.x,player.position.z).length()>175:
		reset_player()
	if player.position.y<-30:reset_player()
	player.rotation.y=yaw
	avatar.visible=third_person
	phase+=dt*player.velocity.length()*2.4
	for i in legs.size():legs[i].rotation.x=sin(phase+i*PI)*.45*minf(1,Vector2(player.velocity.x,player.velocity.z).length()) if not riding else -.65
	cam.position=Vector3(0,2.4,4.6) if third_person else Vector3(0,1.65,0)
	cam.rotation.x=pitch if not third_person else -.22+pitch*.4
	nearest={}
	nearest_text=""
	var dist:=4.0
	for m in markers:
		var d:=player.position.distance_to(m.pos)
		if d<dist:
			dist=d;nearest=m;nearest_text=m.label
	if earth and player.position.distance_to(scooter.position)<3.1:nearest_text="Lambretta"
	if riding:nearest_text="Descer da lambreta"

func _process(dt:float)->void:
	if not initialized:return
	particles.position=player.position+Vector3.UP*8
	if earth:
		wetness=move_toward(wetness,1.0 if weather==2 else 0.0,dt*.09)
		snow=move_toward(snow,1.0 if weather==3 else 0.0,dt*.055)
		terrain_mat.set_shader_parameter("wetness",wetness)
		terrain_mat.set_shader_parameter("snow",snow)
		water_mat.set_shader_parameter("storm",wetness)
		var overcast:=0.0 if weather==0 else .65
		sky_mat.set_shader_parameter("clouds",.35+overcast*.4)
		sky_mat.set_shader_parameter("dark",1.0 if night else 0.0)
		sky_mat.set_shader_parameter("zenith",Color("081329") if night else Color("387fa5").lerp(Color("7a8d9d"),overcast))
		sky_mat.set_shader_parameter("horizon",Color("192e40") if night else Color("d4e1cc").lerp(Color("adbabf"),overcast))
		sun.light_energy=.10 if night else 1.25-overcast*.65
		env.ambient_light_energy=.20 if night else .62
		env.fog_density=.012 if weather==4 else .0038 if weather>=2 else .0013
