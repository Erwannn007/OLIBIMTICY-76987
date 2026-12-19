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

// animations validees (ligne ANIMS collee telle quelle) ; visees pistolet / sniper / fusil d'assaut et coups de poing (rapide / lourd) valides le 2026-12-19 ; coups d'epee de chevalier (simple + puissant) valides le 2026-12-19
export const SAVED_ANIMS = [{"name":"sprint","dur":5,"loop":false,"ease":"lineaire","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.7,"r":{"hips":[0,0,0],"spine":[-75,0,0],"head":[0,0,0],"armL":[74,0,0],"armR":[75,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]}]},{"name":"type de course 1","dur":2,"loop":true,"ease":"doux","run":true,"keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[60,0,0],"armR":[63,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[53,0,0],"legR":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.4,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[67,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-22,0,0],"legR":[50,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.7,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[62,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[50,0,0],"legR":[-49,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.978,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-39,0,0],"legR":[50,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1.288,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[71,0,0],"armR":[65,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[40,0,0],"legR":[-40,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1.6,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[65,0,0],"armR":[60,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[-39,0,0],"legR":[52,0,0]},"p":[0,0],"w":[0,0,0]},{"t":2,"r":{"hips":[0,0,0],"spine":[29,0,0],"head":[0,0,0],"armL":[72,0,0],"armR":[65,0,0],"handL":[0,47,0],"handR":[0,-34,0],"legL":[38,0,0],"legR":[-38,0,0]},"p":[0,0],"w":[0,0,0]}]},{"name":"type de course 2","dur":0.65,"loop":true,"ease":"doux","run":true,"keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[54,0,0],"armR":[-52,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-33,0,0],"legR":[30,0,0]},"p":[0,0]},{"t":0.15,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-44,0,0],"armR":[46,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[27,0,0],"legR":[-33,0,0]},"p":[0,0]},{"t":0.325,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[52,0,0],"armR":[-60,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[33,0,0]},"p":[0,0]},{"t":0.5,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-44,0,0],"armR":[46,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[27,0,0],"legR":[-33,0,0]},"p":[0,0]}]},{"name":"vise au pistolet","dur":0.3,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.3,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]}],"armes":["pistolet"],"arme":"pistolet","type":"viser"},{"name":"vise au sniper","dur":1,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":1,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,-180]},"p":[0,0],"w":[0,0,0]}],"armes":["sniper"],"arme":"sniper","type":"viser"},{"name":"vise au fusil d'assaut","dur":0.3,"loop":false,"ease":"doux","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,-40,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0]},{"t":0.3,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[-90,0,3],"handL":[0,0,0],"handR":[0,-40,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[8,-7,-180]},"p":[0,0],"w":[0,0,0]}],"armes":["fusil"],"arme":"fusil","type":"viser"},{"name":"coup de poing lourd","dur":0.3,"loop":true,"ease":"lineaire","keys":[{"t":0,"r":{"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"corps":[11,65,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.05,"r":{"corps":[11,-23,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.15,"r":{"corps":[11,-54,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.2,"r":{"corps":[11,3,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]},{"t":0.25,"r":{"corps":[11,50,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[-86,0,0],"armR":[-86,0,0],"handL":[0,-39,0],"handR":[0,39,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,39.5,0]}],"type":"frapper","armes":["mains"],"force":"lourd","degats":25},{"name":"coup d'épée","dur":0.5,"loop":false,"ease":"doux","type":"frapper","force":"rapide","degats":15,"armes":["chevalier"],"arme":"chevalier","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.15,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[-6,0,0],"head":[0,0,0],"armL":[-20,0,0],"armR":[-165,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[8,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.25,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[12,0,0],"head":[0,0,0],"armL":[25,0,0],"armR":[-35,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-22,0,0],"legR":[14,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.35,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[14,0,0],"head":[0,0,0],"armL":[25,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-22,0,0],"legR":[14,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.5,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]},{"name":"coup d'épée puissant","dur":0.9,"loop":false,"ease":"doux","type":"frapper","force":"lourd","degats":30,"armes":["chevalier"],"arme":"chevalier","keys":[{"t":0,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]},{"t":0.28,"r":{"corps":[-10,40,0],"hips":[0,0,0],"spine":[-8,0,0],"head":[0,-25,0],"armL":[-70,0,0],"armR":[-200,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-12,0,0],"legR":[18,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,35,-40]},{"t":0.36,"r":{"corps":[4,15,0],"hips":[0,0,0],"spine":[-4,0,0],"head":[0,-12,0],"armL":[-50,0,0],"armR":[-195,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-30,0,0],"legR":[25,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,70,40]},{"t":0.45,"r":{"corps":[12,-10,0],"hips":[0,0,0],"spine":[10,0,0],"head":[0,8,0],"armL":[45,0,0],"armR":[-40,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,20,140]},{"t":0.6,"r":{"corps":[14,-15,0],"hips":[0,0,0],"spine":[12,0,0],"head":[0,10,0],"armL":[45,0,0],"armR":[-5,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[-35,0,0],"legR":[30,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,15,150]},{"t":0.9,"r":{"corps":[0,0,0],"hips":[0,0,0],"spine":[0,0,0],"head":[0,0,0],"armL":[0,0,0],"armR":[0,0,0],"handL":[0,0,0],"handR":[0,0,0],"legL":[0,0,0],"legR":[0,0,0],"arme":[0,0,0]},"p":[0,0],"w":[0,0,0],"c":[0,0,0]}]}];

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
