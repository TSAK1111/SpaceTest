extends Node3D

const M = preload("res://scripts/mesh_tools.gd")
const Architecture = preload("res://scripts/architecture.gd")
const Vegetation = preload("res://scripts/vegetation.gd")
signal event(message: String)
var body_id: String = "earth"
var player: CharacterBody3D
var cam: Camera3D
var yaw: float = -PI/2
var pitch: float = -0.06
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
var wheel_spin:float=0.0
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
var roof_materials:Array[StandardMaterial3D]=[]
var canopy_materials:Array[ShaderMaterial]=[]
var detail_quality:float=1.0
var birds:Array[Node3D]=[]
var bird_clock:float=0.0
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
	for id in ["paving","meadow","granite","forest","soil","paving_normal","meadow_normal","granite_normal","terrain_mask"]:
		terrain_mat.set_shader_parameter(id,load("res://generated/"+id+".png"))
	terrain_mat.set_shader_parameter("is_earth",earth)
	if earth:
		world=JSON.parse_string(FileAccess.get_file_as_string("res://generated/world.json"))
		for r in world.regions:
			_terrain_region(r)
		spawn=Vector3(-205,0,-108)
		spawn.y=height_at(spawn.x,spawn.z)+0.2
		_water()
		_buildings()
		_forest()
		_road_details()
		_make_birds()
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
	env.ambient_light_energy=0.42
	env.fog_enabled=earth
	env.fog_light_color=Color("b3d2cb")
	env.fog_density=0.00072
	w.environment=env
	add_child(w)
	sun=DirectionalLight3D.new()
	sun.rotation_degrees=Vector3(-38,-52,0)
	sun.light_color=Color("ffefd1")
	sun.light_energy=1.65
	sun.shadow_enabled=true
	sun.directional_shadow_max_distance=145
	sun.directional_shadow_mode=DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
	sun.shadow_bias=.08
	sun.shadow_normal_bias=.58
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
	var kind:="refuge" if x==-215 else "ranger" if style==1 else "observatory" if x==-244 else "station"
	var result:=Architecture.build(self,Vector3(x,y,z),label,kind)
	for n in result.roof:
		if n.material_override is StandardMaterial3D and not n.material_override in roof_materials:
			roof_materials.append(n.material_override)
	var mark_pos:Vector3=result.entrance
	mark_pos.y=height_at(mark_pos.x,mark_pos.z)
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
	var birch_trunks:Array[Transform3D]=[]
	var pine_crowns:Array[Transform3D]=[]
	var broad_crowns:Array[Transform3D]=[]
	var birch_crowns:Array[Transform3D]=[]
	var rocks:Array[Transform3D]=[]
	var flowers:Array[Transform3D]=[]
	var grasses:Array[Transform3D]=[]
	var tree_cells:Dictionary={}
	var trunk_body:=StaticBody3D.new();trunk_body.name="TreeCollisions";add_child(trunk_body)
	var trunk_shape:=CylinderShape3D.new();trunk_shape.radius=.22;trunk_shape.height=4.0
	for i in 10300:
		var x:=rng.randf_range(-315,188)
		var z:=rng.randf_range(-380,124)
		var y:=height_at(x,z)
		if y<2 or _field(x,z,7)>.025 or _field(x,z,8)<.38:continue
		var cell:=Vector2i(floori(x/4.3),floori(z/4.3))
		if tree_cells.has(cell):continue
		var safe:=true
		for site in [Vector2(-215,-120),Vector2(-153,-68),Vector2(-17,-235),Vector2(-244,-163)]:
			if site.distance_to(Vector2(x,z))<17:safe=false
		if not safe:continue
		tree_cells[cell]=true
		var col:=CollisionShape3D.new();col.shape=trunk_shape;col.position=Vector3(x,y+2,z);trunk_body.add_child(col)
		var h:=rng.randf_range(5.4,13.2)
		var p:=Vector3(x,y,z)
		var rot:=Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU)
		var width:=rng.randf_range(.33,.58)*h
		var kind:=rng.randf()
		if kind<.69:
			trunks.append(Transform3D(rot.scaled(Vector3(h*.04,h*.79,h*.04)),p+Vector3.UP*h*.39))
			pine_crowns.append(Transform3D(rot.scaled(Vector3(width,h*.91,width)),p+Vector3.UP*h*.15))
		elif kind<.87:
			trunks.append(Transform3D(rot.scaled(Vector3(h*.075,h*.80,h*.075)),p+Vector3.UP*h*.40))
			broad_crowns.append(Transform3D(rot.scaled(Vector3(width*1.48,h*.66,width*1.42)),p+Vector3.UP*h*.31))
		else:
			birch_trunks.append(Transform3D(rot.scaled(Vector3(h*.042,h*.9,h*.042)),p+Vector3.UP*h*.45))
			birch_crowns.append(Transform3D(rot.scaled(Vector3(width*1.05,h*.7,width)),p+Vector3.UP*h*.27))
		if pine_crowns.size()+broad_crowns.size()+birch_crowns.size()>=1870:break
	for i in 1800:
		var x:=rng.randf_range(-313,185);var z:=rng.randf_range(-378,123)
		var y:=height_at(x,z)
		if y<1.2 or _field(x,z,7)>.025:continue
		var s:=rng.randf_range(.14,1.5)
		rocks.append(Transform3D(Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU).scaled(Vector3(s,s*.85,s*.9)),Vector3(x,y,z)))
	# Dense meadow clumps arranged across the play area, with more at the summit.
	for i in 11200:
		var x:=rng.randf_range(-310,184)
		var z:=rng.randf_range(-373,121)
		if i<6800:
			x=rng.randf_range(-267,-145);z=rng.randf_range(-190,-61)
		if _field(x,z,7)>.015 or _field(x,z,10)<.22:continue
		var h:=height_at(x,z)
		if h<1.4:continue
		var scale_factor:=rng.randf_range(.44,1.3)
		var tr:=Transform3D(Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU).scaled(Vector3.ONE*scale_factor),Vector3(x,h-.035,z))
		grasses.append(tr)
		if rng.randf()<.13:flowers.append(tr)
	var c:=CylinderMesh.new();c.top_radius=.27;c.bottom_radius=.50;c.height=1;c.radial_segments=9
	_instances(c,Architecture.pbr("timber",Color("6e604c"),.97,.48),trunks)
	var birch:=CylinderMesh.new();birch.top_radius=.24;birch.bottom_radius=.50;birch.height=1;birch.radial_segments=9
	_instances(birch,Architecture.pbr("timber",Color("c6c5b2"),.94,2.8),birch_trunks)
	var pine_mat:=Vegetation.foliage_mat(Color("193b29"),Color("52733b"))
	var broad_mat:=Vegetation.foliage_mat(Color("27462b"),Color("7b9150"))
	var birch_mat:=Vegetation.foliage_mat(Color("365729"),Color("9fa44d"))
	var grass_mat:=Vegetation.foliage_mat(Color("264426"),Color("89934a"))
	canopy_materials.append_array([pine_mat,broad_mat,birch_mat,grass_mat])
	var pine_low:=CylinderMesh.new();pine_low.top_radius=.04;pine_low.bottom_radius=.48;pine_low.height=.92;pine_low.radial_segments=8;pine_low.rings=1
	var broad_low:=SphereMesh.new();broad_low.radius=.48;broad_low.height=.90;broad_low.radial_segments=8;broad_low.rings=5
	_tree_lod(Vegetation.pine(),pine_low,pine_mat,pine_crowns)
	_tree_lod(Vegetation.deciduous(),broad_low,broad_mat,broad_crowns)
	_tree_lod(Vegetation.deciduous(),broad_low,birch_mat,birch_crowns)
	_instances(Vegetation.stone(),Architecture.pbr("granite",Color("a7a59a"),.92,.9),rocks)
	_instances_chunked(Vegetation.grass(),grass_mat,grasses,84.0)
	var bloom:=M.material(Color.WHITE);bloom.vertex_color_use_as_albedo=true;bloom.cull_mode=BaseMaterial3D.CULL_DISABLED
	_instances_chunked(Vegetation.flowers(),bloom,flowers,65.0)

func _tree_lod(high:Mesh,low:Mesh,mat:Material,transforms:Array[Transform3D])->void:
	high.surface_set_material(0,mat);low.surface_set_material(0,mat)
	var groups:Dictionary={}
	for t in transforms:
		var key:=Vector2i(floori(t.origin.x/48),floori(t.origin.z/48))
		if not groups.has(key):groups[key]=[]
		groups[key].append(t)
	for key in groups:
		var list:Array=groups[key]
		var first:Transform3D=list[0]
		var center:=Vector3(key.x*48+24,first.origin.y,key.y*48+24)
		for lod in 2:
			var mm:=MultiMesh.new();mm.transform_format=MultiMesh.TRANSFORM_3D;mm.mesh=high if lod==0 else low
			mm.instance_count=list.size()
			for i in list.size():
				var t:Transform3D=list[i];t.origin-=center
				# Low crown primitives are centred; translate to preserve tall silhouettes.
				if lod==1:t.origin.y+=t.basis.get_scale().y*.39
				mm.set_instance_transform(i,t)
			var n:=MultiMeshInstance3D.new();n.position=center;n.multimesh=mm
			n.visibility_range_end=155 if lod==0 else 1050
			n.visibility_range_begin=0 if lod==0 else 155
			n.visibility_range_end_margin=9 if lod==0 else 0
			n.visibility_range_begin_margin=0 if lod==0 else 9
			if lod==1:n.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(n)

func _instances_chunked(mesh:Mesh,mat:Material,transforms:Array[Transform3D],max_distance:float)->void:
	var tiles:Dictionary={}
	for t in transforms:
		var key:=Vector2i(floori(t.origin.x/24),floori(t.origin.z/24))
		if not tiles.has(key):tiles[key]=[]
		tiles[key].append(t)
	mesh.surface_set_material(0,mat)
	for key in tiles:
		var n:=MultiMeshInstance3D.new()
		var first:Transform3D=tiles[key][0]
		n.position=Vector3(key.x*24+12,first.origin.y,key.y*24+12)
		var mm:=MultiMesh.new();mm.transform_format=MultiMesh.TRANSFORM_3D;mm.mesh=mesh
		var list:Array=tiles[key];mm.instance_count=list.size()
		for i in list.size():
			var t:Transform3D=list[i];t.origin-=n.position
			mm.set_instance_transform(i,t)
		n.multimesh=mm;n.visibility_range_end=max_distance;n.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(n)

func _road_details()->void:
	var posts:Array[Transform3D]=[]
	var tops:Array[Transform3D]=[]
	var verge:Array[Transform3D]=[]
	var post_mesh:=BoxMesh.new();post_mesh.size=Vector3(.17,.92,.17)
	var cap_mesh:=BoxMesh.new();cap_mesh.size=Vector3(.205,.21,.205)
	for route in world.roads:
		var points:Array=route.points
		for i in range(2,points.size()-2,3):
			var p:Dictionary=points[i]
			var prev:Dictionary=points[i-1]
			var next:Dictionary=points[i+1]
			var tangent:=Vector2(float(next.x-prev.x),float(next.z-prev.z)).normalized()
			var normal:=Vector2(-tangent.y,tangent.x)
			var side:=1.0 if i%2==0 else -1.0
			var v:=Vector2(p.x,p.z)+normal*(4.5*side)
			if _field(v.x,v.y,7)>.04:continue
			var y:=height_at(v.x,v.y)
			if y<2:continue
			var xf:=Transform3D(Basis.IDENTITY.rotated(Vector3.UP,atan2(tangent.x,tangent.y)),Vector3(v.x,y+.43,v.y))
			posts.append(xf)
			xf.origin.y+=.40;tops.append(xf)
			for k in [-1,1]:
				var at:Vector2=Vector2(p.x,p.z)+normal*(4.0*k)+tangent*rng.randf_range(-.7,.7)
				if _field(at.x,at.y,7)>.10:continue
				var sc:=rng.randf_range(.25,.65)
				verge.append(Transform3D(Basis.IDENTITY.rotated(Vector3.UP,rng.randf()*TAU).scaled(Vector3(sc,sc*.6,sc)),Vector3(at.x,height_at(at.x,at.y),at.y)))
	_instances(post_mesh,Architecture.pbr("timber",Color("c5bda7"),.9,1.3),posts)
	_instances(cap_mesh,M.material(Color("5b4233")),tops)
	_instances(Vegetation.stone(),Architecture.pbr("masonry",Color("a49d88"),.93,1.3),verge)

func _make_birds()->void:
	var mat:=M.material(Color("263d43"),.94)
	for i in 8:
		var bird:=Node3D.new();add_child(bird)
		M.sphere(bird,Vector3.ZERO,.14,mat,12).scale=Vector3(.72,.58,1.84)
		for side in [-1,1]:
			var wing:=Node3D.new();wing.position.x=side*.07;bird.add_child(wing);wing.name="wing_left" if side==-1 else "wing_right"
			var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
			for v in [Vector3.ZERO,Vector3(side*.59,.04,.10),Vector3(side*.94,.00,.29),Vector3.ZERO,Vector3(side*.94,0,.29),Vector3(side*.28,0,.25),Vector3.ZERO,Vector3(side*.28,0,.25),Vector3(side*.10,0,-.15)]:
				st.add_vertex(v)
			st.generate_normals()
			var wingmat:=M.material(Color("344b50"));wingmat.cull_mode=BaseMaterial3D.CULL_DISABLED
			M.mesh(wing,st.commit(),Vector3.ZERO,wingmat)
		birds.append(bird)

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
	# Fenders, footboards, tail-light, spring, exhaust and mirrors.
	for z in [-.72,.72]:
		var mudguard:=M.sphere(scooter,Vector3(0,.51,z),.37,paint,28)
		mudguard.scale=Vector3(.37,.52,1.02)
	for side in [-1,1]:
		M.box(scooter,Vector3(side*.23,.42,-.06),Vector3(.12,.065,.74),rubber)
		var stalk:=M.cylinder(scooter,Vector3(side*.31,1.48,-.76),.018,.018,.35,steel,8)
		stalk.rotation.z=side*.28
		var mirror:=M.sphere(scooter,Vector3(side*.35,1.66,-.75),.12,steel,16);mirror.scale=Vector3(1,.67,.19)
		M.cylinder(scooter,Vector3(side*.25,.50,.47),.045,.045,.48,steel,12)
	var tail:=M.box(scooter,Vector3(0,.77,.90),Vector3(.27,.15,.07),M.material(Color("d82c21"),.25))
	tail.material_override.emission_enabled=true;tail.material_override.emission=Color("d01f18")
	var pipe:=M.cylinder(scooter,Vector3(.25,.25,.46),.075,.075,.57,steel,12);pipe.rotation.x=PI/2
	M.text_label(scooter,Vector3(0,1.9,0),"Lambretta",Color("c7f5ce"),30)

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
		player.position=scooter.position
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
		wheel_spin+=drive_speed*dt/.34
		for wheel in wheels:wheel.rotation.x=wheel_spin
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
	avatar.position.y=-.20 if riding else 0.0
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
		bird_clock+=dt
		for i in birds.size():
			var a:float=bird_clock*.115+i*.13
			var bird:Node3D=birds[i]
			var point:=Vector3(-132+sin(a)*88.0+i*1.6,211+sin(a*1.8+i)*8.0,-100+cos(a)*66.0+i*2.2)
			bird.position=point
			bird.rotation.y=atan2(-cos(a)*88.0,sin(a)*66.0)
			bird.get_node("wing_left").rotation.z=sin(bird_clock*5.0+i*.6)*.60
			bird.get_node("wing_right").rotation.z=-sin(bird_clock*5.0+i*.6)*.60
			bird.visible=weather<2 and not night
		wetness=move_toward(wetness,1.0 if weather==2 else 0.0,dt*.09)
		snow=move_toward(snow,1.0 if weather==3 else 0.0,dt*.055)
		terrain_mat.set_shader_parameter("wetness",wetness)
		terrain_mat.set_shader_parameter("snow",snow)
		water_mat.set_shader_parameter("storm",wetness)
		var overcast:=0.0 if weather==0 else .65
		sky_mat.set_shader_parameter("clouds",.39+overcast*.59)
		sky_mat.set_shader_parameter("storm",overcast)
		sky_mat.set_shader_parameter("sun_dir",sun.global_transform.basis.z)
		water_mat.set_shader_parameter("night",1.0 if night else 0.0)
		sky_mat.set_shader_parameter("dark",1.0 if night else 0.0)
		sky_mat.set_shader_parameter("zenith",Color("081329") if night else Color("235f9a").lerp(Color("6b7e8d"),overcast))
		sky_mat.set_shader_parameter("horizon",Color("192e40") if night else Color("bccfd7").lerp(Color("adbabf"),overcast))
		sun.light_energy=.14 if night else 1.65-overcast*.85
		env.ambient_light_energy=.20 if night else .46+overcast*.16
		env.fog_density=.012 if weather==4 else .0038 if weather>=2 else .0009

		for roof in roof_materials:
			roof.albedo_color=Color("64727a").lerp(Color("e0e8ef"),snow*.90).darkened(wetness*.18)
		for foliage in canopy_materials:
			foliage.set_shader_parameter("wind",.72+overcast*.76)
			foliage.set_shader_parameter("snow",snow*.76)
