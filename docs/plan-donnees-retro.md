# Les données de la rétro

État au 1er janvier 2027. **Ce qui n'est pas enregistré est perdu** : la rétro 2027 ne racontera
que ce qui est noté depuis la mise en ligne de ce qui suit.

Règle : on n'enregistre que ce que le compteur sait déjà. Aucun écran, aucun geste de plus en jeu.

## Ce qui est noté

| Donnée | Où | Cartes |
|---|---|---|
| Date, jeu, variante, durée, joueurs, scores, vainqueur | `games` | presque toutes |
| Fléchettes lancées, moyennes, sortie | `raw_data.extra` | records |
| Le score après chaque tour | `raw_data.extra.turns` | remontada, plus gros tour, sang-froid |
| Le public : camp, messages, lancers, paris gagnés et perdus | `raw_data.crowd` | plus grand fan, paris |

**Tour par tour.** `turns` : une ligne par tour, `[rang du joueur, score de chacun après son tour…]`,
dans l'ordre de `players` et dans le sens des scores enregistrés. `pwa-counter/src/turnLog.js` le
déduit de l'historique d'« Annuler » à la fin de la partie : 301, 501, 51, Shanghai, Halve It, Cricket
et Super Cricket.

- Une partie reprise après un rechargement n'a plus son début : elle n'envoie pas de `turns`.
- Au tableau de Cricket, un joueur qui rate tout ne touche aucune case : son tour blanc n'y est pas.
- `GET /games` ne renvoie pas `turns`, pour ne pas alourdir les listes.

**Public.** Envoyé par le téléphone qui enregistre la partie, juste après elle (`crowdReport.js`).
Il ne fournit que le résultat des paris ; les présents et leurs messages viennent du serveur.
Jamais le texte des messages. Une partie enregistrée hors ligne n'a pas de public.

## Pas maintenant

- **Le détail des fléchettes** (cible de chaleur, numéro fétiche, triples) : pas de reconnaissance
  des fléchettes, et le demander changerait la saisie.
- **Le temps de réflexion par tour**, **à distance ou sur place**.
- **La photo de la soirée** : il faut l'accord de chacun et un droit de suppression.
- **Le lieu** : il faudrait le demander.
