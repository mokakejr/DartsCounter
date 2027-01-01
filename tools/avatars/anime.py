"""Une boucle sur place, à partir de la pose du perso. À t = 0 rien n'est décalé :
la première image est exactement celle de shared/fighters."""
import math
from mathutils import Matrix, Vector

TOUR = 2 * math.pi
def onde(t, tours=1, retard=0):
    """Une oscillation qui part de zéro ; `retard` décale la tête ou la main après le corps."""
    return math.sin(TOUR * (tours * t - retard)) + math.sin(TOUR * retard)
def cloche(t, a, b):
    """0, puis 1 au milieu de [a, b], puis 0."""
    return math.sin(math.pi * (t - a) / (b - a)) ** 2 if a < t < b else 0

# Chaque geste rend : {os: (degrés X, Y, Z, montée)}, paupières (1 = ouvert), mâchoire (0 = celle de la pose, + = plus ouverte)
def calme(t):
    return {
        'chest': (1.2 * onde(t), 0, 0, .012 * onde(t)),
        'head': (-1.5 * onde(t, retard=.12), 2.2 * onde(t, retard=.1), 0, 0),
        'upperarm.r': (0, 3.5 * onde(t, retard=.1), 0, 0), 'hand.r': (0, 4 * onde(t, retard=.2), 0, 0),
        'upperarm.l': (0, -4 * onde(t, retard=.12), 0, 0), 'lowerarm.l': (0, -4 * onde(t, retard=.22), 0, 0),
    }, 1 - cloche(t, .6, .7), .012 * onde(t, retard=.1)
def vivant(t):
    rire, geste = cloche(t, .42, .92), cloche(t, .08, .5)
    return {
        'chest': (1.2 * onde(t, 2), 2.5 * geste, 0, .012 * onde(t, 2) + .012 * rire * math.sin(TOUR * 15 * t)),
        'head': (-1.5 * onde(t, 2, .12) - 7 * rire, 6 * geste - 3 * rire, 0, 0),
        'upperarm.r': (0, 2.5 * onde(t, 2, .1) + 13 * geste, 0, 0), 'hand.r': (0, 15 * geste * math.sin(TOUR * 7 * t), 0, 0),
        'upperarm.l': (0, -3 * onde(t, 2, .12) - 14 * rire, 0, 0), 'lowerarm.l': (0, -4 * onde(t, 2, .22) - 16 * rire, 0, 0),
    }, 1 - cloche(t, .33, .4) - .45 * rire, .045 * rire * math.sin(TOUR * 15 * t)
GESTES = {'calme': calme, 'vivant': vivant}

def boucle(geste, n, rig, flechette, main, yeux, machoire, maj, rendre):
    """Rend n images. yeux, machoire : [(maillage, [sommets], centre)]."""
    ordre = []
    def suivre(pb):
        ordre.append(pb)
        for c in pb.children: suivre(c)
    for pb in rig.pose.bones:
        if not pb.parent: suivre(pb)
    base = {pb.name: pb.matrix.copy() for pb in ordre}
    dards = [(o, o.matrix_world.copy()) for o in flechette]; W = rig.matrix_world.copy()
    repos = [(me, i, me.vertices[i].co.copy(), c, k) for k, l in (('oeil', yeux), ('dent', machoire)) for me, ids, c in l for i in ids]
    for f in range(n):
        os_, paupiere, ouvre = GESTES[geste](f / n); D = {}
        for pb in ordre:
            m = (D[pb.parent.name] if pb.parent else Matrix()) @ base[pb.name]
            if pb.name in os_:
                x, y, z, haut = os_[pb.name]; t = m.translation.copy()
                R = Matrix.Rotation(math.radians(x), 4, 'X') @ Matrix.Rotation(math.radians(y), 4, 'Y') @ Matrix.Rotation(math.radians(z), 4, 'Z')
                m = Matrix.Translation(t + Vector((0, 0, haut))) @ R @ Matrix.Translation(-t) @ m
            D[pb.name] = m @ base[pb.name].inverted(); pb.matrix = m; maj()
        for o, m in dards: o.matrix_world = W @ D[main] @ W.inverted() @ m
        for me, i, co, c, k in repos:
            v = me.vertices[i]; v.co = (co.x, co.y, c.z + (co.z - c.z) * max(.06, paupiere)) if k == 'oeil' else (co.x, co.y, co.z - ouvre)
        for me in {r[0] for r in repos}: me.update()
        maj(); rendre(f)
