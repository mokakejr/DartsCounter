"""La tête du Bull. Le pack n'a pas de taureau : on garde le corps du barbare et son squelette, et on
   sculpte le reste. Chaque morceau est attaché à un os et peint dans la palette du modèle, donc
   il suit les poses, les animations et les looks comme les autres persos."""
import bpy, bmesh, math
from mathutils import Matrix, Vector

POIL, MECHE, NOIR, MUFLE, CORNE, OR = (0, 0), (1, 0), (2, 0), (4, 0), (0, 2), (1, 2)


def morceau(nom, vs, fs, case, corps, rig, os_='head', lisse=True, biseau=0, subdiv=0):
    """Un maillage peint dans une case de la palette (clair en haut, foncé en bas), attaché à un os."""
    d = bpy.data.meshes.new(nom); d.from_pydata([Vector(v) for v in vs], [], fs)
    bm = bmesh.new(); bm.from_mesh(d); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(d); bm.free()
    o = bpy.data.objects.new(nom, d); bpy.context.scene.collection.objects.link(o)
    bas, haut = min(v.co.z for v in d.vertices), max(v.co.z for v in d.vertices); uv = d.uv_layers.new(name='UVMap').data
    for l in d.loops:
        t = .08 + .8 * (haut - d.vertices[l.vertex_index].co.z) / max(haut - bas, 1e-6); uv[l.index].uv = ((case[0] + .5) / 8, 1 - (case[1] + t) / 4)
    d.materials.append(corps.data.materials[0])
    for f in d.polygons: f.use_smooth = lisse
    if biseau: m = o.modifiers.new('b', 'BEVEL'); m.width = biseau; m.segments = 2
    if subdiv: m = o.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = subdiv
    o.vertex_groups.new(name=os_).add(range(len(d.vertices)), 1, 'REPLACE'); o.parent = corps.parent; o.matrix_local = corps.matrix_local.copy()
    o.modifiers.new('a', 'ARMATURE').object = rig
    return o


def boule(c, r, carre=1, n=12, m=8, rot=None, effet=None):
    """Un ellipsoïde ; carre < 1 l'aplatit vers une boîte arrondie."""
    p = lambda x: math.copysign(abs(x) ** carre, x); R = rot or Matrix(); vs, fs = [], []
    for i in range(m + 1):
        a = math.pi * i / m
        for j in range(n):
            b = 2 * math.pi * j / n; v = Vector((p(math.sin(a)) * p(math.cos(b)) * r[0], p(math.sin(a)) * p(math.sin(b)) * r[1], p(math.cos(a)) * r[2]))
            vs.append((R @ (effet(v) if effet else v)) + Vector(c))
    for i in range(m):
        for j in range(n): fs.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    return vs, fs


def tube(pts, rs, n=8, ferme=False):
    pts = [Vector(p) for p in pts]; k = len(pts); vs, fs = [], []; u = None
    for i, p in enumerate(pts):
        t = ((pts[(i + 1) % k] if ferme or i < k - 1 else p) - (pts[i - 1] if ferme or i else p)).normalized()
        u = (u - t * u.dot(t)).normalized() if u else t.orthogonal().normalized(); w = t.cross(u)
        vs += [p + (u * math.cos(2 * math.pi * j / n) + w * math.sin(2 * math.pi * j / n)) * rs[i] for j in range(n)]
    for i in range(k if ferme else k - 1):
        for j in range(n): q = (i + 1) % k; fs.append((i * n + j, i * n + (j + 1) % n, q * n + (j + 1) % n, q * n + j))
    if not ferme: fs += [tuple(range(n)), tuple(range((k - 1) * n, k * n))]
    return vs, fs


def sculpter(corps, rig, islands):
    # le nez, les oreilles et la barbe du barbare s'en vont ; ses yeux et ses sourcils restent, avec leurs réglages
    ids = set()
    for vs, c, d in islands(corps.data):
        nez, oreille, croc = abs(c.x) < .02 and c.y < -.35 and 1.5 < c.z < 1.6 and d.x < .3, abs(c.x) > .4 and 1.4 < c.z < 1.6 and d.x < .2, c.y < -.25 and 1.04 < c.z < 1.1 and d.x < .1
        crane = abs(c.x) < .02 and 1.6 < c.z < 1.7 and d.x > .8
        if .15 < abs(c.x) < .24 and c.y < -.3 and 1.55 < c.z < 1.8:     # les yeux et les sourcils : plus hauts et plus écartés, au-dessus du mufle
            for v in vs: v.co += Vector((math.copysign(.022, c.x), -.012, .042))
        if nez or oreille or croc or crane: ids |= {v.index for v in vs}
    bm = bmesh.new(); bm.from_mesh(corps.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in ids], context='VERTS'); bm.to_mesh(corps.data); bm.free()
    P = lambda nom, forme, case, **k: morceau(nom, *forme, case, corps, rig, **k)
    # le crâne : large en haut, resserré vers le mufle
    P('Crane', boule((0, 0, 1.66), (.47, .43, .43), .72, 16, 10, effet=lambda v: Vector((v.x * (1 + .16 * v.z), v.y, v.z))), POIL, subdiv=1)
    P('Chanfrein', boule((0, -.42, 1.6), (.1, .12, .2), .8, 10, 8, Matrix.Rotation(math.radians(-14), 4, 'X')), POIL, subdiv=1)
    P('Mufle', boule((0, -.5, 1.4), (.29, .22, .135), .66, 16, 8, effet=lambda v: Vector((v.x * (1 - .5 * v.z), v.y, v.z + .25 * v.x ** 2))), MUFLE, subdiv=1)
    P('Machoire', boule((0, -.42, 1.275), (.215, .21, .08), .7, 14, 8), MUFLE, subdiv=1)
    # l'anneau sort d'une narine et rentre dans l'autre
    arc = [(.086 * math.sin(a), -.742 - .012 * math.cos(a), 1.375 - .086 * math.cos(a)) for a in (math.radians(-118 + 236 * i / 18) for i in range(19))]
    P('Anneau', tube([(-.066, -.66, 1.437), (-.07, -.71, 1.433), *arc, (.07, -.71, 1.433), (.066, -.66, 1.437)], [.0185] * 23, 8), OR)
    for s in (-1, 1):
        P('Naseau', boule((s * .092, -.7, 1.445), (.05, .034, .038), 1, 10, 6, Matrix.Rotation(math.radians(s * 24), 4, 'Y')), NOIR)
        P('Corne', tube([(s * x, y, z) for x, y, z in [(.26, 0, 1.93), (.42, -.01, 1.98), (.57, -.04, 2.05), (.67, -.08, 2.17), (.69, -.12, 2.31), (.65, -.15, 2.43)]], [.125, .122, .105, .08, .05, .012], 8), CORNE, subdiv=1)
        P('Bague', tube([(s * .36, -.005, 1.963), (s * .43, -.012, 1.985)], [.14, .136], 10), OR, biseau=.012)
        R = Matrix.Rotation(math.radians(s * 20), 4, 'Y') @ Matrix.Rotation(math.radians(s * -14), 4, 'Z')
        feuille = lambda v: Vector((v.x, v.y, v.z * (1 - .55 * (v.x * s / .2 if v.x * s > 0 else 0) ** 2)))
        P('Oreille', boule((s * .59, .02, 1.72), (.2, .055, .105), .9, 12, 8, R, feuille), POIL, subdiv=1)
        P('Pavillon', boule((s * .6, -.022, 1.717), (.14, .04, .062), .9, 12, 8, R, feuille), MUFLE, subdiv=1)
    # la mèche, taillée à facettes comme la barbe du barbare
    for x, y, z, l, a in [(0, -.36, 1.99, .2, 0), (-.13, -.33, 2.02, .17, -22), (.13, -.33, 2.02, .17, 22), (-.07, -.2, 2.1, .16, -14), (.08, -.2, 2.1, .16, 16), (0, -.02, 2.1, .15, 0)]:
        P('Meche', boule((x, y, z), (.095, .1, l), 1, 6, 4, Matrix.Rotation(math.radians(a), 4, 'Y') @ Matrix.Rotation(math.radians(-24), 4, 'X'), lambda v, l=l: Vector((v.x * (1 + .5 * v.z / l), v.y * (1 + .5 * v.z / l), v.z))), MECHE, lisse=False)
