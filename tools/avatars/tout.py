"""Tout ce qu'il faut pour la 3D et les couleurs au choix, pour les persos donnés (tous sinon).
   python tout.py <dossier KayKit> <dossier de travail> [perso…]
   → shared/fighters/zones.json, shared/fighters/3d/, shared/fighters/teinte/"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image
ICI = Path(__file__).resolve().parent; DEST = ICI.parents[1] / 'shared/fighters'
F, TMP = sys.argv[1], Path(sys.argv[2]); PARTIES = json.load(open(ICI / 'parties.json')); QUI = sys.argv[3:] or list(PARTIES)
vues = lambda p: [(p if n == 1 else f'{p}.1{n}', str(n)) for n in (1, 2, 3, 4)] + [(f'{p}@duel', 'duel')]

def rendre(job):
    who, out, w, spp, mode = job
    if Path(out if out.endswith(('.png', '.pose')) else out + '.json').exists(): return
    r = subprocess.run([sys.executable, str(ICI / 'render.py'), F, who, out, str(w), str(spp), mode], capture_output=True, text=True)
    if r.returncode: print('ÉCHEC', who, mode, r.stderr[-400:], r.stdout[-400:])

TMP.mkdir(exist_ok=True, parents=True); (DEST / '3d').mkdir(exist_ok=True); (DEST / 'teinte').mkdir(exist_ok=True); jobs = []
for p in QUI:
    jobs += [(p if l == 1 else f'{p}.{l}1', f'{TMP}/{p}.{l}', 64, 1, 'modele') for l in (1, 2, 3, 4)]
    for v, n in vues(p): jobs += [(v, f'{TMP}/{p}.{n}.zones.png', 1600, 1, 'zones'), (v, f'{TMP}/{p}.{n}.gris.png', 800, 12, 'gris')]
    jobs += [(v, f'{TMP}/{p}.{n}.pose', 64, 1, 'pose') for v, n in vues(p)[:4]]
with ThreadPoolExecutor(4) as ex: list(ex.map(rendre, jobs))

carte = json.load(open(DEST / 'zones.json')) if (DEST / 'zones.json').exists() else {}
for p in QUI:
    looks = [json.load(open(f'{TMP}/{p}.{l}.json')) for l in (1, 2, 3, 4)]
    carte[p] = {'parties': [{'nom': nom, 'looks': [k['parts'][i]['couleur'] for k in looks]} for i, (nom, _) in enumerate(PARTIES[p])] + [{'nom': 'Fléchette', 'looks': [k['flight'].upper() for k in looks]}]}
    if p.startswith('skeleton'):                                       # leurs yeux brillent : une lueur à plat, pareille dans tous les looks
        next(z for z in carte[p]['parties'] if z['nom'] == 'Yeux').update(looks=['#B8F4F2'] * 4, lueur=True)
    poses = [json.load(open(f'{TMP}/{p}.{n}.pose')) for n in (1, 2, 3, 4)]
    json.dump({'parent': looks[0]['parent'], 'cases': [x['cases'] for x in looks[0]['parts']], 'lum': [k['lum'] for k in looks], 'poses': poses}, open(DEST / f'3d/{p}.json', 'w'), separators=(',', ':'))
    for l in (1, 2, 3, 4): Image.open(f'{TMP}/{p}.{l}.palette.png').convert('RGB').save(DEST / f'3d/{p}.{l}.webp', lossless=True, method=6)
    subprocess.run(['npx', '--yes', '@gltf-transform/cli@4', 'meshopt', f'{TMP}/{p}.glb', str(DEST / f'3d/{p}.glb'), '--level', 'medium'], check=True, capture_output=True, cwd=TMP)
    for _, n in vues(p):
        Image.open(f'{TMP}/{p}.{n}.gris.png').save(DEST / f'teinte/{p}.{n}.webp', quality=88, method=6)
        z = np.rint(np.asarray(Image.open(f'{TMP}/{p}.{n}.zones.png').convert('RGBA'))[..., 0] / 20).astype(np.uint8)
        im = Image.fromarray(z, 'P'); im.putpalette([v for i in range(16) for v in (i * 16,) * 3]); im.save(DEST / f'teinte/{p}.{n}.png', optimize=True, bits=4)
    print('fait', p, flush=True)
json.dump({k: carte[k] for k in PARTIES if k in carte}, open(DEST / 'zones.json', 'w'), ensure_ascii=False, indent=1)
