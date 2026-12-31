# Avatars de la sélection des joueurs

Persos 3D : **KayKit Adventurers** et **KayKit Skeletons**, par Kay Lousberg
(www.kaylousberg.com), licence **CC0 1.0** (usage libre, crédit non obligatoire).
Les fichiers `.glb` viennent du paquet npm `@nice2dev/assets-3d-games` 1.1.0
(`files/kaykit-*`) ; ils ne sont pas versionnés ici.

- `cast.json` : la pose, l'expression, la fléchette et sa couleur pour chaque perso.
- `render.py` : le rendu, avec Blender en module Python (`bpy`).

```bash
python render.py <…/files> knight knight.png 1024 24
```

Les images finales sont dans `pwa-counter/public/avatars/` (WebP, fond transparent).
Elles ne servent qu'à la sélection : les gradins gardent les mascottes dessinées.
