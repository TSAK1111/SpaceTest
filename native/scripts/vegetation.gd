extends RefCounted
const M=preload("res://scripts/mesh_tools.gd")

static func foliage_mat(low:Color,high:Color)->ShaderMaterial:
	var m:=ShaderMaterial.new()
	m.shader=preload("res://shaders/foliage.gdshader")
	m.set_shader_parameter("bottom_color",low)
	m.set_shader_parameter("top_color",high)
	return m

static func pine()->ArrayMesh:
	# Irregular knotted boughs, nested branch skirts and layered juvenile tips.
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var random:=RandomNumberGenerator.new()
	random.seed=44031
	for tier in 7:
		var y:=.10+tier*.12
		var radius:float=.52*(1.0-float(tier)/8.4)
		var count: int=12-tier
		var next_y:float=y+.25
		for j in count:
			var a:=TAU*j/count+tier*.48
			var offset:=TAU/count*.43
			var r:=radius*random.randf_range(.82,1.17)
			var edge:=Vector3(cos(a)*r,y+random.randf_range(-.036,.023),sin(a)*r)
			var left:=Vector3(cos(a-offset)*radius*.77,y+.075,sin(a-offset)*radius*.77)
			var right:=Vector3(cos(a+offset)*radius*.77,y+.075,sin(a+offset)*radius*.77)
			var apex:=Vector3(cos(a)*radius*.20,next_y,sin(a)*radius*.20)
			var core:=Vector3(0,y+.075,0)
			for p in [edge,left,apex,edge,apex,right,edge,right,core,edge,core,left]:
				st.set_uv(Vector2(0,p.y));st.add_vertex(p)
	st.generate_normals()
	return st.commit()

static func deciduous()->ArrayMesh:
	# Crown built from multiple individual leaf clusters rather than a single sphere.
	var st:=SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng:=RandomNumberGenerator.new();rng.seed=39830
	for cluster in 19:
		var a:=TAU*cluster/6.7
		var y:=.20+float(cluster%7)*.09
		var r:=.32*sqrt(maxf(.08,1-pow((y-.45)*2.1,2)))
		var p:=Vector3(cos(a)*r,y,sin(a)*r)
		var size:=rng.randf_range(.13,.24)
		var top:=p+Vector3.UP*size*1.05
		var bot:=p-Vector3.UP*size*.72
		for j in 7:
			var t:=TAU*j/7.0;var t2:=TAU*(j+1)/7.0
			var a0:=p+Vector3(cos(t)*size,0,sin(t)*size)
			var a1:=p+Vector3(cos(t2)*size,0,sin(t2)*size)
			for v in [top,a0,a1,bot,a1,a0]:
				st.set_uv(Vector2(0,clampf(v.y,0,1)));st.add_vertex(v)
	st.generate_normals()
	return st.commit()

static func grass()->ArrayMesh:
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng:=RandomNumberGenerator.new();rng.seed=23802
	for i in 11:
		var angle:=rng.randf()*TAU
		var center:=Vector3(rng.randf_range(-.20,.20),0,rng.randf_range(-.20,.20))
		var height:=rng.randf_range(.24,.55)
		var width:=rng.randf_range(.024,.05)
		var dir:=Vector3(cos(angle),0,sin(angle))
		var side:=Vector3(-dir.z,0,dir.x)*width
		var middle:=center+Vector3.UP*height*.52+dir*.065
		var tip:=center+Vector3.UP*height+dir*.18
		var a:=center-side;var b:=center+side;var c:=middle+side*.63;var d:=middle-side*.63
		for v in [a,b,d,b,c,d,d,c,tip]:
			st.set_uv(Vector2(0,v.y/height));st.add_vertex(v)
	st.generate_normals()
	return st.commit()

static func flowers()->ArrayMesh:
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng:=RandomNumberGenerator.new();rng.seed=53849
	for n in 4:
		var p:=Vector3(rng.randf_range(-.14,.14),rng.randf_range(.19,.34),rng.randf_range(-.14,.14))
		var stem:=Vector3(p.x,0,p.z)
		for a in [Vector3(.018,0,0),Vector3(0,0,.018)]:
			for v in [stem-a,stem+a,p,stem-a,p,stem+a]:
				st.set_color(Color("426b34"));st.add_vertex(v)
		for i in 6:
			var t:=TAU*i/6.0;var t2:=TAU*(i+1)/6.0
			var c1:=p+Vector3(cos(t)*.075,.02,sin(t)*.075)
			var c2:=p+Vector3(cos(t2)*.075,.02,sin(t2)*.075)
			for v in [p,c2,c1]:
				st.set_color(Color("f5cf79") if n%2==0 else Color("e7c4db"));st.add_vertex(v)
	st.generate_normals()
	return st.commit()

static func stone()->ArrayMesh:
	var st:=SurfaceTool.new();st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rng:=RandomNumberGenerator.new();rng.seed=43081
	var rim:Array[Vector3]=[]
	for i in 8:
		var a:=TAU*i/8
		rim.append(Vector3(cos(a)*rng.randf_range(.42,.56),rng.randf_range(.10,.23),sin(a)*rng.randf_range(.42,.56)))
	var top:=Vector3(.09,.55,.03);var bottom:=Vector3(0,-.08,0)
	for i in rim.size():
		for v in [top,rim[i],rim[(i+1)%rim.size()],bottom,rim[(i+1)%rim.size()],rim[i]]:
			st.set_uv(Vector2(v.x,v.z));st.add_vertex(v)
	st.generate_normals()
	return st.commit()
