"""Les objets 3D des tuiles Golf et Handicap, sculptés ici (aucun modèle à télécharger).
   python jeux.py <golf|handicap> <sortie.png> [largeur] [échantillons]"""
import bpy, math, os, sys
from mathutils import Matrix, Vector
QUOI, OUT = sys.argv[1:3]
W, SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 900, int(sys.argv[4]) if len(sys.argv) > 4 else 64
POLICE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../backend/app/services/posters/art/Anton.ttf')
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene


def srgb(h): return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))) + (1,)
def mat(c, me=0, ro=.4, coat=.15):
    m = bpy.data.materials.new('m'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF'].inputs
    p['Base Color'].default_value = srgb(c); p['Metallic'].default_value = me; p['Roughness'].default_value = ro; p['Coat Weight'].default_value = coat; return m
def maille(vs, fs, m, lisse=False, biseau=0):
    d = bpy.data.meshes.new('o'); d.from_pydata([Vector(v) for v in vs], [], fs); o = bpy.data.objects.new('o', d); sc.collection.objects.link(o); d.materials.append(m)
    for q in d.polygons: q.use_smooth = lisse
    if biseau: b = o.modifiers.new('b', 'BEVEL'); b.width = biseau; b.segments = 3
    return o
def tour(profil, m, n=32, lisse=True, forme=lambda a: 1, biseau=0):
    """Un profil (rayon, hauteur) qui tourne autour de Z ; `forme` déforme le rayon selon l'angle."""
    vs = [(r * forme(2 * math.pi * j / n) * math.cos(2 * math.pi * j / n), r * forme(2 * math.pi * j / n) * math.sin(2 * math.pi * j / n), z) for r, z in profil for j in range(n)]
    fs = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(profil) - 1) for j in range(n)]
    return maille(vs, fs, m, lisse, biseau)
def texte(t, taille, m, ou):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.font = bpy.data.fonts.load(POLICE); c.size = taille; c.extrude = .012; c.materials.append(m)
    o = bpy.data.objects.new('t', c); sc.collection.objects.link(o); bpy.context.view_layer.update()
    # centré sur le dessin du chiffre, pas sur sa ligne de texte
    b = [Vector(x) for x in o.bound_box]; mi = sum(b, Vector()) / 8; o.matrix_world = ou @ Matrix.Translation((-mi.x, -mi.y, 0)); return o
def flechette(ou, couleur, pale, k=1):
    """La même que celle des persos ; la pointe est vers +Z."""
    col, cl, blanc, acier, noir = mat(couleur, 0, .28), mat(pale, 0, .28), mat('#F4F6FB', 0, .22), mat('#DCE2EC', 1, .16), mat('#15131C', 0, .35)
    P = [tour(p, m, 24) for p, m in (([(0, .131), (.034, .13), (.052, .105), (.055, .06)], blanc), ([(.055, .06), (.06, .05), (.06, .02), (.055, .012)], col), ([(.055, .012), (.05, 0), (.055, -.012)], noir),
         ([(.055, -.012), (.06, -.02), (.06, -.05), (.055, -.06)], col), ([(.055, -.06), (.05, -.105), (.03, -.13), (0, -.131)], blanc), ([(.02, .12), (.016, .2), (0, .33)], acier), ([(.022, -.36), (.024, -.12)], noir))]
    for i in range(4):
        a = math.radians(45 + 90 * i); u = Vector((math.cos(a), math.sin(a), 0)); n = Vector((-u.y, u.x, 0)) * .008; pr = [(.01, -.17), (.15, -.24), (.185, -.4), (.12, -.47), (.01, -.43)]; m = len(pr)
        P.append(maille([u * x + Vector((0, 0, z)) + n * s for s in (1, -1) for x, z in pr], [tuple(range(m)), tuple(range(2 * m - 1, m - 1, -1))] + [(j, m + j, m + (j + 1) % m, (j + 1) % m) for j in range(m)], col if i % 2 else cl))
    for o in P: o.matrix_world = ou @ Matrix.Scale(k, 4)
def vers(d, tourne=20): return Vector(d).normalized().to_track_quat('Z', 'Y').to_matrix().to_4x4() @ Matrix.Rotation(math.radians(tourne), 4, 'Z')


def golf():
    bord = lambda a: 1 + .05 * math.sin(3 * a + .6) + .035 * math.sin(5 * a)
    # la motte : gazon taillé, terre en facettes, et le green plus clair dessus
    tour([(0, 0), (.9, 0), (.97, -.03), (.98, -.1), (.93, -.15)], mat('#1F8F57', 0, .7, 0), 40, True, bord)
    tour([(.93, -.13), (.8, -.3), (.5, -.46), (.2, -.55), (0, -.56)], mat('#8A5A3B', 0, .8, 0), 14, False, bord)
    tour([(0, .012), (.7, .012), (.72, 0)], mat('#57C878', 0, .7, 0), 40, True, lambda a: 1 + .06 * math.sin(2 * a + 1))
    trou = Vector((.3, -.3, .014)); o = tour([(0, .002), (.15, .002), (.165, .0)], mat('#04242C', 0, .9, 0), 32); o.location = trou
    # le drapeau flotte ; le 7 est posé en son milieu
    pied = Vector((-.5, .12, 0)); o = tour([(.032, 0), (.032, 1.14), (0, 1.14)], mat('#F4F6FB', 0, .25), 16); o.location = pied
    o = tour([(0, .06), (.045, .045), (.06, 0), (.045, -.045), (0, -.06)], mat('#FFB44C', 0, .25), 16); o.location = pied + Vector((0, 0, 1.17))
    L, H, n = 1.06, .66, 24; onde = lambda x: .07 * math.sin(x / L * 2 * math.pi) * min(1, x / .25)
    vs = [(x, onde(x), s * H / 2 - .05 * x / L) for s in (-1, 1) for x in (L * i / n for i in range(n + 1))]
    o = maille(vs, [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)], mat('#FF2D3F', 0, .42), True); o.location = pied + Vector((.02, 0, .8)); e = o.modifiers.new('e', 'SOLIDIFY'); e.thickness = .035; e.offset = 0
    c = L / 2 + .02; pente = math.atan((onde(c + .02) - onde(c - .02)) / .04)
    texte('7', .8, mat('#FFFFFF', 0, .35), Matrix.Translation(o.location + Vector((c, onde(c) - .032, -.05 * c / L))) @ Matrix.Rotation(pente, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    d = Vector((-.5, .1, -.85)).normalized(); flechette(Matrix.Translation(trou - d * .38) @ vers(d), '#FFB44C', '#FFD79B', 1.35)
    return (0, 0, .4), 24, 12, 2.8


def handicap():
    fer, anneau = mat('#3A4152', .55, .34, .5), mat('#C9D1DF', 1, .22)
    c, r = Vector((.32, 0, -.02)), .62
    o = tour([(r * math.sin(math.pi * i / 24), r * math.cos(math.pi * i / 24)) for i in range(25)], fer, 48); o.location = c
    haut = Vector((-.5, -.25, .8)).normalized()                       # l'attache, du côté de la fléchette
    o = tour([(.2, -.05), (.2, .03), (.17, .06), (0, .06)], anneau, 24); o.matrix_world = Matrix.Translation(c + haut * r) @ vers(haut)
    face = Vector((.0, -1, .34)).normalized(); q = Matrix.Translation(c + face * (r - .1)) @ Matrix.Rotation(-.04, 4, 'Z') @ Matrix.Rotation(math.pi / 2 - .33, 4, 'X') @ Matrix.Rotation(-.14, 4, 'Z')
    t = texte('301', .66, mat('#FFB44C', 0, .35), q); t.data.extrude = .12
    # la chaîne pend entre l'attache et la fléchette
    a, b = c + haut * (r + .1), Vector((-.55, -.2, .5)); k = 7; pts = [a.lerp(b, i / (k - 1)) + Vector((0, 0, -.16 * math.sin(math.pi * i / (k - 1)))) for i in range(k)]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, k - 1)] - pts[max(i - 1, 0)]).normalized(); bpy.ops.mesh.primitive_torus_add(major_radius=.075, minor_radius=.022, major_segments=28, minor_segments=12); m = bpy.context.object; m.data.materials.append(anneau)
        for f in m.data.polygons: f.use_smooth = True
        m.matrix_world = Matrix.Translation(p) @ t.to_track_quat('X', 'Z').to_matrix().to_4x4() @ Matrix.Rotation(math.radians(90 * (i % 2) + 25), 4, 'X') @ Matrix.Diagonal((1.35, .85, 1, 1))
    d = Vector((-.85, -.2, .16)).normalized(); flechette(Matrix.Translation(b + d * .5) @ vers(d), '#FF2D3F', '#FF8D97', 1.5)
    return (-.24, 0, .3), 8, 0, 2.8


T, haut, cote, cadre = {'golf': golf, 'handicap': handicap}[QUOI](); T = Vector(T)
sc.render.engine = 'CYCLES'; sc.cycles.samples = SPP; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = W; sc.render.film_transparent = True; sc.render.image_settings.color_mode = 'RGBA'; sc.view_settings.view_transform = 'Khronos PBR Neutral'
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes['Background']; bg.inputs[0].default_value = (.7, .78, 1, 1); bg.inputs[1].default_value = .5
for loc, size, power, color in (((-2.4, -3.4, 3), 1.8, 260, (1, .95, .88)), ((3, -2.4, .8), 2, 80, (.75, .85, 1)), ((2.2, 2.4, 2.2), 1.2, 320, (1, .92, .82)), ((-2.6, 2, 1.6), 1.2, 220, (.6, .8, 1))):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = color; o = bpy.data.objects.new('a', l); sc.collection.objects.link(o); o.location = T + Vector(loc); o.rotation_euler = (-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.lens = 80
v = Matrix.Rotation(math.radians(cote), 4, 'Z') @ Matrix.Rotation(math.radians(-haut), 4, 'X') @ Vector((0, -cadre * 80 / 36, 0)); co.location = T + v; co.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
sc.render.filepath = os.path.abspath(OUT); bpy.ops.render.render(write_still=True)
