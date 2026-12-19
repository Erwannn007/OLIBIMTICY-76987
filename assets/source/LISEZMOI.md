# Pièces 3D externes (STL / OBJ)

Dépose les fichiers ici, puis lance `bash tools/rebuild.sh` : ils sont allégés, mis à l'échelle,
posés sur la tête et ajoutés au créateur tout seuls. Le nom du fichier devient le nom de l'option.

- `hair/`  : coiffures  (ex. `hair/boucles.stl`)
- `hat/`   : chapeaux / casques
- `beard/` : barbes / moustaches
- `weapons/` : armes et objets tenus en main (ex. `weapons/epee.stl`) — formats acceptés : STL, OBJ, GLB/GLTF, FBX

Une pièce mal tournée ou mal placée se corrige dans `parts.json` (degrés, unités du jeu ; la tête fait ~0.21 de large) :
```json
{ "hair/boucles.stl": { "rot": [90, 0, 180], "scale": 1.05, "dx": 0, "dy": 0.01, "dz": -0.01 } }
```
Ajoute chaque source dans `CREDITS.md` (à la racine du repo) : les licences CC demandent de citer l'auteur.
