from lib import *
SC={}
def sc(f): SC[f.__name__.replace('_','-')]=f; return f
W43=(1600,1200); NFC=(.8137,.4940)
# ---- shared materials
def walnut(rep=.55,val=.55,rot=0): return mat_tex('wal','walnut_veneer',rep,rough_mul=.8,val=val,coat=.15,rot=rot)
def black_oak(rep=.6,val=.5): return mat_tex('bo','black_oak_veneer',rep,rough_mul=.85,rough_add=.05,val=val,coat=.10)
def wood_dark(): return M('wd',lambda:mat_tex('wd','smoked_walnut_veneer',.3,val=.8))
def oak(rep=.6,val=1.0,rot=0): return mat_tex('oak','white_oak_veneer',rep,rough_mul=.9,val=val,rot=rot)
def plaster(rep=.9,val=1.0): return mat_tex('pl','white_plaster_02',rep,rough_mul=1.0,val=val,sat=.25,nor=.55)
def board(): return M('board',lambda:mat('board',(.84,.84,.83,1),.55,bump=.10,bscale=900))
def terrazzo(rep=.7): return mat_tex('tz','terrazzo_tiles',rep,rough_mul=.7,coat=.3)
def white_cer(): return M('wc',lambda:mat('wc',(.80,.79,.77,1),.16,coat=.4))
def dark_cer(): return M('dc',lambda:mat('dc',(.018,.018,.019,1),.34,coat=.25))
def lime(r=.42,coat=.2): return M('lm%s'%r,lambda:mat('lm',LIME,r,coat=coat))
def ink(r=.42,coat=.15): return M('ik%s'%r,lambda:mat('ik',(.007,.007,.0072,1),r,coat=coat))
def white(r=.55): return M('wh%s'%r,lambda:mat('wh',(.82,.82,.81,1),r))
def paperm(): return M('pp',lambda:mat('pp',(.80,.80,.78,1),.7))
def kraft(): return M('kr',lambda:mat('kr',(.42,.255,.135,1),.82,bump=.25,bscale=260))
def steel(): return M('stl',lambda:mat('stl',(.55,.55,.56,1),.26,1))
def table(m,w=1.5,d=.9,z=0,r=.03,loc=(0,0)):
    o=slab('table',w,d,.032,r,m,bevel=.004,seg=6,uv='m'); o.location=(loc[0],loc[1],z-.032); return o
def phone_up(scr,loc,rz=0,lean=22,es=.85,**k):
    p=phone(scr,es,**k); p.rotation_euler=(math.radians(90-lean),0,0); p.location=(0,0,.0738*math.cos(math.radians(lean))); return empty('pup',loc,(0,0,rz),[p])
def phone_flat(scr,loc,rz=0,es=.85): p=phone(scr,es); return empty('pf',loc,(0,0,rz),[p])
def cstand(tex,loc=(0,0,0),rz=0,w=.118,lean=9,**k): return put(stand(card(tex,w=w,**k),wood_dark(),w=w*.88,d=.040,h=.020,lean=lean),loc,(0,0,rz))
def flat(tex,w,ratio,loc,rz,t=.0006,r=.0015,rough=.5,coat=.05): 
    return put(slab('fl',w,w*ratio,t,r,M('cedge',lambda:mat('cedge',(.75,.75,.73,1),.6)),face=mat_img('f_'+tex,TEX+tex+'.png',rough,coat),bevel=.0001),loc,(0,0,rz))
def curl(tex,w,ratio,loc,rz,amp=.012,p=3.0,t=.00012,rough=.62): 
    return put(sheet('cu',w,w*ratio,mat_img('c_'+tex,TEX+tex+'.png',rough),zf=lambda u,v: amp*(abs(2*v-1)**p)*.6+amp*.4*(abs(2*u-1)**p)*v),loc,(0,0,rz))
def blind(loc,to,power=900,ang=24,n=9,gap=.052,th=.030,dist=.55,col=(1,.95,.86),rot=0):
    """window-blind light: spot through slats"""
    s=spot(loc,to,power,ang,.25,col,.012); d=(Vector(to)-Vector(loc)).normalized(); c=Vector(loc)+d*dist; m=M('slat',lambda:mat('slat',(0,0,0,1),1)); q=d.to_track_quat('-Z','Y'); e=empty('sl')
    for i in range(n): 
        k=slab('slt',1.2,th,.002,.0001,m,bevel=0); k.location=(0,(i-(n-1)/2)*gap,0); k.parent=e; k.visible_camera=False
    e.location=c; e.rotation_euler=q.to_euler(); e.rotation_euler.rotate_axis('Z',math.radians(rot)); return s
# ================= HERO
def hero(size,camera,k=1.0):
    world('warm_restaurant_night',.76,.30*k,bg=.62*k,sat=.58)
    table(black_oak(val=.42),2.2,.8,loc=(0,.12)); cstand('card-lime',(.040,.020,0),-7)
    phone_up('rate5',(-.090,-.055,0),13,lean=24); put(glass(.112,.034,.62),(-.102,.055,0))
    put(cup(dark_cer()),(-.44,.30,0),(0,0,-38))
    spot((-.45,-.60,.85),(.0,0,.08),power=27,ang=28,blend=.9,col=(1,.975,.94),rad=.06); area((.8,.40,.45),(0,0,.1),.35,7,(1,.82,.62)); area((-.8,.45,.5),(0,0,.1),.4,3.5,(.80,.88,1))
    camera(); return dict(size=size)
@sc
def masa_karti_kafe(): return hero((2400,1500),lambda:cam((-.10,-.74,.215),(-.150,0,.090),47,2.8,focus=(.0,-.03,.09)))
@sc
def masa_karti_kafe_dikey(): return hero((1200,1800),lambda:cam((-.050,-.70,.255),(-.022,0,.170),44,2.8,focus=(.0,-.03,.09)))
@sc
def kapanis():
    world('warm_restaurant_night',.10,.18,bg=.46,sat=.58); table(black_oak(val=.40),2.6,.9,loc=(0,.15)); cstand('card-dark',(.15,.0,0),-10); put(cup(dark_cer(),liquid='blk'),(.315,.075,0),(0,0,-30))
    put(glass(.112,.034,.5),(.0,.13,0)); spot((.05,-.30,.95),(.15,.0,.07),power=30,ang=30,blend=1,col=(1,.95,.88),rad=.05); area((.9,.6,.5),(.1,0,.1),.3,7,(1,.72,.45)); area((-.5,.5,.4),(.12,0,.1),.3,4,(1,.80,.6))
    cam((-.03,-.74,.215),(-.035,0,.088),46,2.8,focus=(.15,-.01,.09)); return dict(size=(2400,1200))
# ================= FEATURES
@sc
def qr_seti():
    world('studio_small_09',.12,.45); table(M('stone',lambda:mat('stone',(.50,.50,.49,1),.6,bump=.12,bscale=800)),4,4,r=.01); 
    put(tent('tent',.155,.1096),(-.115,.105,0),(0,0,14)); cstand('card-lime',(.095,.085,0),-10,w=.098)
    flat('sticker',.062,1,(-.150,-.075,.0),-9,r=.006); flat('sticker-lime',.062,1,(-.072,-.112,.0),12,r=.006); flat('check',.092,880/1360,(.035,-.070,0),-14,t=.0008,r=.004); flat('a6',.084,1485/1050,(.158,-.075,0),18,r=.003)
    area((-.9,-.2,1.0),(0,0,0),.28,26,(1,.97,.92)); area((.8,.6,.8),(0,0,0),.6,4)
    cam((.02,-.70,.60),(.008,-.004,.030),62,5.6,focus=(.02,.0,.03)); return dict(size=W43)
@sc
def yorum_telefon():
    world('warm_restaurant_night',.03,.36,bg=.5,sat=.7); table(walnut(.5,.36),1.8,.8,loc=(0,.12)); phone_up('inbox',(0,-.02,0),-9,lean=16,es=.85,refl=0); put(cup(dark_cer(),liquid='blk'),(-.150,.075,0),(0,0,120)); 
    curl('receipt',.058,2.5,(.135,.0,.0002),-24,amp=.016); put(pen(ink(.3),lime(.4)),(.055,-.105,.0044),(0,0,24))
    spot((-.5,-.55,.8),(0,0,.07),18,28,.9,(1,.94,.86)).visible_glossy=False; area((.8,.45,.45),(0,0,.1),.3,7,(1,.78,.55)); area((-.7,.4,.5),(0,0,.1),.4,3,(.8,.88,1))
    cam((.03,-.62,.215),(.004,0,.066),58,2.9,focus=(0,-.03,.07)); return dict(size=W43)
@sc
def bildirim_telefon():
    world('warm_bar',.17,.30,bg=.55,sat=.62); table(black_oak(val=.40),1.8,.8,loc=(0,.14)); phone_flat('lock',(-.005,-.03,0),-17,es=.95); put(cup(white_cer()),(.135,.085,0),(0,0,-50)); 
    spot((-.5,-.35,.8),(0,0,0),15,30,.9,(1,.94,.86)); area((.7,.5,.4),(0,0,.05),.3,6,(1,.75,.5))
    cam((-.01,-.31,.355),(.030,.004,.0),52,2.8,focus=(-.005,-.03,.01)); return dict(size=W43)
def facade(w,h,cols,floors,z0,m,sill=.0,fw=.62,fh=.60,dep=.004):
    """front wall in XZ facing -Y with recessed windows"""
    me=bpy.data.meshes.new('fc'); bm=bmesh.new(); cw=w/cols; ch=(h-z0)/floors
    xs=[-w/2]; zs=[0,z0] if z0 else [0]
    for i in range(cols): xs+= [-w/2+cw*(i+.5-fw/2),-w/2+cw*(i+.5+fw/2)]
    xs.append(w/2)
    for j in range(floors): zs+=[z0+ch*(j+.5-fh/2),z0+ch*(j+.5+fh/2)]
    zs.append(h); wz=set()
    base=2 if z0 else 1
    def q(a,b,c,d): bm.faces.new([bm.verts.new(p) for p in (a,b,c,d)])
    for i in range(len(xs)-1):
        for j in range(len(zs)-1):
            x0,x1,z,z1=xs[i],xs[i+1],zs[j],zs[j+1]; win=(i%2==1) and j>=base-0 and ((j-base)%2==0) and j<len(zs)-1 and zs[j]>=z0
            if win:
                y=dep; q((x0,y,z),(x1,y,z),(x1,y,z1),(x0,y,z1)); q((x0,0,z),(x1,0,z),(x1,y,z),(x0,y,z)); q((x0,y,z1),(x1,y,z1),(x1,0,z1),(x0,0,z1)); q((x0,0,z),(x0,y,z),(x0,y,z1),(x0,0,z1)); q((x1,y,z),(x1,0,z),(x1,0,z1),(x1,y,z1))
            else: q((x0,0,z),(x1,0,z),(x1,0,z1),(x0,0,z1))
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('fc',me)); me.materials.append(m); return o
def building(w,d,h,cols,floors,m,shop=.0,awn=None,door=None):
    ks=[put(slab('bd',w,d-.0045,h,.0003,m,bevel=.0002,uv='m'),(0,d/2+.0022,0)),facade(w,h,cols,floors,shop,m),put(slab('cr',w+.004,d+.004,.003,.0005,m,bevel=.0004),(0,d/2,h-.0005))]
    if shop:
        g=door or M('win',lambda:mat('win',(.05,.05,.052,1),.1,coat=.6)); n=max(1,round(w/.040)); sw=(w-.010)/n
        for i in range(n): ks.append(put(slab('sw',sw-.005,shop*.62,.0012,.0008,g,bevel=.0002),(-w/2+.005+sw*(i+.5),-.0008,shop*.40),(90,0,0)))
        if awn: ks.append(put(slab('aw',w-.004,.026,.0014,.001,awn,bevel=.0004),(0,-.0112,shop*.86),(24,0,0)))
    return empty('bld',kids=ks)
def maquette_street(seed=3,hot=2):
    random.seed(seed); wh=M('mq',lambda:mat('mq',(.80,.80,.79,1),.62,bump=.12,bscale=700)); x=-.42; i=0; out=None
    for w,h,c,f in ((.105,.150,3,3),(.085,.115,2,2),(.120,.140,3,3),(.090,.175,2,4),(.110,.125,3,2),(.095,.160,3,3),(.10,.12,2,2)):
        k=(i==hot); m=ink(.5) if k else wh; b=building(w,.095,h,c,f,m,shop=.040,awn=lime() if k else wh,door=lime(.3) if k else None); b.location=(x+w/2,.0,0); 
        if k: out=(x+w/2,h)
        x+=w+.004; i+=1
    x=-.44
    for w,h,c,f in ((.12,.13,3,3),(.10,.17,3,4),(.09,.12,2,2),(.12,.15,3,3),(.10,.19,2,4),(.12,.14,3,3),(.11,.16,3,3)): b=building(w,.09,h,c,f,wh); b.location=(x+w/2,.155,0); x+=w+.006
    for j in range(8):
        tx=-.39+j*.112; t=lathe('tr',[(0,0),(.0014,0),(.0012,.016),(0,.017)],wh,16,0); put(t,(tx,-.060,0)); s=lathe('tr2',[(0,.013),(.010,.018),(.0135,.028),(.0115,.040),(.006,.047),(0,.049)],wh,24,2); put(s,(tx,-.060,0))
    return out
@sc
def google_profil():
    world('studio_small_09',.12,.42); table(board(),4,4,r=.01); x,h=maquette_street(); put(pin(lime(.25,.6),ink(.3),1.5),(x,.045,h+.012))
    put(slab('kerb',1.3,.010,.0035,.001,white(),bevel=.0008),(0,-.040,0)); area((-1.1,-.75,.95),(0,0,.05),.16,34,(1,.96,.90)); area((1.0,.2,.9),(0,0,0),.8,3,(.85,.92,1))
    cam((x-.30,-.62,.40),(x+.012,.02,.098),60,2.6,focus=(x,-.0,.12)); return dict(size=W43)
@sc
def subeler_maket():
    world('studio_small_09',.12,.42); table(board(),4,4,r=.01); P=[(-.185,.075),(.0,-.045),(.200,.065)]
    for i,(x,y) in enumerate(P): b=building(.110,.085,.100,3,1,ink(.5),shop=.044,awn=lime(),door=lime(.3)); put(b,(x,y,0),(0,0,(8,0,-9)[i])); put(slab('pl',.150,.140,.006,.006,white(),bevel=.0014),(x,y+.028,0)); b.location.z=.006
    L=[(-.42,-.075),(-.185,-.075),(-.150,-.075),(-.128,-.020-.075),(-.100,.035-.075),(-.080,-.075),(-.02,-.11),(.10,-.11),(.125,-.075),(.145,-.135),(.168,-.045),(.188,-.10),(.215,-.10),(.48,-.10)]
    L=[(-.50,-.115),(-.105,-.115),(-.085,-.115),(-.066,-.155),(-.040,-.070),(-.016,-.140),(.004,-.115),(.50,-.115)]
    tube('ecg',[(a,b,.0035) for a,b in L],.0028,lime(.3,.5)); area((-1.0,-.7,.95),(0,0,.05),.16,32,(1,.96,.90)); area((1.0,.2,.9),(0,0,0),.8,3,(.85,.92,1))
    cam((-.05,-.66,.46),(.005,-.004,.030),50,3.2,focus=(.0,-.06,.05)); return dict(size=W43)
@sc
def pulse_ai_taslak():
    world('photo_studio_loft_hall',.45,.30); table(walnut(.6,.62,90),2.4,2.0,r=.01); curl('draft',.210,1754/1240,(-.012,.010,.0016),4,amp=.004,p=4); curl('form',.210,1754/1240,(.020,.022,.0004),-5,amp=.002,p=4)
    flat('note',.074,1,(.078,-.052,.0030),-8,t=.0004,r=.0005); put(pen(ink(.3),lime(.4)),(-.050,-.120,.0075),(0,0,28)); put(cup(white_cer()),(-.185,.115,0),(0,0,140))
    blind((-1.15,-.55,1.25),(0,0,0),420,26,n=10,gap=.075,th=.040,dist=.8,rot=18); area((.8,.6,.9),(0,0,0),.6,2.5,(.85,.92,1))
    cam((.02,-.46,.60),(.004,-.004,.0),50,4.5,focus=(0,-.02,.0)); return dict(size=W43)
@sc
def analitik_bloklar():
    world('studio_small_09',.12,.45); table(board(),4,4,r=.01); H=[.040,.058,.050,.074,.066,.092,.118]
    for i,h in enumerate(H): put(block(.030,.044,h,lime(.4) if i==6 else ink(.45)),(-.135+i*.044,0,0)); put(block(.030,.026,h*.34,white(.5)),(-.135+i*.044,-.044,0))
    tube('tr',[(-.135+i*.044,0,h+.014+(.010 if i==6 else 0)) for i,h in enumerate(H)],.0016,lime(.3,.5)); put(lathe('b',[(0,-.006),(.0035,-.0049),(.006,0),(.0035,.0049),(0,.006)],lime(.25,.6),48,2),(-.135+6*.044,0,H[6]+.024))
    area((-.9,-.55,.75),(0,0,.04),.13,22,(1,.96,.90)); area((.9,.3,.9),(0,0,0),.8,3,(.85,.92,1))
    cam((-.17,-.52,.24),(.004,-.004,.046),58,3.2,focus=(.05,-.02,.05)); return dict(size=W43)
@sc
def qr_menu():
    world('comfy_cafe',.38,.75,bg=1.0,sat=.8); table(oak(.7,.92),1.6,.8,loc=(0,.12)); phone_up('menu2',(.0,-.030,0),-8,lean=24,es=.95); put(cup(white_cer()),(.128,.030,0),(0,0,-40)); 
    pl=lathe('plate',[(0,.004),(.050,.004),(.060,.006),(.092,.0125),(.098,.0155),(.0995,.0150),(.094,.0100),(.062,.0018),(.045,0),(0,0)],white_cer()); put(pl,(-.150,.060,0)); model('croissant',.80,(-.150,.060,.008),(0,0,28))
    area((-.8,-.4,.9),(0,0,.05),.5,9,(1,.98,.94)); area((.8,.5,.6),(0,0,.05),.4,5,(1,.93,.82))
    cam((.02,-.56,.235),(-.004,0,.060),50,2.9,focus=(0,-.04,.07)); return dict(size=W43)
@sc
def sadakat_karti():
    world('warm_bar',.60,.34,bg=.62,sat=.62); table(walnut(.5,.46),1.8,.8,loc=(0,.14)); phone_up('loyalty',(.030,-.045,0),-10,lean=22,es=.85); cstand('card-sadakat',(-.100,.030,0),12,w=.098)
    c=lathe('pc',[(0,0),(.0265,0),(.0268,.001),(.0395,.108),(.0400,.110),(0,.110)],M('pcm',lambda:mat('pcm',(.82,.82,.80,1),.6)),96,1); sl=lathe('slv',[(.0312,.030),(.0318,.030),(.0368,.074),(.0362,.074)],lime(.6,0),96,0); ld=lathe('lid',[(0,.120),(.032,.120),(.034,.1185),(.0355,.113),(.0418,.1125),(.0424,.110),(.0418,.107),(.0405,.107)],ink(.35),96,2); put(empty('pcup',kids=[c,sl,ld]),(.142,.050,0))
    put(slab('nfc',.036,.036,.0012,.0178,lime(),face=mat_img('nf',TEX+'nfc.png',.45,.2),bevel=.0003),(.118,-.068,0),(0,0,-12))
    spot((-.5,-.55,.8),(0,0,.07),17,30,.9,(1,.94,.86)); area((.8,.45,.45),(0,0,.1),.3,6,(1,.78,.55)); cam((.0,-.64,.215),(.006,0,.066),54,2.9,focus=(0,-.035,.07)); return dict(size=W43)
@sc
def anket_telefon():
    world('relax_inn_seaview_suite',.50,.62,bg=.9,sat=.7); table(oak(.7,.95),1.6,.8,loc=(0,.12)); phone_up('survey',(.0,-.030,0),9,lean=22,es=1.0); model('potted_plant_04',.62,(-.150,.085,0),(0,0,30)); put(cup(dark_cer()),(.135,.045,0),(0,0,-50)); 
    area((-.8,-.4,.9),(0,0,.05),.5,8,(1,.98,.94)); area((.8,.5,.6),(0,0,.05),.4,4,(1,.93,.82)); cam((-.02,-.58,.225),(-.004,0,.064),52,2.9,focus=(0,-.04,.07)); return dict(size=W43)
def linen(col=(.030,.030,.031,1),rep=.16):
    def f():
        m=mat_tex('ln','rough_linen',rep,rough_mul=.3,rough_add=.68,tint=col,tint_f=1.0,nor=1.3,sat=0); I=m.node_tree.nodes['Principled BSDF'].inputs; I['Specular IOR Level'].default_value=.12; I['Sheen Weight'].default_value=.35; I['Sheen Roughness'].default_value=.6; return m
    return M('ln%s'%(col[0],),f)
def key(m,L=.052):
    """flat key: round bow with a hole look, blade with cut teeth"""
    p=[(.0100*math.cos(math.radians(a)),.0100*math.sin(math.radians(a))) for a in range(20,341,16)]; teeth=[(.0092,-.0034),(L*.42,-.0034),(L*.47,-.0012),(L*.53,-.0032),(L*.60,-.0008),(L*.67,-.0030),(L*.74,-.0010),(L*.82,-.0026),(L*.92,-.0002),(L*.92,.0026),(L*.86,.0034),(.0092,.0034)]
    b=slab('ky',.1,.1,.0021,.001,m,bevel=.0004,pts=p+teeth); h=put(lathe('kh',[(0,0),(.0030,0),(.0030,.00012),(0,.00012)],M('khm',lambda:mat('khm',(.004,.004,.004,1),.9)),32,0),(-.0052,0,.0021)); return empty('key',kids=[b,h])
def keys(loc,rz=0):
    """key ring with two keys and a lime fob"""
    br=M('brs',lambda:mat('brs',(.62,.62,.63,1),.24,1)); r=.0125; ring=tube('rg',[(r*math.cos(2*math.pi*i/48),r*math.sin(2*math.pi*i/48),0) for i in range(48)],.00085,br,cyc=True); ring.location=(0,0,.0034)
    ks=[ring,put(key(br,.047),(.0165,-.0040,.0008),(0,2,-14)),put(key(br,.044),(.0125,-.0125,.0032),(0,3,-46))]
    f=slab('fob',.054,.026,.0040,.0085,lime(.4,.25),bevel=.0012,seg=4); ks+=[put(f,(-.0370,.0080,0),(0,0,-12)),put(lathe('fh',[(0,0),(.0026,0),(.0026,.00012),(0,.00012)],M('khm',lambda:mat('khm',(.004,.004,.004,1),.9)),32,0),(-.0155,.0035,.0040))]; return put(empty('keys',kids=ks),loc,(0,0,rz))
def folded(w,d,n,m,h=.0105,loc=(0,0,0),rz=0,t=.0016,seed=4):
    """cloth folded back and forth n times; the round folds face the camera"""
    from mathutils import noise; pts=[]; r=h/2
    for i in range(n):
        a,b=(-d/2,d/2) if i%2==0 else (d/2,-d/2); e=.004*math.sin(i*2.3+seed); b+=e*(1 if b>0 else -1); a=pts[-1][0] if pts else a
        for k in range(15): pts.append((a+(b-a)*k/14,i*h))
        if i<n-1:
            for k in range(1,8): q=math.pi*k/8; pts.append((b+math.sin(q)*r*1.25*(1 if b>0 else -1),i*h+r-math.cos(q)*r))
    me=bpy.data.meshes.new('cl'); bm=bmesh.new(); L=bm.loops.layers.uv.new('UVMap'); nx=64; g=[]
    for u,(y,z) in enumerate(pts):
        row=[]
        for i in range(nx+1):
            x=(i/nx-.5)*w; f=noise.noise(Vector((x*14,y*14+u*.02,seed+z*30))); f2=noise.noise(Vector((x*46,y*38,seed*3+z*60))); edge=1-min(1,abs(abs(x)-w/2)/.02); sag=min(1,z/(n*h))
            row.append(bm.verts.new((x+.0016*noise.noise(Vector((u*.13,z*90,seed))),y+.0030*f*(.3+sag),z+(.0034*f+.0012*f2)*(.3+sag)-.0022*edge*sag+.0014)))
        g.append(row)
    for a in range(len(g)-1):
        for i in range(nx):
            fc=bm.faces.new((g[a][i],g[a][i+1],g[a+1][i+1],g[a+1][i])); fc.smooth=True
            for lp,(p,q) in zip(fc.loops,((a,i),(a,i+1),(a+1,i+1),(a+1,i))): lp[L].uv=(q/nx*w,p*.0075)
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('cl',me)); me.materials.append(m); k=o.modifiers.new('t','SOLIDIFY'); k.thickness=t; k.offset=1; k=o.modifiers.new('s','SUBSURF'); k.levels=0; k.render_levels=1; return put(o,loc,(0,0,rz))
@sc
def mesai_telefon():
    world('wooden_lounge',.80,.85,bg=1.45,sat=.7); table(oak(.7,1.0),1.8,.8,loc=(0,.12)); phone_up('mesai',(.0,-.030,0),-8,lean=20,es=1.08,refl=0)
    folded(.170,.105,5,linen((.50,.45,.37,1)),loc=(.158,.065,0),rz=-14); keys((.0990,-.067,0),-9)
    c=lathe('pc',[(0,0),(.0265,0),(.0268,.001),(.0395,.108),(.0400,.110),(0,.110)],white(.6),96,1); ld=lathe('lid',[(0,.120),(.032,.120),(.034,.1185),(.0355,.113),(.0418,.1125),(.0424,.110),(.0418,.107),(.0405,.107)],ink(.35),96,2); put(empty('pcup',kids=[c,ld]),(-.150,.085,0))
    area((-.8,-.4,.9),(0,0,.05),.5,8,(1,.97,.92)); area((.8,.5,.6),(0,0,.05),.4,4,(1,.92,.80)); cam((.02,-.50,.200),(.006,0,.0655),58,2.9,focus=(0,-.04,.07)); return dict(size=W43)
@sc
def denetim_listesi():
    world('kiara_interior',.62,.50,sat=.4); st=M('ss',lambda:mat('ss',(.50,.51,.52,1),.34,1,bump=.10,bscale=60)); table(st,2.4,2.0,r=.01); model('clipboard',1,(0,.0,0),(0,0,-7)); curl('checklist',.196,1754/1240,(0,-.012,.0138),-7,amp=.003,p=5); put(pen(ink(.3),lime(.4)),(.122,-.055,.0044),(0,0,72))
    model('wooden_cutting_board',.62,(-.235,.120,0),(0,0,64)); model('food_lime_01',.9,(-.215,.085,.030),(80,10,30)); model('food_lime_01',.85,(-.200,.150,.028),(90,30,120))
    area((-.8,-.35,1.0),(0,0,0),.30,20,(1,.97,.92)); area((.8,.6,.8),(0,0,0),.6,4)
    cam((.03,-.44,.58),(-.012,.004,.0),50,5.0,focus=(0,-.02,.01)); return dict(size=W43)
# ================= STAFF HOURS
def drape(w,L,m,loc,rz=0,seed=2,folds=4,amp=.026,t=.0014,neck=.065):
    """cloth hanging from one hook: gathered at the top, folds opening downwards"""
    from mathutils import noise; me=bpy.data.meshes.new('dr'); bm=bmesh.new(); U=bm.loops.layers.uv.new('UVMap'); nx,nz=150,150; g=[]
    for j in range(nz+1):
        v=j/nz; op=neck+(1-neck)*(1-math.exp(-3.6*v))*(.80+.20*v); row=[]
        for i in range(nx+1):
            u=i/nx-.5; a=abs(u)*2; ph=u*folds*2*math.pi+noise.noise(Vector((u*2.2,v*1.3,seed)))*2.0; dep=amp*(.55+.45*math.sin(u*9+seed))*(1-.45*v)
            x=u*w*op+.004*math.sin(ph*.5+1)*v; y=-(dep*(1+math.sin(ph))*.5+.0035)-.010*(1-v)**3-.0022*noise.noise(Vector((u*11,v*9,seed+4))); z=-v*L-(.045*(a**1.6))*(1-v*.55)*min(1,v*6)-.004*noise.noise(Vector((u*4,seed,1)))*v
            row.append(bm.verts.new((x,y,z)))
        g.append(row)
    for a in range(nz):
        for i in range(nx):
            fc=bm.faces.new((g[a][i],g[a+1][i],g[a+1][i+1],g[a][i+1])); fc.smooth=True
            for lp,(p,q) in zip(fc.loops,((a,i),(a+1,i),(a+1,i+1),(a,i+1))): lp[U].uv=(q/nx*w,-p/nz*L)
    bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('dr',me)); me.materials.append(m); k=o.modifiers.new('t','SOLIDIFY'); k.thickness=t; k.offset=0; return put(o,loc,(0,0,rz))
def hook(m,loc):
    """round wall hook, wall on y=0"""
    return put(empty('hk',kids=[put(lathe('hp',[(0,0),(.0150,0),(.0165,.0012),(.0165,.0040),(.0150,.0052),(0,.0052)],m,64,1),(0,0,0),(90,0,0)),tube('hs',[(0,-.004,0),(0,-.030,-.004),(0,-.040,.010),(0,-.040,.024)],.0042,m,kind='BEZIER'),put(lathe('hb',[(0,-.0075),(.0052,-.0053),(.0075,0),(.0052,.0053),(0,.0075)],m,32,1),(0,-.040,.027))]),loc)
def tiles(x0,x1,z0,z1,w=.150,h=.075,g=.0024,t=.007):
    """hand-made wall tiles in running bond, each one a little out of plane; the wall faces -Y, tile face on y=0"""
    ms=[mat('tl%d'%i,c,.10,coat=.55,coat_r=.05,bump=.22,bscale=26) for i,c in enumerate(((.74,.72,.67,1),(.70,.68,.63,1),(.77,.755,.71,1),(.72,.70,.655,1)))]
    r=0; z=z0
    while z<z1:
        x=x0-(w/2 if r%2 else 0)
        while x<x1:
            e=min(x+w,x1); q=random.choice(ms)
            if e-x<.02: break
            o=slab('tl',e-x-g,h-g,t,.0022,q,bevel=.0016,seg=3); o.location=((x+e)/2,0,z+h/2); o.rotation_euler=(math.radians(90+random.uniform(-.45,.45)),0,random.uniform(-.0045,.0045)); o.location.y=t+random.uniform(-.0004,.0004); x+=w
        z+=h; r+=1
    put(slab('gr',x1-x0,z1-z0,.01,.001,mat('gr',(.50,.48,.44,1),.95,bump=.3,bscale=900),bevel=0),((x0+x1)/2,.0125,(z0+z1)/2),(90,0,0))
@sc
def mesai_kapi():
    world('warm_restaurant',.42,.42,sat=.6); tiles(-.75,.185,.70,1.85)
    # door: walnut leaf in a black frame, lever handle, key plate
    fr=ink(.5); put(slab('jm',.046,1.6,.030,.002,fr,bevel=.0015),(.208,.018,1.25),(90,0,0)); put(slab('jm2',.020,1.6,.012,.002,fr,bevel=.001),(.240,.022,1.25),(90,0,0))
    dr=mat_tex('dr','walnut_veneer',.62,rough_mul=.8,val=.72,coat=.12,rot=0); put(slab('lf',.92,1.6,.040,.003,dr,bevel=.002,uv='m'),(.712,.052,1.25),(90,0,0)); bs=M('bsm',lambda:mat('bsm',(.012,.012,.0125,1),.32,.0,coat=.35))
    put(slab('kp',.040,.150,.004,.020,bs,bevel=.0012),(.305,.012,1.170),(90,0,0)); put(lathe('rs',[(0,0),(.0115,0),(.0115,.046),(0,.046)],bs,48,1),(.305,.010,1.205),(90,0,0)); put(slab('lv',.135,.0190,.0115,.0094,bs,bevel=.0040,seg=5),(.359,-.026,1.205),(90,0,0)); put(lathe('kh',[(0,0),(.0072,0),(.0080,.0008),(.0080,.0018),(0,.0018)],steel(),40,1),(.305,.0082,1.130),(90,0,0))
    # poster on the tiles, held by black tape; the NFC sticker sits on its marked spot
    P=(-.052,1.290); w,h=.210,.2965; tp=ink(.75,0); po=sheet('po',w,h,mat_img('po',TEX+'mesai-poster.png',.62,spec=.25),zf=lambda u,v:.0012+.0050*max(0,(u-.72)/.28)**2*max(0,(.30-v)/.30)**2+.0006*math.sin(u*5)*math.sin(v*4),nx=80,ny=100,t=.00014); put(po,(P[0],0,P[1]),(90,0,-0)); R3=math.radians
    for dx,dz,a in ((-w/2,h/2,45),(w/2,h/2,-45),(-w/2,-h/2,-45)): put(slab('tp',.046,.0125,.00022,.0002,tp,bevel=0),(P[0]+dx*.985,-.0020,P[1]+dz*.985),(90,-a,0))
    put(slab('nfc',.0385,.0385,.0008,.0191,lime(),face=mat_img('nf',TEX+'nfc.png',.42,.2),bevel=.0002),(P[0]+(NFC[0]-.5)*w,-.0020,P[1]+(.5-NFC[1])*h),(90,0,0))
    hook(bs,(-.318,0,1.500)); drape(.27,.62,linen((.11,.112,.112,1),.20),(-.318,-.014,1.517),0); tube('lp',[(-.318+.0085*math.sin(q/48*2*math.pi),-.030-.012*math.cos(q/48*2*math.pi),1.514+.0125*math.cos(q/48*2*math.pi)) for q in range(48)],.0022,lime(.7,0),cyc=True)
    blind((-1.9,-1.7,2.45),(-.05,0,1.28),360,30,n=9,gap=.125,th=.044,dist=1.0,rot=8).data.shadow_soft_size=.032; area((-1.0,-1.6,1.9),(0,0,1.3),.9,30,(1,.96,.90)); area((1.3,-1.2,1.2),(.1,0,1.2),.6,7,(.88,.94,1))
    cam((.19,-.95,1.325),(.010,0,1.292),48,4.0,focus=(-.04,0,1.29)); return dict(size=W43)
# ================= SECTORS
def plate(): return lathe('plate',[(0,.004),(.070,.004),(.085,.007),(.125,.0165),(.133,.0200),(.135,.0195),(.128,.0135),(.088,.0020),(.060,0),(0,0)],dark_cer())
@sc
def sektor_restoran():
    world('warm_restaurant',.42,.55,bg=.8,sat=.75); table(walnut(.55,.55),2.0,.9,loc=(0,.16)); cstand('card-lime',(.0,.015,0),-6); put(plate(),(-.215,.06,0)); put(glass(.112,.034,.6),(.130,.075,0)); model('wooden_bowl_01',.55,(.255,.17,0)); model('lemon',.9,(.245,.17,.055),(0,60,30)); model('lemon',.85,(.285,.16,.050),(40,10,80)); put(slab('nap',.10,.16,.003,.002,M('nap',lambda:mat('nap',(.055,.058,.050,1),.95,sheen=.6,bump=.5,bscale=900)),bevel=.0012),(-.235,.055,.0185),(0,0,12))
    area((-.8,-.5,.8),(0,0,.05),.4,9,(1,.95,.88)); area((.8,.5,.5),(0,0,.1),.35,7,(1,.82,.62)); cam((.03,-.72,.245),(.0,0,.080),50,2.9,focus=(0,0,.09)); return dict(size=W43)
@sc
def sektor_otel():
    world('hotel_room',.60,.55,bg=.80,sat=.8); table(walnut(.5,.62),1.6,.9,loc=(0,.16)); cstand('card-lime-oda',(.0,.0,0),7); flat('key',.0856,540/856,(-.118,-.075,0),-16,t=.0008,r=.0032,rough=.35,coat=.4); put(glass(.105,.032,.55),(.120,.055,0))
    v=lathe('vs',[(0,0),(.026,0),(.030,.002),(.044,.030),(.050,.062),(.040,.098),(.020,.122),(.0165,.138),(.019,.148),(.0165,.148),(.0145,.138),(.015,.12),(0,.11)],white_cer()); put(v,(-.150,.085,0));
    for a,h,l in ((8,.24,-12),(-16,.20,14),(20,.21,30)): tube('stm',[(-.150,.085,.12),(-.150+.004*a/8,.085,.18),(-.150+math.sin(math.radians(l))*.06,.085+.01,h+.03)],.0009,M('dry',lambda:mat('dry',(.35,.24,.12,1),.9)),kind='BEZIER'); put(lathe('hd',[(0,-.022),(.0065,-.014),(.0075,.0),(.004,.016),(0,.022)],M('dry2',lambda:mat('dry2',(.55,.42,.25,1),.95,bump=.8,bscale=700)),24,2),(-.150+math.sin(math.radians(l))*.066,.097,h+.045),(0,l,0))
    area((-.7,-.5,.8),(0,0,.05),.35,8,(1,.92,.80)); area((.7,.4,.5),(0,0,.1),.3,5,(1,.82,.60)); cam((.0,-.72,.245),(-.004,0,.085),50,2.9,focus=(0,0,.09)); return dict(size=W43)
@sc
def sektor_klinik():
    world('hospital_room',.90,.95,bg=1.25,sat=.35); table(M('cn',lambda:mat('cn',(.80,.80,.79,1),.18,coat=.3)),2.0,.95,loc=(0,.16)); cstand('card-white-klinik',(.0,.0,0),-6); model('potted_plant_04',.85,(-.175,.10,0),(0,0,60)); model('round_spectacles',.95,(.125,-.055,.020),(0,0,200)); curl('paper-lines',.17,1240/1754,(.160,-.030,.0002),-14,amp=.002)
    area((-.8,-.5,.9),(0,0,.05),.6,8); area((.8,.5,.6),(0,0,.1),.5,4,(.9,.96,1)); cam((-.03,-.70,.235),(-.004,0,.078),50,2.9,focus=(0,0,.09)); return dict(size=W43)
def bottle(m,cap,h=.17,r=.028): return empty('btl',kids=[lathe('bt',[(0,0),(r*.92,0),(r,.003),(r,h*.62),(r*.9,h*.68),(r*.42,h*.76),(r*.40,h*.80),(0,h*.80)],m,96,2),lathe('cp',[(0,h*.79),(r*.46,h*.79),(r*.46,h*.94),(r*.42,h*.95),(0,h*.95)],cap,64,1),put(slab('lb',.001,.001,.001,.0001,cap,bevel=0),(0,0,-9))])
@sc
def sektor_kuafor():
    world('photo_studio_loft_hall',.17,.55,bg=.85,sat=.65); table(M('mb',lambda:mat_tex('mb','smoked_walnut_veneer',.5,val=.7)),1.6,.80,loc=(0,.10)); cstand('card-dark-salon',(.0,.0,0),6); am=M('amb',lambda:mat('amb',(.36,.13,.03,1),.08,trans=.7,ior=1.45)); put(bottle(am,ink(.3)),(-.120,.050,0)); put(bottle(ink(.4),lime(.4),.145,.025),(-.180,.025,0)); put(bottle(M('wb',lambda:mat('wb',(.8,.8,.78,1),.3)),ink(.3),.12,.03),(.130,.055,0))
    model('BarberShopChair_01',1,(.56,1.75,-.80),(0,0,205)); area((-.8,-.5,.8),(0,0,.05),.4,9,(1,.95,.88)); area((.8,.5,.5),(0,0,.1),.35,5,(1,.85,.68)); spot((.2,.9,1.3),(.5,1.5,-.2),60,60,.8,(1,.9,.75),.1)
    cam((.02,-.70,.250),(.006,0,.082),46,2.9,focus=(0,0,.09)); return dict(size=W43)
def pos(loc,rz):
    b=ink(.45); ks=[slab('pb',.080,.170,.026,.010,b,bevel=.004,seg=5),put(slab('ps',.064,.052,.0006,.003,b,face=mat_screen('posscr',TEX+'pos.png',.9),bevel=0),(0,.046,.0262))]
    for r_ in range(4):
        for c_ in range(3): ks.append(put(slab('k',.0165,.0115,.0030,.0025,M('kk',lambda:mat('kk',(.10,.10,.10,1),.55)) if r_<3 or c_<2 else lime(.45),bevel=.0009),((c_-1)*.0205,.004-r_*.0155,.0255)))
    ks.append(put(slab('crd',.0540,.0856,.0008,.0032,lime(.4)),(0,-.108,.010))); return put(empty('pos',kids=ks),loc,(0,0,rz))
@sc
def sektor_magaza():
    world('decor_shop',.88,.55,bg=.95,sat=.7); table(walnut(.55,.6),1.8,.9,loc=(0,.16)); cstand('card-lime-kasa',(-.02,-.005,0),7); pos((.142,-.010,0),-16); put(bag(.105,.062,.140,ink(.6)),(-.165,.085,0),(0,0,16)); put(slab('tg',.050,.075,.0007,.002,ink(.5),face=mat_img('tg',TEX+'tag.png',.5),bevel=.0001),(-.120,-.085,0),(0,0,-22)); model('potted_plant_04',.55,(.215,.175,0))
    area((-.8,-.5,.8),(0,0,.05),.4,10,(1,.95,.88)); area((.8,.5,.5),(0,0,.1),.35,6,(1,.85,.68)); cam((-.01,-.72,.255),(.0,0,.078),50,2.9,focus=(0,0,.09)); return dict(size=W43)
def bag(w,d,h,m,handles=True):
    me=bpy.data.meshes.new('bag'); bm=bmesh.new(); nz=14; g=.32
    prof=[]
    for k in range(nz+1):
        z=k/nz; pin=1-.10*z**2; ing=g*d*.5*max(0,(z-.25)/.75)**1.3
        prof.append([(-w/2,-d/2*pin),(0,-d/2*pin-.002*math.sin(z*math.pi)),(w/2,-d/2*pin),(w/2-ing,0),(w/2,d/2*pin),(0,d/2*pin+.002*math.sin(z*math.pi)),(-w/2,d/2*pin),(-w/2+ing,0)])
    R_=[[bm.verts.new((x+random.uniform(-.0006,.0006),y+random.uniform(-.0008,.0008),h*k/nz)) for x,y in p] for k,p in enumerate(prof)]
    for a,b in zip(R_,R_[1:]):
        for i in range(8): bm.faces.new((a[i],a[(i+1)%8],b[(i+1)%8],b[i]))
    bm.faces.new(R_[0][::-1]); bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('bag',me)); me.materials.append(m); s=o.modifiers.new('t','SOLIDIFY'); s.thickness=.0007; ks=[o]
    if handles:
        for y in (-d/2*.90-.001,d/2*.90+.001): ks.append(tube('h',[(-w*.20,y,h*.93),(-w*.19,y,h*1.10),(-w*.10,y,h*1.21),(w*.10,y,h*1.21),(w*.19,y,h*1.10),(w*.20,y,h*.93)],.0022*w/.10*.8,m,kind='BEZIER'))
    return empty('bagE',kids=ks)
@sc
def sektor_paket():
    world('brown_photostudio_02',.33,.70,bg=1.1,sat=.6); table(oak(.7,.80),2.0,.9,loc=(0,.16)); b=bag(.165,.105,.215,kraft()); put(b,(-.015,.045,0),(0,0,-10)); s=put(slab('st',.112,.112,.0004,.009,white(),face=mat_img('stk',TEX+'sticker-lime.png',.45,.15),bevel=.0001),(0,-.0558,.102),(90,0,0)); s.parent=b
    curl('receipt',.056,2.5,(.150,-.040,.0002),20,amp=.014); c=lathe('bx',[(0,0),(.050,0),(.0505,.001),(.0600,.050),(.0606,.051),(0,.051)],kraft(),96,0); l=lathe('bxl',[(0,.0575),(.058,.0575),(.0615,.056),(.0628,.051),(.0628,.048)],ink(.45),96,1); put(empty('bowl',kids=[c,l]),(-.205,.060,0))
    area((-.8,-.6,.8),(0,0,.05),.5,11,(1,.97,.92)); area((.8,.5,.6),(0,0,.1),.4,5,(1,.93,.84)); cam((.02,-.86,.29),(-.012,0,.112),52,2.8,focus=(0,-.02,.10)); return dict(size=W43)
# ================= PAGES
@sc
def esit_baglanti():
    world('studio_small_09',.12,.24); sheet('cyc',6,6,board(),zf=lambda u,v:(max(0,v-.55)*6)**2*.9,nx=2,ny=80)
    for i in range(5): x=(i-2)*.098; e=stand(card('esit-%d'%(i+1),w=.082,ratio=1200/900,t=.0018,r=.005),ink(.45),w=.070,d=.030,h=.014,lean=9); put(e,(x,.016*abs(i-2)**1.5*.35,0),(0,0,-(i-2)*4))
    area((-1.0,-.75,.9),(0,0,.05),.16,34,(1,.97,.92)); area((1.0,.0,.9),(0,0,0),.8,3,(.88,.94,1)); cam((-.07,-.98,.235),(.0,0,.062),56,5.6,focus=(0,0,.05)); return dict(size=W43)
@sc
def dort_yontem():
    world('white_studio_05',.80,.50); table(oak(.8,.98,90),3,3,r=.01); curl('form',.148,1754/1240,(-.150,.018,.0002),-7,amp=.004); curl('paper-lines',.205,1240/1754,(.012,.066,.0004),5,amp=.003); flat('sticker',.070,1,(.012,-.062,0),-8,r=.006); phone_flat('home',(.148,-.008,0),8,es=.92); put(pen(M('bl',lambda:mat('bl',(.02,.05,.25,1),.3)),white(),.14),(-.120,-.070,.0044),(0,0,38))
    area((-.9,-.3,1.0),(0,0,0),.24,22,(1,.97,.92)); area((.8,.6,.8),(0,0,0),.6,4); cam((.0,-.24,.64),(-.002,.004,.0),50,8,focus=(0,0,0)); return dict(size=W43)
def logo3d(m,ac,s=.0018,rad=.0031*1.05):
    P=lambda q:[((x-32)*s,0,(32-y)*s+.040) for x,y in q]
    def corner(c,r,a0,a1,n=8): return [(c[0]+r*math.cos(math.radians(a0+(a1-a0)*i/n)),c[1]+r*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
    out=corner((16,14),6,180,270)+corner((48,14),6,270,360)+corner((48,36),6,0,90)+[(30,42),(22,52),(22,42)]+corner((16,36),6,90,180)
    ks=[tube('lo',P(out),rad,m,cyc=True),tube('lp',P([(15,26),(22,26),(25,18),(30,34),(34,22),(38,28),(49,28)]),rad,m)]
    b=lathe('ld',[(0,-.009),(.0055,-.0072),(.009,0),(.0055,.0072),(0,.009)],ac,64,2); b.location=P([(54,10)])[0]; b.location.y=-.002; ks.append(b); return empty('logo',kids=ks)
@sc
def hakkimizda():
    world('studio_small_09',.12,.55); g=mat('lb',LIME,.75); w=sheet('cyc',6,6,g,zf=lambda u,v:(max(0,v-.55)*6)**2*.9,nx=2,ny=80); l=logo3d(ink(.22,.6),M('sp',lambda:mat('sp',(.86,.86,.84,1),.18,coat=.6))); put(l,(0,0,.0018),(0,0,20)); 
    area((-.7,-.6,.8),(0,0,.05),.22,14,(1,.99,.96)); area((.8,-.2,.5),(0,0,.05),.5,4); cam((-.05,-.52,.150),(.0,0,.046),70,4,focus=(0,0,.05)); return dict(size=W43)
@sc
def olumsuz_yorum():
    world('studio_small_09',.12,.45); sheet('cyc',6,6,board(),zf=lambda u,v:(max(0,v-.55)*6)**2*.9,nx=2,ny=80)
    def bub(m,w,h,t,stars,sm,flip=1):
        r=min(w,h)*.26; pts=rr(w,h,r,14); tail=[(flip*-w*.16,-h/2),(flip*-w*.33,-h/2-h*.20),(flip*-w*.33,-h/2)]; q=[]; done=False
        for i,p in enumerate(pts):
            q.append(p)
            if not done and p[1]<=-h/2+1e-6 and pts[(i+1)%len(pts)][1]<=-h/2+1e-6: q+= sorted(tail,key=lambda a:a[0]) if False else ([(tail[2][0],tail[2][1]),(tail[1][0],tail[1][1]),(tail[0][0],tail[0][1])] if flip>0 else [tail[0],tail[1],tail[2]]); done=True
        o=slab('bb',w,h,t,r,m,bevel=.0022,seg=5,pts=q); ks=[o]
        for i in range(5):
            st=[]
            for k in range(10): a=math.radians(90+36*k); rr_=(.0064 if k%2==0 else .0028)*w/.10; st.append((rr_*math.cos(a),rr_*math.sin(a)))
            ks.append(put(slab('sr',.02,.02,.0022,.001,sm if i<stars else M('of',lambda:mat('of',(.12,.12,.12,1),.6)),bevel=.0005,pts=st),((i-2)*w*.155,h*.02,t-.0003)))
        return empty('bub',kids=ks)
    a=bub(ink(.42),.120,.076,.016,2,lime(.35)); a.rotation_euler=(math.radians(90),0,0); put(empty('a1',kids=[a]),(-.050,.0,.055),(0,0,10)); b=bub(lime(.45),.105,.066,.016,5,ink(.4),-1); b.rotation_euler=(math.radians(90),0,0); put(empty('b1',kids=[b]),(.078,.050,.048),(0,0,-14))
    area((-.9,-.6,.8),(0,0,.04),.13,22,(1,.96,.90)); area((.9,.3,.9),(0,0,0),.8,3,(.85,.92,1)); cam((-.06,-.50,.155),(.006,0,.044),60,3.6,focus=(-.02,-.01,.05)); return dict(size=W43)
@sc
def yorum_linki():
    world('studio_small_09',.12,.45); table(board(),4,4,r=.01)
    def lk(m,loc,rot): 
        p=[(x,y,0) for x,y in rr(.074,.042,.0209,16)]; return put(tube('lk',p,.0068,m,cyc=True),loc,rot)
    lk(ink(.35,.3),(-.066,-.012,.0070),(0,0,14)); lk(lime(.35,.4),(-.013,.0005,.0268),(74,0,14)); lk(ink(.35,.3),(.041,.0135,.0070),(0,0,14)); lk(ink(.35,.3),(.094,.0265,.0268),(74,0,14)); lk(ink(.35,.3),(-.119,-.025,.0268),(74,0,14))
    area((-.9,-.6,.8),(0,0,.04),.13,22,(1,.96,.90)); area((.9,.3,.9),(0,0,0),.8,3,(.85,.92,1)); cam((-.03,-.40,.24),(-.004,.0,.010),62,3.6,focus=(-.012,0,.015)); return dict(size=W43)
@sc
def cok_platform():
    world('studio_small_09',.12,.45); table(board(),4,4,r=.01); hub=put(slab('hub',.056,.056,.016,.015,lime(.4),bevel=.003,seg=5),(0,0,0)); l=logo3d(ink(.35),ink(.35),s=.00062,rad=.0011); l.rotation_euler=(math.radians(-90),0,0); l.location=(0,-.040,.0172)
    for i in range(10):
        a=math.radians(18+36*i); rx,ry=(.165,.118) if i%2 else (.120,.088); x,y=rx*math.cos(a),ry*math.sin(a); put(slab('t',.034,.034,.010,.0095,ink(.45) if i%3==0 else white(.45),bevel=.002,seg=5),(x,y,0),(0,0,(i*17)%24-12)); tube('w',[(x*.86,y*.86,.0016),(x*.62+.008*math.sin(i*2),y*.62+.006,.0016),(x*.24,y*.24,.0016)],.0012,ink(.4),kind='BEZIER')
    area((-.9,-.6,.8),(0,0,.04),.13,22,(1,.96,.90)); area((.9,.3,.9),(0,0,0),.8,3,(.85,.92,1)); cam((.0,-.42,.40),(0,-.004,.0),52,4.5,focus=(0,-.01,.01)); return dict(size=W43)
@sc
def adisyon_kabi():
    world('warm_restaurant',.42,.40,bg=.7,sat=.7); table(walnut(.55,.55),1.8,1.2,loc=(0,.14)); lm=M('lth',lambda:mat_tex('lth','brown_leather',.25,val=.22,sat=.2)); put(slab('ld1',.150,.225,.0035,.006,lm,bevel=.0012,uv='m'),(0,0,0),(0,0,-12)); curl('receipt',.066,2.5*.98,(-.034,.012,.0040),-12,amp=.004,p=5); flat('check',.100,880/1360,(.036,-.052,.0085),-18,t=.0010,r=.004); put(pen(ink(.3),lime(.4)),(.062,.055,.0085),(0,0,74)); put(cup(white_cer()),(-.165,.080,0),(0,0,130))
    area((-.8,-.4,.9),(0,0,0),.3,15,(1,.95,.88)); area((.7,.5,.5),(0,0,.05),.3,6,(1,.82,.62)); cam((.03,-.38,.42),(-.004,-.004,.0),50,3.6,focus=(.02,-.05,.01)); return dict(size=W43)
@sc
def google_profil_2():
    world('studio_small_09',.12,.42); table(board(),4,4,r=.01); x,h=maquette_street(5,2); put(pin(lime(.25,.6),ink(.3),1.5),(x,.045,h+.012)); put(slab('kerb',1.3,.010,.0035,.001,white(),bevel=.0008),(0,-.040,0)); area((.9,-.75,.75),(0,0,.05),.13,30,(1,.95,.86)); area((-1.0,.2,.9),(0,0,0),.8,3,(.85,.92,1))
    cam((x+.10,-.50,.145),(x+.004,.02,.112),60,2.9,focus=(x,-.0,.10)); return dict(size=W43)
@sc
def bos_stand():
    world('warm_restaurant_night',.76,.34,bg=.6,sat=.7); table(black_oak(val=.45),2.2,.8,loc=(0,.12)); g=M('slot',lambda:mat('slot',(.01,.007,.005,1),.9)); e=empty('st',kids=[slab('stb',.104,.040,.020,.004,wood_dark(),bevel=.0012,uv='m'),put(slab('sl',.096,.0026,.0004,.0005,g,bevel=0),(0,-.002,.0200))]); put(e,(0,0,0),(0,0,-10)); 
    spot((-.35,-.50,.85),(.0,0,.02),power=20,ang=22,blend=.9,col=(1,.93,.84),rad=.05); area((.8,.40,.45),(0,0,.05),.35,6,(1,.80,.58)); cam((.05,-.46,.170),(.0,0,.032),52,2.0,focus=(0,-.02,.02)); return dict(size=W43)
@sc
def zarf():
    world('studio_small_09',.12,.24); w=sheet('cyc',6,6,board(),zf=lambda u,v:(max(0,v-.55)*6)**2*.9,nx=2,ny=80); W,H,T=.158,.106,.007; k=mat('envm',(.0065,.0065,.0068,1),.46,coat=.10,bump=.12,bscale=900); b=slab('env',W,H,T,.004,k,bevel=.0022,seg=5); f=slab('flap',W,H,.0030,.002,k,bevel=.0013,seg=4,pts=[(-W/2+.003,H/2-.002),(-.012,-.010),(-.006,-.0145),(.006,-.0145),(.012,-.010),(W/2-.003,H/2-.002)]); f.location=(0,0,T-.0003); se=put(lathe('seal',[(0,0),(.0135,0),(.0156,.0012),(.0152,.0036),(.0132,.0046),(.0108,.0036),(0,.0036)],lime(.35,.4),64,2),(0,-.008,T+.0022))
    st=[]; 
    for j in range(10): a=math.radians(90+36*j); q=.0068 if j%2==0 else .0030; st.append((q*math.cos(a),q*math.sin(a)))
    sr=put(slab('sr',.01,.01,.0014,.001,ink(.4),bevel=.0004,pts=st),(0,-.008,T+.0054)); e=empty('zr',kids=[b,f,se,sr]); e.rotation_euler=(math.radians(64),0,math.radians(-18)); e.location=(0,.0,.0490)
    area((-.9,-.35,.8),(0,0,.04),.13,15,(1,.97,.92)); area((.9,.35,.7),(0,0,.04),.7,3.2,(.9,.95,1)); cam((-.02,-.50,.16),(.0,0,.046),64,4,focus=(0,-.02,.05)); return dict(size=W43)
@sc
def zaman():
    world('studio_small_09',.12,.48); sheet('cyc',6,6,board(),zf=lambda u,v:(max(0,v-.55)*6)**2*.9,nx=2,ny=80); R0=.062; b=lathe('ck',[(0,-.014),(R0-.003,-.014),(R0,-.011),(R0,.011),(R0-.003,.014),(R0-.0065,.014),(R0-.0065,.0062),(R0-.0075,.0060),(0,.0060)],ink(.38),128,2); fc=lathe('cf',[(0,.0102),(R0-.0068,.0102)],white(.6),96,0); ks=[b,fc]
    n=40; a0,a1=90,90-138; pts=[(0,0)]+[((R0-.011)*math.cos(math.radians(a0+(a1-a0)*i/n)),(R0-.011)*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]; ks.append(put(slab('wd',.1,.1,.0012,.001,lime(.45),bevel=.0003,pts=pts[::-1]),(0,0,.0103)))
    for i in range(12): a=math.radians(30*i); ks.append(put(slab('tk',.0016 if i%3 else .0028,.0068,.0008,.0006,ink(.4),bevel=.0002),((R0-.0115)*math.sin(a),(R0-.0115)*math.cos(a),.0113),(0,0,-30*i)))
    for L,wd,a,z in ((.034,.0036,0,.0122),(.045,.0026,138,.0134)): h=slab('hn',wd,L,.0011,wd*.4,ink(.4),bevel=.0003); q=empty('hq',kids=[h]); h.location=(0,L/2-.005,0); q.rotation_euler=(0,0,math.radians(-a)); q.location=(0,0,z); ks.append(q)
    ks.append(put(lathe('cc',[(0,0),(.0042,0),(.0042,.0040),(0,.0046)],ink(.35),32,1),(0,0,.0120))); e=empty('clk',kids=ks); e.rotation_euler=(math.radians(80),0,0); put(empty('ck2',kids=[e]),(0,0,R0+.0015),(0,0,-20)); 
    for i in range(3): put(block(.034,.034,.018+.018*i,(ink(.45),ink(.45),lime(.4))[i]),(.105+.040*i,.012,0),(0,0,-6))
    area((-.9,-.6,.8),(0,0,.04),.13,22,(1,.96,.90)); area((.9,.3,.9),(0,0,0),.8,3,(.85,.92,1)); cam((-.06,-.62,.20),(.055,0,.050),60,3.6,focus=(.0,-.01,.06)); return dict(size=W43)
