extends Node3D

const M = preload("res://scripts/mesh_tools.gd")
signal changed
var bodies: Array = []
var planets: Dictionary = {}
var angles: Dictionary = {}
var selected: int = 3
var cam: Camera3D
var yaw: float = 0.9
var pitch: float = 0.19
var zoom: float = 3.6
var speed: float = 1.0
var cinematic: bool = false
var overview: bool = false
var elapsed: float = 0.0
var scans: Array = []
var orbit_lines: Array[MeshInstance3D] = []
var focus: Vector3 = Vector3.ZERO
var initialized: bool = false

func _ready() -> void:
	bodies = JSON.parse_string(FileAccess.get_file_as_string("res://generated/bodies.json"))
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode=Environment.BG_SKY
	var sky:=Sky.new()
	var sky_shader:=ShaderMaterial.new()
	sky_shader.shader=preload("res://shaders/space_sky.gdshader")
	sky.sky_material=sky_shader;e.sky=sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color("b5c5ee")
	e.ambient_light_energy = 0.12
	env.environment = e
	add_child(env)
	var rng := RandomNumberGenerator.new()
	rng.seed = 25698
	var star_mesh := SphereMesh.new()
	star_mesh.radius = 0.45
	star_mesh.height = 0.9
	star_mesh.radial_segments = 5
	star_mesh.rings = 3
	var stars_mat := StandardMaterial3D.new()
	stars_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	stars_mat.vertex_color_use_as_albedo = true
	star_mesh.material = stars_mat
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = star_mesh
	mm.instance_count = 3600
	for i in mm.instance_count:
		var v := Vector3(rng.randfn(),rng.randfn(),rng.randfn()).normalized()
		if i < 1700:
			v = Vector3(rng.randfn(),rng.randfn()*0.16,rng.randfn()).normalized().rotated(Vector3.FORWARD,0.42)
		var sc := rng.randf_range(0.6,2.4)
		mm.set_instance_transform(i,Transform3D(Basis.IDENTITY.scaled(Vector3.ONE*sc),v*2800.0))
		mm.set_instance_color(i,Color(0.57+rng.randf()*0.43,0.68+rng.randf()*0.32,0.8+rng.randf()*0.2))
	var sm := MultiMeshInstance3D.new()
	sm.multimesh = mm
	add_child(sm)
	for i in bodies.size():
		var b: Dictionary = bodies[i]
		var root := Node3D.new()
		root.name = b.id
		add_child(root)
		angles[b.id] = fmod(float(i)*1.8,TAU)
		var r: float = b.radius
		var mat := M.material(Color.WHITE,0.89)
		if b.id == "sun":
			var s := ShaderMaterial.new()
			s.shader = preload("res://shaders/sun.gdshader")
			M.sphere(root,Vector3.ZERO,r,s,64)
			var light := OmniLight3D.new()
			light.omni_range = 1700
			light.omni_attenuation = 0.18
			light.light_energy = 5.0
			light.light_color = Color("fff0d4")
			root.add_child(light)
			_atmosphere(root,r*1.09,Color(1,0.37,0.06))
		else:
			var planet_mat:=ShaderMaterial.new()
			planet_mat.shader=preload("res://shaders/planet.gdshader")
			planet_mat.set_shader_parameter("surface_map",load("res://generated/"+b.id+".png"))
			planet_mat.set_shader_parameter("night_map",load("res://generated/lights.png"))
			planet_mat.set_shader_parameter("earth",b.id=="earth")
			planet_mat.set_shader_parameter("gas",b.id in ["jupiter","saturn","uranus","neptune"])
			var gas_tint:Color={"earth":Color("70b7f8"),"venus":Color("cdb783"),"jupiter":Color("d9c9b2"),"saturn":Color("e0cc96"),"uranus":Color("7cddd7"),"neptune":Color("779de4"),"mars":Color("c4825a")}.get(b.id,Color.GRAY)
			planet_mat.set_shader_parameter("atmosphere",gas_tint)
			planet_mat.set_shader_parameter("atmosphere_strength",1.0 if b.id in ["earth","venus","jupiter","saturn","uranus","neptune"] else .16 if b.id=="mars" else 0.0)
			var globe:=M.sphere(root,Vector3.ZERO,r,planet_mat,96)
			globe.rotation.z=deg_to_rad(float(b.axialTilt))
			if b.id in ["earth","venus","jupiter","saturn","uranus","neptune","mars"]:
				_atmosphere(root,r*1.027,gas_tint)
			if b.id=="earth":
				var cloud:=ShaderMaterial.new()
				cloud.shader=preload("res://shaders/cloud_layer.gdshader")
				cloud.set_shader_parameter("cloud_map",load("res://generated/clouds.png"))
				var cloud_globe:=M.sphere(root,Vector3.ZERO,r*1.012,cloud,96)
				cloud_globe.rotation.z=globe.rotation.z
			if b.id=="saturn" or b.id=="uranus":
				_rings(root,r,b.id=="saturn")
			if b.id!="moon":
				_draw_orbit(b)
		planets[b.id]=root
	var asteroid_mesh:=SphereMesh.new();asteroid_mesh.radius=.65;asteroid_mesh.height=1.3;asteroid_mesh.radial_segments=6;asteroid_mesh.rings=4
	var asteroid_mat:=M.material(Color("7c7165"),.97);asteroid_mesh.material=asteroid_mat
	var belt:=MultiMesh.new();belt.transform_format=MultiMesh.TRANSFORM_3D;belt.mesh=asteroid_mesh;belt.instance_count=1280
	for i in belt.instance_count:
		var a:=rng.randf()*TAU;var dist:=rng.randf_range(278.0,333.0)
		var sc:=rng.randf_range(.31,1.4)
		var t:=Transform3D(Basis.IDENTITY.rotated(Vector3.UP,a).scaled(Vector3(sc,sc*.68,sc*.86)),Vector3(cos(a)*dist,rng.randfn()*4.0,sin(a)*dist))
		belt.set_instance_transform(i,t)
	var belt_node:=MultiMeshInstance3D.new();belt_node.multimesh=belt;add_child(belt_node)
	cam=Camera3D.new()
	cam.far=6500
	cam.near=0.08
	cam.fov=53
	add_child(cam)
	cam.current=true
	_update_positions(0)
	focus=planets["earth"].position
	initialized=true
	_update_camera(1)

func _atmosphere(parent: Node3D,r: float,color: Color) -> void:
	var m := ShaderMaterial.new()
	m.shader=preload("res://shaders/atmosphere.gdshader")
	m.set_shader_parameter("tint",color)
	M.sphere(parent,Vector3.ZERO,r,m,48)

func _rings(parent: Node3D,r:float,saturn:bool) -> void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var bands:=44 if saturn else 12
	for j in bands:
		if j in [22,23,36] and saturn:
			continue
		var r0:=r*(1.27+float(j)*(1.23/bands))
		var r1:=r0+r*(1.19/bands)
		var c:=Color(0.62+sin(j*2.3)*0.12,0.54+sin(j*1.7)*0.10,0.43+sin(j*.5)*.07,0.72)
		for i in 180:
			var a:=TAU*i/180.0
			var b:=TAU*(i+1)/180.0
			for v in [Vector3(cos(a)*r0,0,sin(a)*r0),Vector3(cos(b)*r0,0,sin(b)*r0),Vector3(cos(a)*r1,0,sin(a)*r1),Vector3(cos(a)*r1,0,sin(a)*r1),Vector3(cos(b)*r0,0,sin(b)*r0),Vector3(cos(b)*r1,0,sin(b)*r1)]:
				st.set_color(c)
				st.add_vertex(v)
	st.generate_normals()
	var mat:=M.material(Color.WHITE)
	mat.vertex_color_use_as_albedo=true
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.cull_mode=BaseMaterial3D.CULL_DISABLED
	var n:=M.mesh(parent,st.commit(),Vector3.ZERO,mat)
	n.rotation.z=deg_to_rad(27.0 if saturn else 97.8)

func _draw_orbit(b:Dictionary) -> void:
	var st:=ImmediateMesh.new()
	var mat:=M.material(Color(0.15,0.27,0.35,0.50))
	mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
	st.surface_begin(Mesh.PRIMITIVE_LINE_STRIP,mat)
	for i in 181:
		var a:=TAU*i/180.0
		st.surface_add_vertex(_position(b,a))
	st.surface_end()
	orbit_lines.append(M.mesh(self,st,Vector3.ZERO))

func _position(b:Dictionary,a:float)->Vector3:
	var ecc:float=b.eccentricity
	var dist:float=b.distance*(1-ecc*ecc)/(1+ecc*cos(a))
	return Vector3(cos(a)*dist,sin(a)*dist*sin(deg_to_rad(float(b.inclination))),sin(a)*dist*cos(deg_to_rad(float(b.inclination))))

func _update_positions(dt:float)->void:
	for b in bodies:
		var n:Node3D=planets[b.id]
		if b.id!="sun":
			angles[b.id]=fmod(float(angles[b.id])+TAU*dt*6.67/maxf(1,float(b.period))*speed,TAU)
			n.position=_position(b,float(angles[b.id]))
			if b.id=="moon":
				n.position+=planets["earth"].position
		n.rotation.y+=dt*TAU/maxf(2,absf(float(b.siderealHours)))*signf(float(b.siderealHours))*speed

func _update_camera(dt:float)->void:
	var b:Dictionary=bodies[selected]
	var target:=Vector3.ZERO if overview else (planets[b.id] as Node3D).position
	focus=focus.lerp(target,1-exp(-dt*7.0))
	var dist:=1450.0 if overview else maxf(float(b.radius)*zoom,8)
	var offset:=Vector3(cos(pitch)*sin(yaw),sin(pitch),cos(pitch)*cos(yaw))*dist
	cam.position=focus+offset
	cam.look_at(focus)
	for line in orbit_lines:
		line.visible=overview

func _process(dt:float)->void:
	if not initialized:return
	_update_positions(minf(dt,0.1))
	if cinematic:
		yaw+=dt*0.15
		elapsed+=dt
		if elapsed>11:
			elapsed=0
			select_body(1)
	_update_camera(dt)

func select_body(step:int)->void:
	selected=posmod(selected+step,bodies.size())
	overview=false
	zoom=3.6
	changed.emit()

func drag(relative:Vector2)->void:
	yaw-=relative.x*0.005
	pitch=clampf(pitch+relative.y*0.004,-1.25,1.25)

func zoom_by(amount:float)->void:
	zoom=clampf(zoom*amount,1.55,14.0)
