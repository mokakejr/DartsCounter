# Les données qu'il manque à la rétro

État au 1er janvier 2027. Une partie enregistrée garde : date, jeu, variante, durée, joueurs,
scores finaux, vainqueur. Selon le jeu, `extra` ajoute les fléchettes lancées, les moyennes
et la sortie (301/501), les numéros tirés (Shanghai) ou l'ordre d'élimination (Killer, Mexicain).

**Ce qui n'est pas enregistré est perdu.** La rétro 2027 ne racontera que ce qu'on commence
à noter maintenant : l'étape 1 est urgente, les cartes peuvent attendre décembre.

## Ce qu'on aimerait raconter

| Carte | Donnée manquante | Le compteur l'a déjà ? |
|---|---|---|
| Ta cible de l'année, en carte de chaleur ; ton numéro fétiche, ton numéro maudit | chaque fléchette : numéro et anneau | Oui en saisie sur cible. Au clavier (51, 301/501), seulement le total du tour |
| Ton taux de triples, de bulls, de ratés | idem | Oui |
| Ton plus gros tour, tes 180 | les points tour par tour | Oui |
| La remontada : mené de 80 points, tu gagnes | le score après chaque tour | Oui, jamais envoyé avec la partie |
| Sang-froid : ta réussite quand tu peux finir | le score avant chaque tour | Oui, 301/501 surtout |
| Ton temps de réflexion par tour | l'heure de chaque tour | Oui, à noter |
| Le premier à lancer gagne-t-il plus souvent ? | l'ordre de passage | Oui : `players` est dans l'ordre. Rien à ajouter |
| Ton public, ton plus grand fan, le roi des paris | spectateurs, messages, paris | Oui côté serveur (`live.py`), effacé après la partie |
| À distance ou sur place | le type de partie | Oui (`remote`), pas enregistré |
| Où tu joues | le lieu | Non : il faudrait le demander |
| La photo de la soirée | une photo en fin de partie | Non |

## Étape 1 : noter les fléchettes (à faire en premier)

Un champ de plus dans `extra`, sans migration : `GameCreate.extra` accepte déjà tout et finit dans
`raw_data`. La file hors ligne le transporte aussi.

```json
"turns": [{"p": 0, "t": 12, "d": [[20, 3], [1, 1], [0, 0]], "s": 61}]
```

`p` : rang du joueur dans `players` ; `t` : secondes depuis le début ; `d` : `[numéro, multiplicateur]`
par fléchette, `[0, 0]` si raté, absent en saisie au clavier ; `s` : score après le tour.

- Un petit module commun dans `pwa-counter/src/` tient le journal ; chaque écran l'appelle à la fin du tour.
- « Annuler » doit aussi retirer du journal : le ranger avec l'état du jeu, pas à côté.
- À distance, le journal doit voyager dans l'état partagé, sinon chaque téléphone n'a que ses tours.
- Au Shanghai et au Mexicain, on sait si la cible du tour est touchée, pas où part un raté.
- `GET /games` renvoie `extra` : en retirer `turns`, sinon la liste des parties gonfle.
- Commencer par 301/501, 51 et Shanghai, puis Cricket et Super Cricket, puis les autres.
- Tests : annuler, reprise après fermeture, partie à distance, file hors ligne.

## Étape 2 : garder le public

À l'enregistrement d'une partie suivie en direct, copier depuis `LiveMatch` : `remote`, les spectateurs,
leur nombre de messages et de lancers. Jamais le texte des messages. Le résultat des paris est
aujourd'hui calculé par chaque téléphone : il faut le calculer côté serveur avant de l'enregistrer.
Une table `game_fans (game_id, name, messages, throws, bets_won)` suffit.

## Étape 3 : les cartes de la rétro 2027

À faire en novembre, quand il y a des données à regarder : cible de chaleur, plus gros tour,
remontada, sang-froid, ton public. Chaque carte se tait si la donnée manque ou est trop mince,
et dit sur combien de parties elle porte tant que l'historique est partiel.
La cible de chaleur peut arriver plus tôt sur la page du joueur.

## Étape 4 : à décider

- **Photo de fin de partie** : la plus belle carte possible, mais il faut l'accord de chacun,
  un droit de suppression et de la place disque.
- **Lieu** : un nom choisi à la main (« Bureau », « Chez Léo »), jamais la position du téléphone.
