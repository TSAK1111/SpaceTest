extends Control

var world:Node3D
var earth:bool=true

func _process(_dt:float)->void:
	if visible:queue_redraw()

func _point(p:Vector3)->Vector2:
	if earth:return Vector2((p.x+320.0)/512.0,(p.z+384.0)/512.0)*size
	return Vector2((p.x+192.0)/384.0,(p.z+192.0)/384.0)*size

func _draw()->void:
	if not is_instance_valid(world) or not world.initialized:return
	draw_rect(Rect2(Vector2.ZERO,size),Color("102b32"))
	var grid_color:=Color("25434a")
	for i in range(1,8):
		draw_line(Vector2(size.x*i/8.0,0),Vector2(size.x*i/8.0,size.y),grid_color,1.0)
		draw_line(Vector2(0,size.y*i/8.0),Vector2(size.x,size.y*i/8.0),grid_color,1.0)
	if earth:
		for route in world.world.roads:
			var points:=PackedVector2Array()
			for p in route.points:points.append(_point(Vector3(p.x,0,p.z)))
			if points.size()>1:
				draw_polyline(points,Color("465c53"),7.0,true)
				draw_polyline(points,Color("b4b29a"),2.4,true)
	for marker in world.markers:
		var p:=_point(marker.pos)
		var color:=Color("96e6c1") if marker.kind=="sample" else Color("f3db9d")
		draw_circle(p,4.8,color)
		if marker.kind!="sample":draw_string(ThemeDB.fallback_font,p+Vector2(7,-6),str(marker.label),HORIZONTAL_ALIGNMENT_LEFT,-1,12,Color("e8f6e7"))
	var player:Vector3=world.player.position
	var p:=_point(player)
	draw_circle(p,8,Color("06171c"));draw_circle(p,5,Color("a8f9f5"))
	var d:=Vector2(-sin(world.yaw),-cos(world.yaw))
	draw_line(p,p+d*15,Color("a8f9f5"),2.5,true)
	draw_string(ThemeDB.fallback_font,Vector2(9,18),"N",HORIZONTAL_ALIGNMENT_LEFT,-1,14,Color("c4e5dc"))
