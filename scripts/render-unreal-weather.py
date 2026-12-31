"""Offline Cycles comparison of the same exported native scene in 3 weather states.
These are reproducible estate/terrain renders, not screenshots from UE."""
import os,runpy,math,random
from pathlib import Path
os.environ['SPACETEST_PREVIEW_VIEWS']=''
ns=runpy.run_path(str(Path(__file__).with_name('render-unreal-architecture.py')))
bpy=ns['bpy'];sc=ns['sc'];Vector=ns['Vector'];camera=ns['camera'];world=ns['world'];mats=ns['mats'];terrain=ns['terrain'];sun=ns['sun_data'];outdir=ns['outdir']
sc.render.resolution_x=1360;sc.render.resolution_y=850;sc.cycles.samples=46;sc.cycles.use_denoising=False;sc.cycles.sample_clamp_indirect=2.5;sc.cycles.adaptive_threshold=.045
camera((-196.4,101.0,189.2),(-215.,120.2,186.5),33)
# Use independent material graphs for each climate: keep original dry nodes
# and relink explicit weather inputs rather than editing the rendered image.
affected=[terrain]+[m for m in mats if any(k in m.name for k in ('roof','paving','road-','timber','cedar','stone','basalt','plaster','fascia','seam','foliage','grass','meadow','pine','deciduous','boulder'))]
restore=[]
for m in affected:
 bs=m.node_tree.nodes.get('Principled BSDF')
 if not bs:continue
 nt=m.node_tree;slot=bs.inputs['Base Color'];original=slot.links[0].from_socket if slot.is_linked else None;value=tuple(slot.default_value)
 rough=bs.inputs['Roughness'];rlink=rough.links[0].from_socket if rough.is_linked else None;rv=rough.default_value
 restore.append((m,bs,original,value,rlink,rv))
def link(nt,a,b):nt.links.new(a,b)
def restore_dry():
 for m,bs,orig,val,rlink,rv in restore:
  nt=m.node_tree;slot=bs.inputs['Base Color'];rough=bs.inputs['Roughness']
  for port in (slot,rough):
   for l in list(port.links):nt.links.remove(l)
  if orig:link(nt,orig,slot)
  else:slot.default_value=val
  if rlink:link(nt,rlink,rough)
  else:rough.default_value=rv
def wet_materials():
 for m,bs,orig,val,rlink,rv in restore:
  nt=m.node_tree;n=nt.nodes.new('ShaderNodeMixRGB');n.blend_type='MULTIPLY';n.inputs[0].default_value=1;n.inputs[2].default_value=(.52,.61,.65,1)
  if orig:link(nt,orig,n.inputs[1])
  else:n.inputs[1].default_value=val
  link(nt,n.outputs[0],bs.inputs['Base Color'])
  for l in list(bs.inputs['Roughness'].links):nt.links.remove(l)
  bs.inputs['Roughness'].default_value=.24 if ('road' in m.name or 'roof' in m.name) else .48
  bs.inputs['Coat Weight'].default_value=.22;bs.inputs['Coat Roughness'].default_value=.24
def snow_materials():
 for m,bs,orig,val,rlink,rv in restore:
  # Keep vertical walls and interior timber uncovered. Snow settles on ground,
  # road, roof, plants and exposed practical architectural surfaces.
  if m is not terrain and not any(k in m.name for k in ('roof','road-','meadow','grass','pine','deciduous','boulder','seam','fascia')):continue
  nt=m.node_tree;g=nt.nodes.new('ShaderNodeNewGeometry');n=nt.nodes.new('ShaderNodeSeparateXYZ');link(nt,g.outputs['Normal'],n.inputs[0]);s=nt.nodes.new('ShaderNodeMapRange')
  s.inputs['From Min'].default_value=.15;s.inputs['From Max'].default_value=.80;s.inputs['To Min'].default_value=.28;s.inputs['To Max'].default_value=.98;link(nt,n.outputs['Z'],s.inputs['Value'])
  mix=nt.nodes.new('ShaderNodeMixRGB')
  if orig:link(nt,orig,mix.inputs[1])
  else:mix.inputs[1].default_value=val
  mix.inputs[2].default_value=(.87,.93,.98,1);link(nt,s.outputs['Result'],mix.inputs[0]);link(nt,mix.outputs[0],bs.inputs['Base Color'])
  for l in list(bs.inputs['Roughness'].links):nt.links.remove(l)
  bs.inputs['Roughness'].default_value=.79
def set_sky(color=None,strength=.27,energy=3.15):
 nt=world.node_tree;bg=next(n for n in nt.nodes if n.type=='BACKGROUND');sky=next(n for n in nt.nodes if n.type=='TEX_SKY')
 for l in list(bg.inputs['Color'].links):nt.links.remove(l)
 if color is None:link(nt,sky.outputs['Color'],bg.inputs['Color'])
 else:bg.inputs['Color'].default_value=color
 bg.inputs['Strength'].default_value=strength;sun.energy=energy
def precipitation(kind):
 rng=random.Random(526);cam=sc.camera;Q=cam.rotation_euler.to_quaternion();right=Q@Vector((1,0,0));up=Q@Vector((0,1,0));forward=Q@Vector((0,0,-1));origin=cam.location
 v=[];f=[];m=bpy.data.materials.new(kind+' physical precipitation');m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
 transparent=nt.nodes.new('ShaderNodeBsdfTransparent');em=nt.nodes.new('ShaderNodeEmission');em.inputs['Color'].default_value=(.74,.83,1,1) if kind=='rain' else (.90,.95,1,1);em.inputs['Strength'].default_value=1.1 if kind=='rain' else 1.25
 mix=nt.nodes.new('ShaderNodeMixShader');mix.inputs[0].default_value=.33 if kind=='rain' else .77;link(nt,transparent.outputs[0],mix.inputs[1]);link(nt,em.outputs[0],mix.inputs[2]);o=nt.nodes.new('ShaderNodeOutputMaterial');link(nt,mix.outputs[0],o.inputs[0])
 count=6800 if kind=='rain' else 1700
 for i in range(count):
  depth=(4.5 if kind=='rain' else 5.5)+rng.random()*45;pt=origin+forward*depth+right*(rng.uniform(-.59,.59)*depth)+up*(rng.uniform(-.40,.40)*depth)
  if kind=='rain':
   width=.0010+rng.random()*.0016;length=.12+rng.random()*.29;d=Vector((.40,-.12,-1))*length;w=right*width
   idx=len(v);v.extend([tuple(pt-w),tuple(pt+w),tuple(pt+d+w),tuple(pt+d-w)]);f.append((idx,idx+1,idx+2,idx+3))
  else:
   r=.003+rng.random()*.009;idx=len(v);v.append(tuple(pt));
   for j in range(7):
    a=j*math.tau/7;b=r*rng.uniform(.72,1.22);v.append(tuple(pt+right*math.cos(a)*b+up*math.sin(a)*b))
   for j in range(7):f.append((idx,idx+1+j,idx+1+(j+1)%7))
 mesh=bpy.data.meshes.new(kind+' particles');mesh.from_pydata(v,[],f);mesh.update();mesh.materials.append(m);ob=bpy.data.objects.new(kind+' particles',mesh);sc.collection.objects.link(ob);return ob
def render(name):
 if name.split('_')[-1].split('.')[0] in os.environ.get('SPACETEST_WEATHER_VIEWS','Sol,Chuva,Neve').split(','):
  sc.render.filepath=str(outdir/name);bpy.ops.render.render(write_still=True)
# Weather environments correspond to the native cycle (sun, rain, snow).
set_sky(None,.24,3.5);sc.view_settings.exposure=.22
render('SpaceTest_Clima_Sol.png')
restore_dry();wet_materials();set_sky((.28,.35,.43,1),.65,.24);world.mist_settings.start=12;world.mist_settings.depth=220;sc.view_settings.exposure=.48
rain=precipitation('rain');render('SpaceTest_Clima_Chuva.png');bpy.data.objects.remove(rain,do_unlink=True)
restore_dry();snow_materials();set_sky((.60,.68,.77,1),.77,.60);world.mist_settings.start=24;world.mist_settings.depth=480;sc.view_settings.exposure=.12
snow=precipitation('snow');render('SpaceTest_Clima_Neve.png')
