"""La tête du Bull. Le pack n'a pas de taureau : on garde le corps du barbare et son squelette, et on
   sculpte le reste. Chaque morceau est attaché à un os et peint dans la palette du modèle, donc
   il suit les poses, les animations et les looks comme les autres persos."""
import bpy, bmesh, math
from mathutils import Matrix, Vector

POIL, MECHE, NOIR, MUFLE, CORNE, OR = (0, 0), (1, 0), (2, 0), (4, 0), (0, 2), (1, 2)


def morceau(nom, vs, fs, case, corps, rig, os_='head', lisse=True, biseau=0):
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
    # peu de facettes, ombrage doux : les contours restent taillés, comme sur les modèles du pack
    joue = lambda v: Vector((v.x * (1 + .3 * v.z) * (1 if v.z > -.2 else .93), v.y * (1 + .12 * v.z), v.z))
    P('Crane', boule((0, 0, 1.66), (.46, .43, .44), .74, 12, 7, effet=joue), POIL)
    P('Chanfrein', boule((0, -.41, 1.6), (.125, .13, .23), .7, 8, 5, Matrix.Rotation(math.radians(-14), 4, 'X'), lambda v: Vector((v.x * (1 - .9 * v.z), v.y, v.z))), POIL)
    P('Mufle', boule((0, -.49, 1.395), (.285, .23, .15), .62, 12, 6, effet=lambda v: Vector((v.x * (1 - 1.1 * v.z), v.y * (1 - .5 * v.z), v.z + .5 * v.x ** 2 * (v.z < 0)))), MUFLE)
    P('Machoire', boule((0, -.4, 1.285), (.2, .2, .085), .6, 10, 5), MUFLE)
    # l'anneau sort d'une narine et rentre dans l'autre
    arc = [(.086 * math.sin(a), -.752 - .012 * math.cos(a), 1.375 - .086 * math.cos(a)) for a in (math.radians(-118 + 236 * i / 10) for i in range(11))]
    P('Anneau', tube([(-.066, -.64, 1.437), (-.07, -.71, 1.433), *arc, (.07, -.71, 1.433), (.066, -.64, 1.437)], [.02] * 15, 6), OR)
    for s in (-1, 1):
        P('Naseau', boule((s * .095, -.695, 1.45), (.052, .036, .036), 1, 8, 5, Matrix.Rotation(math.radians(s * 22), 4, 'Y')), NOIR)
        P('Corne', tube([(s * x, y, z) for x, y, z in [(.26, 0, 1.94), (.45, -.01, 1.99), (.62, -.05, 2.09), (.69, -.1, 2.26), (.65, -.15, 2.43)]], [.13, .125, .1, .066, .014], 7), CORNE)
        P('Bague', tube([(s * .35, -.005, 1.965), (s * .43, -.012, 1.987)], [.145, .142], 7), OR, biseau=.012)
        R = Matrix.Rotation(math.radians(s * 20), 4, 'Y') @ Matrix.Rotation(math.radians(s * -14), 4, 'Z')
        feuille = lambda v: Vector((v.x, v.y, v.z * (1 - .6 * (v.x * s / .2 if v.x * s > 0 else 0) ** 1.5)))
        P('Oreille', boule((s * .59, .02, 1.74), (.21, .06, .115), .85, 8, 6, R, feuille), POIL)
        P('Pavillon', boule((s * .6, -.028, 1.737), (.145, .04, .066), .85, 8, 6, R, feuille), MUFLE)
    # la mèche, taillée comme la barbe du barbare
    for x, y, z, l, a in [(0, -.37, 1.99, .21, 0), (-.13, -.33, 2.03, .17, -22), (.13, -.33, 2.03, .17, 22), (-.07, -.2, 2.11, .16, -14), (.08, -.2, 2.11, .16, 16), (0, -.02, 2.11, .15, 0)]:
        P('Meche', boule((x, y, z), (.1, .1, l), 1, 6, 4, Matrix.Rotation(math.radians(a), 4, 'Y') @ Matrix.Rotation(math.radians(-24), 4, 'X'), lambda v, l=l: Vector((v.x * (1 + .5 * v.z / l), v.y * (1 + .5 * v.z / l), v.z))), MECHE, lisse=False)
