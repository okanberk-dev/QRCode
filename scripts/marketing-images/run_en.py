"""Renders only the parts of a scene that show localized print or phone screens.
usage: IMG_LANG=en run_en.py <samples> <threads> name...   (or --boxes to print the regions only)
The rest of the picture comes from the Turkish render (merge-en.cjs)."""
import sys, time, json; sys.path.insert(0, '.')
from lib import *; import scenes
from bpy_extras.object_utils import world_to_camera_view
args = sys.argv[1:]; boxes_only = '--boxes' in args; args = [a for a in args if a != '--boxes']
sm, th = int(args[0]), int(args[1]); os.makedirs(f'{R}/part-en', exist_ok=True)
# Same file in both languages → nothing to repaint.
def differs(p):
    import hashlib
    o = p.replace('/tex-en/', '/tex/').replace('/scr-en/', '/scr/')
    if o == p or not os.path.exists(o): return o != p
    h = lambda f: hashlib.md5(open(f, 'rb').read()).hexdigest()
    return h(o) != h(p)
def localized(ob):
    for s in ob.material_slots:
        m = s.material
        if not m or not m.use_nodes: continue
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and ('/tex-en/' in n.image.filepath or '/scr-en/' in n.image.filepath) and differs(bpy.path.abspath(n.image.filepath)): return True
    return False
for n in args[2:]:
    t = time.time(); reset(); fresh(); random.seed(7); cfg = scenes.SC[n](); w, h = cfg['size']; s = S(); s.render.resolution_x = w; s.render.resolution_y = h; s.render.resolution_percentage = 100
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); xs, ys, names = [], [], []
    for inst in dg.object_instances:
        ob = inst.object
        if ob.type != 'MESH' or not localized(ob): continue
        names.append(ob.name); me = ob.to_mesh()
        for v in me.vertices:
            c = world_to_camera_view(s, s.camera, inst.matrix_world @ v.co); xs.append(c.x); ys.append(c.y)
        ob.to_mesh_clear()
    if not xs: print('NONE', n, flush=True); continue
    m = .018; box = [max(0, min(xs) - m), max(0, min(ys) - m), min(1, max(xs) + m), min(1, max(ys) + m)]
    print('BOX', n, [round(v, 3) for v in box], 'area', round((box[2] - box[0]) * (box[3] - box[1]), 3), names, flush=True)
    json.dump({'w': w, 'h': h, 'box': box}, open(f'{R}/part-en/{n}.json', 'w'))
    if boxes_only: continue
    s.render.use_border = True; s.render.use_crop_to_border = False
    s.render.border_min_x, s.render.border_min_y, s.render.border_max_x, s.render.border_max_y = box
    render(f'{R}/part-en/{n}.png', w, h, sm, cfg.get('exp', 0), thr=cfg.get('thr', .02), threads=th, look=cfg.get('look', 'None')); print('DONE', n, round(time.time() - t, 1), flush=True)
