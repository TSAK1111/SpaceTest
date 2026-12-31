import bpy,json,struct,math,sys,os
from mathutils import Vector,Quaternion,Matrix
from pathlib import Path
from array import array
root=Path(__file__).resolve().parents[1]/'unreal/Generated'
outdir=Path(os.environ.get('SPACETEST_PREVIEW_DIR',str(root.parent/'Build/Previews')));outdir.mkdir(parents=True,exist_ok=True)
views=os.environ.get('SPACETEST_PREVIEW_VIEWS','aurora,lodge,interior').split(',')
cat=json.loads((root/'catalog.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES';sc.cycles.samples=int(os.environ.get('SPACETEST_PREVIEW_SAMPLES','80'));sc.cycles.use_denoising=False;sc.cycles.adaptive_threshold=.035;sc.cycles.max_bounces=7;sc.cycles.diffuse_bounces=3;sc.cycles.glossy_bounces=4;sc.cycles.transparent_max_bounces=14
sc.render.resolution_x=1600;sc.render.resolution_y=1000;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.threads_mode='FIXED';sc.render.threads=9
sc.view_settings.view_transform='AgX';sc.view_settings.exposure=.15;sc.view_settings.look='AgX - Medium High Contrast'
B=Matrix(((1,0,0),(0,0,1),(0,1,0)));world= bpy.data.worlds.new('Alpine daylight');sc.world=world;world.use_nodes=True;n=world.node_tree.nodes;n.clear();sky=n.new('ShaderNodeTexSky');sky.sky_type='NISHITA';sky.sun_elevation=math.radians(34);sky.sun_rotation=math.radians(120);sky.sun_disc=False;sky.air_density=1.1;sky.dust_density=.4;bg=n.new('ShaderNodeBackground');bg.inputs['Strength'].default_value=.22;world.node_tree.links.new(sky.outputs['Color'],bg.inputs['Color']);out=n.new('ShaderNodeOutputWorld');world.node_tree.links.new(bg.outputs[0],out.inputs[0])
sun_data=bpy.data.lights.new('Cinematic sun','SUN');sun_data.energy=3.0;sun_data.angle=math.radians(1.2);sun_ob=bpy.data.objects.new('Cinematic sun',sun_data);sc.collection.objects.link(sun_ob);sun_ob.rotation_euler=Vector((-.50,.68,-.66)).to_track_quat('-Z','Y').to_euler()
def pt(i):return (i[0],i[2],i[1])
def node(mat,t):return mat.node_tree.nodes.new(t)
def link(mat,a,b):mat.node_tree.links.new(a,b)
images={}
def img(name):
 if name not in images:
  images[name]=bpy.data.images.load(str(root/'textures'/f'{name}.png'),check_existing=True)
  if '__linear' in name:images[name].colorspace_settings.name='Non-Color'
 return images[name]
def texture(mat,name,coord=None,scale=1):
 t=node(mat,'ShaderNodeTexImage');t.image=img(name)
 if coord:
  v=node(mat,'ShaderNodeVectorMath');v.operation='SCALE';v.inputs[3].default_value=scale;link(mat,coord,v.inputs[0]);link(mat,v.outputs[0],t.inputs['Vector']);t.projection='BOX';t.projection_blend=.2
 return t
def mul(mat,a,b):
 m=node(mat,'ShaderNodeMixRGB');m.blend_type='MULTIPLY';m.inputs[0].default_value=1
 for x,slot in ((a,m.inputs[1]),(b,m.inputs[2])):
  if isinstance(x,tuple):slot.default_value=x
  else:link(mat,x,slot)
 return m.outputs[0]
def mix(mat,a,b,f):
 m=node(mat,'ShaderNodeMixRGB');link(mat,a,m.inputs[1]);link(mat,b,m.inputs[2]);link(mat,f,m.inputs[0]);return m.outputs[0]
mats=[]
for i,d in enumerate(cat['materials']):
 m=bpy.data.materials.new(d['name']);m.use_nodes=True;bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=d['roughness'];bs.inputs['Metallic'].default_value=d['metallic'];bs.inputs['Emission Color'].default_value=(*d['emission'],1);bs.inputs['Emission Strength'].default_value=1
 info=node(m,'ShaderNodeObjectInfo');base=mul(m,tuple(d['color']),info.outputs['Color'])
 if d['vertexColors']:
  vc=node(m,'ShaderNodeVertexColor');vc.layer_name='SourceColor';base=mul(m,base,vc.outputs['Color'])
 coord=node(m,'ShaderNodeNewGeometry').outputs['Position']
 if d['map']:base=mul(m,base,texture(m,d['map'],coord,.65).outputs['Color'])
 link(m,base,bs.inputs['Base Color'])
 if d['relief']:
  t=texture(m,d['relief'],coord,.65);sep=node(m,'ShaderNodeSeparateColor');link(m,t.outputs['Color'],sep.inputs['Color']);b=node(m,'ShaderNodeBump');b.inputs['Strength'].default_value=.38;b.inputs['Distance'].default_value=max(.004,min(.045,d.get('bump',.025)*.7));link(m,sep.outputs['Red'],b.inputs['Height']);link(m,b.outputs[0],bs.inputs['Normal']);link(m,sep.outputs['Green'],bs.inputs['Roughness'])
 if d['transparent']:
  if 'glass' in d['name'] or 'glazing' in d['name']:
   # Physically inspired thin-sheet glazing; actual mesh reflections, clear transmission.
   nt=m.node_tree;nt.nodes.clear();tr=node(m,'ShaderNodeBsdfTransparent');tr.inputs['Color'].default_value=(.96,.99,.99,1);gl=node(m,'ShaderNodeBsdfAnisotropic');gl.inputs['Color'].default_value=(.98,.99,1,1);gl.inputs['Roughness'].default_value=.055
   fr=node(m,'ShaderNodeFresnel');fr.inputs['IOR'].default_value=1.45;mx=node(m,'ShaderNodeMixShader');link(m,fr.outputs[0],mx.inputs[0]);link(m,tr.outputs[0],mx.inputs[1]);link(m,gl.outputs[0],mx.inputs[2]);out=node(m,'ShaderNodeOutputMaterial');link(m,mx.outputs[0],out.inputs['Surface'])
  else:bs.inputs['Alpha'].default_value=max(.1,d['color'][3]);bs.inputs['Roughness'].default_value=.25
 mats.append(m)
terrain=bpy.data.materials.new('Actual terrain pigment and layered materials');terrain.use_nodes=True;bs=terrain.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.83
vc=node(terrain,'ShaderNodeVertexColor');vc.layer_name='SourceColor';bi=node(terrain,'ShaderNodeVertexColor');bi.layer_name='Biome';sf=node(terrain,'ShaderNodeVertexColor');sf.layer_name='Surface';sep=node(terrain,'ShaderNodeSeparateColor');link(terrain,bi.outputs['Color'],sep.inputs[0]);sep2=node(terrain,'ShaderNodeSeparateColor');link(terrain,sf.outputs['Color'],sep2.inputs[0])
p=node(terrain,'ShaderNodeNewGeometry').outputs['Position'];maps={n:texture(terrain,n,p,scale).outputs['Color'] for n,scale in [('meadow',.6),('forest',.75),('granite',.35),('ground_earth',.8),('paving',.8)]}
c=mix(terrain,maps['meadow'],maps['forest'],sep2.outputs['Blue']);c=mix(terrain,c,maps['granite'],sep.outputs['Green']);c=mix(terrain,c,maps['ground_earth'],bi.outputs['Alpha']);c=mix(terrain,c,maps['paving'],sep2.outputs['Red']);detail=mul(terrain,c,vc.outputs['Color']);adj=node(terrain,'ShaderNodeHueSaturation');adj.inputs['Value'].default_value=2.4;link(terrain,detail,adj.inputs['Color']);blend=node(terrain,'ShaderNodeMixRGB');blend.inputs[0].default_value=.78;link(terrain,vc.outputs['Color'],blend.inputs[1]);link(terrain,adj.outputs[0],blend.inputs[2]);link(terrain,blend.outputs[0],bs.inputs['Base Color'])
# Slope-aware fractured rock and deep alpine strata, same geometry.
geom=node(terrain,'ShaderNodeNewGeometry');nz=node(terrain,'ShaderNodeSeparateXYZ');link(terrain,geom.outputs['Normal'],nz.inputs['Vector'])
steep=node(terrain,'ShaderNodeMapRange');steep.inputs['From Min'].default_value=.28;steep.inputs['From Max'].default_value=.78;steep.inputs['To Min'].default_value=.78;steep.inputs['To Max'].default_value=0;link(terrain,nz.outputs['Z'],steep.inputs['Value'])
strata=node(terrain,'ShaderNodeTexNoise');strata.inputs['Scale'].default_value=.12;strata.inputs['Detail'].default_value=5.;strata.inputs['Roughness'].default_value=.72
mapping=node(terrain,'ShaderNodeVectorMath');mapping.operation='MULTIPLY';link(terrain,p,mapping.inputs[0]);mapping.inputs[1].default_value=(.8,.8,3.8);link(terrain,mapping.outputs[0],strata.inputs['Vector'])
ramp=node(terrain,'ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.22;ramp.color_ramp.elements[0].color=(.09,.09,.082,1);ramp.color_ramp.elements[1].position=.78;ramp.color_ramp.elements[1].color=(.41,.38,.33,1);link(terrain,strata.outputs['Fac'],ramp.inputs[0])
rockdetail=mul(terrain,ramp.outputs['Color'],maps['granite']);finalcolor=mix(terrain,blend.outputs[0],rockdetail,steep.outputs['Result']);link(terrain,finalcolor,bs.inputs['Base Color'])
noise=node(terrain,'ShaderNodeTexNoise');noise.inputs['Scale'].default_value=14;noise.inputs['Detail'].default_value=3;link(terrain,p,noise.inputs['Vector']);b=node(terrain,'ShaderNodeBump');b.inputs['Strength'].default_value=.42;b.inputs['Distance'].default_value=.10;link(terrain,noise.outputs['Fac'],b.inputs['Height']);link(terrain,b.outputs[0],bs.inputs['Normal'])
meshes={}
def mesh(i,mat,terrain_tag=False):
 key=(i,mat.name)
 if key in meshes:return meshes[key]
 d=cat['meshes'][i];buf=(root/'meshes'/f"{d['file']}.bytes").read_bytes();_,n,k=struct.unpack_from('<iii',buf);vs=array('f');vs.frombytes(buf[12:12+n*80]);ix=array('i');ix.frombytes(buf[12+n*80:]);verts=[(vs[j],vs[j+2],vs[j+1]) for j in range(0,n*20,20)];faces=[(ix[j],ix[j+1],ix[j+2]) for j in range(0,k,3)]
 m=bpy.data.meshes.new(d['file']+' '+mat.name);m.from_pydata(verts,[],faces);m.update();m.materials.append(mat)
 a=m.color_attributes.new(name='SourceColor',type='FLOAT_COLOR',domain='POINT');a.data.foreach_set('color',[vs[j+l] for j in range(0,n*20,20) for l in (8,9,10,11)])
 if terrain_tag:
  for name,inds in [('Biome',(12,13,14,15)),('Surface',(16,17,18,19))]:
   a=m.color_attributes.new(name=name,type='FLOAT_COLOR',domain='POINT');a.data.foreach_set('color',[vs[j+l] for j in range(0,n*20,20) for l in inds])
 for poly in m.polygons:poly.use_smooth=True
 normals=[(vs[j+3],vs[j+5],vs[j+4]) for j in range(0,n*20,20)]
 try:m.normals_split_custom_set_from_vertices(normals)
 except:pass
 meshes[key]=m;return m
def obj(name,m,loc=(0,0,0)):
 o=bpy.data.objects.new(name,m);sc.collection.objects.link(o);o.location=loc;return o
for t in cat['terrain']:obj('Terrain',mesh(t['mesh'],terrain,True))
targets=[Vector((-215,120,185)),Vector((-153,68,144))];target=targets[0]
for b in cat['batches']:
 for i in range(0,len(b['transforms']),10):
  a=b['transforms'][i:i+10];p=Vector(pt(a[:3]));q=Quaternion((a[6],a[3],a[4],a[5]));m=(B@q.to_matrix()@B).to_quaternion()
  if b['kind']=='scooter':
   p=Vector((-206,103,184))+Quaternion((0,0,1),math.radians(85)).to_matrix()@p
  dist=min((p-t).length for t in targets)
  if dist>690:continue
  if 'alpine-meadow-' in b['name'] and dist>36:continue
  mid=b.get('visualMesh',b['mesh']);matid=b.get('visualMaterial',b['material'])
  if b.get('plant',False):
   if b.get('detailMesh') and dist<95:mid=b['detailMesh'];matid=b.get('detailMaterial',matid)
   elif b['lodMesh']>=0 and dist>105:mid=b['lodMesh']
   if ('wildflower' in b['name'] or 'fern' in b['name']) and dist>65:continue
  o=obj(b['name'],mesh(mid,mats[matid]),p);o.rotation_mode='QUATERNION';o.rotation_quaternion=m;o.scale=pt(a[7:10]);o.color=(*b['colors'][i//10*3:i//10*3+3],1)
# original water level, with realistic ripple shader
bpy.ops.mesh.primitive_plane_add(size=2304,location=(0,0,cat['water']));water=bpy.context.object;mat=bpy.data.materials.new('Water');mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(.025,.16,.12,1);bs.inputs['Roughness'].default_value=.20;bs.inputs['Transmission Weight'].default_value=.16;bs.inputs['IOR'].default_value=1.333;n=node(mat,'ShaderNodeTexNoise');n.inputs['Scale'].default_value=1.5;n.inputs['Detail'].default_value=4;link(mat,node(mat,'ShaderNodeNewGeometry').outputs['Position'],n.inputs['Vector']);b=node(mat,'ShaderNodeBump');b.inputs['Strength'].default_value=.24;b.inputs['Distance'].default_value=.14;link(mat,n.outputs['Fac'],b.inputs['Height']);link(mat,b.outputs[0],bs.inputs['Normal']);water.data.materials.append(mat)
sc.view_layers[0].use_pass_mist=True;world.mist_settings.start=65;world.mist_settings.depth=1050;world.mist_settings.falloff='LINEAR'
sc.use_nodes=True;nt=sc.node_tree;nt.nodes.clear();rl=nt.nodes.new('CompositorNodeRLayers');mix=nt.nodes.new('CompositorNodeMixRGB');mix.blend_type='MIX';mult=nt.nodes.new('CompositorNodeMath');mult.operation='MULTIPLY';mult.inputs[1].default_value=.16;nt.links.new(rl.outputs['Mist'],mult.inputs[0]);nt.links.new(mult.outputs[0],mix.inputs[0]);nt.links.new(rl.outputs['Image'],mix.inputs[1]);mix.inputs[2].default_value=(.43,.57,.65,1);out=nt.nodes.new('CompositorNodeComposite');nt.links.new(mix.outputs[0],out.inputs[0])
def camera(loc,look,lens):
 a=bpy.data.cameras.new('Preview camera');o=bpy.data.objects.new('Preview camera',a);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler();a.lens=lens;a.clip_end=3500;sc.camera=o
for j,d in enumerate(cat.get('architecturalLights',[])):
 l=bpy.data.lights.new('Architectural fixture %d'%j,'POINT');l.energy=d['intensity']*.16;l.color=(1.,.68,.41);l.shadow_soft_size=.17
 o=bpy.data.objects.new(l.name,l);sc.collection.objects.link(o);o.location=(d['x'],d['z'],d['y'])
shots={
 'aurora':((-200.9,104.9,187.45),(-214.2,119.9,186.3),37,'SpaceTest_Aurora_Cinematic.png'),
 'lodge':((-137.9,52.7,146.3),(-152.8,68.,145.2),39,'SpaceTest_Ranger_Lodge_Cinematic.png'),
 'interior':((-215.7,117.0,186.12),(-211.4,121.2,186.5),22,'SpaceTest_Aurora_Interior_Cinematic.png')
}
for view in views:
 if view not in shots:continue
 loc,look,lens,name=shots[view];camera(loc,look,lens)
 sc.render.filepath=str(outdir/name);bpy.ops.render.render(write_still=True)

