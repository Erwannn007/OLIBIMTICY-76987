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

## Éditeur (`#edit`)
Ouvre le jeu avec `#edit` (`#arms`, `#hair`, `#arme`, `#anim` et `#vetements` ouvrent directement l'onglet voulu). Tout est enregistré sur l'appareil.
- **Pièces** : clic sur la figurine ou dans la liste (Ctrl/Maj = plusieurs). Position, rotation, taille, largeur/hauteur/profondeur, épaisseur. Masquer (vue), isoler, retirer du jeu.
  Mode **Bouts de pièce** : rectangle dans la vue (Maj ajoute, Alt enlève), clic = morceau relié, puis déplacer / tourner / étirer / gonfler / supprimer ce bout.
- **Bras** : bras et mains.
- **Arme** : place chaque arme dans la main droite (position, rotation, taille, épaisseur / hauteur / longueur, couleurs ; flèches dans la vue). « Copier les armes » = `ARMES {...}` → `WEAPON_DEFAULTS` (`src/weapons.js`). Modèles : `assets/weapons/*.glb`, sources Blender dans `assets/source/weapons/`, liste dans `src/weapons.js`.
- **Anim** (règles à respecter : [ANIMATIONS.md](ANIMATIONS.md)) : gestes, combat, et types de course (case « type de course » : choisi dans le créateur, onglet Style, joué avec Maj). Clés multi-sélection, glisser, copier/coller, supprimer ; clic sur la figurine = articulation. Case « Arme » : arme tenue pendant l'animation, articulation « Arme » pour la faire bouger.
- **Vêtements** : créateur de hauts et de bas (`src/clothes.js` : 45 hauts, 33 bas). Couleurs, manches, type de bas, forme 3D (torse, manches, jambes, jupe), relief (bosse / creux), peinture sur la figurine ou sur le patron (pinceau, gomme, tampons, texte, symétrie). « Copier les vêtements » = `VETEMENTS {...}` → `CLOTHES_SAVED` (`src/clothes.js`).
- Commun : Ctrl+Z / Ctrl+Y (annuler / rétablir), « ↺ Tout remettre à zéro » (= réglage validé), Rayons X.
- Deux copies pour Claude : onglet Anim → « Copier les animations » = `ANIMS [...]` → `SAVED_ANIMS` (`src/anims.js`) ;
  « Plus » → « Copier pièces, bouts et bras » = `OLIBIMTICY {"bras","pieces","bouts"}` → `ARM_DEFAULTS`, `PART_DEFAULTS`, `EDIT_DEFAULTS` (`src/figure.js`).
  Les bouts visent des numéros de sommets : à refaire si `assets/figure.glb` est reconstruit.

## Dev local
`python3 -m http.server 8642` puis ouvre http://127.0.0.1:8642/ (`#creator-still-nopix-close` ouvre le créateur en gros plan, sans filtre).
Pense à changer `VERSION` dans `sw.js` à chaque mise en ligne.

three.js r187 (MIT) est copié dans `lib/three`.
