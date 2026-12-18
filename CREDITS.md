# Crédits

Projet personnel, non commercial. La figurine de base, les coiffures intégrées, les chapeaux et les barbes sont modélisés en code
(`tools/blender/build_figure.py`).

## Pièces 3D externes
Les pièces importées depuis `assets/source/` sont listées ici avec leur auteur et leur licence.

- **Corps de toutes les figurines** (tête, torse, bras, mains, jambes, jambes à bottes) et coiffures **Classique** et **Perruque** :
  *Easy Articulated Playmobil 2.0* par **MadSoul3D**, https://www.thingiverse.com/thing:2741512, licence **CC BY-NC-SA**.
  Fichiers : `assets/source/body/*.stl`, `assets/source/hair/classique.stl` (Wig_V2_Up), `assets/source/hair/perruque.stl` (Wig_V2).
- Coiffure **Frange** : *Playmobil Hair more printable* par **Smuk3D**, https://www.thingiverse.com/thing:2256254, licence **CC BY**.
  Fichier : `assets/source/hair/frange.stl` (Peluca_CUT).
- Coiffure **Lisse** : *Playmobil Hair* par **Playmo_creator**, https://www.thingiverse.com/thing:5156039, licence **CC BY-NC-SA**.
  Fichier : `assets/source/hair/lisse.stl` (Playmo_Hair, allégé de 250 000 à 9 000 triangles).

Modifications : pièces réorientées, assemblées, mises à l'échelle, allégées et coloriées pour le jeu
(`tools/blender/easy_body.py`, `tools/blender/build_figure.py`). Le modèle dérivé `assets/figure.glb` est partagé sous la même
licence **CC BY-NC-SA** (usage non commercial uniquement).
Playmobil est une marque de geobra Brandstätter. Ce projet personnel n'a aucun lien avec elle.

<!-- Modèle d'entrée :
- **Nom de la pièce** — par Auteur — https://lien — licence CC BY 4.0 — fichier : assets/source/hair/xxx.stl (allégé et mis à l'échelle)
-->

## Logiciels
- [three.js](https://threejs.org) r187 — licence MIT
- Blender 5.3
