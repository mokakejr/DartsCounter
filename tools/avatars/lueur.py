"""Allume les yeux des squelettes sur les images du site, avec la fonction du serveur.
   Depuis backend/ : uv run python ../tools/avatars/lueur.py
   À relancer après un nouveau rendu de squelette ; une deuxième fois ne change rien."""
import json, sys
from multiprocessing import Pool
from pathlib import Path
from PIL import Image
RACINE = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(RACINE / 'backend'))
from app.services.fighters import glow
DEST = RACINE / 'shared/fighters'; carte = json.load(open(DEST / 'zones.json'))
def allumer(f):
    nom, duel = f.stem.removesuffix('@duel'), f.stem.endswith('@duel')
    base, _, porte = nom.partition('.'); parties = carte[base]['parties']; i = next(i for i, p in enumerate(parties) if p.get('lueur'))
    zones = Image.open(DEST / f"teinte/{base}.{'duel' if duel else porte[1:] or '1'}.png").convert('L')
    im = Image.open(f).convert('RGBA'); yeux = zones.point([255 if v == (i + 1) * 16 else 0 for v in range(256)]).resize(im.size, Image.Resampling.BOX)
    out = im.convert('RGB'); glow(out, yeux, parties[i]['looks'][0][1:]); out.putalpha(im.getchannel('A')); out.save(DEST / f.name, quality=88, method=4)
if __name__ == '__main__':
    with Pool(4) as pool: pool.map(allumer, sorted(DEST.glob('skeleton-*.webp')))
