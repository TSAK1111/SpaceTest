"""Unreal Editor-only deterministic asset and scene authoring pipeline.
Run from UnrealEditor-Cmd with -ExecutePythonScript=<absolute path>.
The assets use original glTF surfaces, vertex colors, texture maps and transform catalogue.
"""
import json, pathlib, shutil, unreal, math
PROJECT=pathlib.Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
GEN=PROJECT/'Generated'
CAT=json.loads((GEN/'catalog.json').read_text(encoding='utf-8'))
BASE='/Game/SpaceTestGenerated'
ASSETS=unreal.AssetToolsHelpers.get_asset_tools()
EAL=unreal.EditorAssetLibrary
MEL=unreal.MaterialEditingLibrary

def ensure_dir(p):
    if not EAL.does_directory_exist(p): EAL.make_directory(p)
for path in [BASE,BASE+'/Meshes',BASE+'/Textures',BASE+'/Materials',BASE+'/Audio','/Game/Maps']: ensure_dir(path)
def load(path): return EAL.load_asset(path)
def task(path,dest,name):
    t=unreal.AssetImportTask()
    for k,v in dict(filename=str(path),destination_path=dest,destination_name=name,automated=True,replace_existing=True,save=True).items(): t.set_editor_property(k,v)
    return t
# Interchange imports standards-compliant GLB files into static mesh assets.
# No FBX exporter or proprietary content is required to rebuild them.
mesh_tasks=[task(GEN/'gltf'/('SM_%d.glb'%i),BASE+'/Meshes','SM_%d'%i) for i in range(len(CAT['meshes']))]
for i in range(0,len(mesh_tasks),24):
    ASSETS.import_asset_tasks(mesh_tasks[i:i+24])
    unreal.log('Imported mesh batch %d / %d'%(min(i+24,len(mesh_tasks)),len(mesh_tasks)))
meshes={}
terrain_ids={t['mesh'] for t in CAT['terrain']}
arch_ids={b['mesh'] for b in CAT['batches'] if b.get('architecture') and not b.get('plant') and not b['name'].startswith('hd-detail-')}
for i,t in enumerate(mesh_tasks):
    m=load(BASE+'/Meshes/SM_%d'%i)
    if not isinstance(m,unreal.StaticMesh):
        matches=[o for p in t.get_editor_property('imported_object_paths') if isinstance((o:=load(p)),unreal.StaticMesh)]
        if not matches: raise RuntimeError('Missing static mesh SM_%d'%i)
        m=matches[0]
        if not EAL.rename_asset(m.get_path_name(),BASE+'/Meshes/SM_%d'%i):
            raise RuntimeError('Cannot normalize mesh path: %s'%m.get_path_name())
        m=load(BASE+'/Meshes/SM_%d'%i)
    if i in terrain_ids or i in arch_ids:
        body=m.get_editor_property('body_setup')
        if body: body.set_editor_property('collision_trace_flag',unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
    # Full triangulated source detail retained. Nanite uses exact fallback mesh;
    # this is important when running the experimental desktop renderer on Android.
    if i not in [CAT['sphereMesh'],CAT['ringMesh'],CAT['waterMesh']] and CAT['meshes'][i]['vertices']>1000:
        try:
            settings=m.get_editor_property('nanite_settings')
            settings.set_editor_property('enabled',True)
            settings.set_editor_property('fallback_percent_triangles',1.0)
            m.set_editor_property('nanite_settings',settings)
        except Exception as exc: unreal.log_warning('Nanite settings not applied on '+m.get_name()+': '+str(exc))
    EAL.save_loaded_asset(m);meshes[i]=m

# Confirm the importer preserved scale and axis conversion (metres to Unreal cm).
probe_id=CAT['terrain'][1]['mesh']
glb=(GEN/'gltf'/('SM_%d.glb'%probe_id)).read_bytes()
import struct
json_size=struct.unpack_from('<I',glb,12)[0]
doc=json.loads(glb[20:20+json_size])
ac=doc['accessors'][doc['meshes'][0]['primitives'][0]['attributes']['POSITION']]
mean=[(a+b)*.5 for a,b in zip(ac['min'],ac['max'])]
expected=unreal.Vector(-mean[2]*100,mean[0]*100,mean[1]*100)
actual=meshes[probe_id].get_bounds().origin
if (actual-expected).length()>50:
    raise RuntimeError('GLB axis/scale mismatch, expected %s; got %s'%(expected,actual))

textures={}
files=sorted((GEN/'textures').glob('*.png'))
tasks=[task(p,BASE+'/Textures',p.stem) for p in files]
ASSETS.import_asset_tasks(tasks)
for p,t in zip(files,tasks):
    tex=load(BASE+'/Textures/'+p.stem)
    if not isinstance(tex,unreal.Texture2D):
        objs=[o for path in t.get_editor_property('imported_object_paths') if isinstance((o:=load(path)),unreal.Texture2D)]
        if not objs: raise RuntimeError('Texture missing: '+p.stem)
        tex=objs[0]
    tex.set_editor_property('srgb','__linear' not in p.stem)
    tex.set_editor_property('compression_settings',unreal.TextureCompressionSettings.TC_DEFAULT)
    tex.set_editor_property('filter',unreal.TextureFilter.TF_TRILINEAR)
    tex.set_editor_property('lod_bias',0)
    EAL.save_loaded_asset(tex);textures[p.stem]=tex

def mat(name,unlit=False,translucent=False,two=False):
    path=BASE+'/Materials/'+name
    m=load(path)
    if not m:m=ASSETS.create_asset(name,BASE+'/Materials',unreal.Material,unreal.MaterialFactoryNew())
    if not m:raise RuntimeError('Unable to create material '+name)
    MEL.delete_all_material_expressions(m)
    m.set_editor_property('two_sided',two)
    m.set_editor_property('blend_mode',unreal.BlendMode.BLEND_TRANSLUCENT if translucent else unreal.BlendMode.BLEND_OPAQUE)
    if unlit:m.set_editor_property('shading_model',unreal.MaterialShadingModel.MSM_UNLIT)
    return m
def node(m,t,**props):
    n=MEL.create_material_expression(m,t,0,0)
    if not n:raise RuntimeError('Cannot create expression '+str(t))
    for k,v in props.items():n.set_editor_property(k,v)
    return n
def conn(a,b,p='',out=''):
    if not MEL.connect_material_expressions(a,out,b,p):raise RuntimeError('Could not connect '+str(a)+' to '+p)
def prop(n,p,out=''): 
    if not MEL.connect_material_property(n,out,p):raise RuntimeError('Could not connect material property '+str(p))
def c(m,x):return node(m,unreal.MaterialExpressionConstant,r=float(x))
def v(m,rgb):return node(m,unreal.MaterialExpressionConstant3Vector,constant=unreal.LinearColor(*[float(x) for x in rgb[:3]],1.0))
def mul(m,a,b):
    n=node(m,unreal.MaterialExpressionMultiply);conn(a,n,'A');conn(b,n,'B');return n
def add(m,a,b):
    n=node(m,unreal.MaterialExpressionAdd);conn(a,n,'A');conn(b,n,'B');return n
def sub(m,a,b):
    n=node(m,unreal.MaterialExpressionSubtract);conn(a,n,'A');conn(b,n,'B');return n
def mix(m,a,b,f):
    n=node(m,unreal.MaterialExpressionLinearInterpolate);conn(a,n,'A');conn(b,n,'B');conn(f,n,'Alpha');return n
def mask(m,a,r=False,g=False,b=False,a4=False):
    n=node(m,unreal.MaterialExpressionComponentMask,r=r,g=g,b=b,a=a4);conn(a,n,'Input');return n
def normal(m,a):
    n=node(m,unreal.MaterialExpressionNormalize);conn(a,n,'VectorInput');return n
def uv(m,idx=0,scale=1):
    return node(m,unreal.MaterialExpressionTextureCoordinate,coordinate_index=int(idx),u_tiling=float(scale),v_tiling=float(scale))
def sample(m,name,coord=None):
    n=node(m,unreal.MaterialExpressionTextureSample,texture=textures[name],sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR if '__linear' in name else unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
    if coord:conn(coord,n,'Coordinates')
    return n
def custom(m,code,inputs,result=unreal.CustomMaterialOutputType.CMOT_FLOAT3):
    n=node(m,unreal.MaterialExpressionCustom,code=code,output_type=result)
    ins=[]
    for name,a in inputs:
        x=unreal.CustomInput();x.set_editor_property('input_name',name);ins.append(x)
    n.set_editor_property('inputs',ins)
    for name,a in inputs:conn(a,n,name)
    return n
def done(m):
    MEL.layout_material_expressions(m);MEL.recompile_material(m);EAL.save_loaded_asset(m)
MP=unreal.MaterialProperty
def instanced_tint(m):
    # Per-instance RGB lives in HISM custom data, passed via vertex interpolator.
    a=[]
    for i in range(3):
        n=node(m,unreal.MaterialExpressionPerInstanceCustomData,data_index=i,const_default_value=1.)
        a.append(n)
    a1=node(m,unreal.MaterialExpressionAppendVector);conn(a[0],a1,'A');conn(a[1],a1,'B')
    a2=node(m,unreal.MaterialExpressionAppendVector);conn(a1,a2,'A');conn(a[2],a2,'B')
    q=node(m,unreal.MaterialExpressionVertexInterpolator);conn(a2,q,'Input');return q

# Weather scalar parameters are shared by runtime dynamic instances.
def weather_param(m,name):return node(m,unreal.MaterialExpressionScalarParameter,parameter_name=name,default_value=0.)
def climate_color(m,color,allow_snow):
    wet=weather_param(m,'WeatherWet');snow=weather_param(m,'WeatherSnow')
    color=mix(m,color,mul(m,color,v(m,[.52,.61,.65])),wet)
    if allow_snow:
        normal0=node(m,unreal.MaterialExpressionVertexNormalWS);normal1=node(m,unreal.MaterialExpressionVertexInterpolator);conn(normal0,normal1,'Input')
        amount=custom(m,'return Snow*smoothstep(.18,.82,N.z);',[('Snow',snow),('N',normal1)],unreal.CustomMaterialOutputType.CMOT_FLOAT1)
        color=mix(m,color,v(m,[.86,.91,.97]),amount)
    return color
def climate_roughness(m,r):
    return mix(m,r,c(m,.25),weather_param(m,'WeatherWet'))
# Architecture/vegetation: material color, roughness, metal, emission, alpha,
# original texture and per-vertex pigment, and RGB tint for every original instance.
for i,d in enumerate(CAT['materials']):
    m=mat('M_%d'%i,d.get('unlit',False),d.get('transparent',False),d.get('doubleSided',False))
    color=v(m,d['color'])
    if d.get('vertexColors'):color=mul(m,color,node(m,unreal.MaterialExpressionVertexColor))
    color=mul(m,color,instanced_tint(m))
    albedo=d.get('map')
    if albedo:
        tex=sample(m,albedo,uv(m,0,1))
        if 'architecture' in albedo:
            # World-aligned metric triplanar projection, like original shader.
            wp=node(m,unreal.MaterialExpressionWorldPosition)
            pn=node(m,unreal.MaterialExpressionPixelNormalWS)
            t=node(m,unreal.MaterialExpressionTextureObject,texture=textures[albedo],sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_COLOR)
            tex=custom(m,
                'float3 p=WorldPos*0.0065; float3 w=pow(abs(Normal),5); w/=max(dot(w,float3(1,1,1)),0.001); return Texture2DSample(Tex,TexSampler,p.yz).rgb*w.x+Texture2DSample(Tex,TexSampler,p.xz).rgb*w.y+Texture2DSample(Tex,TexSampler,p.xy).rgb*w.z;',
                [('WorldPos',wp),('Normal',pn),('Tex',t)])
        color=mul(m,color,tex)
    if not d.get('unlit') and not d.get('transparent'):
        snowy=any(k in d['name'].lower() for k in ('roof','road-','meadow','grass','pine','deciduous','boulder','seam','fascia'))
        color=climate_color(m,color,snowy)
    if d.get('unlit'):
        prop(add(m,color,v(m,d['emission'])),MP.MP_EMISSIVE_COLOR)
    else:
        prop(color,MP.MP_BASE_COLOR);prop(c(m,d['metallic']),MP.MP_METALLIC);prop(climate_roughness(m,c(m,d['roughness'])),MP.MP_ROUGHNESS);prop(v(m,d['emission']),MP.MP_EMISSIVE_COLOR)
        if d.get('relief') and d['relief'] in textures:
            # Height-derived detail normals evaluated in world-space metric projection.
            m.set_editor_property('tangent_space_normal',False)
            wp=node(m,unreal.MaterialExpressionWorldPosition);vn0=node(m,unreal.MaterialExpressionVertexNormalWS);vn=node(m,unreal.MaterialExpressionVertexInterpolator);conn(vn0,vn,'Input')
            t=node(m,unreal.MaterialExpressionTextureObject,texture=textures[d['relief']],sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
            n=custom(m,'''float3 p=WorldPos*0.0065; float3 w=pow(abs(Normal),5);w/=max(dot(w,float3(1,1,1)),.001);
float h=Texture2DSample(Tex,TexSampler,p.yz).r*w.x+Texture2DSample(Tex,TexSampler,p.xz).r*w.y+Texture2DSample(Tex,TexSampler,p.xy).r*w.z;
float3 sx=ddx(WorldPos),sy=ddy(WorldPos);float3 r1=cross(sy,Normal),r2=cross(Normal,sx);float det=dot(sx,r1);
return normalize(abs(det)*Normal-sign(det)*(ddx(h)*r1+ddy(h)*r2)*Bump*18);''',
                [('WorldPos',wp),('Normal',vn),('Tex',t),('Bump',c(m,d.get('bump',.02)))])
            prop(n,MP.MP_NORMAL)
            rr=custom(m,'float3 p=WorldPos*0.0065;float3 w=pow(abs(Normal),5);w/=max(dot(w,float3(1,1,1)),.001);return saturate((Texture2DSample(Tex,TexSampler,p.yz).g*w.x+Texture2DSample(Tex,TexSampler,p.xz).g*w.y+Texture2DSample(Tex,TexSampler,p.xy).g*w.z)*.55+R*.45);',[('WorldPos',wp),('Normal',vn),('Tex',t),('R',c(m,d['roughness']))],unreal.CustomMaterialOutputType.CMOT_FLOAT1)
            prop(climate_roughness(m,rr),MP.MP_ROUGHNESS)
    if d.get('transparent'):
        if 'glazing' in d['name'] or 'window-glass' in d['name']:
            m.set_editor_property('translucency_lighting_mode',unreal.TranslucencyLightingMode.TLM_SURFACE_PER_PIXEL_LIGHTING)
            vn=node(m,unreal.MaterialExpressionPixelNormalWS);view=node(m,unreal.MaterialExpressionCameraVectorWS)
            fresnel=custom(m,'return lerp(.055,.67,pow(1-saturate(abs(dot(normalize(Normal),normalize(View)))),5));',[('Normal',vn),('View',view)],unreal.CustomMaterialOutputType.CMOT_FLOAT1)
            prop(fresnel,MP.MP_OPACITY);prop(c(m,.055),MP.MP_ROUGHNESS);prop(c(m,.5),MP.MP_SPECULAR)
        else:prop(c(m,d['color'][3]),MP.MP_OPACITY)
    if d['name']=='alpine-meadow-blades':
        m.set_editor_property('shading_model',unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
        prop(mul(m,color,c(m,.4)),MP.MP_SUBSURFACE_COLOR)
        t=node(m,unreal.MaterialExpressionTime);wp=node(m,unreal.MaterialExpressionWorldPosition);vc=node(m,unreal.MaterialExpressionVertexColor)
        sway=custom(m,'float a=sin(T*1.7+P.x*.009+P.y*.006)+.35*sin(T*3.4+P.y*.019);float h=saturate((G-.12)*2.4);return float3(a*3.4*h*h,a*1.9*h*h,0);',[('T',t),('P',wp),('G',mask(m,vc,g=True))]);prop(sway,MP.MP_WORLD_POSITION_OFFSET)
    done(m)

# Earth field: five original biome detail layers, using exported original
# grass/rock/snow/trail/road/shoulder/forest/moss weights, packed normal/roughness.
m=mat('M_Terrain')
base=node(m,unreal.MaterialExpressionVertexColor)
bio=uv(m,1);bio2=uv(m,2);surf=uv(m,3);surf2=uv(m,4)
rock=sub(m,c(m,1),mask(m,bio,g=True));soil=sub(m,c(m,1),mask(m,bio2,g=True));road=mask(m,surf,r=True);forest=mask(m,surf2,r=True)
detail=[];norms=[]
for name,scale in [('meadow',.65),('forest',.74),('granite',.30),('ground_earth',.80),('paving',.85)]:
    coords=uv(m,0,scale)
    detail.append(sample(m,name,coords));norms.append(sample(m,name+'_normal__linear',coords))
def blend_all(values):
    r=values[0]
    for x,w in zip(values[1:],[forest,rock,soil,road]):r=mix(m,r,x,w)
    return r
albedo=blend_all(detail)
# Keep the exact original terrain pigment; procedural tile variation is a
# detail, not a replacement for the original palette or landscape.
color=mix(m,base,mul(m,base,mul(m,albedo,c(m,2.0))),c(m,.72))
wp=node(m,unreal.MaterialExpressionWorldPosition);vn0=node(m,unreal.MaterialExpressionVertexNormalWS);vn=node(m,unreal.MaterialExpressionVertexInterpolator);conn(vn0,vn,'Input')
color=custom(m,'''float3 q=P*.01;float slope=1-smoothstep(.28,.78,abs(N.z));float strata=.5+.5*sin(q.z*.31+sin(q.x*.12)*2.5+cos(q.y*.095)*2.1);float fracture=.5+.5*sin(q.z*1.23+sin(q.x*.37)*2.8+sin(q.y*.22));float3 cliff=Rock*lerp(float3(.19,.20,.19),float3(.54,.50,.44),strata*.75+fracture*.25);return lerp(C,cliff,slope*.80);''',[('P',wp),('N',vn),('C',color),('Rock',detail[2])])
prop(climate_color(m,color,True),MP.MP_BASE_COLOR)
packed=blend_all(norms);nn=sub(m,mul(m,packed,c(m,2)),v(m,[1,1,1]));prop(normal(m,mix(m,v(m,[0,0,1]),nn,c(m,.68))),MP.MP_NORMAL);prop(climate_roughness(m,c(m,.88)),MP.MP_ROUGHNESS);done(m)

# Planetary materials: independent high-resolution albedo with solar angle,
# limb atmosphere and city illumination on the night side.
for b in CAT['bodies']:
    name=b['id'];m=mat('M_Planet_'+name,True)
    tex=sample(m,name);world=node(m,unreal.MaterialExpressionWorldPosition);normalws=node(m,unreal.MaterialExpressionPixelNormalWS);view=node(m,unreal.MaterialExpressionCameraVectorWS)
    if name=='sun':em=custom(m,'float limb=saturate(dot(N,V));return C*(5.5+2.0*limb);',[('C',tex),('N',normalws),('V',view)])
    else:
        if name=='earth':lights=sample(m,'lights')
        else:lights=v(m,[0,0,0])
        atm=1. if name in ['earth','venus','neptune','uranus'] else 0.
        em=custom(m,'''float day=saturate(dot(normalize(N),normalize(-P)));float limb=pow(1-saturate(dot(N,V)),4);return C*(.025+day*1.25)+Light*(1-smoothstep(.0,.16,day))*1.7+float3(.035,.22,.78)*limb*day*Atm;''',
            [('C',tex),('N',normalws),('V',view),('P',world),('Light',lights),('Atm',c(m,atm))])
    prop(em,MP.MP_EMISSIVE_COLOR);done(m)

m=mat('M_EarthClouds',True,True,True);cloud=sample(m,'clouds');wp=node(m,unreal.MaterialExpressionWorldPosition);n=node(m,unreal.MaterialExpressionPixelNormalWS)
prop(custom(m,'return float3(.96,.98,1)*(.025+saturate(dot(normalize(N),normalize(-P))));',[('N',n),('P',wp)]),MP.MP_EMISSIVE_COLOR);prop(mask(m,cloud,a4=True),MP.MP_OPACITY);done(m)
m=mat('M_Atmosphere',True,True,True);n=node(m,unreal.MaterialExpressionPixelNormalWS);vnode=node(m,unreal.MaterialExpressionCameraVectorWS)
rim=custom(m,'return pow(1-saturate(abs(dot(N,V))),4);',[('N',n),('V',vnode)],unreal.CustomMaterialOutputType.CMOT_FLOAT1);prop(mul(m,rim,v(m,[.08,.34,1.7])),MP.MP_EMISSIVE_COLOR);prop(mul(m,rim,c(m,.55)),MP.MP_OPACITY);done(m)
m=mat('M_Rings',True,True,True);tex=sample(m,'rings');prop(mul(m,tex,c(m,1.2)),MP.MP_EMISSIVE_COLOR);prop(mask(m,tex,a4=True),MP.MP_OPACITY);done(m)
m=mat('M_Stars',True,False,True);tex=sample(m,'stars__linear');prop(mul(m,mul(m,tex,tex),c(m,1.3)),MP.MP_EMISSIVE_COLOR);done(m)
m=mat('M_Water',False,True,True);m.set_editor_property('tangent_space_normal',False)
p=node(m,unreal.MaterialExpressionWorldPosition);time=node(m,unreal.MaterialExpressionTime)
wave=custom(m,'float2 p=P.xy*.01;float x=sin(dot(p,float2(.9,.47))+T*1.2)+.42*sin(dot(p,float2(-2.1,1.4))-T*1.6);float y=cos(dot(p,float2(.3,1.5))-T)+.35*cos(dot(p,float2(1.9,-1.2))+T*1.8);return normalize(float3(.10*x,.10*y,1));',[('P',p),('T',time)])
prop(v(m,[.025,.16,.125]),MP.MP_BASE_COLOR);prop(c(m,.17),MP.MP_ROUGHNESS);prop(c(m,.72),MP.MP_OPACITY);prop(wave,MP.MP_NORMAL);done(m)

# Native SoundWave imports. Looping environmental beds and nine procedural
# terrain footstep variants are authored as cooking assets, never web audio.
audio_dir=GEN/'audio'
for path in sorted(audio_dir.glob('*.wav')):
    t=task(path,BASE+'/Audio',path.stem);ASSETS.import_asset_tasks([t])
    w=load(BASE+'/Audio/'+path.stem)
    if not isinstance(w,unreal.SoundWave):raise RuntimeError('Missing native sound '+path.stem)
    if path.stem in ('Valley','Orbit'):w.set_editor_property('looping',True)
    EAL.save_loaded_asset(w)
if not (audio_dir/'Valley.wav').exists() or not (audio_dir/'Orbit.wav').exists():
    raise RuntimeError('Run scripts/prepare-unreal-audio.py before importing')
# Asset paths referenced by C++ must match. A completely independent map for
# each mode is created by the editor, so packaging never relies on web views.
sub=unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
for name in ['L_Hub','L_Orbit','L_Expedition']:
    path='/Game/Maps/'+name
    if not EAL.does_asset_exist(path):
        if not sub.new_level(path):raise RuntimeError('Could not create map '+path)
    else:sub.load_level(path)
    sub.save_current_level()
data=PROJECT/'Content'/'SpaceTestData';data.mkdir(parents=True,exist_ok=True);shutil.copy2(GEN/'catalog.json',data/'catalog.json')
EAL.save_directory(BASE,only_if_is_dirty=False,recursive=True)
(data/'import_complete.json').write_text(json.dumps({'meshes':len(meshes),'textures':len(textures),'maps':3}),encoding='utf-8')
unreal.log('SpaceTest import complete: %d native static meshes, %d source textures, three maps'%(len(meshes),len(textures)))
