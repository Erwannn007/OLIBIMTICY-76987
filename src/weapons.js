// Armes : modeles faits dans Blender (assets/source/weapons/<WP_...>/, voir leur asset-brief.md), exportes en GLB
// dans assets/weapons/. Chaque arme se tient par son cylindre de prise (origine du modele = milieu de la plaque).
// Reglage dans l'editeur (#edit, onglet Arme) : distances en milliemes, angles en degres, tailles en %
// (w = epaisseur, h = hauteur, d = longueur de l'arme), colors = { matiere: '#rrggbb' }.
// Copie pour Claude : onglet Arme -> « Copier les armes » = ARMES {...} -> WEAPON_DEFAULTS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// [id, nom affiche, fichier, (arme de base)] : une arme de base en 4e case = meme modele et memes couleurs,
// tenu autrement (autre reglage de position)
export const WEAPONS = [
  ['fusil', "Fusil d'assaut", 'assets/weapons/fusil.glb'],
  ['pistolet', 'Pistolet', 'assets/weapons/pistolet.glb'],
  ['katana', 'Katana', 'assets/weapons/katana.glb'],
  ['katana2', 'Katana (façon 2)', 'assets/weapons/katana.glb', 'katana'],
  ['zabuza', 'Épée de Zabuza', 'assets/weapons/zabuza.glb'],
  ['zabuza2', 'Épée de Zabuza (façon 2)', 'assets/weapons/zabuza.glb', 'zabuza'],
  ['excalibur', 'Excalibur', 'assets/weapons/excalibur.glb'],
  ['chevalier', 'Épée de chevalier', 'assets/weapons/chevalier.glb'],
  ['chevalier2', 'Épée de chevalier (façon 2)', 'assets/weapons/chevalier.glb', 'chevalier'],
  ['sniper', 'Fusil sniper', 'assets/weapons/sniper.glb'],
];
export const weaponBase = (id) => WEAPONS.find((w) => w[0] === id)?.[3] || id;
export const WEAPON_TEMPLATES = {};
export const WEAPON_MATS = {};      // id -> { matiere: materiau partage par toutes les figurines }
export const WEAPON_COLORS0 = {};   // id -> { matiere: couleur d'origine du modele }
// nom lisible d'une matiere : « WP_Katana_Lame » -> « Lame »
export const matLabel = (n) => n.replace(/^WP_[A-Za-z]+_/, '').replace(/^WP_/, '');

export async function loadWeapons(toon) {
  await Promise.all(WEAPONS.filter((w) => !w[3]).map(async ([id, , url]) => {
    try {
      const g = await new GLTFLoader().loadAsync(url);
      const mats = WEAPON_MATS[id] = {}, cols = WEAPON_COLORS0[id] = {};
      g.scene.traverse((o) => {
        if (!o.isMesh) return;
        const n = o.material.name || 'Matière';
        if (!mats[n]) { mats[n] = toon(o.material.color); mats[n].name = n; cols[n] = '#' + o.material.color.getHexString(); }
        o.material = mats[n];
        o.castShadow = true; o.receiveShadow = false;
      });
      WEAPON_TEMPLATES[id] = g.scene;
      applyWeaponColors(id);
    } catch (e) { console.warn('arme non chargée :', id, e); }
  }));
  // autres façons de tenir : elles partagent le modele et les materiaux de l'arme de base
  for (const [id, , , base] of WEAPONS.filter((w) => w[3])) {
    if (!WEAPON_TEMPLATES[base]) continue;
    WEAPON_TEMPLATES[id] = WEAPON_TEMPLATES[base]; WEAPON_MATS[id] = WEAPON_MATS[base]; WEAPON_COLORS0[id] = WEAPON_COLORS0[base];
  }
}

export const WEAPON_ZERO = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, size: 100, w: 100, h: 100, d: 100 };
// position de depart dans la main droite : cylindre vertical dans la main en C, plaque au-dessus du poing,
// canon vers l'avant (face detaillee vers le haut)
export const WEAPON_DEFAULTS = {
  fusil: { x: 4.1, y: 9.5, z: -52.9, rx: -83.5, ry: -180, rz: -90, size: 131 },   // reglage valide le 2026-12-19 (ligne ARMES)
  pistolet: { x: 3.6, y: -0.3, z: 16.2, rx: -91.5, size: 118 },   // reglage valide le 2026-12-19 (ligne ARMES)
  katana: { x: 2.7, y: 6.6, z: 10.7, rx: -87.5, size: 111 },     // facon 1, validee le 2026-12-19
  katana2: { y: 5.9, z: -11.2, rx: 94.5, ry: -150, size: 111 },  // facon 2, validee le 2026-12-19
  zabuza: {},                                                    // facon 1 = position de depart (validee le 2026-12-19)
  zabuza2: { y: 4.2, z: 56.9, rx: -90, size: 201 },              // facon 2, validee le 2026-12-19
  excalibur: { y: 3.3, z: 17.4, rx: -90, size: 124, colors: { WP_Excalibur_Or: '#e6b400', WP_Excalibur_Gemmes: '#ff0000' } },   // validee le 2026-12-19
  chevalier: { z: 11.2, rx: -91, size: 111, colors: { WP_EpeeChevalier_Or: '#b3b3b3' } },   // facon 1, validee le 2026-12-19
  chevalier2: { y: 7.1, z: 1.2, rx: 89.5, size: 111 },           // facon 2 (couleurs de la facon 1), validee le 2026-12-19
  sniper: { y: 5.1, z: -8.2, rx: 90, rz: -180, size: 118 },     // valide le 2026-12-19
};
export const WEAPON_KEY = 'olibimticy.weapons';
export const WEAPON_TUNE = JSON.parse(localStorage.getItem(WEAPON_KEY) || 'null') || {};
export const weaponDefault = (id) => ({ ...WEAPON_ZERO, ...WEAPON_DEFAULTS[id] });
export const weaponTune = (id) => ({ ...weaponDefault(id), ...WEAPON_TUNE[id] });
// couleurs : communes a toutes les figurines (materiaux partages)
export function applyWeaponColors(id) {
  const c = weaponTune(weaponBase(id)).colors || {};   // une autre façon de tenir garde les couleurs de l'arme de base
  for (const [n, m] of Object.entries(WEAPON_MATS[id] || {})) m.color.set(c[n] || WEAPON_COLORS0[id][n]);
  for (const cid of Object.keys(CUSTOM_TPL)) paintCustom(cid);   // les armes creees gardent les couleurs non choisies du modele
}

// ----------------------------------------------------------------------------- armes creees (catalogue du jeu)
// Une arme creee = un modele de WEAPONS (sa façon de tenir comprise) + un nom + ses couleurs + une taille en %.
// def = { id: 'c_xxxx', name, base, colors: { matiere: '#rrggbb' }, size }. Sauvegardees avec la partie (main.js).
export const CUSTOM = {};
const CUSTOM_TPL = {};   // id -> { tpl, mats, base } : modele avec ses propres materiaux (partages par ses copies)
export const isCustom = (id) => !!CUSTOM[id];
export const weaponExists = (id) => !!(CUSTOM[id] || WEAPONS.some((w) => w[0] === id));
export const weaponName = (id) => CUSTOM[id]?.name || WEAPONS.find((w) => w[0] === id)?.[1] || id;
// arme dont on prend le modele et les matieres
export const weaponModel = (id) => weaponBase(CUSTOM[id]?.base || id);
// couleurs actuelles d'une arme (de base ou creee) : { matiere: '#rrggbb' }
export function weaponColors(id) {
  const b = weaponModel(id), out = {};
  for (const [n, m] of Object.entries(WEAPON_MATS[b] || {})) out[n] = '#' + m.color.getHexString();
  if (CUSTOM[id]) Object.assign(out, CUSTOM[id].colors || {});
  return out;
}
function paintCustom(id) {
  const d = CUSTOM[id], c = CUSTOM_TPL[id];
  if (!d || !c) return;
  for (const [n, m] of Object.entries(c.mats)) m.color.set(d.colors?.[n] || '#' + WEAPON_MATS[c.base][n].color.getHexString());
}
// modele a cloner pour une arme (de base ou creee)
export function weaponTemplate(id) {
  const d = CUSTOM[id];
  if (!d) return WEAPON_TEMPLATES[id];
  const b = weaponBase(d.base);
  if (!WEAPON_TEMPLATES[b]) return null;
  let c = CUSTOM_TPL[id];
  if (!c || c.base !== b) {
    const mats = {}, tpl = WEAPON_TEMPLATES[b].clone(true);
    tpl.traverse((o) => { if (o.isMesh) { const n = o.material.name; mats[n] ||= o.material.clone(); o.material = mats[n]; } });
    c = CUSTOM_TPL[id] = { tpl, mats, base: b };
  }
  paintCustom(id);
  return c.tpl;
}
// reglage dans la main : celui de la façon de tenir choisie, taille multipliee par celle de l'arme creee
export function weaponGrip(id) {
  const d = CUSTOM[id];
  if (!d) return weaponTune(id);
  const T = weaponTune(d.base);
  return { ...T, size: T.size * (d.size || 100) / 100 };
}
export function setCustom(def) {
  const old = CUSTOM[def.id];
  CUSTOM[def.id] = def;
  if (old && weaponBase(old.base) !== weaponBase(def.base)) delete CUSTOM_TPL[def.id];
  paintCustom(def.id);
}
export function deleteCustom(id) { delete CUSTOM[id]; delete CUSTOM_TPL[id]; }
