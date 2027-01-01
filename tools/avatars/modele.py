"""Ce que render.py sort en plus d'une image, pour la 3D du site et les couleurs au choix :
   modele : le .glb du perso en position neutre, les couleurs de ses parties et la palette du look
   pose   : la position de chaque os, de la fléchette et de la caméra dans une pose
   gris   : l'image avec chaque partie en gris, à multiplier par la couleur choisie
   zones  : la même vue, chaque pixel porte le numéro de sa partie (× 20), la fléchette en dernier"""
import bpy, json, math, os
import numpy as np
from mathutils import Matrix, Vector
GRIS = .62
PARTIES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'parties.json')))
C = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))  # Blender (Z en haut) → glTF (Y en haut)
conv = lambda m: [round(x, 4) for c in (C @ m @ C.inverted()).transposed() for x in c]
LU = np.array([.3, .59, .11])

def lire(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def ecrire(im, a): im.pixels.foreach_set(a.astype(np.float32).ravel()); im.update()
def case(a, k): h, w = a.shape[:2]; x, y = map(int, k.split(',')); return a[h - (y + 1) * h // 4:h - y * h // 4, x * w // 8:(x + 1) * w // 8]
def visibles(ch): return [o for o in ch if o.type == 'MESH' and not o.hide_render]
def palette(objets):
    for o in objets:
        for s in o.material_slots:
            for n in (s.material.node_tree.nodes if s.material and s.material.node_tree else []):
                if n.type == 'TEX_IMAGE' and n.image: return n.image
def touches(objets, a):
    """Les couleurs de la palette vraiment portées : {case: (couleur moyenne, aire)}."""
    h, w = a.shape[:2]; t = {}
    for o in objets:
        if not o.data.uv_layers.active: continue
        uv = o.data.uv_layers.active.data
        for q in o.data.polygons:
            pts = [uv[l].uv for l in q.loop_indices]; u = sum((Vector(p) for p in pts), Vector((0, 0))) / len(pts); k = '%d,%d' % (min(7, int(u.x * 8)), min(3, 3 - int(u.y * 4)))
            c = np.mean([a[min(h - 1, max(0, int(p[1] * h))), min(w - 1, max(0, int(p[0] * w))), :3] for p in (*pts, u)], 0)
            s = t.setdefault(k, [np.zeros(3), 0]); s[0] += c * q.area; s[1] += q.area
    return {k: (s / n, n) for k, (s, n) in t.items() if n > 0}

def pose(out, P, rig, flechette, cible, cam):
    W = rig.matrix_world.copy()
    json.dump(dict(bones={p.name: conv(W @ p.matrix @ p.bone.matrix_local.inverted() @ W.inverted()) for p in rig.pose.bones}, dart=conv(flechette[0].matrix_world),
                   hand='handslot.' + P.get('hand', 'r'), turn=P.get('turn', 14), cam=[round(x, 4) for x in (cam.x, cam.z, -cam.y)], target=[round(x, 4) for x in (cible.x, cible.z, -cible.y)], mirror=bool(P.get('miroir'))), open(out, 'w'))

def modele(out, who, ch, rig, root, flight, islands):
    objets = visibles(ch); im = palette(objets); a = lire(im); t = touches(objets, a)
    hexa = lambda c: '#' + ''.join('%02X' % round(float(np.clip(x, 0, 1)) * 255) for x in c)
    parts = []
    for nom, cases in PARTIES[who]:
        la = [t[k] for k in cases.split() if k in t]; gros = max(la, key=lambda v: v[1])
        parts.append(dict(nom=nom, cases=cases.split(), couleur=hexa(gros[0])))
    json.dump(dict(parts=parts, flight=flight, lum={k: round(float(v[0] @ LU), 4) for k, v in t.items()}, parent={p.name: p.parent and p.parent.name for p in rig.pose.bones}), open(out + '.json', 'w'))
    im.filepath_raw = os.path.abspath(out + '.palette.png'); im.file_format = 'PNG'; im.save()
    if not out.endswith('.1'): return                                  # les autres looks n'ont que leur palette à eux
    for p in rig.pose.bones: p.matrix_basis = Matrix()
    root.rotation_euler.z = 0; bpy.context.view_layer.update()
    for o in objets:                                                   # yeux arrondis : la subdivision devient du vrai maillage
        if any(m.type == 'SUBSURF' for m in o.modifiers):
            for m in o.modifiers:
                m.show_viewport = m.type == 'SUBSURF'
                if m.type == 'SUBSURF': m.levels = 1
            bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.data = me
            for m in [m for m in o.modifiers if m.type == 'SUBSURF']: o.modifiers.remove(m)
            for m in o.modifiers: m.show_viewport = True
        if o.data.users > 1: o.data = o.data.copy()
    for o in objets:
        yeux, dents = [], []
        for vs, c, d in islands(o.data):
            g = o.matrix_world @ c if not o.vertex_groups else c
            if .09 < abs(g.x) < .27 and 1.52 < g.z < 1.72 and g.y < -.25 and max(d) < .24 and ('Eyes' in o.name or 'Body' in o.name or 'Iris' in o.name or 'Oeil' in o.name): yeux.append((vs, c))
            if who.startswith('skeleton') and 'Body' in o.name and abs(c.x) < .03 and 1.1 < c.z < 1.42 and .25 < d.z < .4 and d.x > .4: dents.append((vs, c))
        for nom, groupes in (('paupiere', yeux), ('machoire', dents)):
            if not groupes: continue
            if not o.data.shape_keys: o.shape_key_add(name='Basis')
            kb = o.shape_key_add(name=nom)
            for vs, c in groupes:
                for v in vs: x, y, z = v.co; kb.data[v.index].co = (x, y, c.z + (z - c.z) * .06) if nom == 'paupiere' else (x, y, z - .05)
            print('FORME', who, o.name, nom, len(groupes))
    for m in bpy.data.materials:                                       # la palette voyage à part, une par look
        if m.node_tree:
            for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']: m.node_tree.nodes.remove(n)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [*objets, rig, root]: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(out.removesuffix('.1') + '.glb'), use_selection=True, export_animations=False, export_morph_normal=False, export_rest_position_armature=True, export_tangents=False)

def teindre(mode, who, ch, sc, vif, pale):
    objets = visibles(ch); im = palette(objets); t = touches(objets, lire(im))
    if mode == 'zones':                                                # avant de peindre : changer l'espace recharge l'image
        for x in bpy.data.images: x.colorspace_settings.name = 'Non-Color'
    a = lire(im)
    if mode == 'zones': a[..., :3] = 0
    for i, (_, cases) in enumerate(PARTIES[who]):
        for k in cases.split():
            if k not in t: continue
            z = case(a, k)
            if mode == 'zones': z[..., :3] = (i + 1) * 20 / 255
            else: z[..., :3] = np.clip(GRIS * ((z[..., :3] @ LU) / float(t[k][0] @ LU)) ** .8, 0, 1)[..., None]
    for x in [i for i in bpy.data.images if i.type == 'IMAGE' and tuple(i.size) == tuple(im.size)]: ecrire(x, a)
    n = (len(PARTIES[who]) + 1) * 20 / 255
    if mode == 'gris':
        for m, g in ((vif, GRIS), (pale, GRIS * .72 + .2)): lin = ((g + .055) / 1.055) ** 2.4; m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (lin, lin, lin, 1)
        return
    for m in bpy.data.materials:
        if not m.node_tree: continue
        nt = m.node_tree; tx = next((x for x in nt.nodes if x.type == 'TEX_IMAGE'), None); sortie = next((x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'), None)
        if not sortie: continue
        e = nt.nodes.new('ShaderNodeEmission'); yeux = next((i + 1 for i, (nom, _) in enumerate(PARTIES[who]) if nom == 'Yeux'), 0) if m.name.startswith('Glow') else 0; v = n if m in (vif, pale) else yeux * 20 / 255; e.inputs['Color'].default_value = (v, v, v, 1)
        if tx and not yeux: tx.interpolation = 'Closest'; nt.links.new(tx.outputs['Color'], e.inputs['Color'])
        nt.links.new(e.outputs[0], sortie.inputs['Surface'])
    sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.use_adaptive_sampling = False; sc.cycles.pixel_filter_type = 'BOX'; sc.cycles.filter_width = .01; sc.view_settings.view_transform = 'Raw'
