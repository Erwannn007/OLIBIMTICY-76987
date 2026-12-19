// Animations faites a la main dans l'editeur (#anim) : format, sauvegarde et conversion en AnimationClip three.js.
//
// Une animation : { name, dur (s), loop (bool), ease ('doux' | 'lineaire'), run (bool : type de course, choisi
//   dans le createur et joue quand on court avec Maj, sinon c'est un geste), keys: [{ t, r: { os: [x, y, z] }, p: [y, z] }] }
//   r = rotations en degres dans le repere du parent (X = bascule, Y = tourner, Z = pencher)
//   p = decalage du bassin en milliemes (monter / avancer)
//   r.corps = rotation de toute la figurine autour de ses pieds, c = son deplacement en milliemes [x, y, z]
//   (gauche / droite, monter, avancer) : pour les mouvements de tout le corps (fente, saut, vrille...)
//   type : 'viser' | 'frapper' (combat, joue avec les armes cochees), sinon geste ou course (run) ;
//   force : 'rapide' (J) | 'lourd' (L) pour « frapper », degats = points de vie retires a la figurine touchee ;
//   armes : ids de WEAPONS (et 'mains' = mains nues) avec lesquels l'animation de combat se joue ;
//   arme : l'arme tenue dans la main droite pendant l'animation (id de WEAPONS, facultatif) ;
//   r.arme = rotation de l'arme dans la main, w = son decalage en milliemes [x, y, z]
import * as THREE from 'three';

export const BONES = [
  ['corps', 'Toute la figurine'], ['hips', 'Bassin'], ['spine', 'Torse'], ['head', 'Tête'],
  ['armL', 'Bras G'], ['armR', 'Bras D'], ['handL', 'Main G'], ['handR', 'Main D'],
  ['legL', 'Jambe G'], ['legR', 'Jambe D'], ['arme', 'Arme'],
];
export const MIRROR = { armL: 'armR', armR: 'armL', handL: 'handR', handR: 'handL', legL: 'legR', legR: 'legL' };
export const BUILTIN = ['Idle', 'Walk', 'Run', 'Wave', 'Jump', 'Sit'];
export const ANIM_TYPES = [['geste', 'Geste (barre des gestes)'], ['course', 'Course (Maj)'], ['viser', 'Viser (tenir K)'], ['frapper', 'Frapper (J / L)']];
export const animType = (a) => a.type || (a.run ? 'course' : 'geste');

// animations validees (ligne ANIMS collee telle quelle) ; visees pistolet / sniper / fusil d'assaut et coups de poing (rapide / lourd) valides le 2026-12-19 ; coups d'epee de chevalier et de katana (simple + puissant) valides le 2026-12-19
export const SAVED_ANIMS = [{"name":"sprint","dur":5,"loop":false,"ease":"lineaire","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.7,"r":{"hips":[0,0,0],"spine":[-75,0,0],"head":[0,0,0],"armL":[74,0,0],"armR":[75,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]}]},{"name":"type de course 1","dur":2,"loop":true,"ease":"doux","run":true,"keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[60,0,0],"armR":[63,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[53,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.4,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[67,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-22,0,0],"legR":[50,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.7,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[62,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[50,0,0],"legR":[-49,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.978,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-39,0,0],"legR":[50,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1.288,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[71,0,0],"armR":[65,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[40,0,0],"legR":[-40,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1.6,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-39,0,0],"legR":[52,0,0]},"p":[0,0],"w":[0,0,0]},{"t":2,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[72,0,0],"armR":[65,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[38,0,0],"legR":[-38,0,0]},"p":[0,0],"w":[0,0,0]}]},{"name":"type de course 2","dur":0.65,"loop":true,"ease":"doux","run":true,"keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[54,0,0],"armR":[-52,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-33,0,0],"legR":[30,0,0]},"p":[0,0]},{"t":0.15,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-44,0,0],"armR":[46,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[27,0,0],"legR":[-33,0,0]},"p":[0,0]},{"t":0.325,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[52,0,0],"armR":[-60,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[33,0,0]},"p":[0,0]},{"t":0.5,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-44,0,0],"armR":[46,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[27,0,0],"legR":[-33,0,0]},"p":[0,0]}]},{"name":"vise au pistolet","dur":0.3,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.3,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]}],"armes":["pistolet"],"arme":"pistolet","type":"viser"},{"name":"vise au sniper","dur":1,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,-180]},"p":[0,0],"w":[0,0,0]}],"armes":["sniper"],"arme":"sniper","type":"viser"},{"name":"vise au fusil d'assaut","dur":0.3,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,-40,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.3,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,3],"handL":[0,0,0],"handR":[0,-40,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[8,-7,-180]},"p":[0,0],"w":[0,0,0]}],"armes":["fusil"],"arme":"fusil","type":"viser"},{"name":"coup de poing lourd","dur":0.3,"loop":true,"ease":"lineaire","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"corps":[11,65,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.05,"r":{"corps":[11,-23,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.15,"r":{"corps":[11,-54,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.2,"r":{"corps":[11,3,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.25,"r":{"corps":[11,50,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]}],"type":"frapper","armes":["mains"],"force":"lourd","degats":25},{"name":"coup d'épée","dur":0.5,"loop":false,"ease":"doux","type":"frapper","force":"rapide","degats":15,"armes":["chevalier"],"arme":"chevalier","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.15,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[-6,0,0],"head":[0,0,0],"armL":[-20,0,0],"armR":[-165,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[8,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.25,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[12,0,0],"head":[0,0,0],"armL":[25,0,0],"armR":[-35,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-22,0,0],"legR":[14,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.35,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[14,0,0],"head":[0,0,0],"armL":[25,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-22,0,0],"legR":[14,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.5,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]},{"name":"coup d'épée puissant","dur":0.9,"loop":false,"ease":"doux","type":"frapper","force":"lourd","degats":30,"armes":["chevalier"],"arme":"chevalier","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.28,"r":{"corps":[-10,40,0],"hips":[0,0,0],"spine":[-8,0,0],"head":[0,-25,0],"armL":[-70,0,0],"armR":[-200,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-12,0,0],"legR":[18,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,35,-40]},{"t":0.36,"r":{"corps":[4,15,0],"hips":[0,0,0],"spine":[-4,0,0],"head":[0,-12,0],"armL":[-50,0,0],"armR":[-195,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-30,0,0],"legR":[25,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,70,40]},{"t":0.45,"r":{"corps":[12,-10,0],"hips":[0,0,0],"spine":[10,0,0],"head":[0,8,0],"armL":[45,0,0],"armR":[-40,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,20,140]},{"t":0.6,"r":{"corps":[14,-15,0],"hips":[0,0,0],"spine":[12,0,0],"head":[0,10,0],"armL":[45,0,0],"armR":[-5,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,15,150]},{"t":0.9,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]},{"name":"coup de katana","dur":0.55,"loop":false,"ease":"lineaire","type":"frapper","force":"rapide","degats":12,"armes":["katana"],"arme":"katana","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.1,"r":{"corps":[-4,-25,0],"hips":[0,0,0],"spine":[-3,0,0],"head":[0,0,0],"armL":[-30,0,0],"armR":[-70,0,0],"handL":[0,0,0],"handR":[0,-70,0],"legL":[-8,0,0],"legR":[10,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,-10]},{"t":0.18,"r":{"corps":[-10,-50,0],"hips":[0,0,0],"spine":[-6,0,0],"head":[0,0,0],"armL":[-60,0,0],"armR":[-95,0,0],"handL":[0,0,0],"handR":[0,-90,0],"legL":[-15,0,0],"legR":[18,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,-25]},{"t":0.22,"r":{"corps":[0,10,0],"hips":[0,0,0],"spine":[4,0,0],"head":[0,0,0],"armL":[-20,0,0],"armR":[-92,0,0],"handL":[0,0,0],"handR":[0,-90,0],"legL":[-25,0,0],"legR":[22,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,10,40]},{"t":0.275,"r":{"corps":[15,90,0],"hips":[0,0,0],"spine":[10,0,0],"head":[0,-30,0],"armL":[30,0,0],"armR":[-88,0,0],"handL":[0,0,0],"handR":[0,-90,0],"legL":[-32,0,0],"legR":[28,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,20,110]},{"t":0.33,"r":{"corps":[24,160,0],"hips":[0,0,0],"spine":[14,0,0],"head":[0,-40,0],"armL":[40,0,0],"armR":[-70,0,0],"handL":[0,0,0],"handR":[0,-80,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,5,140]},{"t":0.4,"r":{"corps":[24,165,0],"hips":[0,0,0],"spine":[14,0,0],"head":[0,-40,0],"armL":[40,0,0],"armR":[-65,0,0],"handL":[0,0,0],"handR":[0,-80,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,145]},{"t":0.55,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]},{"name":"coup de katana puissant","dur":1.64,"loop":false,"ease":"lineaire","type":"frapper","force":"lourd","degats":28,"armes":["katana"],"arme":"katana","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.15,"r":{"corps":[-3,-30,0],"hips":[0,0,0],"spine":[10,0,0],"head":[0,0,0],"armL":[-40,0,0],"armR":[-70,0,0],"handL":[0,0,0],"handR":[0,-60,0],"legL":[-20,0,0],"legR":[20,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.35,"r":{"corps":[-8,-70,0],"hips":[0,0,0],"spine":[22,0,0],"head":[0,0,0],"armL":[-80,0,0],"armR":[-95,0,0],"handL":[0,0,0],"handR":[0,-90,0],"legL":[-40,0,0],"legR":[35,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,-14]},{"t":0.55,"r":{"corps":[-10.0,-75.0,0.0],"hips":[0.0,0.0,0.0],"spine":[24.0,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[-85.0,0.0,0.0],"armR":[-95.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-42.0,0.0,0.0],"legR":[36.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,0.0,-16.0]},{"t":0.58,"r":{"corps":[-2.4,-72.9,0.0],"hips":[0.0,0.0,0.0],"spine":[16.7,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[-51.9,0.0,0.0],"armR":[-93.4,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-38.3,0.0,0.0],"legR":[32.1,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,7.6,10.1]},{"t":0.61,"r":{"corps":[8.5,-59.7,0.0],"hips":[0.0,0.0,0.0],"spine":[11.4,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[-5.8,0.0,0.0],"armR":[-91.5,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-33.7,0.0,0.0],"legR":[30.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,17.7,47.2]},{"t":0.64,"r":{"corps":[18.9,-29.0,0.0],"hips":[0.0,0.0,0.0],"spine":[10.5,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[35.8,0.0,0.0],"armR":[-90.1,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-30.3,0.0,0.0],"legR":[30.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,26.0,81.5]},{"t":0.67,"r":{"corps":[16.5,21.9,0.0],"hips":[0.0,0.0,0.0],"spine":[7.8,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[36.5,0.0,0.0],"armR":[-90.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-37.0,0.0,0.0],"legR":[23.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,50.9,102.1]},{"t":0.7,"r":{"corps":[10.0,91.9,0.0],"hips":[0.0,0.0,0.0],"spine":[5.0,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[30.0,0.0,0.0],"armR":[-90.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-50.0,0.0,0.0],"legR":[10.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,80.0,117.0]},{"t":0.73,"r":{"corps":[19.2,177.4,0.0],"hips":[0.0,0.0,0.0],"spine":[7.5,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[36.5,0.0,0.0],"armR":[-87.9,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-90.0,0.0],"legL":[-37.0,0.0,0.0],"legR":[22.1,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,70.7,135.3]},{"t":0.76,"r":{"corps":[25.7,273.0,0.0],"hips":[0.0,0.0,0.0],"spine":[11.1,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[40.0,0.0,0.0],"armR":[-82.9,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-89.4,0.0],"legL":[-30.6,0.0,0.0],"legR":[31.1,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,53.7,146.4]},{"t":0.79,"r":{"corps":[27.4,372.0,0.0],"hips":[0.0,0.0,0.0],"spine":[14.8,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[40.0,0.0,0.0],"armR":[-71.9,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-83.9,0.0],"legL":[-37.3,0.0,0.0],"legR":[33.2,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,27.8,152.0]},{"t":0.82,"r":{"corps":[28.0,467.6,0.0],"hips":[0.0,0.0,0.0],"spine":[18.0,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[40.0,0.0,0.0],"armR":[-60.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-80.0,0.0],"legL":[-45.0,0.0,0.0],"legR":[35.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,10.0,155.0]},{"t":0.85,"r":{"corps":[26.7,553.1,0.0],"hips":[0.0,0.0,0.0],"spine":[20.3,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[37.8,0.0,0.0],"armR":[-49.8,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-84.3,0.0],"legL":[-50.9,0.0,0.0],"legR":[38.4,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,5.1,156.4]},{"t":0.88,"r":{"corps":[23.8,623.1,0.0],"hips":[0.0,0.0,0.0],"spine":[22.4,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[33.5,0.0,0.0],"armR":[-39.9,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-93.0,0.0],"legL":[-56.4,0.0,0.0],"legR":[42.3,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,1.8,157.4]},{"t":0.91,"r":{"corps":[20.8,674.0,0.0],"hips":[0.0,0.0,0.0],"spine":[23.7,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[30.3,0.0,0.0],"armR":[-32.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-99.4,0.0],"legL":[-59.7,0.0,0.0],"legR":[44.8,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,0.1,158.0]},{"t":0.94,"r":{"corps":[18.4,704.7,0.0],"hips":[0.0,0.0,0.0],"spine":[24.4,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[30.0,0.0,0.0],"armR":[-26.5,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-100.0,0.0],"legL":[-60.0,0.0,0.0],"legR":[45.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,0.0,158.0]},{"t":0.97,"r":{"corps":[16.1,717.9,0.0],"hips":[0.0,0.0,0.0],"spine":[24.8,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[30.0,0.0,0.0],"armR":[-21.9,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-100.0,0.0],"legL":[-60.0,0.0,0.0],"legR":[45.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,0.0,158.0]},{"t":1.0,"r":{"corps":[15.0,720.0,0.0],"hips":[0.0,0.0,0.0],"spine":[25.0,0.0,0.0],"head":[0.0,0.0,0.0],"armL":[30.0,0.0,0.0],"armR":[-20.0,0.0,0.0],"handL":[0.0,0.0,0.0],"handR":[0.0,-100.0,0.0],"legL":[-60.0,0.0,0.0],"legR":[45.0,0.0,0.0],"arme":[0.0,0.0,0.0]},"p":[0,0],"w":[0,0,0],"c":[0.0,0.0,158.0]},{"t":1.39,"r":{"corps":[15,720,0],"hips":[0,0,0],"spine":[25,0,0],"head":[0,0,0],"armL":[30,0,0],"armR":[-20,0,0],"handL":[0,0,0],"handR":[0,-100,0],"legL":[-60,0,0],"legR":[45,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,158]},{"t":1.64,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]}];

const KEY = 'olibimticy.anims';
// liste de travail : celle de l'appareil si elle existe (l'editeur l'enregistre), sinon les animations validees,
// plus les validees que l'appareil ne connait pas encore
// animations retirees du jeu a la demande de l'utilisateur : enlevees une fois des copies d'appareil
// (s'il en recree une du meme nom ensuite, elle est gardee)
const RETIRED = ['coup de poing'];   // 2026-12-19 : le coup de poing lourd est le seul coup
const RETIRED_KEY = KEY + '.retired';
export function loadAnims() {
  const local = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (!local) return structuredClone(SAVED_ANIMS);
  const done = new Set(JSON.parse(localStorage.getItem(RETIRED_KEY) || '[]'));
  const todo = RETIRED.filter((n) => !done.has(n));
  if (todo.length) {
    local.list = local.list.filter((a) => !todo.includes(a.name));
    localStorage.setItem(KEY, JSON.stringify(local));
    localStorage.setItem(RETIRED_KEY, JSON.stringify([...done, ...todo]));
  }
  const gone = new Set(local.deleted || []);
  const list = local.list;
  for (const a of SAVED_ANIMS) if (!gone.has(a.name) && !list.some((b) => b.name === a.name)) list.push(structuredClone(a));
    // copie de l'appareil d'avant la case « type de course » : remplacee par la version validee
  for (const a of SAVED_ANIMS) { const i = list.findIndex((x) => x.name === a.name); if (i >= 0 && list[i].run === undefined && a.run) list[i] = structuredClone(a); }
  // copie de l'appareil d'avant la case « Coup » (rapide / lourd) : on reprend le coup et les degats valides
  // copie de l'appareil d'avant « Sert à » / les cases d'armes / « Coup » : on reprend ces reglages valides
  for (const a of SAVED_ANIMS) {
    const x = list.find((y) => y.name === a.name); if (!x) continue;
    if (a.type && !x.type) { x.type = a.type; x.armes ??= a.armes && [...a.armes]; }
    if (a.type === 'frapper' && x.type === 'frapper' && !x.armes?.length) x.armes = [...(a.armes || [])];
    if (a.force && !x.force) { x.force = a.force; x.degats ??= a.degats; }
  }
  return list;
}
export function saveAnims(list, deleted = []) {
  const prev = JSON.parse(localStorage.getItem(KEY) || 'null');
  const del = new Set([...(prev?.deleted || []), ...deleted]);
  for (const a of list) del.delete(a.name);
  localStorage.setItem(KEY, JSON.stringify({ list, deleted: [...del] }));
  dispatchEvent(new Event('olibimticy-anims'));   // le jeu reprend les animations tout de suite
}

export const emptyPose = () => ({ r: Object.fromEntries(BONES.map(([b]) => [b, [0, 0, 0]])), p: [0, 0], w: [0, 0, 0], c: [0, 0, 0] });
// position / rotation de repos de la figurine entiere (racine du modele, nommee « corps » dans figure.js)
export const CORPS_REST = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
export function newAnim(name) {
  return { name, dur: 1, loop: false, ease: 'doux', keys: [{ t: 0, ...emptyPose() }, { t: 1, ...emptyPose() }] };
}

const ease = (k, mode) => (mode === 'lineaire' ? k : k * k * (3 - 2 * k));
const D = THREE.MathUtils.degToRad;

// pose interpolee a l'instant t (rotations en quaternions, bassin en vecteur)
export function poseAt(anim, t) {
  const keys = [...anim.keys].sort((a, b) => a.t - b.t);
  if (anim.loop && keys.length && keys[keys.length - 1].t < anim.dur) keys.push({ ...keys[0], t: anim.dur });
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1].t <= t) i++;
  const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
  const k = b.t > a.t ? ease(THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1), anim.ease) : 0;
  const out = { q: {}, p: [0, 0], w: [0, 0, 0], c: [0, 0, 0] };
  for (const [bone] of BONES) {
    const ra = a.r[bone] || [0, 0, 0], rb = b.r[bone] || [0, 0, 0];
    const qa = new THREE.Quaternion().setFromEuler(new THREE.Euler(D(ra[0]), D(ra[1]), D(ra[2])));
    const qb = new THREE.Quaternion().setFromEuler(new THREE.Euler(D(rb[0]), D(rb[1]), D(rb[2])));
    out.q[bone] = qa.slerp(qb, k);
  }
  const pa = a.p || [0, 0], pb = b.p || [0, 0];
  out.p = [pa[0] + (pb[0] - pa[0]) * k, pa[1] + (pb[1] - pa[1]) * k];
  const wa = a.w || [0, 0, 0], wb = b.w || [0, 0, 0];
  out.w = wa.map((v, i) => v + (wb[i] - v) * k);
  const ca = a.c || [0, 0, 0], cb = b.c || [0, 0, 0];
  out.c = ca.map((v, i) => v + (cb[i] - v) * k);
  return out;
}

// clip echantillonne a 30 images/s : toutes les articulations ont une piste, pour qu'aucune ne reste figee
// dans la pose de l'animation precedente
export function buildClip(anim, hipsRest) {
  const n = Math.max(2, Math.round(anim.dur * 30) + 1);
  const times = [], rot = Object.fromEntries(BONES.map(([b]) => [b, []])), pos = [], wpos = [], cpos = [];
  for (let i = 0; i < n; i++) {
    const t = (anim.dur * i) / (n - 1);
    const P = poseAt(anim, t);
    times.push(t);
    P.q.corps.premultiply(CORPS_REST.q);
    for (const [b] of BONES) rot[b].push(...P.q[b].toArray());
    cpos.push(CORPS_REST.p.x + P.c[0] * 0.001, CORPS_REST.p.y + P.c[1] * 0.001, CORPS_REST.p.z + P.c[2] * 0.001);
    pos.push(hipsRest.x, hipsRest.y + P.p[0] * 0.001, hipsRest.z + P.p[1] * 0.001);
    wpos.push(...P.w.map((v) => v * 0.001));
  }
  const tracks = BONES.map(([b]) => new THREE.QuaternionKeyframeTrack(`${b}.quaternion`, times, rot[b]));
  tracks.push(new THREE.VectorKeyframeTrack('hips.position', times, pos));
  tracks.push(new THREE.VectorKeyframeTrack('arme.position', times, wpos));
  tracks.push(new THREE.VectorKeyframeTrack('corps.position', times, cpos));
  return new THREE.AnimationClip(anim.name, anim.dur, tracks);
}

// lit une animation du jeu (clip du GLB) et en fait des cles modifiables, une tous les `step` secondes
export function clipToAnim(clip, name, hipsRest, step = 0.2) {
  const it = {};
  for (const tr of clip.tracks) it[tr.name] = tr.createInterpolant();
  const n = Math.max(1, Math.round(clip.duration / step));
  const keys = [];
  for (let i = 0; i <= n; i++) {
    const t = +((clip.duration * i) / n).toFixed(3);
    const k = { t, ...emptyPose() };
    for (const [b] of BONES) {
      const f = it[`${b}.quaternion`];
      if (!f) continue;
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().fromArray(f.evaluate(t)));
      k.r[b] = [e.x, e.y, e.z].map((v) => +THREE.MathUtils.radToDeg(v).toFixed(1));
    }
    const hp = it['hips.position'];
    if (hp) { const v = hp.evaluate(t); k.p = [+((v[1] - hipsRest.y) * 1000).toFixed(1), +((v[2] - hipsRest.z) * 1000).toFixed(1)]; }
    keys.push(k);
  }
  return { name, dur: +clip.duration.toFixed(3), loop: clip.name !== 'Wave' && clip.name !== 'Jump', ease: 'lineaire', keys };
}
