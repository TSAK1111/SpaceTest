extends Node

const Orbit = preload("res://scripts/orbit.gd")
const Surface = preload("res://scripts/surface.gd")
const FieldMap = preload("res://scripts/field_map.gd")
var stage: Node3D
var orbit: Node3D
var surface: Node3D
var layer: CanvasLayer
var hud: Control
var title: Label
var details: Label
var status: Label
var prompt: Label
var objective: Label
var bar: ProgressBar
var action: Button
var interact_button: Button
var item_buttons: Array[Button] = []
var driving: HBoxContainer
var walking: HBoxContainer
var touch: Dictionary = {}
var touch_buttons: Array[Button] = []
var touch_active: Dictionary = {}
var touch_look: int = -1
var mode: String = "menu"
var map_panel:PanelContainer
var field_map:Control
var expedition_body:String="earth"
var mission:Label
var saved: Dictionary = {"scans":[],"collected":[],"discovered":[],"inventory":{"água":2,"ração":1,"amostras":0,"relatórios":0},"field_positions":{}}
var current_index: int = 3
var last_event: float = 0
var save_time: float = 0
var fps_label: Label
var quality: int = 1

func _ready()->void:
	_read_save()
	stage=Node3D.new()
	add_child(stage)
	layer=CanvasLayer.new()
	add_child(layer)
	_show_menu()

func _read_save()->void:
	if FileAccess.file_exists("user://expedition.json"):
		var data:Variant=JSON.parse_string(FileAccess.get_file_as_string("user://expedition.json"))
		if data is Dictionary:
			for k in saved:
				if data.has(k):saved[k]=data[k]

func _save()->void:
	if is_instance_valid(surface):
		saved.collected=surface.collected
		saved.discovered=surface.discovered
		saved.inventory=surface.inventory
		if surface.initialized:
			var p:Vector3=surface.player.position
			saved.field_positions[surface.body_id]=[p.x,p.y,p.z,surface.yaw,surface.pitch]
	var f:=FileAccess.open("user://expedition.json",FileAccess.WRITE)
	if f:f.store_string(JSON.stringify(saved))

func _notification(what:int)->void:
	if what==NOTIFICATION_APPLICATION_PAUSED or what==NOTIFICATION_WM_CLOSE_REQUEST:
		_save()
		touch.clear();touch_active.clear()

func _clear_stage()->void:
	if is_instance_valid(orbit):
		current_index=orbit.selected
	if is_instance_valid(surface):_save()
	for child in stage.get_children():child.free()
	orbit=null;surface=null
	touch.clear();touch_active.clear();touch_look=-1

func _show_orbit()->void:
	_clear_stage()
	mode="orbit"
	orbit=Orbit.new()
	orbit.selected=current_index
	stage.add_child(orbit)
	orbit.changed.connect(_refresh_orbit)
	_build_hud()
	_refresh_orbit()

func _show_menu()->void:
	_clear_stage()
	mode="menu"
	if is_instance_valid(hud):hud.free()
	touch_buttons.clear();touch_active.clear()
	hud=Control.new();layer.add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT);hud.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var bg:=ColorRect.new();hud.add_child(bg)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT);bg.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var mat:=ShaderMaterial.new();mat.shader=preload("res://shaders/menu.gdshader");mat.set_shader_parameter("planet_map",load("res://generated/earth.png"));bg.material=mat
	var menu:=_panel(hud,Vector4(54,52,708,-52),Vector4(0,0,0,1))
	menu.add_theme_stylebox_override("panel",_style(Color("cc07151f"),Color("33526876"),23))
	var content:=_vbox(menu);content.add_theme_constant_override("separation",13)
	content.add_child(_label("SPACETEST",44,Color("eaf9f2")))
	content.add_child(_label("A U R O R A   /   EDIÇÃO NATIVA 0.2",16,Color("97d5cb")))
	var gap:=Control.new();gap.custom_minimum_size.y=10;content.add_child(gap)
	var orbit_panel:=PanelContainer.new();orbit_panel.add_theme_stylebox_override("panel",_style(Color("b5102836"),Color("486b89"),16));content.add_child(orbit_panel)
	var ov:=_vbox(orbit_panel)
	ov.add_child(_label("EXPLORAÇÃO ESPACIAL",25))
	ov.add_child(_label("Observatório 3D · Sistema Solar · catálogo científico",18,Color("b6cbd2")))
	ov.add_child(_button("Iniciar observatório   ›",_show_orbit,Vector2(520,58)))
	var field_panel:=PanelContainer.new();field_panel.add_theme_stylebox_override("panel",_style(Color("c0142b27"),Color("4a8976"),16));content.add_child(field_panel)
	var fv:=_vbox(field_panel)
	fv.add_child(_label("EXPEDIÇÃO EM PRIMEIRA PESSOA",24,Color("e3f5e5")))
	fv.add_child(_label("Vale Aurora · exploração, missões, clima e veículos",18,Color("bfd8cd")))
	fv.add_child(_button("Entrar no Vale Aurora   ›",func():_start_expedition("earth"),Vector2(520,58)))
	var worlds:=_hbox(fv)
	worlds.add_child(_button("Lua",func():_start_expedition("moon"),Vector2(135,42)))
	worlds.add_child(_button("Marte",func():_start_expedition("mars"),Vector2(135,42)))
	worlds.add_child(_button("Vênus",func():_start_expedition("venus"),Vector2(135,42)))
	var footer:=_label("Progresso salvo neste dispositivo · Funciona offline",16,Color("a2b4be"));content.add_child(footer)
	var info:=_label("DOIS MODOS.
DOIS MUNDOS.",36,Color("e1f2ef"));hud.add_child(info)
	info.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT);info.offset_left=-440;info.offset_top=-160;info.offset_right=-44;info.offset_bottom=-45;info.horizontal_alignment=HORIZONTAL_ALIGNMENT_RIGHT

func _start_expedition(id:String)->void:
	_clear_stage()
	mode="surface"
	expedition_body=id
	surface=Surface.new()
	surface.body_id=id
	surface.inventory=saved.inventory.duplicate(true)
	surface.collected=saved.collected.duplicate()
	surface.discovered=saved.discovered.duplicate()
	stage.add_child(surface)
	if saved.field_positions.has(id):
		var pos:Array=saved.field_positions[id]
		if pos.size()==5 and Vector3(pos[0],pos[1],pos[2]).is_finite():
			var xz:=Vector2(pos[0],pos[2])
			var valid:bool=(xz.x>-318 and xz.x<190 and xz.y>-382 and xz.y<126) if id=="earth" else xz.length()<175
			if valid:
				surface.player.position=Vector3(pos[0],surface.height_at(pos[0],pos[2])+.20,pos[2])
				surface.yaw=pos[3];surface.pitch=pos[4]
	surface.event.connect(_notify)
	surface.terrain_mat.set_shader_parameter("detail_quality",[.45,.8,1.0][quality])
	surface.sun.directional_shadow_max_distance=[82.0,125.0,165.0][quality]
	surface.particles.amount=[420,920,1500][quality]
	_build_hud()
	var names:Dictionary={"earth":"VALE AURORA","moon":"LUA / EXPEDIÇÃO","mars":"MARTE / EXPEDIÇÃO","venus":"VÊNUS / EXPEDIÇÃO","mercury":"MERCÚRIO / EXPEDIÇÃO","pluto":"PLUTÃO / EXPEDIÇÃO"}
	title.text=names.get(id,"EXPEDIÇÃO")
	_notify("Explore, colete minerais e leve-os à estação.")

func _land()->void:
	# Retained as a test/compatibility entry point; normal launch comes from the mode menu.
	var b:Dictionary=orbit.bodies[orbit.selected]
	if b.id in ["sun","jupiter","saturn","uranus","neptune"]:return
	current_index=orbit.selected
	_start_expedition(b.id)

func _style(bg:Color,border:Color,radius:int=13)->StyleBoxFlat:
	var s:=StyleBoxFlat.new()
	s.bg_color=bg;s.border_color=border
	s.set_border_width_all(1);s.set_corner_radius_all(radius)
	s.content_margin_left=14;s.content_margin_right=14;s.content_margin_top=8;s.content_margin_bottom=8
	return s

func _button(label:String,fn:Callable,min_size:Vector2=Vector2(105,46))->Button:
	var b:=Button.new()
	b.text=label
	b.custom_minimum_size=min_size
	b.focus_mode=Control.FOCUS_NONE
	b.mouse_default_cursor_shape=Control.CURSOR_POINTING_HAND
	b.add_theme_font_size_override("font_size",20)
	b.add_theme_color_override("font_color",Color("e9f1f5"))
	b.add_theme_color_override("font_pressed_color",Color("142823"))
	b.add_theme_stylebox_override("normal",_style(Color("b30d1e29"),Color("557c99a3")))
	b.add_theme_stylebox_override("hover",_style(Color("da25414c"),Color("89e5d7")))
	b.add_theme_stylebox_override("pressed",_style(Color("b0e9b5"),Color("d3ffe4")))
	b.add_theme_stylebox_override("disabled",_style(Color("78202d36"),Color("294b55")))
	if fn.is_valid():b.pressed.connect(fn)
	touch_buttons.append(b)
	return b

func _label(text:String,size:int,color:Color=Color("e8f3f5"))->Label:
	var l:=Label.new()
	l.text=text
	l.add_theme_font_size_override("font_size",size)
	l.add_theme_color_override("font_color",color)
	l.add_theme_color_override("font_shadow_color",Color(0,0,0,.8))
	l.add_theme_constant_override("shadow_offset_x",2)
	l.add_theme_constant_override("shadow_offset_y",2)
	l.mouse_filter=Control.MOUSE_FILTER_IGNORE
	return l

func _panel(parent:Control,offset:Vector4,anchor:Vector4)->PanelContainer:
	var p:=PanelContainer.new()
	parent.add_child(p)
	p.anchor_left=anchor.x;p.anchor_top=anchor.y;p.anchor_right=anchor.z;p.anchor_bottom=anchor.w
	p.offset_left=offset.x;p.offset_top=offset.y;p.offset_right=offset.z;p.offset_bottom=offset.w
	p.add_theme_stylebox_override("panel",_style(Color("c70a1823"),Color("50688087"),17))
	p.mouse_filter=Control.MOUSE_FILTER_PASS
	return p

func _hbox(parent:Node)->HBoxContainer:
	var h:=HBoxContainer.new()
	h.add_theme_constant_override("separation",8)
	h.mouse_filter=Control.MOUSE_FILTER_PASS
	parent.add_child(h)
	return h

func _vbox(parent:Node)->VBoxContainer:
	var v:=VBoxContainer.new()
	v.add_theme_constant_override("separation",7)
	v.mouse_filter=Control.MOUSE_FILTER_PASS
	parent.add_child(v)
	return v

func _build_hud()->void:
	if is_instance_valid(hud):hud.free()
	touch_buttons.clear();touch_active.clear()
	hud=Control.new()
	layer.add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter=Control.MOUSE_FILTER_IGNORE
	var header:=_panel(hud,Vector4(16,14,425,0),Vector4(0,0,0,0))
	var v:=_vbox(header)
	var brand:=_label("SPACETEST  /  A U R O R A",15,Color("8ee1ce"))
	v.add_child(brand)
	title=_label("",34)
	v.add_child(title)
	details=_label("",19,Color("bdcfd4"))
	v.add_child(details)
	objective=_label("",17,Color("dfedc3"))
	v.add_child(objective)
	var tools_panel:=_panel(hud,Vector4(-422,14,-16,0),Vector4(1,0,1,0))
	var tool_v:=_vbox(tools_panel)
	fps_label=_label("",15,Color("b5cdd4"))
	tool_v.add_child(fps_label)
	var tools_row:=_hbox(tool_v)
	tools_row.add_child(_button("Qualidade",_cycle_quality,Vector2(108,40)))
	if mode=="orbit":
		tools_row.add_child(_button("Cinema",func():orbit.cinematic=not orbit.cinematic;_notify("Cinema automático" if orbit.cinematic else "Câmera manual"),Vector2(106,40)))
		tools_row.add_child(_button("Sistema",func():orbit.overview=not orbit.overview;_refresh_orbit(),Vector2(110,40)))
		var r:=_hbox(tool_v)
		r.add_child(_button("− tempo",func():orbit.speed=maxf(0,orbit.speed-.5);_refresh_orbit()))
		r.add_child(_button("＋ tempo",func():orbit.speed=minf(20,orbit.speed+.5);_refresh_orbit()))
		r.add_child(_button("Menu",_show_menu))
	else:
		tools_row.add_child(_button("Clima",func():surface.change_weather(),Vector2(94,40)))
		tools_row.add_child(_button("Dia/noite",func():surface.toggle_night(),Vector2(112,40)))
		var r:=_hbox(tool_v)
		r.add_child(_button("Menu",_show_menu))
		r.add_child(_button("Câmera",func():surface.third_person=not surface.third_person))
		r.add_child(_button("Mapa",_toggle_map))
	status=_label("",21,Color("e7f6c9"))
	hud.add_child(status)
	status.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	status.offset_left=-345;status.offset_right=345; status.offset_top=168
	status.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	status.add_theme_font_size_override("font_size",19)
	if mode=="orbit":
		var footer:=_panel(hud,Vector4(-370,-88,370,-16),Vector4(.5,1,.5,1))
		var r:=_hbox(footer)
		r.add_child(_button("‹ Astro",func():orbit.select_body(-1)))
		r.add_child(_button("− Zoom",func():orbit.zoom_by(1.22)))
		r.add_child(_button("＋ Zoom",func():orbit.zoom_by(.82)))
		r.add_child(_button("Escanear",_scan))
		action=_button("Pausa",func():orbit.speed=0 if orbit.speed>0 else 1;_refresh_orbit(),Vector2(120,54));r.add_child(action)
		r.add_child(_button("Astro ›",func():orbit.select_body(1)))
		prompt=_label("Arraste para orbitar • Explore os astros e registre o catálogo",17)
		hud.add_child(prompt)
		prompt.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		prompt.offset_left=-390;prompt.offset_right=390;prompt.offset_top=-119;prompt.offset_bottom=-94
		prompt.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
	else:
		bar=ProgressBar.new()
		bar.max_value=100;bar.value=100;bar.show_percentage=false
		bar.custom_minimum_size=Vector2(280,13)
		bar.add_theme_stylebox_override("background",_style(Color("263840"),Color("46626f"),7))
		bar.add_theme_stylebox_override("fill",_style(Color("7bcc9c"),Color("bdebd8"),7))
		v.add_child(bar)
		mission=_label("",16,Color("9de4c5"));v.add_child(mission)
		var left:=_panel(hud,Vector4(16,-217,254,-17),Vector4(0,1,0,1))
		var lv:=_vbox(left)
		var up:=_hbox(lv);up.alignment=BoxContainer.ALIGNMENT_CENTER
		_hold(up,"▲","up",Vector2(66,56))
		var lr:=_hbox(lv);lr.alignment=BoxContainer.ALIGNMENT_CENTER
		_hold(lr,"◀","left",Vector2(66,58));_hold(lr,"▼","down",Vector2(66,58));_hold(lr,"▶","right",Vector2(66,58))
		var cr:=_hbox(lv);cr.alignment=BoxContainer.ALIGNMENT_CENTER
		_hold(cr,"Correr","run",Vector2(94,42));cr.add_child(_button("Saltar",func():surface.jump_queued=true,Vector2(94,42)))
		var right:=_panel(hud,Vector4(-260,-217,-16,-17),Vector4(1,1,1,1))
		var rv:=_vbox(right)
		interact_button=_button("Interagir",func():surface.interact();_save(),Vector2(210,58))
		rv.add_child(interact_button)
		driving=_hbox(rv)
		_hold(driving,"Ré","reverse",Vector2(65,54));_hold(driving,"Freio","brake",Vector2(65,54));_hold(driving,"Acel.","gas",Vector2(65,54))
		driving.visible=false
		rv.add_child(_button("Usar item",func():surface.use_item();_save(),Vector2(208,48)))
		var items:=_panel(hud,Vector4(-300,-82,300,-16),Vector4(.5,1,.5,1))
		var ir:=_hbox(items)
		item_buttons.clear()
		for i in 4:
			var idx:=i
			var btn:=_button("",func():surface.selected_item=idx,Vector2(132,48))
			item_buttons.append(btn);ir.add_child(btn)
		prompt=_label("Arraste o cenário para olhar",17,Color("d3e6df"))
		hud.add_child(prompt)
		prompt.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
		prompt.offset_left=-310;prompt.offset_right=310;prompt.offset_top=-150;prompt.offset_bottom=-110
		prompt.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
		var cross:=_label("+",27,Color(1,1,1,.72))
		hud.add_child(cross)
		cross.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
		cross.offset_left=-12;cross.offset_right=12;cross.offset_top=-18;cross.offset_bottom=18
		cross.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
		cross.vertical_alignment=VERTICAL_ALIGNMENT_CENTER

func _toggle_map()->void:
	if is_instance_valid(map_panel):
		map_panel.visible=not map_panel.visible
		return
	map_panel=_panel(hud,Vector4(-232,-230,232,230),Vector4(.5,.5,.5,.5))
	map_panel.add_theme_stylebox_override("panel",_style(Color("ee0a1922"),Color("749b93"),14))
	var v:=_vbox(map_panel)
	var row:=_hbox(v);row.add_child(_label("MAPA DE CAMPO",20,Color("c2e2d6")));row.add_child(_button("Fechar",_toggle_map,Vector2(110,40)))
	field_map=FieldMap.new();field_map.world=surface;field_map.earth=surface.earth
	field_map.custom_minimum_size=Vector2(420,390);field_map.mouse_filter=Control.MOUSE_FILTER_IGNORE
	v.add_child(field_map)
	v.add_child(_label("● Você    ◆ Estações    • Amostras",15,Color("b6cec7")))

func _hold(parent:Node,label:String,key:String,size:Vector2)->void:
	var b:=_button(label,Callable(),size)
	parent.add_child(b)
	b.set_meta("hold_key",key)
	b.button_down.connect(func():touch[key]=true)
	b.button_up.connect(func():touch[key]=false)

func _refresh_orbit()->void:
	if mode!="orbit" or not is_instance_valid(title):return
	var b:Dictionary=orbit.bodies[orbit.selected]
	title.text="SISTEMA SOLAR" if orbit.overview else b.name.to_upper()
	details.text="%s  ·  %s  ·  %s\nRelógio ilustrativo: %.1f×"%[b.category,b.diameter,b.gravity,orbit.speed]
	objective.text="Catálogo científico   %d / %d"%[saved.scans.size(),orbit.bodies.size()]
	action.text="Retomar" if orbit.speed==0 else "Pausar"

func _scan()->void:
	var b:Dictionary=orbit.bodies[orbit.selected]
	if b.id in saved.scans:
		_notify(b.name+" já está catalogado.")
	else:
		saved.scans.append(b.id)
		_notify("Registro científico: "+b.name+"  /  "+b.temp)
		_save();_refresh_orbit()

func _notify(msg:String)->void:
	if is_instance_valid(status):
		status.text=msg
		last_event=4.2

func _cycle_quality()->void:
	quality=(quality+1)%3
	get_viewport().scaling_3d_scale=[.73,.90,1.0][quality]
	if mode=="surface" and is_instance_valid(surface):
		surface.terrain_mat.set_shader_parameter("detail_quality",[.45,.8,1.0][quality])
		surface.sun.directional_shadow_max_distance=[82.0,125.0,165.0][quality]
		surface.particles.amount=[420,920,1500][quality]
	get_viewport().msaa_3d=Viewport.MSAA_DISABLED if quality==0 else Viewport.MSAA_2X if quality==1 else Viewport.MSAA_4X
	_notify(["Econômico","Equilibrado","Alta qualidade"][quality])

func _pressed(key:String,code:Key)->bool:
	return bool(touch.get(key,false)) or Input.is_physical_key_pressed(code)

func _process(dt:float)->void:
	if not is_instance_valid(hud) or mode=="menu":return
	fps_label.text="GODOT 4   ·   %d FPS   ·   %s"%[Engine.get_frames_per_second(),["Econômico","Equilibrado","Alto"][quality]]
	last_event-=dt
	if last_event<=0:status.text=""
	if mode=="surface" and is_instance_valid(surface) and surface.initialized:
		var x:=float(_pressed("right",KEY_D))-float(_pressed("left",KEY_A))
		var y:=float(_pressed("down",KEY_S))-float(_pressed("up",KEY_W))
		surface.move_input=Vector2(x,y)
		surface.running=_pressed("run",KEY_SHIFT)
		surface.pedal=float(bool(touch.get("gas",false)))-float(bool(touch.get("reverse",false)))
		surface.brake=bool(touch.get("brake",false)) or (surface.riding and Input.is_physical_key_pressed(KEY_SPACE))
		bar.value=surface.stamina
		var p:Vector3=surface.player.position
		var speed:=Vector2(surface.player.velocity.x,surface.player.velocity.z).length()*3.6
		details.text="%d m  ·  %d km/h  ·  %s\n%s"%[roundi(p.y),roundi(speed),"LAMBRETA" if surface.riding else "A PÉ","Clima: "+["Limpo","Nublado","Chuva","Neve","Neblina"][surface.weather] if surface.earth else "Pesquisa planetária"]
		objective.text="Amostras %d  ·  Relatórios %d  ·  Locais %d"%[surface.inventory.amostras,surface.inventory.relatórios,surface.discovered.size()]
		var target:Dictionary={}
		var closest:=INF
		for marker in surface.markers:
			if (surface.inventory.amostras>0 and marker.kind=="station") or (surface.inventory.amostras==0 and marker.kind=="sample"):
				var distance:float=p.distance_to(marker.pos)
				if distance<closest:closest=distance;target=marker
		if not target.is_empty():
			var d:Vector3=target.pos-p
			var angle:float=atan2(-d.x,-d.z)-surface.yaw
			angle=wrapf(angle,-PI,PI)
			var direction:="↑" if absf(angle)<.5 else "←" if angle>0 else "→"
			mission.text="%s  %s · %d m"%[direction,"Analisar na estação" if surface.inventory.amostras>0 else "Coletar amostra",roundi(closest)]
		else:mission.text="Missão de pesquisa concluída"
		prompt.text=surface.nearest_text if not surface.nearest_text.is_empty() else "Arraste o cenário para olhar"
		interact_button.text="Descer" if surface.riding else "Interagir"
		driving.visible=surface.riding
		var labels:=["Água ×%d"%surface.inventory["água"],"Ração ×%d"%surface.inventory["ração"],"Lanterna","Amostras ×%d"%surface.inventory.amostras]
		for i in item_buttons.size():
			item_buttons[i].text=("▸ " if surface.selected_item==i else "")+labels[i]
		save_time+=dt
		if save_time>10:
			save_time=0;_save()

func _input(e:InputEvent)->void:
	if not e is InputEventScreenTouch:return
	if e.pressed:
		for b in touch_buttons:
			if is_instance_valid(b) and not b.disabled and b.is_visible_in_tree() and b.get_global_rect().has_point(e.position):
				touch_active[e.index]=b
				b.set_pressed_no_signal(true)
				if b.has_meta("hold_key"):
					touch[b.get_meta("hold_key")]=true
				get_viewport().set_input_as_handled()
				return
	elif touch_active.has(e.index):
		var b:Button=touch_active[e.index]
		touch_active.erase(e.index)
		if is_instance_valid(b):
			b.set_pressed_no_signal(false)
			if b.has_meta("hold_key"):
				touch[b.get_meta("hold_key")]=false
			elif b.get_global_rect().has_point(e.position):
				b.pressed.emit()
		get_viewport().set_input_as_handled()

func _unhandled_input(e:InputEvent)->void:
	if mode=="menu":return
	if e is InputEventScreenDrag and touch_active.has(e.index):return
	if e is InputEventScreenTouch:
		if e.pressed:touch_look=e.index
		elif e.index==touch_look:touch_look=-1
	elif e is InputEventScreenDrag:
		if touch_look==e.index:
			if mode=="orbit":orbit.drag(e.relative)
			else:surface.drag(e.relative)
	elif e is InputEventMouseMotion and (e.button_mask&MOUSE_BUTTON_MASK_LEFT):
		if mode=="orbit":orbit.drag(e.relative)
		else:surface.drag(e.relative)
	elif e is InputEventMouseButton and e.pressed and mode=="orbit":
		if e.button_index==MOUSE_BUTTON_WHEEL_UP:orbit.zoom_by(.88)
		elif e.button_index==MOUSE_BUTTON_WHEEL_DOWN:orbit.zoom_by(1.13)
	elif e is InputEventKey and e.pressed and not e.echo:
		if mode=="surface":
			match e.physical_keycode:
				KEY_SPACE:surface.jump_queued=true
				KEY_E:surface.interact();_save()
				KEY_Q:surface.use_item();_save()
				KEY_V:surface.third_person=not surface.third_person
				KEY_R:surface.reset_player()
				KEY_ESCAPE:_show_menu()
				KEY_1,KEY_2,KEY_3,KEY_4:surface.selected_item=e.physical_keycode-KEY_1
		else:
			match e.physical_keycode:
				KEY_LEFT:orbit.select_body(-1)
				KEY_RIGHT:orbit.select_body(1)
				KEY_E:_scan()
				KEY_ENTER:_scan()
				KEY_ESCAPE:_show_menu()
