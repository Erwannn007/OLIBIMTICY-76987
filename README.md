# OLIBIMTICY

Jeu de figurines jouet en vue isométrique, rendu pixel art. Tourne dans le navigateur (PC et mobile, installable en PWA) et se joue au clavier, à la manette ou au tactile.

**Jouer :** https://erwannn007.github.io/OLIBIMTICY-76987/

## V1
- Corps de toutes les figurines : *Easy Articulated Playmobil 2.0* (MadSoul3D, CC BY-NC-SA). Les STL d'impression sont réorientés, assemblés et calés sur le squelette par `tools/blender/easy_body.py`. Les articulations sont mesurées directement sur la géométrie.
- 4 vraies coiffures (STL) + 8 coiffures, 5 chapeaux et 3 barbes modélisés en code. Option « Bottes ». Voir [CREDITS.md](CREDITS.md).
- Créateur plein écran : studio avec fond dégradé, podium, onglets, vignettes 3D et couleur libre.
- Squelette : `root > hips > spine > head / arm.L > hand.L / arm.R > hand.R`, `hips > leg.L / leg.R`. Les pièces sont rigides, comme un vrai jouet.
- Animations : Idle, Walk, Run, Wave, Jump, Sit.
- 8 coiffures, 5 chapeaux, jupe, 6 yeux, 5 bouches, 3 barbes, 8 motifs de haut, 6 peaux, couleurs libres. Le visage et le motif du haut sont dessinés en canvas, ce qui donne une infinité de combinaisons.
- Filtre pixel art maison (`src/pixel.js`) : rendu basse résolution, contour par profondeur, couleurs quantifiées, tramage Bayer, caméra calée sur la grille de pixels.
- Ville générée : place, fontaine, maisons, parcs, bancs (on peut s'y asseoir), lampadaires.
- Créer, modifier, supprimer ou générer au hasard autant de figurines que tu veux et contrôler n'importe laquelle. Tout est sauvegardé dans le navigateur.

## Commandes
| | Clavier | Manette | Tactile |
|---|---|---|---|
| Marcher / courir | ZQSD·WASD·flèches / Maj | stick gauche / B ou RT | joystick / Courir |
| Sauter · Coucou · S'asseoir | Espace · F · X | A · X · LT | boutons |
| Tourner la vue · zoom | R / E · molette | LB / RB · stick droit | < > · pincer |
| Changer de figurine | Tab ou clic dessus | Y | toucher la figurine |
| Nouvelle · Modifier · Hasard | C · M · N | Start · R3 · Select | boutons du haut |
| Filtre pixel | P | L3 | Pixel |

## Ajouter des pièces
Dépose des STL dans `assets/source/hair|hat|beard/` (voir `assets/source/LISEZMOI.md`), puis lance `bash tools/rebuild.sh`.

## Modifier la figurine (Blender 5.x)
```bash
blender --background --factory-startup --python tools/blender/build_figure.py -- assets/figure.glb /tmp/figure.blend
blender -b /tmp/figure.blend --python tools/blender/render_preview.py -- /tmp/prev court casquette Walk 6   # 4 vues de contrôle
```
Pour ajouter une coiffure ou un chapeau, crée un objet `Hair_<id>` ou `Hat_<id>` dans le script, puis ajoute `<id>` dans `src/look.js`.

## Réglages à la main (bras, coiffures, chapeaux, barbes)
- `#arms` : curseurs pour les bras et les mains. « Copier les valeurs » donne une ligne `BRAS {...}` à reporter dans `ARM_DEFAULTS` (`src/figure.js`).
- `#hair` : curseurs par pièce (position, rotation, taille, largeur, hauteur, profondeur, épaisseur). « Copier toutes les valeurs » donne une ligne `CHEVEUX {...}` à reporter dans `PART_DEFAULTS` (`src/figure.js`). `KIND_DEFAULTS` donne la valeur de départ d'une nouvelle pièce d'une famille.
- `#anim` : éditeur d'animations (timeline, clés, rotation de chaque articulation, bassin, miroir G/D, copie d'une animation du jeu). « Copier toutes les animations » donne une ligne `ANIMS [...]` à reporter dans `SAVED_ANIMS` (`src/anims.js`). Les gestes se jouent en jeu avec le bouton Gestes (ou B puis 1-9).
- Après chaque nouvelle pièce : la régler avec `#hair`, coller la ligne, puis mettre en ligne.

## Dev local
`python3 -m http.server 8642` puis ouvre http://127.0.0.1:8642/ (`#creator-still-nopix-close` ouvre le créateur en gros plan, sans filtre).
Pense à changer `VERSION` dans `sw.js` à chaque mise en ligne.

three.js r187 (MIT) est copié dans `lib/three`.
