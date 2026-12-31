extends RefCounted
const M=preload("res://scripts/mesh_tools.gd")

static func pbr(id:String,tint:Color,roughness:float=.82,scale:float=1.0)->StandardMaterial3D:
	var m:=M.material(tint,roughness,id)
	m.uv1_scale=Vector3.ONE*scale
	var normal_path:="res://generated/"+id+"_normal.png"
	if ResourceLoader.exists(normal_path):
		m.normal_enabled=true
		m.normal_texture=load(normal_path)
		m.normal_scale=.74
	return m

static func beam(root:Node3D,a:Vector3,b:Vector3,thick:float,mat:Material)->void:
	var delta:=b-a
	var n:=M.box(root,(a+b)*.5,Vector3(thick,delta.length(),thick),mat)
	n.quaternion=Quaternion(Vector3.UP,delta.normalized())

static func gable(root:Node3D,z:float,width:float,height:float,base:float,mat:Material)->void:
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for pos in [Vector3(-width*.5,base,z),Vector3(0,base+height,z),Vector3(width*.5,base,z),Vector3(width*.5,base,z-.19),Vector3(0,base+height,z-.19),Vector3(-width*.5,base,z-.19)]:
		st.set_uv(Vector2(pos.x,pos.y)*.5);st.add_vertex(pos)
	st.generate_normals()
	var roof_gable:=M.mesh(root,st.commit(),Vector3.ZERO,mat)
	roof_gable.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED

static func window(root:Node3D,p:Vector3,size:Vector2,wood:Material,glass:Material,metal:Material,orientation:float=0)->void:
	var pivot:=Node3D.new()
	pivot.position=p;pivot.rotation.y=orientation;root.add_child(pivot)
	M.box(pivot,Vector3(0,0,.01),Vector3(size.x,size.y,.09),glass)
	for x in [-1,1]:
		M.box(pivot,Vector3(x*size.x*.5,0,.09),Vector3(.10,size.y+.12,.14),wood)
		M.box(pivot,Vector3(0,x*size.y*.5,.09),Vector3(size.x+.12,.10,.14),wood)
	M.box(pivot,Vector3(0,0,.09),Vector3(.07,size.y,.10),wood)
	M.box(pivot,Vector3(0,0,.10),Vector3(size.x,.07,.10),wood)
	M.box(pivot,Vector3(0,-size.y*.5-.07,.14),Vector3(size.x+.32,.13,.35),metal)

static func light_fixture(root:Node3D,pos:Vector3,metal:Material,glow:Material)->void:
	M.box(root,pos+Vector3(0,.10,0),Vector3(.18,.14,.24),metal)
	M.box(root,pos,Vector3(.12,.16,.14),glow)
	M.box(root,pos+Vector3(0,-.10,0),Vector3(.18,.08,.24),metal)

static func build(parent:Node3D,position:Vector3,label:String,kind:String)->Dictionary:
	var root:=Node3D.new()
	root.name=kind
	root.position=position
	parent.add_child(root)
	var timber:=pbr("timber",Color("b4a080"),.86,.65)
	var dark_wood:=pbr("timber",Color("574b3b"),.84,.75)
	var wood_light:=pbr("timber",Color("d1bb9d"),.78,.80)
	var stone:=pbr("masonry",Color("a8a397"),.93,.62)
	var plaster:=pbr("plaster",Color("d4d3c9"),.91,.84)
	var roof:=pbr("slate",Color("64727a"),.77,.72)
	var metal:=pbr("metal",Color("88979b"),.46,1.1)
	var solar:=pbr("solar",Color("455d83"),.30,1.3)
	var glass:=M.material(Color("81b4bc"),.11)
	glass.metallic=.23
	var warm:=M.material(Color("ffe3a1"),.34)
	warm.emission_enabled=true;warm.emission=Color("ffd19a");warm.emission_energy_multiplier=.45
	var trim:=dark_wood
	var cabin:=kind=="refuge" or kind=="ranger"
	var width:=10.8 if kind=="refuge" else 8.8 if kind=="ranger" else 10.0
	var depth:=8.2 if cabin else 7.2
	var wall_height:=3.1
	var half_w:=width*.5
	var half_d:=depth*.5
	var wall:=timber if cabin else plaster
	var floor_y:=.34
	var roof_nodes:Array[MeshInstance3D]=[]
	# Durable base and floor, with a real front opening and explicit frame.
	M.box(root,Vector3(0,.13,0),Vector3(width+.32,.42,depth+.32),stone,true)
	M.box(root,Vector3(0,floor_y,0),Vector3(width,.12,depth),wood_light,true)
	M.box(root,Vector3(0,wall_height*.5+.4,-half_d+.12),Vector3(width,wall_height,.24),wall,true)
	for s in [-1,1]:
		# Split side walls around visual bays; glass panes are solid windows, not entrances.
		M.box(root,Vector3(s*(half_w-.12),wall_height*.5+.4,0),Vector3(.24,wall_height,depth-.48),wall,true)
		var span:float=(width-2.35)*.5
		M.box(root,Vector3(s*(1.175+span*.5),wall_height*.5+.4,half_d-.12),Vector3(span,wall_height,.24),wall,true)
		M.box(root,Vector3(s*(half_w-.18),1.93,half_d+.06),Vector3(.26,3.3,.30),trim)
		M.box(root,Vector3(s*(half_w-.18),1.93,-half_d-.05),Vector3(.26,3.3,.3),trim)
		window(root,Vector3(s*(1.25+span*.50),2.06,half_d+.025),Vector2(span-.6,1.65),wood_light,glass,stone)
		window(root,Vector3(s*(half_w+.025),2.05,0),Vector2(2.80,1.6),wood_light,glass,stone,s*PI/2)
		if cabin:
			# Diagonal carpentry bracing, low rubble plinth, corner posts and rafters.
			M.box(root,Vector3(s*(half_w+.035),.59,0),Vector3(.15,.52,depth),stone)
			beam(root,Vector3(s*(half_w-.32),3.31,half_d+.11),Vector3(s*2.0,2.9,half_d+.11),.13,trim)
		M.box(root,Vector3(s*1.18,1.57,half_d+.10),Vector3(.20,2.40,.34),trim)
	M.box(root,Vector3(0,3.16,half_d-.12),Vector3(2.36,.68,.24),wall,true)
	M.box(root,Vector3(0,2.77,half_d+.08),Vector3(2.72,.24,.30),trim)
	M.box(root,Vector3(0,3.42,half_d+.08),Vector3(width+.22,.22,.32),trim)
	# Terraced and accessible entrance.
	var deck_depth:=2.8 if cabin else 2.25
	M.box(root,Vector3(0,.26,half_d+deck_depth*.5),Vector3(width*.72,.30,deck_depth),wood_light if cabin else stone,true)
	for i in 3:
		M.box(root,Vector3(0,.33-i*.105,half_d+deck_depth+.32+i*.36),Vector3(2.8,.18,.42),stone,true)
	for s in [-1,1]:
		var x:float=s*width*.345
		for j in 3:
			M.box(root,Vector3(x,.85,half_d+.3+j*(deck_depth-.6)*.5),Vector3(.13,1.12,.13),trim)
		M.box(root,Vector3(x,1.40,half_d+deck_depth*.5),Vector3(.16,.13,deck_depth),wood_light)
		M.box(root,Vector3(x,.86,half_d+deck_depth*.5),Vector3(.10,.08,deck_depth),trim)
		light_fixture(root,Vector3(s*1.55,2.65,half_d+.20),metal,warm)
	# Cabin roof: thick weatherproof double pitch, full gables, vents and timber rafter ends.
	if cabin:
		var rise:=2.45 if kind=="refuge" else 2.05
		var roof_ang:=atan2(rise,half_w)
		var slant:=sqrt(pow(half_w+.68,2)+pow(rise+.30,2))
		for s in [-1,1]:
			var rr:=M.box(root,Vector3(s*(half_w*.5+.16),3.52+rise*.5,0),Vector3(slant,.27,depth+1.45),roof)
			rr.rotation.z=-s*roof_ang;roof_nodes.append(rr)
			for z in [-half_d-.43,half_d+.43]:
				beam(root,Vector3(s*(half_w+.52),3.44,z),Vector3(0,3.52+rise,z),.19,trim)
			M.box(root,Vector3(s*(half_w+.55),3.42,0),Vector3(.18,.20,depth+1.4),metal)
			for k in 6:
				var z:float=-half_d-.43+float(k)*(depth+.86)/5.0
				M.box(root,Vector3(s*(half_w+.40),3.35,z),Vector3(.58,.16,.18),trim)
		gable(root,half_d+.01,width,rise,3.51,wall)
		gable(root,-half_d+.19,width,rise,3.51,wall)
		M.box(root,Vector3(0,3.58+rise,0),Vector3(.17,.20,depth+1.48),metal)
		M.box(root,Vector3(0,4.27,half_d+.13),Vector3(.88,.88,.12),trim)
		window(root,Vector3(0,4.27,half_d+.23),Vector2(.58,.60),wood_light,glass,metal)
		M.box(root,Vector3(half_w*.54,4.7,-half_d*.48),Vector3(.71,2.65,.72),stone)
		M.box(root,Vector3(half_w*.54,6.05,-half_d*.48),Vector3(.92,.15,.94),metal)
	else:
		var slab:=M.box(root,Vector3(0,3.69,0),Vector3(width+.65,.33,depth+.70),roof)
		roof_nodes.append(slab)
		for s in [-1,1]:
			M.box(root,Vector3(s*(half_w+.24),3.94,0),Vector3(.18,.40,depth+.58),metal)
		if kind=="observatory":
			M.cylinder(root,Vector3(0,4.22,-.6),2.8,2.9,.72,metal,40)
			var dome:=M.sphere(root,Vector3(0,4.59,-.6),2.78,metal,48)
			dome.scale=Vector3(1,.62,1)
			var slit:=M.box(root,Vector3(.10,5.52,.68),Vector3(.64,1.9,.20),solar)
			slit.rotation.x=.54
			M.cylinder(root,Vector3(3,4.56,-2.0),.045,.055,1.7,metal,10)
			M.sphere(root,Vector3(3,5.4,-2),.11,warm,16)
		else:
			for s in [-1,1]:
				var panel:=M.box(root,Vector3(s*2.25,4.12,-.4),Vector3(3.6,.09,2.3),solar)
				panel.rotation.x=deg_to_rad(-15)
				for k in 5:
					M.box(root,Vector3(s*2.25-1.5+k*.75,4.18,-.42),Vector3(.035,.035,2.33),metal).rotation.x=deg_to_rad(-15)
			M.cylinder(root,Vector3(0,4.73,-2.4),.065,.08,1.7,metal,12)
			var dish:=M.sphere(root,Vector3(0,5.34,-2.35),.9,metal,24)
			dish.scale=Vector3(1,.21,1);dish.rotation.z=.42
	# Furnished interior: work table, benches, shelves, bed, partition and storage.
	M.box(root,Vector3(-half_w+.94,1.08,-half_d+1.2),Vector3(1.5,.09,2.0),wood_light if cabin else metal,true)
	for x in [-1,1]:
		for z in [-1,1]:
			M.box(root,Vector3(-half_w+.94+x*.59,.70,-half_d+1.2+z*.84),Vector3(.12,.70,.12),trim)
	for k in 3:
		M.box(root,Vector3(-half_w+.94,1.2+k*.12,-half_d+.55),Vector3(.68,.11,.43),M.material(Color("51695e") if k%2==0 else Color("ac9068")))
	M.box(root,Vector3(half_w-1.15,.60,-half_d+1.04),Vector3(1.9,.40,1.92),trim,true)
	M.box(root,Vector3(half_w-1.15,.88,-half_d+1.04),Vector3(1.76,.25,1.8),M.material(Color("ced5c2")))
	M.box(root,Vector3(half_w-1.15,1.02,-half_d+.40),Vector3(1.32,.16,.39),M.material(Color("e1ded2")))
	for k in 3:
		M.box(root,Vector3(half_w-.35,1.0+k*.65,.25),Vector3(.51,.09,2.4),wood_light)
		for j in 3:
			M.box(root,Vector3(half_w-.37,1.16+k*.65,-.58+j*.75),Vector3(.31,.24,.34),M.material(Color("7c8e91") if cabin else Color("4e656d")))
	M.box(root,Vector3(0,1.50,-half_d+.28),Vector3(2.5,1.3,.16),M.material(Color("1e333b")))
	M.box(root,Vector3(0,1.50,-half_d+.39),Vector3(2.22,1.02,.04),solar)
	for k in 2:
		M.box(root,Vector3(0,3.2,-1.8+k*3.4),Vector3(.65,.11,.15),warm)
	# Dim interior lighting uses short range; nearby structures stay within mobile budgets.
	var light:=OmniLight3D.new()
	light.position=Vector3(0,2.8,0);light.light_color=Color("ffe5bb");light.light_energy=.42;light.omni_range=6.6;light.omni_attenuation=1.6;root.add_child(light)
	var sign:=M.box(root,Vector3(0,3.11,half_d+.35),Vector3(2.85,.52,.11),dark_wood)
	var lbl:=Label3D.new();lbl.text=label;lbl.font_size=40;lbl.pixel_size=.010;lbl.outline_size=2;lbl.modulate=Color("f8e9c7");lbl.position=Vector3(0,0,.07);sign.add_child(lbl)
	return {"root":root,"roof":roof_nodes,"entrance":position+Vector3(0,0,half_d+deck_depth+.65)}
