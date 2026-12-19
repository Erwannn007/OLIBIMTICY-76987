ASSET      WP_FusilAssaut — fusil d'assaut jouet (impression 3D noire de l'utilisateur)
CATEGORY   weapon, arme d'épaule rigide (aucune pièce mobile)
VIEWS      ref/photo_cote_droit.png : profil droit, canon à droite, caméra basse (élévation ~10°), focale de téléphone ~28 mm,
             objet de x 68 à 494 px (426 px), haut 184 px, bas de la poignée ~300 px (ombre jusqu'à 319). Sert aux PROPORTIONS.
           ref/photo_cote_gauche.png : profil gauche, canon à gauche, caméra haute (~35°), perspective forte (bout de crosse plus proche).
             Sert aux DÉTAILS seulement (3 trous ovales du garde-main, bosse de visée, guidon, canon fin).
SCALE      Unité = unité du jeu (figurine ≈ 1,0 de haut ; trou de la main en C ≈ 0,035 de diamètre).
           Longueur totale L = 0,46 (# inferred : arme d'épaule ≈ moitié de la figurine, comme un vrai fusil sur un humain).
           Contrôle : poignée 0,08 L = 0,037 ≈ trou de la main 0,035 → la poignée rentre dans la main.
PROPORTIONS (mesurées sur photo_cote_droit, en fraction de L, de la plaque de crosse vers la bouche du canon)
           P1 crosse 0 → 0,31, hauteur 0,12
           P2 boîtier 0,31 → 0,54, hauteur 0,165
           P3 poignée 0,40 → 0,51 (largeur 0,08 de long), descend de 0,10 sous le boîtier
           P4 garde-main 0,54 → 0,91, hauteur 0,12
           P5 canon 0,91 → 1,0, diamètre 0,03
           P6 bosse de visée arrière 0,37 → 0,44, haut +0,04 au-dessus du boîtier
           P7 guidon à 0,86, haut +0,045 au-dessus du garde-main
           P8 hauteur totale / L = 0,27
SILHOUETTE 1) canon fin qui dépasse  2) bosse de visée sur le boîtier  3) poignée verticale sous le boîtier
           4) crosse en marches  5) garde-main long avec 3 trous ovales
PARTS      tous rigides, un seul objet à l'export : Crosse, Boitier, Poignee, GardeMain, Canon, Visee, Guidon.
           Origine = centre de la poignée (là où la main serre). +Y vers la bouche du canon, +Z vers le haut.
MATERIALS  plastique noir mat (couleur 0,05 ; rugosité 0,7) ; canon légèrement plus clair (gris 0,12) pour lire la silhouette.
ARTICULATION aucune. Sockets : SOCKET_grip (centre poignée), SOCKET_muzzle (bout du canon).
INFERRED   épaisseur (largeur en X) = 0,05 L, les photos ne montrent pas le dessus de face ;
           le côté droit répète le côté gauche (3 trous ovales des deux côtés) ;
           dessous de la crosse plat ; longueur réelle L (aucune échelle sur la photo).
TARGET     three.js (GLB), vue iso du jeu ; budget « small prop » < 1 500 triangles, 1 matériau ;
           l'arme fait ~25 px à l'écran → --gameplay-px 32.
