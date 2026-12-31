extends RefCounted

static func material(color: Color, roughness: float = 0.85, texture: String = "") -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = roughness
	if not texture.is_empty():
		m.albedo_texture = load("res://generated/" + texture + ".png")
		m.uv1_scale = Vector3(2,2,2)
		m.uv1_triplanar = true
		m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	return m

static func mesh(parent: Node3D, geometry: Mesh, pos: Vector3, mat: Material = null) -> MeshInstance3D:
	var n := MeshInstance3D.new()
	n.mesh = geometry
	n.position = pos
	if mat:
		n.material_override = mat
	parent.add_child(n)
	return n

static func box(parent: Node3D, pos: Vector3, size: Vector3, mat: Material, collide: bool = false) -> MeshInstance3D:
	var b := BoxMesh.new()
	b.size = size
	var n := mesh(parent,b,pos,mat)
	if collide:
		var body := StaticBody3D.new()
		n.add_child(body)
		var c := CollisionShape3D.new()
		var s := BoxShape3D.new()
		s.size = size
		c.shape = s
		body.add_child(c)
	return n

static func sphere(parent: Node3D, pos: Vector3, radius: float, mat: Material, segments: int = 32) -> MeshInstance3D:
	var s := SphereMesh.new()
	s.radius = radius
	s.height = radius * 2
	s.radial_segments = segments
	s.rings = maxi(6,segments/2)
	return mesh(parent,s,pos,mat)

static func cylinder(parent: Node3D, pos: Vector3, top: float, bottom: float, height: float, mat: Material, sides: int = 12) -> MeshInstance3D:
	var c := CylinderMesh.new()
	c.top_radius = top
	c.bottom_radius = bottom
	c.height = height
	c.radial_segments = sides
	c.rings = 1
	return mesh(parent,c,pos,mat)

static func text_label(parent: Node3D, pos: Vector3, title: String, color: Color = Color("ecf9ee"), size: int = 42) -> Label3D:
	var l := Label3D.new()
	l.text = title
	l.position = pos
	l.font_size = size
	l.pixel_size = 0.014
	l.outline_size = 8
	l.modulate = color
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.no_depth_test = false
	parent.add_child(l)
	return l
