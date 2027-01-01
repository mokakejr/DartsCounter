"""Rendu des avatars : modèles KayKit (Kay Lousberg, CC0) + pose + expression + fléchette.
   python render.py <dossier KayKit> <perso[.<look><pose>][@duel]|_essai:Anim:fraction> <sortie.png> [largeur] [échantillons] [calme|vivant] [images]
   Avec un geste (anime.py) : une boucle, sortie.000.png, sortie.001.png…"""
import bpy, bmesh, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
F, WHO, OUT = sys.argv[1].rstrip('/') + '/', sys.argv[2], sys.argv[3]
LOOK = 1
W, SPP = int(sys.argv[4]) if len(sys.argv) > 4 else 624, int(sys.argv[5]) if len(sys.argv) > 5 else 32
CAST = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cast.json')))
if WHO.startswith('_essai'): _, a, f = WHO.split(':'); WHO = 'knight'; P = dict(anim=a, at=float(f), hide=['Visor'])
else:
    WHO, _, vue = WHO.partition('@')                                 # « knight@duel » : tourné vers la droite, prêt à lancer
    WHO, _, tenue = WHO.partition('.'); P = CAST[WHO]                # « knight.23 » : son 2e look, dans sa 3e pose
    LOOK, nb = int((tenue or '1')[0]), int((tenue + '11')[1])
    if nb > 1: P = {**{k: v for k, v in P.items() if k not in ('adj', 'zoom', 'shift', 'dx', 'hand')}, **CAST['@poses'][P.get('poses', ['lancer', 'garde', 'salut'])[nb - 2]]}
    if vue: P = {**P, **CAST['@' + vue], **P.get('@' + vue, {}), 'face': {**P.get('face', {}), **CAST['@' + vue].get('face', {})}}
WHO = P.get('id', WHO); BASE = P.get('base', WHO)                     # le modèle du pack dont il a le corps
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene

def imp(p):
    old = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=F + p); return [o for o in bpy.data.objects if o not in old]
# ── la pose : les bibliothèques d'animations n'ont pas de squelette, chaque os y est un objet
rigs = {}
LIBS = ['general', 'simulation', 'combat-ranged', 'combat-melee', 'movement-basic', 'movement-advanced', 'special', 'tools']
import struct
def clips(lib):
    b = open(f'{F}kaykit-animations/rig-medium-{lib}.glb', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return [a['name'] for a in json.loads(b[20:20 + n])['animations']]
if __name__ == '__main__' and P['anim'] == 'LISTE':
    for l in LIBS: print(l, clips(l))
    sys.exit()
lib = next(l for l in LIBS if P['anim'] in clips(l))
L = {o.name: o for o in imp(f'kaykit-animations/rig-medium-{lib}.glb')}
if lib != 'general':
    for o in imp('kaykit-animations/rig-medium-general.glb'): bpy.data.objects.remove(o)
def play(name, fr):
    ac = bpy.data.actions[name]; sl = {x.identifier[2:].split('.0')[0]: x for x in ac.slots}; a, b = ac.frame_range; f = a + (b - a) * fr
    for n, o in L.items():
        if n in sl: o.animation_data_create(); o.animation_data.action = ac; o.animation_data.action_slot = sl[n]
        elif o.animation_data: o.animation_data_clear()
    sc.frame_set(int(f), subframe=f % 1); bpy.context.view_layer.update(); return {n: o.matrix_world.copy() for n, o in L.items()}
REST = play('T-Pose', 0); POSE = play(P['anim'], P['at'])
ch = imp(('kaykit-skeletons/' if 'skeleton' in WHO else 'kaykit-adventurers/') + BASE + '.glb')
for o in [o for o in ch if o.name.startswith('Icosphere')]: ch.remove(o); bpy.data.objects.remove(o)
rig = next(o for o in ch if o.type == 'ARMATURE'); body = next(o for o in ch if o.type == 'MESH' and o.name.endswith('_Body'))
for o in ch:
    if any(h in o.name for h in P.get('hide', [])): o.hide_render = True
def pose(pb):
    if pb.name in POSE: pb.matrix = POSE[pb.name] @ REST[pb.name].inverted() @ pb.bone.matrix_local; bpy.context.view_layer.update()
    for c in pb.children: pose(c)
for pb in rig.pose.bones:
    if not pb.parent: pose(pb)
for n, ax, dg in P.get('adj', []):
    pb = rig.pose.bones[n]; m = pb.matrix.copy(); t = m.translation.copy()
    pb.matrix = Matrix.Translation(t) @ Matrix.Rotation(math.radians(dg), 4, ax) @ Matrix.Translation(-t) @ m; bpy.context.view_layer.update()
root = next(o for o in ch if o.parent is None and o.type == 'EMPTY'); root.rotation_mode = 'XYZ'; root.rotation_euler.z = math.radians(P.get('turn', 14)); bpy.context.view_layer.update()

def srgb(h): return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)
def mat(n, c, me=0, ro=.3):
    m = bpy.data.materials.new(n); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = srgb(c); p.inputs['Metallic'].default_value = me; p.inputs['Roughness'].default_value = ro; return m
for m in bpy.data.materials:
    if m.node_tree and 'Principled BSDF' in m.node_tree.nodes:
        p = m.node_tree.nodes['Principled BSDF']
        for k, v in (('Roughness', .55), ('Metallic', 0), ('Coat Weight', .12), ('Coat Roughness', .4), ('Subsurface Weight', .06), ('Subsurface Scale', .05)): p.inputs[k].default_value = v

# ── l'expression : sourcils, yeux et mâchoire sont des morceaux de maillage à part
E = P.get('face', {})
def islands(me):
    key = {}; par = list(range(len(me.vertices)))
    def find(i):
        while par[i] != i: par[i] = par[par[i]]; i = par[i]
        return i
    for v in me.vertices: par[find(v.index)] = find(key.setdefault(tuple(round(x, 4) for x in v.co), v.index))
    for e in me.edges: par[find(e.vertices[0])] = find(e.vertices[1])
    g = {}
    for v in me.vertices: g.setdefault(find(v.index), []).append(v)
    out = []
    for vs in g.values():
        lo = Vector([min(v.co[k] for v in vs) for k in range(3)]); hi = Vector([max(v.co[k] for v in vs) for k in range(3)]); out.append((vs, (lo + hi) / 2, hi - lo))
    return out
if BASE != WHO: getattr(__import__('sculptures'), WHO)(body, rig, islands)     # le Bull, le chat
def tr(vs, c, rot=0, sx=1, sz=1, dx=0, dz=0, dy=0, sy=1):
    r = math.radians(rot); k, s = math.cos(r), math.sin(r)
    for v in vs:
        x, y, z = (v.co.x - c.x) * sx, (v.co.y - c.y) * sy, (v.co.z - c.z) * sz; v.co = (c.x + x * k - z * s + dx, c.y + y + dy, c.z + x * s + z * k + dz)
side = lambda v, i: v[i] if isinstance(v, list) else v
YEUX, MACHOIRE = [], []                                               # ce qui bouge dans une boucle
for o in [o for o in ch if o.type == 'MESH']:
    if o.name.endswith(('Hat', 'BearHat')) : continue
    for vs, c, d in islands(o.data):
        i = 0 if c.x < 0 else 1; s = -1 if c.x < 0 else 1            # 0 = sa droite (à gauche de l'image)
        if .15 < abs(c.x) < .24 and 1.68 < c.z < 1.8 and c.y < -.3 and d.x < .4 and d.z < .25: tr(vs, c, rot=s * side(E.get('brow', 0), i), dz=side(E.get('lift', 0), i), dy=-.012)
        elif .15 < abs(c.x) < .23 and 1.58 < c.z < 1.66 and d.z < .16 and d.x < .14:
            q = side(E.get('eye', 1), i); w = side(E.get('eyew', 1), i); tr(vs, c, sz=q, sx=w, dy=-.01 if q < .5 else 0, rot=s * side(E.get('eyerot', 0), i)); YEUX.append((o.data, [v.index for v in vs], c))
        elif 'skeleton' in WHO and abs(c.x) < .03 and 1.28 < c.z < 1.42 and .25 < d.z < .4 and d.x > .4 and E.get('jaw'): tr(vs, Vector((0, .05, 1.46)), dz=-E['jaw'], rot=E.get('jawrot', 0), dy=-.03); MACHOIRE.append((o.data, [v.index for v in vs], c))
    o.data.update()

# ── la bouche : celle du modèle, un pli dans la peau. On en relève (ou baisse) les coins.
#    bouche = [coin à gauche de l'image, coin à droite] ; largeur = 1 au repos.
if E.get('bouche'):
    for v in body.data.vertices:
        c = v.co
        if abs(c.x) < .125 and 1.37 < c.z < 1.455 and c.y < -.38 and not (abs(c.x) < .06 and c.z > 1.445): c.z += E['bouche'][c.x > 0] * (abs(c.x) / .11) ** 1.5; c.x *= E.get('largeur', 1)
    body.data.update()
# les yeux, les sourcils et le nez : des facettes à l'origine, arrondis ici
def arrondi(o):
    ids = set()
    for vs, c, d in islands(o.data):
        if len(vs) < 60 and c.y < -.3 and abs(c.x) < .26 and 1.5 < c.z < 1.82 and max(d) < .32: ids |= {v.index for v in vs}
    if not ids: return
    b = o.copy(); b.data = o.data.copy(); sc.collection.objects.link(b)
    for ob, garde in ((b, True), (o, False)):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.index in ids) != garde], context='VERTS')
        if garde: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0005)
        bm.to_mesh(ob.data); bm.free()
    if b.data.has_custom_normals: b.data.attributes.remove(b.data.attributes['custom_normal'])
    for q in b.data.polygons: q.use_smooth = True
    m = b.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 2
    oeil = b.data.materials[0].copy(); q = oeil.node_tree.nodes['Principled BSDF'].inputs; q['Roughness'].default_value = .12; q['Coat Weight'].default_value = .6; b.data.materials.append(oeil)
    for f in b.data.polygons:
        if abs(f.center.x) > .1 and f.center.z < 1.7 and f.center.y < -.3: f.material_index = 1
if 'skeleton' not in WHO: arrondi(body)

# ── les couleurs : la texture du modèle est une palette de 8 × 4 cases en dégradé.
#    couleurs = {"colonne,ligne": "#hex"} repeint une case en gardant son dégradé.
def peindre(im, couleurs):
    w, hh = im.size; a = np.empty(w * hh * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(hh, w, 4)
    for case, hx in couleurs.items():
        x, y = map(int, case.split(',')); z = a[hh - (y + 1) * hh // 4:hh - y * hh // 4, x * w // 8:(x + 1) * w // 8, :3]
        c = np.array([int(hx[i:i + 2], 16) / 255 for i in (1, 3, 5)]); lu = z @ np.array([.3, .59, .11]); lu = lu / lu.mean(); z[:] = np.clip(c * lu[..., None] ** .8, 0, 1)
    im.pixels.foreach_set(a.ravel()); im.update()
if P.get('couleurs'):
    for im in [i for i in bpy.data.images if 'texture' in i.name]: peindre(im, P['couleurs'])
# ── le look : une autre palette du pack ; les squelettes n'en ont que deux, on repeint le reste
if LOOK > 1:
    base = BASE.split('-')[0]; os_ = base == 'skeleton'
    im = bpy.data.images.load(F + ('kaykit-skeletons/skeleton_texture_%s.png' % 'BAA'[LOOK - 2] if os_ else 'kaykit-adventurers/%s_texture_alt_%s.png' % (base, 'ABC'[LOOK - 2]))); im.pack()
    if P.get('looks'): peindre(im, {**P['couleurs'], **P['looks'][LOOK - 2]})
    if os_: peindre(im, {**CAST['@os'][LOOK - 2], **{c: CAST['@tissu'][LOOK - 2] for c in P.get('tissu', [])}})
    for m in bpy.data.materials:
        for nd in (m.node_tree.nodes if m.node_tree else []):
            if nd.type == 'TEX_IMAGE' and nd.image and nd.image != im and 'texture' in nd.image.name: nd.image = im

# ── la fléchette
def lathe(pr, m, n=24):
    vs = [(r * math.cos(2 * math.pi * j / n), r * math.sin(2 * math.pi * j / n), z) for r, z in pr for j in range(n)]; fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(pr) - 1) for j in range(n)]
    d = bpy.data.meshes.new('l'); d.from_pydata(vs, [], fs); o = bpy.data.objects.new('l', d); sc.collection.objects.link(o); d.materials.append(m)
    for q in d.polygons: q.use_smooth = True
    return o
COL = P.get('flight', '#FF2D3F'); tint = '#%02X%02X%02X' % tuple(int(int(COL[i:i + 2], 16) * .62 + 255 * .38) for i in (1, 3, 5)); pale = mat('p', tint, 0, .28); white, steel, blk, col = mat('w', '#F4F6FB', 0, .22), mat('s', '#DCE2EC', 1, .16), mat('k', '#15131C', 0, .35), mat('c', COL, 0, .28)
parts = [lathe([(.0, .131), (.034, .13), (.052, .105), (.055, .06)], white), lathe([(.055, .06), (.06, .05), (.06, .02), (.055, .012)], col), lathe([(.055, .012), (.05, 0), (.055, -.012)], blk), lathe([(.055, -.012), (.06, -.02), (.06, -.05), (.055, -.06)], col),
         lathe([(.055, -.06), (.05, -.105), (.03, -.13), (.0, -.131)], white), lathe([(.02, .12), (.016, .2), (.0, .33)], steel), lathe([(.022, -.36), (.024, -.12)], blk)]
for i in range(4):                                                   # quatre ailerons épais, bien visibles
    a = math.radians(45 + 90 * i); u = Vector((math.cos(a), math.sin(a), 0)); n = Vector((-u.y, u.x, 0)) * .008; pr = [(.01, -.17), (.15, -.24), (.185, -.4), (.12, -.47), (.01, -.43)]; m = len(pr)
    vs = [u * x + Vector((0, 0, z)) + n * s for s in (1, -1) for x, z in pr]; d = bpy.data.meshes.new('f'); d.from_pydata(vs, [], [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(j, m + j, m + (j + 1) % m, (j + 1) % m) for j in range(m)])
    o = bpy.data.objects.new('f', d); sc.collection.objects.link(o); d.materials.append(col if i % 2 else pale); parts.append(o)
pos = (rig.matrix_world @ rig.pose.bones['handslot.' + P.get('hand', 'r')].matrix).translation; hd = (rig.matrix_world @ rig.pose.bones['head'].matrix).translation
Q = Vector(P.get('dart', [-.35, -.35, .9])).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4()
for o in parts: o.matrix_world = Matrix.Translation(pos + Vector(P.get('shift', [0, -.03, .03]))) @ Q @ Matrix.Rotation(math.radians(P.get('spin', 20)), 4, 'Z') @ Matrix.Scale(P.get('size', 1.38), 4)

# ── lumière, cadre
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = W; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Khronos PBR Neutral'
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.7, .78, 1, 1); bg.inputs[1].default_value = .35
h = .86
def area(loc, size, power, color):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = color; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, h)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
sx = -1 if P.get('miroir') else 1                                    # « miroir » : l'image est retournée, pas la lumière
_area = area
def area(loc, *a): _area((loc[0] * sx, *loc[1:]), *a)
area((-1.8, -2.6, h + 1.7), 1.3, 120, (1, .95, .88)); area((2.2, -1.8, h + .2), 1.6, 34, (.75, .85, 1)); area((1.7, 1.7, h + 1.2), .8, 190, (1, .92, .82)); area((-1.9, 1.5, h + .9), .8, 130, (.6, .8, 1))
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.lens = 80
T = Vector((hd.x * P.get('follow', 1) + P.get('dx', 0), 0, hd.z + P.get('up', .12))); co.location = T + Vector((0, -4.1 * P.get('zoom', 1), -.12)); co.rotation_euler = (T - co.location).to_track_quat('-Z', 'Y').to_euler()
def rendre(out):
    sc.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
    if sx < 0:
        im = bpy.data.images.load(sc.render.filepath); a = np.empty(W * W * 4, np.float32); im.pixels.foreach_get(a); im.pixels.foreach_set(a.reshape(W, W, 4)[:, ::-1].ravel()); im.file_format = 'PNG'; im.save()
if len(sys.argv) > 6:
    from anime import boucle
    boucle(sys.argv[6], int(sys.argv[7]), rig, parts, 'handslot.' + P.get('hand', 'r'), YEUX, MACHOIRE, bpy.context.view_layer.update, lambda f: rendre('%s.%03d.png' % (OUT.removesuffix('.png'), f)))
else: rendre(OUT)
