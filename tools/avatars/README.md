# Avatars de la sélection des joueurs

Persos 3D : **KayKit Adventurers** et **KayKit Skeletons**, par Kay Lousberg
(www.kaylousberg.com), licence **CC0 1.0** (usage libre, crédit non obligatoire).
Les fichiers `.glb` viennent du paquet npm `@nice2dev/assets-3d-games` 1.1.0
(`files/kaykit-*`) ; ils ne sont pas versionnés ici.

- `cast.json` : la pose, l'expression, la fléchette et sa couleur pour chaque perso.
  `miroir` retourne l'image (pas la lumière), pour que les persos ne regardent
  pas tous du même côté.
- `@duel` dans `cast.json` : la pose de face-à-face, tournée vers la droite.
  `python render.py <…/files> knight@duel duel.png` ; l'adversaire se retourne en CSS.
- `knight.23` : son 2e look dans sa 3e pose (1 = la sienne, celle de `knight` tout court).
  Les looks sont les autres palettes du paquet (`*_texture_alt_A/B/C.png`) ; les squelettes
  n'en ont que deux, `@os` et `@tissu` repeignent le reste. Les poses 2 à 4 sont dans `@poses`
  (`poses` choisit lesquelles quand la sienne leur ressemble trop). `knight.2@duel` : le
  face-à-face du 2e look. L'image porte le même nom que le perso.
- `sculptures.py` : le Bull et le chat ne sont pas dans le pack. Ils ont le corps et le squelette
  du barbare (`base`), avec une tête sculptée ici et attachée à l'os de la tête : ils suivent les
  poses et les animations comme les autres. Leurs looks repeignent la palette (`looks`).
- `anime.py` : une boucle sur place (`calme` ou `vivant`), qui part de l'image fixe du perso.
  `python render.py <…/files> skeleton-mage boucle.png 640 12 calme 48` sort 48 images. Réglé sur le
  squelette mage ; les yeux des persos en chair, arrondis après coup, ne clignent pas encore.
- `render.py` : le rendu, avec Blender en module Python (`bpy`).

```bash
python render.py <…/files> knight knight.png 1024 24
python render.py <…/files> knight.23 knight.23.png 800 16
```

Les images finales sont dans `shared/fighters/` (WebP, fond transparent), pour les deux applis.
Elles ne servent qu'à la sélection : les gradins gardent les mascottes dessinées.
