import bpy, bmesh, math, os, sys, random
from mathutils import Vector, Matrix, Euler
R=os.path.dirname(os.path.abspath(__file__)); A=R+'/assets'; EN=os.environ.get('IMG_LANG')=='en'; TEX=R+('/tex-en/' if EN else '/tex/'); SCR=R+('/scr-en/' if EN else '/scr/')
LIME=(0.560,0.888,0.076,1); INK=(0.0030,0.0030,0.0030,1); GRAPH=(0.012,0.012,0.0125,1); WHITE=(0.86,0.86,0.85,1)
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]; return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
S=lambda: bpy.context.scene
def link(o): S().collection.objects.link(o); return o
def img(p,cs=None):
    i=bpy.data.images.load(p,check_existing=True)
    if cs: i.colorspace_settings.name=cs
    return i
def _m(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; return m,nt,nt.nodes['Principled BSDF']
def mat(name,col=(.8,.8,.8,1),rough=.5,metal=0,coat=0,coat_r=.03,spec=.5,sheen=0,sss=0,trans=0,ior=1.45,emit=None,es=1,bump=0,bscale=400):
    m,nt,b=_m(name); I=b.inputs; I['Base Color'].default_value=col; I['Roughness'].default_value=rough; I['Metallic'].default_value=metal; I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=coat_r; I['Specular IOR Level'].default_value=spec; I['Sheen Weight'].default_value=sheen; I['Subsurface Weight'].default_value=sss; I['Transmission Weight'].default_value=trans; I['IOR'].default_value=ior
    if sss: I['Subsurface Radius'].default_value=(.004,.003,.002)
    if emit: I['Emission Color'].default_value=emit; I['Emission Strength'].default_value=es
    if bump:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=bscale; n.inputs['Detail'].default_value=4; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],n.inputs['Vector']); bp=nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=bump; bp.inputs['Distance'].default_value=.0006; nt.links.new(n.outputs['Fac'],bp.inputs['Height']); nt.links.new(bp.outputs['Normal'],I['Normal'])
    return m
def mat_img(name,path,rough=.5,coat=0,spec=.35,bump=.0):
    m,nt,b=_m(name); t=nt.nodes.new('ShaderNodeTexImage'); t.image=img(path); t.interpolation='Cubic'; t.extension='EXTEND'; nt.links.new(t.outputs['Color'],b.inputs['Base Color']); b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Specular IOR Level'].default_value=spec
    return m
def mat_screen(name,path,es=1.0,refl=.5):
    m,nt,b=_m(name); t=nt.nodes.new('ShaderNodeTexImage'); t.image=img(path); t.interpolation='Cubic'; t.extension='EXTEND'; b.inputs['Base Color'].default_value=(.004,.004,.004,1); b.inputs['Roughness'].default_value=.04; b.inputs['Specular IOR Level'].default_value=refl
    nt.links.new(t.outputs['Color'],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=es; return m
def mat_tex(name,slug,rep=.6,rough_mul=1.0,rough_add=0,tint=None,tint_f=.0,nor=1.0,rot=0,val=1.0,sat=1.0,coat=0):
    """PBR texture on UVs that are in metres / rep"""
    m,nt,b=_m(name); N=nt.nodes; L=nt.links; d=f'{A}/tex/{slug}'; fs=os.listdir(d)
    def f(k):
        c=[x for x in fs if k in x.lower()]; return d+'/'+c[0] if c else None
    tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/rep,1/rep,1/rep); mp.inputs['Rotation'].default_value=(0,0,math.radians(rot)); L.new(tc.outputs['UV'],mp.inputs['Vector'])
    def tx(k,cs):
        p=f(k)
        if not p: return None
        t=N.new('ShaderNodeTexImage'); t.image=img(p,cs); L.new(mp.outputs['Vector'],t.inputs['Vector']); return t
    df=tx('diff','sRGB'); hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value=val; hs.inputs['Saturation'].default_value=sat; L.new(df.outputs['Color'],hs.inputs['Color']); out=hs.outputs['Color']
    if tint:
        mx=N.new('ShaderNodeMixRGB'); mx.blend_type='MULTIPLY'; mx.inputs['Fac'].default_value=tint_f; mx.inputs['Color2'].default_value=tint; L.new(out,mx.inputs['Color1']); out=mx.outputs['Color']
    L.new(out,b.inputs['Base Color']); b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12
    r=tx('rough','Non-Color')
    if r:
        ma=N.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=rough_mul; ma.inputs[2].default_value=rough_add; ma.use_clamp=True; L.new(r.outputs['Color'],ma.inputs[0]); L.new(ma.outputs[0],b.inputs['Roughness'])
    n=tx('nor','Non-Color')
    if n:
        nm=N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value=nor; L.new(n.outputs['Color'],nm.inputs['Color']); L.new(nm.outputs['Normal'],b.inputs['Normal'])
    return m
def rr(w,h,r,n=12):
    p=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1):
            a=math.radians(a0+90*i/n); p.append((cx+r*math.cos(a),cy+r*math.sin(a)))
    return p
def slab(name,w,h,t,r,m,face=None,back=None,bevel=.0003,seg=3,uv='face',pts=None):
    """rounded prism lying in XY, thickness on Z (0..t); face = material of the top, uv 0..1 over the face (or metres)"""
    me=bpy.data.meshes.new(name); bm=bmesh.new(); r=max(min(r,w/2-1e-5,h/2-1e-5),1e-5)
    vs=[bm.verts.new((x,y,0)) for x,y in (pts or rr(w,h,r))]; f=bm.faces.new(vs); g=bmesh.ops.extrude_face_region(bm,geom=[f])['geom']
    for v in g:
        if isinstance(v,bmesh.types.BMVert): v.co.z+=t
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bevel:
        ed=[e for e in bm.edges if abs(e.verts[0].co.z-e.verts[1].co.z)<1e-7]
        bmesh.ops.bevel(bm,geom=ed,offset=min(bevel,t*.49),segments=seg,profile=.5,affect='EDGES',clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); L=bm.loops.layers.uv.new('UVMap')
    for fc in bm.faces:
        nz=fc.normal.z; fc.smooth=abs(nz)<.999; fc.material_index=1 if (face and nz>.999) else (2 if (back and nz<-.999) else 0)
        for lp in fc.loops:
            c=lp.vert.co
            if uv=='face': lp[L].uv=(c.x/w+.5,c.y/h+.5)
            elif abs(nz)>.5: lp[L].uv=(c.x,c.y)
            else: lp[L].uv=(c.x if abs(fc.normal.y)>.5 else c.y,c.z)
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new(name,me)); me.materials.append(m); me.materials.append(face or m); me.materials.append(back or m); return o
def lathe(name,prof,m,seg=96,sub=2):
    me=bpy.data.meshes.new(name); bm=bmesh.new(); rings=[]
    for r,z in prof:
        if r<1e-6: rings.append([bm.verts.new((0,0,z))])
        else: rings.append([bm.verts.new((r*math.cos(2*math.pi*i/seg),r*math.sin(2*math.pi*i/seg),z)) for i in range(seg)])
    for a,b in zip(rings,rings[1:]):
        for i in range(seg):
            j=(i+1)%seg
            if len(a)==1 and len(b)==1: continue
            if len(a)==1: bm.faces.new((a[0],b[i],b[j]))
            elif len(b)==1: bm.faces.new((a[i],b[0],a[j]))
            else: bm.faces.new((a[i],b[i],b[j],a[j]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); L=bm.loops.layers.uv.new('UVMap'); mr=max(p[0] for p in prof)
    for f in bm.faces:
        f.smooth=True
        for lp in f.loops: lp[L].uv=(lp.vert.co.x/mr/2+.5,lp.vert.co.y/mr/2+.5)
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new(name,me)); me.materials.append(m)
    if sub: s=o.modifiers.new('s','SUBSURF'); s.levels=0; s.render_levels=sub
    return o
def tube(name,pts,rad,m,cyc=False,kind='POLY',res=24,bres=8):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=bres; c.resolution_u=res; c.use_fill_caps=True; sp=c.splines.new(kind)
    if kind=='BEZIER':
        sp.bezier_points.add(len(pts)-1)
        for p,b in zip(pts,sp.bezier_points): b.co=p; b.handle_left_type=b.handle_right_type='AUTO'
    else:
        sp.points.add(len(pts)-1)
        for p,b in zip(pts,sp.points): b.co=(*p,1)
    sp.use_cyclic_u=cyc; sp.use_smooth=True; o=link(bpy.data.objects.new(name,c)); c.materials.append(m); return o
def sheet(name,w,h,m,zf=None,nx=60,ny=60,t=.00012):
    """thin paper; zf(u,v) -> height, u,v in 0..1"""
    me=bpy.data.meshes.new(name); bm=bmesh.new(); g=[[bm.verts.new(((i/nx-.5)*w,(j/ny-.5)*h,zf(i/nx,j/ny) if zf else 0)) for i in range(nx+1)] for j in range(ny+1)]; L=bm.loops.layers.uv.new('UVMap')
    for j in range(ny):
        for i in range(nx):
            f=bm.faces.new((g[j][i],g[j][i+1],g[j+1][i+1],g[j+1][i])); f.smooth=True
            for lp,(a,b) in zip(f.loops,((i,j),(i+1,j),(i+1,j+1),(i,j+1))): lp[L].uv=(a/nx,b/ny)
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new(name,me)); me.materials.append(m); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=t; s.offset=-1; return o
def empty(name,loc=(0,0,0),rot=(0,0,0),kids=()):
    e=link(bpy.data.objects.new(name,None)); e.location=loc; e.rotation_euler=[math.radians(a) for a in rot]
    for k in kids: k.parent=e
    return e
def put(o,loc=(0,0,0),rot=(0,0,0),s=1): o.location=loc; o.rotation_euler=[math.radians(a) for a in rot]; o.scale=(s,s,s) if not isinstance(s,tuple) else s; return o
_c={}
def M(k,f):
    if k not in _c or _c[k] not in [m for m in bpy.data.materials]: _c[k]=f()
    return _c[k]
def fresh(): _c.clear()
# ---------- objects ----------
def phone(screen,es=1.0,body=None,refl=.5):
    """phone lying face up, origin at the centre of its back"""
    b=body or M('pbody',lambda:mat('pbody',(.022,.022,.024,1),.28,1)); gl=M('pglass',lambda:mat('pglass',(.002,.002,.002,1),.03,0,spec=.5))
    o=[slab('ph',.0715,.1476,.0078,.0112,b,bevel=.0019,seg=6),put(slab('gl',.0692,.1453,.0004,.0101,gl,bevel=.00035),(0,0,.0077)),put(slab('sc',.0662,.1433,.00004,.0088,gl,face=mat_screen('scr_'+screen,SCR+screen+'.png',es,refl),bevel=0),(0,0,.00811)),put(lathe('hole',[(0,0),(.0017,0)],M('hole',lambda:mat('hole',(.001,.001,.001,1),.1)),32,0),(0,.0668,.00818)),put(slab('bt',.0012,.017,.0026,.0004,b,bevel=.0003),(.0360,.022,.0026)),put(slab('bt2',.0012,.024,.0026,.0004,b,bevel=.0003),(-.0360,.026,.0026))]
    return empty('phone',kids=o)
def card(tex,w=.105,t=.0016,ratio=1700/1200,r=.004,edge=None,rough=.62,coat=.0,back=None):
    """card standing up: bottom edge on z=0, face looking to -Y"""
    h=w*ratio; e=edge or M('cedge',lambda:mat('cedge',(.75,.75,.73,1),.6)); c=slab('card',w,h,t,r,e,face=mat_img('f_'+tex,TEX+tex+'.png',rough,coat),back=back,bevel=.0002); put(c,(0,t/2,h/2),(90,0,0)); return empty('cardE',kids=[c])
def stand(cardE,wood,w=.092,d=.034,h=.017,lean=8):
    b=slab('st',w,d,h,.004,wood,bevel=.0012,uv='m'); cardE.rotation_euler=(math.radians(-lean),0,0); cardE.location=(0,-.002,.010); return empty('stand',kids=[b,cardE])
def tent(tex,w=.21,h=.1485,ang=62,t=.0005):
    e=M('tedge',lambda:mat('tedge',(.8,.8,.78,1),.6)); f=mat_img('t_'+tex,TEX+tex+'.png',.5,.05); d=h*math.cos(math.radians(ang)); ks=[]
    for s in (0,180):
        p=slab('tp',w,h,t,.0015,e,face=f,bevel=.0001); q=empty('q',kids=[p]); p.location=(0,h/2,0); q.rotation_euler=(math.radians(ang),0,0); q.location=(0,-d,0); ks.append(empty('side',rot=(0,0,s),kids=[q]))
    return empty('tent',kids=ks)
def cup(m,coffee=True,saucer=True,liquid='latte',s=1):
    pr=[(0,0),(.0225,0),(.0240,.0012),(.0236,.0040),(.0290,.0100),(.0370,.0250),(.0418,.0430),(.0434,.0560),(.0431,.0586),(.0422,.0586),(.0412,.0560),(.0396,.0430),(.0345,.0250),(.0255,.0095),(0,.0070)]
    ks=[lathe('cup',pr,m),tube('hd',[(.0405,0,.0480),(.0560,0,.0500),(.0650,0,.0400),(.0580,0,.0270),(.0365,0,.0230)],.0036,m,kind='BEZIER')]
    if coffee: ks.append(put(lathe('cof',[(0,0),(.0403,0)],mat_img('latte',SCR+'latte.png',.22,.3,.5) if liquid=='latte' else mat('blk',(.012,.005,.002,1),.06),96,0),(0,0,.0500)))
    z=0
    if saucer:
        ks2=lathe('sau',[(0,.0030),(.0250,.0030),(.0280,.0042),(.0450,.0058),(.0680,.0132),(.0738,.0160),(.0752,.0156),(.0700,.0110),(.0470,.0018),(.0300,0),(0,0)],m)
        for k in ks: k.location.z+=.0028
        ks.append(ks2)
    e=empty('cupE',kids=ks); e.scale=(s,s,s); return e
def pen(body,ring,L=.142):
    r=.0043; ks=[lathe('pn',[(0,0),(.0006,.0002),(.0009,.004),(.0026,.012),(r*.93,.020),(r,.026),(r,L*.62),(r*1.02,L*.62+.0005),(r*1.02,L-.004),(r*.86,L-.0005),(0,L)],body,48,1),put(lathe('rg',[(r*1.03,0),(r*1.07,.0006),(r*1.07,.0052),(r*1.03,.0058)],ring,48,0),(0,0,L*.60)),put(slab('cl',.0026,.040,.0012,.0012,ring,bevel=.0003),(0,-r-.0012,L-.028),(90,0,0))]
    e=empty('penI',kids=ks); e.rotation_euler=(0,math.radians(90),0); return empty('pen',kids=[e])
def glass(h=.095,r=.034,water=.6):
    g=mat('gls',(1,1,1,1),.0,trans=1,ior=1.47); wt=mat('wtr',(.98,1,1,1),0,trans=1,ior=1.33); t=.0016
    ks=[lathe('g',[(0,0),(r*.86,0),(r*.9,.001),(r,h),(r-.0005,h+.0006),(r-t,h),(r*.9-t,.008),(0,.007)],g,96,1)]
    if water: ks.append(lathe('w',[(0,.0072),(r*.9-t-.0002,.0082),((r*.9-t)+(r*.1)*water-.0003,h*water),(0,h*water)],wt,96,0))
    return empty('glass',kids=ks)
def pin(m,m2,s=1):
    ks=[lathe('pinb',[(0,0),(.0012,.0015),(.0060,.0125),(.0120,.0230),(.0148,.0330),(.0150,.0385),(.0128,.0460),(.0070,.0515),(0,.0530)],m,72,2),put(lathe('pinh',[(0,-.0016),(.0040,-.0016),(.0054,-.0006),(.0054,.0012),(.0040,.0018),(0,.0018)],m2,48,1),(0,-.0146,.0385),(90,0,0)),put(lathe('pinh2',[(0,-.0016),(.0040,-.0016),(.0054,-.0006),(.0054,.0012),(.0040,.0018),(0,.0018)],m2,48,1),(0,.0146,.0385),(90,0,0))]
    e=empty('pin',kids=ks); e.scale=(s,s,s); return e
def block(w,d,h,m,r=.0025,bevel=.0018): return slab('blk',w,d,h,r,m,bevel=bevel,seg=5,uv='m')
def model(slug,s=1,loc=(0,0,0),rot=(0,0,0),pick=None):
    d=f'{A}/models/{slug}'; p=[os.path.join(dp,f) for dp,_,fn in os.walk(d) for f in fn if f.endswith('.blend')][0]
    with bpy.data.libraries.load(p) as (a,b): b.objects=[o for o in a.objects if (pick is None or any(k in o for k in pick))]
    obs=[o for o in b.objects if o]; 
    for o in obs: link(o)
    e=empty('m_'+slug,loc,rot,[o for o in obs if o.parent is None]); e.scale=(s,s,s); return e
def bounds(e):
    bpy.context.view_layer.update(); mn=Vector((9,9,9)); mx=-mn
    def walk(o):
        yield o
        for c in o.children: yield from walk(c)
    for o in walk(e):
        if o.type=='MESH':
            for v in o.bound_box:
                w=o.matrix_world@Vector(v)
                for i in range(3): mn[i]=min(mn[i],w[i]); mx[i]=max(mx[i],w[i])
    return mn,mx
# ---------- light, camera, render ----------
def world(hdri,u=.5,k=1.0,bg=None,sat=1.0,tilt=0,color=None):
    w=bpy.data.worlds.new('w'); S().world=w; w.use_nodes=True; nt=w.node_tree; N=nt.nodes; L=nt.links; b=N['Background']; o=N['World Output']
    if hdri is None: b.inputs[0].default_value=color or (1,1,1,1); b.inputs[1].default_value=k; return
    tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(math.radians(tilt),0,math.radians((.5-u)*360-90)); t=N.new('ShaderNodeTexEnvironment'); t.image=img([f'{A}/hdri/{f}' for f in os.listdir(A+'/hdri') if f.startswith(hdri+'.')][0]); hs=N.new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value=sat
    L.new(tc.outputs['Generated'],mp.inputs[0]); L.new(mp.outputs[0],t.inputs[0]); L.new(t.outputs[0],hs.inputs['Color']); L.new(hs.outputs[0],b.inputs[0]); b.inputs[1].default_value=k
    if bg is not None:
        b2=N.new('ShaderNodeBackground'); L.new(hs.outputs[0],b2.inputs[0]); b2.inputs[1].default_value=bg; mx=N.new('ShaderNodeMixShader'); lp=N.new('ShaderNodeLightPath'); L.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); L.new(b.outputs[0],mx.inputs[1]); L.new(b2.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs[0])
def aim(o,to): o.rotation_euler=(Vector(to)-o.location).to_track_quat('-Z','Y').to_euler()
def area(loc,to,size=.5,power=20,col=(1,1,1),sy=None,spread=None):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.color=col; l.size=size
    if sy: l.shape='RECTANGLE'; l.size_y=sy
    if spread: l.spread=math.radians(spread)
    o=link(bpy.data.objects.new('a',l)); o.location=loc; aim(o,to); return o
def spot(loc,to,power=30,ang=40,blend=.6,col=(1,1,1),rad=.05):
    l=bpy.data.lights.new('s','SPOT'); l.energy=power; l.color=col; l.spot_size=math.radians(ang); l.spot_blend=blend; l.shadow_soft_size=rad; o=link(bpy.data.objects.new('s',l)); o.location=loc; aim(o,to); return o
def cam(loc,to,lens=50,f=2.8,focus=None,shift=(0,0),roll=0):
    c=bpy.data.cameras.new('c'); c.lens=lens; c.sensor_width=36; c.clip_start=.005; o=link(bpy.data.objects.new('c',c)); o.location=loc; aim(o,to); c.shift_x,c.shift_y=shift
    if roll: o.rotation_euler.rotate_axis('Z',math.radians(roll))
    if f: c.dof.use_dof=True; c.dof.aperture_fstop=f; c.dof.aperture_blades=0; c.dof.focus_distance=(Vector(focus or to)-Vector(loc)).dot((Vector(to)-Vector(loc)).normalized())
    S().camera=o; return o
def render(out,w,h,samples=96,exposure=0,view='Khronos PBR Neutral',look='None',thr=.02,threads=3):
    s=S(); s.render.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=samples; c.use_adaptive_sampling=True; c.adaptive_threshold=thr; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.max_bounces=8; c.diffuse_bounces=4; c.glossy_bounces=4; c.transmission_bounces=8; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=4; c.blur_glossy=.6; c.texture_limit_render='4096' if hasattr(c,'texture_limit_render') else 'OFF'
    s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.render.threads_mode='FIXED'; s.render.threads=threads; s.view_settings.view_transform=view; s.view_settings.look=look; s.view_settings.exposure=exposure; s.render.image_settings.file_format='PNG'; s.render.filepath=out; s.render.film_transparent=False
    bpy.ops.render.render(write_still=True)
