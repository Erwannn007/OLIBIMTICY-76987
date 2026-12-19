# Faire une animation qui respecte le jouet

Toute animation d'Olibimticy doit pouvoir être jouée avec une vraie figurine qu'on tient à la main.
Les membres ne bougent que comme ceux du jouet. Le reste (élan, saut, rotation, salto) se fait en bougeant
**toute la figurine**, comme un enfant qui la fait bouger.

Les animations se font dans l'éditeur (`#anim`) et sont rangées dans `SAVED_ANIMS` (`src/anims.js`).
Exemples validés à copier : les coups des épées et du katana, les coups de poing, `bonjour`.

## 1. Ce que chaque articulation a le droit de faire

| Articulation | Autorisé | Interdit |
|---|---|---|
| Bras G / D (`armL`, `armR`) | **X seulement** : le bras tourne autour de l'épaule, d'avant en arrière, et peut faire le tour complet | Y et Z : le bras qui s'écarte sur le côté = bras déboîté |
| Mains (`handL`, `handR`) | **Y seulement** : le poignet tourne sur lui-même | X et Z |
| Tête (`head`) | **Y seulement** : elle tourne à gauche / à droite | X et Z (pas de hochement) |
| Torse (`spine`) | **X seulement** : il bascule sur le bassin, en avant / en arrière | Y et Z (le torse ne tourne pas sur les hanches) |
| Jambes (`legL`, `legR`) | **X seulement** : en avant / en arrière, chacune de son côté | Y et Z (pas de jambe écartée) |
| Arme (`arme`) | rien, ou une rotation autour de sa poignée | la sortir de la main |
| **Toute la figurine** (`corps`) | **tout** : rotation (X = pencher en avant / en arrière, Y = tourner, Z = pencher sur le côté) et déplacement `c` (gauche/droite, monter, avancer) | — |

Les signes, à connaître pour ne pas se tromper de sens :
- bras et jambes : **négatif = vers l'avant** (`armR -90` = bras tendu devant, `-180` = bras levé au-dessus de la tête) ;
- torse et figurine : **X positif = penché en avant** ;
- figurine : **Y positif = tourne vers sa gauche** ;
- figurine : Z ne sert qu'à pencher pour faire une diagonale (vérifier le côté dans la vue de face).

## 2. Bouger tout le corps

- **Élan, fente, pas en avant :** `c` avance (3e valeur) et `corps` X penche en avant ; les jambes s'écartent (`legL -30`, `legR +25`).
- **Saut :** `c` monte (2e valeur, 150 à 400), jambes presque droites, puis retombée en fente.
- **Tour sur soi :** `corps` Y. Une rotation se lit par le chemin le plus court : **jamais plus de 180° entre deux clés**,
  sinon la figurine repart à l'envers et ça saccade. Pour 1 ou 2 tours : une clé tous les 0,03 à 0,04 s, avec une vitesse
  qui monte puis descend en douceur (voir `coup de katana puissant`, `épée façon 2 coup puissant`).
- **Salto :** `corps` X de 0 à 360, en faisant tourner la figurine autour de ses hanches et non de ses pieds :
  `c = (0, H − H·cos α + saut, −H·sin α + avance)` avec H ≈ 370 (voir `katana façon 2 coup 3`).
- **Diagonale :** pencher toute la figurine sur le côté (`corps` Z ±25) et garder le geste du bras en X.
- `c` revient à 0 à la fin de l'animation : au-delà de 150 à 250 d'avance, la figurine a l'air de glisser en arrière.

## 3. Les armes : c'est le tranchant qui mène

La lame est une plaque dans le plan du bras, perpendiculaire au bras.
- **Façon 1** (épée de chevalier, katana, Excalibur, Zabuza façon 2) : bras pendant = lame devant à l'horizontale,
  `-90` = lame vers le ciel, `-180` = lame vers l'arrière au-dessus de la tête.
- **Façon 2 / prise à l'envers** (chevalier façon 2, katana façon 2, Zabuza façon 1) : bras pendant = lame vers l'arrière,
  `-90` = lame vers le sol, `-180` = lame devant au-dessus de la tête.
- Bras tendu devant (`-90`) et poignet à ±90 : la lame est à plat sur le côté (à vérifier dans la vue de face).

Pour que le tranchant avance (et pas le plat de la lame) :
- **coupe verticale :** le bras bouge en X, poignet à 0 ;
- **coupe horizontale :** lame à plat sur le côté, et c'est **toute la figurine** qui tourne (`corps` Y) ;
- **coupe en diagonale :** toute la figurine penchée (`corps` Z) et le bras en X ;
- **ne jamais tourner le poignet pendant une coupe** : le tourner avant, ou entre deux coupes.

## 4. Rythme

- Armer (lent) → frapper (rapide) → aller plus loin que la cible → revenir.
- **Arme lourde :** armer lentement, rester un instant en haut, chute rapide, la lame va jusqu'au sol,
  le poids entraîne le corps (tour de plus, penché), remise en place lente.
- **Arme légère :** tout plus court, et des bonds en avant.
- Mouvement `linéaire` + clés bien placées. `doux` s'arrête un peu à chaque clé : à éviter quand il y a beaucoup de clés.

## 5. Règles du jeu pour les coups (`Sert à` = Frapper)

- Les dégâts tombent **quand l'arme (ou la main, à mains nues) traverse une figurine** et bouge vite, une fois par figurine et par coup :
  ce que fait la lame dans l'animation compte vraiment (portée, balayage sur le côté, élan derrière).
- `Coup` : rapide (J) ou lourd (L). `Enchaînement` : 1er, 2e, 3e coup… → J plusieurs fois les joue à la suite.
- Avec une arme, en marchant ou en courant, seul le haut du corps joue le coup (torse, tête, bras, mains, arme) et
  la rotation de toute la figurine devient une rotation du torse ; à mains nues, le coup se joue en entier.
- Une animation par façon de tenir l'arme : cocher la bonne (« façon 2 » est souvent tenue à l'envers).

## 6. Exemple : dire bonjour (`bonjour`)

Bras **gauche** levé au-dessus de la tête (`armL -165`, X seulement, la main droite peut tenir une arme),
le coucou = le **poignet** qui tourne (`handL` Y ±40), et toute la figurine qui se balance un peu (`corps` Z ±4).
L'ancienne animation « Wave » du modèle écartait le bras sur le côté : elle ne sert plus que si `bonjour` n'existe pas.

## 7. Vérifier

Regarder l'animation dans l'éditeur en vue **Profil** et **Face**, image par image :
la lame passe-t-elle devant au moment des dégâts ? Les membres ne bougent-ils que dans leur axe ? Pas d'à-coup dans les tours ?
