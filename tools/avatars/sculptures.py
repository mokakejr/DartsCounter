"""Les persos que le pack n'a pas : le Bull et le chat. On garde le corps du barbare et son squelette, et
   on sculpte le reste. Chaque morceau est attaché à un os et peint dans la palette du modèle, donc
   il suit les poses, les animations et les looks comme les autres persos."""
import bpy, bmesh, math
from mathutils import Matrix, Vector

POIL, MECHE, NOIR, MUFLE, CORNE, OR = (0, 0), (1, 0), (2, 0), (4, 0), (0, 2), (1, 2)


def morceau(nom, vs, fs, case, corps, rig, os_='head', lisse=True, biseau=0, epais=0):
    """Un maillage peint dans une case de la palette (clair en haut, foncé en bas), attaché à un os."""
    d = bpy.data.meshes.new(nom); d.from_pydata([Vector(v) for v in vs], [], fs)
    bm = bmesh.new(); bm.from_mesh(d); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(d); bm.free()
    o = bpy.data.objects.new(nom, d); bpy.context.scene.collection.objects.link(o)
    bas, haut = min(v.co.z for v in d.vertices), max(v.co.z for v in d.vertices); uv = d.uv_layers.new(name='UVMap').data
    for l in d.loops:
        t = .08 + .8 * (haut - d.vertices[l.vertex_index].co.z) / max(haut - bas, 1e-6); uv[l.index].uv = ((case[0] + .5) / 8, 1 - (case[1] + t) / 4)
    d.materials.append(corps.data.materials[0])
    for f in d.polygons: f.use_smooth = lisse
    if epais: m = o.modifiers.new('e', 'SOLIDIFY'); m.thickness = epais; m.offset = 0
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


def atelier(corps, rig, islands, yeux, sourcil=1):
    """Enlève le nez, les oreilles, le crâne et la barbe du barbare ; décale ses yeux et ses sourcils, qui gardent leurs réglages."""
    ids = set()
    for vs, c, d in islands(corps.data):
        nez, oreille, croc = abs(c.x) < .02 and c.y < -.35 and 1.5 < c.z < 1.6 and d.x < .3, abs(c.x) > .4 and 1.4 < c.z < 1.6 and d.x < .2, c.y < -.25 and 1.04 < c.z < 1.1 and d.x < .1
        crane = abs(c.x) < .02 and 1.6 < c.z < 1.7 and d.x > .8
        if .15 < abs(c.x) < .24 and c.y < -.3 and 1.55 < c.z < 1.8:
            k = sourcil if c.z > 1.7 else 1                          # sourcil < 1 : plus fins
            for v in vs: v.co = c + (v.co - c) * k + Vector((math.copysign(yeux[0], c.x), *yeux[1:])) + Vector((0, 0, .03 if k < 1 else 0))
        if nez or oreille or croc or crane: ids |= {v.index for v in vs}
    bm = bmesh.new(); bm.from_mesh(corps.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in ids], context='VERTS'); bm.to_mesh(corps.data); bm.free()
    return lambda nom, forme, case, **k: morceau(nom, *forme, case, corps, rig, **k)


def bull(*modele):
    P = atelier(*modele, (.022, -.012, .042))                         # les yeux plus hauts et plus écartés, au-dessus du mufle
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


TACHE, RAYURE, NEZ, IRIS, COLLIER = (5, 0), (1, 0), (4, 2), (5, 2), (4, 1)


def chat(*modele):
    P = atelier(*modele, (.036, -.036, -.014), .5); rad = math.radians
    C, R = Vector((0, 0, 1.65)), (.51, .44, .44); joue = lambda v: Vector((v.x * (1 - .4 * v.z - .3 * max(v.z, 0) ** 2), v.y * (1 - .1 * v.z), v.z))
    P('Crane', boule(C, R, .78, 12, 7, effet=joue), POIL)
    p = lambda x: math.copysign(abs(x) ** .78, x)
    def peau(a, q, k):
        """Un point du crâne : a depuis le sommet, q depuis le milieu du front, k fois plus loin du centre."""
        a, q = rad(a), rad(q); return C + k * joue(Vector((p(math.sin(a)) * p(math.sin(q)) * R[0], -p(math.sin(a)) * p(math.cos(q)) * R[1], p(math.cos(a)) * R[2])))
    def nappe(f, n, m):
        return [f(i / n, j / m) for i in range(n + 1) for j in range(m + 1)], [(i * (m + 1) + j, i * (m + 1) + j + 1, (i + 1) * (m + 1) + j + 1, (i + 1) * (m + 1) + j) for i in range(n) for j in range(m)]
    def bas(q):
        for (q0, a0), (q1, a1) in zip(B, B[1:]):
            if q <= q1: return a0 + (a1 - a0) * (q - q0) / (q1 - q0)
    B = [(0, 74), (6, 84), (14, 86), (28, 86), (42, 98), (60, 104), (100, 106), (181, 114)]
    def touffe(x, y, z, l, a, b=0, os_='head', r=.1, case=POIL):
        """Une mèche de longs poils, taillée comme la barbe du barbare, la pointe vers a."""
        P('Poils', boule((x, y, z), (r, r * .8, l), 1, 6, 4, Matrix.Rotation(rad(b), 4, 'X') @ Matrix.Rotation(rad(a), 4, 'Y'), lambda v: Vector((v.x * (1 - .55 * v.z / l), v.y * (1 - .55 * v.z / l), v.z))), case, lisse=False, os_=os_)
    # un tout petit museau, posé bas entre les yeux
    P('Museau', boule((0, -.41, 1.5), (.1, .085, .09), .95, 10, 6), POIL)
    P('Menton', boule((0, -.415, 1.408), (.065, .055, .04), .95, 10, 6), POIL)
    P('Nez', boule((0, -.505, 1.528), (.04, .026, .026), .9, 10, 6, effet=lambda v: Vector((v.x * (1 + 16 * v.z), v.y, v.z))), NEZ)
    P('Medaille', boule((0, -.45, 1.02), (.062, .022, .062), .9, 12, 6), OR, os_='chest')
    P('Collier', tube([(.37 * math.sin(a), .02 - .43 * math.cos(a), 1.1 + .15 * (1 - math.cos(a)) / 2) for a in (2 * math.pi * i / 20 for i in range(20))], [.034] * 20, 6, True), COLLIER, os_='chest')
    for x, z, l, a in [(-.19, .97, .19, 198), (.19, .97, .19, 162), (0, .93, .23, 180)]: touffe(x, -.29 + abs(x) * .3, z, l, a, 8, 'chest', .16)
    for s in (-1, 1):
        P('Tache', nappe(lambda u, v: peau(2 + v * (bas(5.5 + 170 * u) - 2), s * (5 + 9 * v ** 3 * (1 - u) + 170 * u), 1.018), 26, 9), TACHE, epais=.02)
        for q, a0, a1, w in [(13, 30, 58, 4), (28, 26, 56, 4), (46, 34, 66, 4)]:          # les rayures du front
            P('Rayure', nappe(lambda u, v: peau(a0 + (a1 - a0) * u, s * (q + w * (2 * v - 1) * math.sin(math.pi * (.08 + .84 * u)) / math.sin(rad(a0 + (a1 - a0) * u))), 1.032), 8, 2), RAYURE, epais=.01)
        # de grands yeux ronds : la pupille est l'œil du modèle, avec un iris derrière
        P('Iris', boule((s * .22, -.404, 1.591), (.09, .06, .106), 1, 12, 8), IRIS)
        P('Babine', boule((s * .05, -.45, 1.468), (.072, .066, .052), .95, 10, 6), POIL)
        P('Bouche', tube([(0, -.522, 1.505), (0, -.526, 1.478), (s * .02, -.527, 1.459), (s * .045, -.523, 1.455), (s * .068, -.513, 1.464)], [.006, .006, .007, .007, .003], 6), RAYURE)
        for i in range(2): P('Moustache', tube([(s * .12, -.44, 1.455 + .025 * i), (s * .34, -.49, 1.435 + .055 * i), (s * .55, -.44, 1.395 + .1 * i)], [.013, .012, .003], 5), CORNE)
        # les oreilles, bien écartées, et leur duvet
        plat = lambda f, k: ([Vector((v.x, .02 + (v.y - .02) * k - .02 * (v.z > 2.2), v.z)) for v in f[0]], f[1])
        P('Oreille', plat(tube([(s * .29, .02, 1.88), (s * .335, .02, 1.98), (s * .385, .02, 2.08), (s * .43, .02, 2.17), (s * .465, .02, 2.26)], [.215, .185, .128, .066, .014], 6), .42), TACHE)
        P('Pavillon', plat(tube([(s * .3, -.09, 1.92), (s * .34, -.09, 1.995), (s * .383, -.09, 2.075), (s * .42, -.09, 2.145), (s * .445, -.09, 2.2)], [.14, .122, .085, .042, .008], 6), .42), MUFLE)
        # les longs poils des joues
        for x, y, z, l, a in [(.5, -.06, 1.53, .19, 112), (.48, -.1, 1.41, .2, 128), (.38, -.15, 1.31, .18, 148), (.48, .12, 1.4, .2, 130)]: touffe(s * x, y, z, l, s * a, r=.12)
    # la queue, bien fournie, relevée sur le côté
    Q = [(.05, .26, .5), (.24, .4, .44), (.44, .44, .5), (.57, .42, .66), (.61, .38, .86), (.58, .35, 1.04), (.52, .33, 1.18)]; r = [.06, .11, .14, .16, .165, .135, .02]
    P('Queue', tube(Q[:5], r[:5], 8), TACHE, os_='hips'); P('Bout', tube(Q[4:], [.167, *r[5:]], 8), POIL, os_='hips')
    for i in (2, 3): m = [Vector(Q[i]).lerp(Vector(Q[i + 1]), t) for t in (.25, .6)]; P('Anneau', tube(m, [r[i] + .012] * 2, 8), RAYURE, os_='hips')
