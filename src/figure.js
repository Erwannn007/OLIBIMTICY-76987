// Une figurine : clone du modele Blender (assets/figure.glb) + apparence + animations.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drawFace, drawTorso, registerParts, registerRuns } from './look.js';
import { wornClothing, drawTop, drawBottom, sculptData } from './clothes.js';
import { loadAnims, buildClip, BUILTIN, animType, CORPS_REST } from './anims.js';
import { WEAPONS, WEAPON_TUNE, WEAPON_KEY, weaponTune, loadWeapons, applyWeaponColors, weaponTemplate, weaponGrip, weaponBase, CUSTOM } from './weapons.js';

let TEMPLATE = null;
let CLIPS = [];
export let HIPS_REST = null;
export let GESTURES = [];
export let RUN_STYLES = [];
export let COMBAT = [];       // animations « viser » / « frapper » (avec les armes cochees dans l'editeur)
const HOLD = new Set();       // « viser » sans boucle : la pose de fin reste tant qu'on vise   // types de course faits dans l'editeur (choisis dans le createur, onglet Style)

let BASE_CLIPS = [];
const CUSTOM_ONCE = new Set();
// animations faites dans l'editeur : relues au chargement, et des que l'editeur en enregistre (sans recharger la page)
function loadCustomAnims() {
  const custom = loadAnims().filter((a) => !BUILTIN.includes(a.name) && a.keys.length);
  GESTURES = custom.filter((a) => animType(a) === 'geste');
  RUN_STYLES = custom.filter((a) => animType(a) === 'course');
  COMBAT = custom.filter((a) => ['viser', 'frapper'].includes(animType(a)));
  registerRuns(RUN_STYLES.map((a) => a.name));
  for (const n of CUSTOM_ONCE) ONCE.delete(n);
  CUSTOM_ONCE.clear(); HOLD.clear();
  CLIPS = [...BASE_CLIPS];
  for (const a of custom) {
    CLIPS.push(buildClip(a, HIPS_REST));
    const t = animType(a);
    if (t === 'frapper' || (t === 'geste' && !a.loop)) { ONCE.add(a.name); CUSTOM_ONCE.add(a.name); }
    if (t === 'viser' && !a.loop) HOLD.add(a.name);
  }
}
let animT = 0;
addEventListener('olibimticy-anims', () => {
  clearTimeout(animT);
  animT = setTimeout(() => { if (!HIPS_REST) return; loadCustomAnims(); for (const f of ALL) f.setupActions(); }, 250);
});

export async function loadFigureAsset(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  TEMPLATE = gltf.scene;
  CLIPS = gltf.animations;
  // animations faites dans l'editeur (#anim) : gestes du joueur
  HIPS_REST = TEMPLATE.getObjectByName('hips').position.clone();
  // racine du modele = « corps » : les animations de l'editeur peuvent bouger toute la figurine ; les animations
  // du GLB la gardent au repos (sinon elle resterait decalee apres une animation qui l'a bougee)
  TEMPLATE.name = 'corps';
  CORPS_REST.p.copy(TEMPLATE.position); CORPS_REST.q.copy(TEMPLATE.quaternion);
  for (const clip of CLIPS) {
    clip.tracks.push(new THREE.VectorKeyframeTrack('corps.position', [0], CORPS_REST.p.toArray()),
      new THREE.QuaternionKeyframeTrack('corps.quaternion', [0], CORPS_REST.q.toArray()));
  }
  BASE_CLIPS = CLIPS;
  subdivideClothes(TEMPLATE);
  clothUVs(TEMPLATE);
  loadCustomAnims();
  // les pieces presentes dans le GLB (y compris importees depuis des STL) apparaissent dans le createur
  const ids = { Hair: new Set(), Hat: new Set(), Beard: new Set() };
  TEMPLATE.traverse((o) => { const m = o.isMesh && o.name.match(/^(Hair|Hat|Beard)_([a-z0-9]+)/); if (m) ids[m[1]].add(m[2]); });
  registerParts(ids);
  // echelle unique : la figurine assemblee (vraies proportions du kit, 1:1) est reduite d'un seul facteur
  // pour faire FIG_HEIGHT de haut dans la ville, de la plante des pieds au sommet du crane (sans cheveux)
  TEMPLATE.updateMatrixWorld(true);
  const head = new THREE.Box3(), body = new THREE.Box3();
  TEMPLATE.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'Head') head.expandByObject(o);
    if (/^(Head|Torso|Leg[LR.])/.test(o.name)) body.expandByObject(o);
  });
  if (!head.isEmpty()) FIG_SCALE = FIG_HEIGHT / (head.max.y - body.min.y);
  await loadWeapons((color) => new THREE.MeshToonMaterial({ gradientMap: TOON, color }));
  return gltf;
}

// Pieces de vetements (torse, bras, jambes, jupe) coupees une fois en 4 : assez de sommets pour les sculpter.
// Les sommets d'origine gardent leur numero (les bouts de pieces de l'editeur restent valables) ; les nouveaux,
// au milieu des aretes, sont ajoutes a la fin et suivent leurs deux parents (geo.userData.mid, voir rebuildGeo).
function subdivideClothes(root) {
  root.traverse((o) => {
    if (!o.isMesh || !['Torso', 'Shirt', 'Pants', 'Skirt'].includes(o.material.name) || o.name === 'Hips') return;
    const g = o.geometry; if (!g.index || g.userData.mid) return;
    const idx = g.index.array, n = g.attributes.position.count, edges = new Map(), mid = [];
    const at = (a, b) => { const k = a < b ? a * 1e6 + b : b * 1e6 + a; let m = edges.get(k); if (m === undefined) { m = n + mid.length / 2; edges.set(k, m); mid.push(a, b); } return m; };
    const out = [];
    for (let f = 0; f < idx.length; f += 3) {
      const a = idx[f], b = idx[f + 1], c = idx[f + 2], ab = at(a, b), bc = at(b, c), ca = at(c, a);
      out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
    const N = n + mid.length / 2;
    for (const [name, at0] of Object.entries(g.attributes)) {
      const sz = at0.itemSize, src = at0.array, arr = new src.constructor(N * sz); arr.set(src);
      for (let k = 0; k < mid.length / 2; k++) for (let q = 0; q < sz; q++) arr[(n + k) * sz + q] = (src[mid[2 * k] * sz + q] + src[mid[2 * k + 1] * sz + q]) / 2;
      g.setAttribute(name, new THREE.BufferAttribute(arr, sz, at0.normalized));
    }
    g.setIndex(out);
    g.userData.mid = { n, pairs: Int32Array.from(mid) };
  });
}

// UV des vetements (le modele n'en a que pour la tete et le torse) : cylindre autour de chaque piece, devant au
// milieu (u = 0.5), haut de la piece en haut de la texture. Jambes et manches : la piece de droite lit la moitie
// gauche de la texture, celle de gauche la moitie droite ; le bassin lit la bande du haut (ceinture) ; jupe : tout.
// Les triangles a cheval sur la couture du dos recoivent des sommets doubles (u + 1, texture repetee).
function clothUVs(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const kind = o.material.name, g = o.geometry;
    if (!['Pants', 'Shirt', 'Skirt'].includes(kind) || g.attributes.uv) return;
    g.computeBoundingBox();
    const b = g.boundingBox, P = g.attributes.position, n = P.count;
    const cx = (b.min.x + b.max.x) / 2, cz = (b.min.z + b.max.z) / 2, y0 = b.min.y, y1 = b.max.y;
    const hips = o.name === 'Hips', side = kind === 'Skirt' || hips ? (hips ? 'R' : '') : cx < 0 ? 'R' : 'L';
    const uu = new Float32Array(n), vv = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      uu[i] = Math.atan2(P.getX(i) - cx, P.getZ(i) - cz) / (2 * Math.PI) + 0.5;
      const t = (y1 - P.getY(i)) / (y1 - y0);
      vv[i] = hips ? 0.01 + 0.06 * t : t;
    }
    // couture : doubler les sommets des triangles qui la traversent
    const extra = [];
    if (g.index) {
      const idx = g.index.array, dup = new Map();
      for (let f = 0; f < idx.length; f += 3) {
        const a = idx[f], bb = idx[f + 1], c = idx[f + 2];
        if (Math.max(uu[a], uu[bb], uu[c]) - Math.min(uu[a], uu[bb], uu[c]) < 0.5) continue;
        for (let j = 0; j < 3; j++) {
          const v = idx[f + j]; if (uu[v] >= 0.5) continue;
          if (!dup.has(v)) { dup.set(v, n + extra.length); extra.push(v); }
          idx[f + j] = dup.get(v);
        }
      }
      if (extra.length) {
        for (const [name, at] of Object.entries(g.attributes)) {
          const sz = at.itemSize, arr = new at.array.constructor((n + extra.length) * sz);
          arr.set(at.array); extra.forEach((v, k) => { for (let q = 0; q < sz; q++) arr[(n + k) * sz + q] = at.array[v * sz + q]; });
          g.setAttribute(name, new THREE.BufferAttribute(arr, sz, at.normalized));
        }
        g.index.needsUpdate = true;
      }
    }
    const N = n + extra.length, uv = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const src = i < n ? i : extra[i - n], u = uu[src] + (i < n ? 0 : 1);
      uv[i * 2] = side === 'R' ? u * 0.5 : side === 'L' ? 0.5 + u * 0.5 : u;
      uv[i * 2 + 1] = vv[src];
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  });
}

// sculpture : liste [[sommet, decalage x 1e5]] -> tableau ; groupes de sommets a la meme position
function denseSculpt(list, n) { const d = new Float32Array(n); for (const [i, v] of list) if (i < n) d[i] = v / 1e5; return d; }
const GROUPS = new WeakMap();
function posGroups(geo) {
  let g = GROUPS.get(geo); if (g) return g;
  const P = geo.attributes.position, map = new Map(); g = new Int32Array(P.count);
  for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(5)},${P.getY(i).toFixed(5)},${P.getZ(i).toFixed(5)}`; if (!map.has(k)) map.set(k, i); g[i] = map.get(k); }
  GROUPS.set(geo, g); return g;
}
// sommet touche par la sculpture (ou voisin direct : on garde sinon la normale d'origine, plus douce)
function near(d, i, grp) { return d[i] !== 0 || d[grp[i]] !== 0; }

// rampe toon 3 tons => ombrage en aplats, ideal pour le pixel art
export const TOON = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const CATEGORY = { Skin: 'skin', Head: 'head', Hair: 'hair', Shirt: 'shirt', Torso: 'torso', Pants: 'pants', Shoes: 'shoes', Hat: 'hat', Skirt: 'skirt', Ink: 'ink', Teeth: 'teeth' };
// coiffes qui couvrent toute la tete : les cheveux sont caches dessous, comme sur le vrai jouet
const HIDE_HAIR = new Set(['heaume']);
const FIG_HEIGHT = 1.18;   // hauteur de la figurine dans la ville (unites du monde)
export let FIG_SCALE = 1.3; // recalcule au chargement du modele
export const ONCE = new Set(['Wave', 'Jump']);
export const GREET = 'bonjour';
// haut du corps : ce qu'un coup joue pendant qu'on marche / court (les jambes, le bassin et la figurine entiere
// gardent la marche ou la course)
const UPPER = new Set(['spine', 'head', 'armL', 'armR', 'handL', 'handR', 'arme']);
const _q = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const _v = new THREE.Vector3(), Y_AXIS = new THREE.Vector3(0, 1, 0);

// ----------------------------------------------------------------------------- reglage des bras (#arms)
// Decalages ajoutes par-dessus le modele et les animations. Distances en millièmes d'unite du modele
// (figurine ~1.0 de haut), angles en degres, tailles en %. Le cote droit est le miroir du gauche.
export const ARM_ZERO = {
  armX: 0, armY: 0, armZ: 0, armTilt: 0, armSwing: 0, armTwist: 0, armSize: 100, armLen: 100,
  handX: 0, handY: 0, handZ: 0, handTilt: 0, handSwing: 0, handTwist: 0, handSize: 100,
};
// reglage valide le 2026-12-18 avec l'outil #arms : c'est la pose de bras de toutes les figurines
export const ARM_DEFAULTS = {
  ...ARM_ZERO,
  armX: -22, armY: -8, armTilt: 9.5,
  handX: -2, handY: -9, handZ: 4, handTilt: 2.5, handTwist: -180, handSize: 113,
};
const ARM_KEY = 'olibimticy.arms';  // = STORE_KEYS.arms
export const ARM_TUNE = { ...ARM_DEFAULTS, ...JSON.parse(localStorage.getItem(ARM_KEY) || '{}') };
const ALL = new Set();

// ----------------------------------------------------------------------------- reglage des pieces (editeur #edit)
// Une entree par piece : "Hair_court", "Hat_cowboy", "Beard_barbe", "Head", "Torso", "Hips", "LegL", "LegBootsR"...
// Pivot = centre de la tete pour la tete et ce qu'on y pose, centre de la piece sinon.
// Distances en milliemes, angles en degres, tailles en %, epaisseur = gonflement en milliemes, hide = retiree du jeu.
export const PART_ZERO = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, size: 100, w: 100, h: 100, d: 100, thick: 0, hide: 0 };
// reglage valide le 2026-12-18 (ligne CHEVEUX collee telle quelle).
// KIND_DEFAULTS = valeur de depart d'une nouvelle piece de cette famille ; PART_DEFAULTS = reglage piece par piece.
const KIND_DEFAULTS = { Hair: { y: 21 } };
export const PART_DEFAULTS = {"Beard_barbe":{"y":32,"thick":-8.5},"Beard_bouc":{"y":25,"z":-12},"Beard_fournie":{"y":11.57,"z":25.27,"size":96},"Beard_moustache":{"y":25},"Hair_afro":{"y":21},"Hair_carre":{"y":21},"Hair_chignon":{"y":21},"Hair_classique":{"y":21},"Hair_court":{"y":20},"Hair_frange":{"y":20},"Hair_herisse":{"y":20},"Hair_lisse":{"y":20},"Hair_long":{"y":21},"Hair_meche":{"y":21},"Hair_perruque":{"y":21},"Hair_queue":{"y":21},"Hat_bonnet":{"y":10,"z":11,"rx":7},"Hat_cowboy":{"y":-40,"z":-14,"rx":-1.5,"rz":-0.5,"size":107},"Hat_haut":{"y":-57,"z":16,"rx":5,"size":118},"Hat_heaume":{"y":12.15,"size":77}};
// bouts de pieces modifies dans l'editeur (sommets choisis) : { "Torso/0": [operations] }
// valide le 2026-12-18 : morceaux de la piece interieure du bassin supprimes (ils depassaient entre les jambes)
export const EDIT_DEFAULTS = {"Hips/0":[{"v":[[31,7],[42,2],[49,2],[53,2],[60,2],[64,2],[88,61],[157,15],[176,2],[211,2],[219,6],[230,2],[245,1],[310,2],[313,8],[322,9],[338,5],[354,2],[370,2],[374,14],[389,7],[402,9],[417,13],[439,3],[448,17],[470,8],[486,1],[489,2],[493,2],[497,2],[519,5],[528,4],[578,2],[589,1],[593,2],[597,2],[652,12],[689,2],[705,5],[731,1],[790,4],[795,4],[810,1],[816,1],[819,1],[821,17],[847,1],[849,10],[860,1],[863,3],[868,4],[873,3]],"hide":1},{"v":[[104,11],[117,6],[125,18],[145,2],[151,6],[159,6],[172,6],[205,3],[211,5],[221,7],[232,4],[238,4],[251,5],[270,2],[282,2],[301,5],[310,2],[313,9],[324,2],[341,2],[353,1],[374,10],[389,2],[393,3],[398,4],[404,4],[409,13],[442,15],[478,1],[481,1],[484,2],[487,16],[512,9],[526,2],[530,2],[579,4],[584,13],[645,3],[649,2],[652,6],[660,1],[663,1],[717,2],[742,2],[756,3],[790,1],[792,2],[797,2],[801,2],[810,2],[813,4],[818,2],[825,9],[838,4],[847,1],[849,2],[854,5],[860,4],[872,5]],"hide":1},{"v":[[26,2],[31,13],[47,19],[88,16],[115,2],[123,2],[143,2],[149,2],[157,2],[165,7],[208,3],[216,5],[228,4],[236,2],[245,6],[256,2],[261,3],[267,1],[270,2],[276,2],[301,3],[322,2],[326,9],[338,3],[343,3],[354,2],[370,2],[384,4],[391,2],[396,2],[402,2],[408,1],[422,6],[430,12],[457,21],[479,2],[486,1],[503,9],[521,5],[528,2],[532,1],[573,15],[590,3],[597,2],[643,2],[648,1],[650,2],[658,2],[661,2],[664,3],[687,6],[697,4],[705,1],[708,2],[712,2],[719,2],[726,6],[736,6],[756,3],[791,1],[794,1],[796,1],[799,2],[803,2],[812,1],[817,1],[820,5],[834,2],[842,5],[848,1],[851,3],[859,1],[866,6]],"hide":1},{"v":[[26,2],[34,4],[40,2],[47,2],[51,4],[91,13],[115,2],[186,5],[219,2],[223,2],[230,2],[246,5],[268,2],[301,3],[422,8],[433,6],[457,10],[470,8],[480,1],[510,2],[528,2],[574,1],[577,11],[590,5],[597,2],[643,2],[648,1],[651,1],[658,2],[661,2],[664,3],[687,2],[697,2],[705,1],[731,1],[736,3],[791,1],[794,3],[799,2],[803,2],[819,1],[821,4],[826,2],[834,4],[869,3]],"hide":1},{"v":[[36,2],[47,2],[51,2],[91,13],[115,2],[178,2],[186,5],[216,5],[223,2],[228,4],[246,5],[268,2],[301,3],[312,1],[322,2],[331,4],[343,6],[353,1],[479,2],[482,2],[574,1],[577,11],[590,5],[597,2],[643,2],[648,1],[651,1],[658,2],[661,2],[664,3],[687,2],[697,4],[705,1],[712,5],[719,13],[736,8],[787,1],[791,1],[794,3],[799,2],[803,2],[819,1],[821,4],[826,2],[834,4],[844,1],[848,1],[866,1],[869,3]],"hide":1},{"v":[[31,7],[42,2],[49,2],[53,2],[60,2],[64,2],[88,10],[102,47],[157,21],[211,2],[216,12],[230,2],[245,1],[310,25],[338,5],[348,1],[353,3],[370,2],[374,14],[389,7],[402,6],[409,21],[442,2],[448,17],[472,2],[478,6],[487,4],[493,2],[497,2],[512,4],[518,5],[530,2],[579,1],[589,1],[593,6],[645,2],[652,12],[697,4],[705,5],[712,9],[726,2],[739,10],[752,4],[787,1],[790,1],[792,2],[795,1],[797,2],[810,2],[813,4],[818,2],[821,19],[847,1],[849,10],[860,6],[869,8]],"hide":1}]};
export const partDefault = (key) => ({ ...PART_ZERO, ...KIND_DEFAULTS[key.split('_')[0]], ...PART_DEFAULTS[key] });
export const STORE_KEYS = { arms: 'olibimticy.arms', parts: 'olibimticy.parts', edits: 'olibimticy.edits', weapons: WEAPON_KEY };
const PART_KEY = STORE_KEYS.parts, EDIT_KEY = STORE_KEYS.edits;
export const PART_TUNE = JSON.parse(localStorage.getItem(PART_KEY) || 'null') || {};
export const EDITS = JSON.parse(localStorage.getItem(EDIT_KEY) || 'null') || structuredClone(EDIT_DEFAULTS);
export const VIEW_HIDDEN = new Set();   // pieces masquees dans l'editeur seulement (pas enregistre)
export const partTune = (key) => ({ ...partDefault(key), ...PART_TUNE[key] });
export function setPartTune(key, values) {
  if (values === null) delete PART_TUNE[key];
  else PART_TUNE[key] = { ...partTune(key), ...values };
  localStorage.setItem(PART_KEY, JSON.stringify(PART_TUNE));
  for (const mk of PIECE_MESHES[key] || []) rebuildGeo(mk);
  for (const f of ALL) f.applyPartTune(key);
}
export function resetAllParts() {
  for (const k of Object.keys(PART_TUNE)) delete PART_TUNE[k];
  localStorage.setItem(PART_KEY, JSON.stringify(PART_TUNE));
  refreshAll();
}
export function setEdits(meshKey, ops) {
  if (!ops || !ops.length) delete EDITS[meshKey]; else EDITS[meshKey] = ops;
  localStorage.setItem(EDIT_KEY, JSON.stringify(EDITS));
  rebuildGeo(meshKey);
}
// relit tout depuis le stockage (annuler / retablir de l'editeur) et reapplique sur toutes les figurines
export function reloadStores() {
  dispatchEvent(new Event('olibimticy-anims'));   // animations relues aussi (annuler / retablir, tout remettre a zero)
  const arms = JSON.parse(localStorage.getItem(STORE_KEYS.arms) || '{}');
  for (const k of Object.keys(ARM_TUNE)) delete ARM_TUNE[k];
  Object.assign(ARM_TUNE, ARM_DEFAULTS, arms);
  for (const k of Object.keys(PART_TUNE)) delete PART_TUNE[k];
  Object.assign(PART_TUNE, JSON.parse(localStorage.getItem(PART_KEY) || 'null') || {});
  for (const k of Object.keys(EDITS)) delete EDITS[k];
  Object.assign(EDITS, JSON.parse(localStorage.getItem(EDIT_KEY) || 'null') || structuredClone(EDIT_DEFAULTS));
  for (const k of Object.keys(WEAPON_TUNE)) delete WEAPON_TUNE[k];
  Object.assign(WEAPON_TUNE, JSON.parse(localStorage.getItem(WEAPON_KEY) || 'null') || {});
  refreshAll();
}
export function refreshAll() {
  for (const mk of Object.keys(GEOS)) rebuildGeo(mk);
  for (const [id] of WEAPONS) applyWeaponColors(id);
  for (const f of ALL) { f.applyTune(); f.applyPartTune(); f.applyWeapon(); }
}

// ---- geometrie : les geometries sont partagees par toutes les figurines. Position finale d'un sommet =
// position d'origine, puis operations sur les bouts (dans l'ordre), puis epaisseur de la piece le long d'une
// normale lissee (moyenne par position, pour ne pas ouvrir de fentes aux aretes vives)
export const GEOS = {};          // "Torso/0" -> { geo, piece }
export const PIECE_MESHES = {};  // "Torso" -> ["Torso/0", ...]
const GEO_ST = new WeakMap();
export function geoState(geo) {
  let st = GEO_ST.get(geo);
  if (!st) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, acc = new Map(), keys = [];
    for (let i = 0; i < pos.count; i++) {
      const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
      keys.push(k);
      const v = acc.get(k) || [0, 0, 0];
      if (nor) { v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i); }
      acc.set(k, v);
    }
    const dir = new Float32Array(pos.count * 3);
    keys.forEach((k, i) => { const v = acc.get(k), l = Math.hypot(...v) || 1; dir.set([v[0] / l, v[1] / l, v[2] / l], i * 3); });
    st = { orig: pos.array.slice(), dir, index: geo.index ? geo.index.array.slice() : null };
    GEO_ST.set(geo, st);
  }
  return st;
}
// indices compresses en plages [debut, longueur]
export const packIdx = (list) => {
  const a = [...new Set(list)].sort((x, y) => x - y), out = [];
  for (const i of a) { const l = out[out.length - 1]; if (l && l[0] + l[1] === i) l[1]++; else out.push([i, 1]); }
  return out;
};
export const unpackIdx = (r) => { const out = []; for (const [s0, n] of r) for (let i = 0; i < n; i++) out.push(s0 + i); return out; };
export function rebuildGeo(meshKey) {
  const g = GEOS[meshKey]; if (!g) return;
  const geo = g.geo, ops = EDITS[meshKey] || [], thick = partTune(g.piece).thick * 0.001;
  if (!ops.length && !thick && !GEO_ST.has(geo)) return;
  const st = geoState(geo), a = geo.attributes.position.array;
  a.set(st.orig);
  const hidden = new Set(), v = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Quaternion(), D = THREE.MathUtils.degToRad;
  for (const op of ops) {
    const idx = unpackIdx(op.v);
    c.fromArray(op.c || [0, 0, 0]);
    q.setFromEuler(new THREE.Euler(D(op.r?.[0] || 0), D(op.r?.[1] || 0), D(op.r?.[2] || 0)));
    const sc = (op.s || [100, 100, 100]).map((x) => x / 100), t = (op.t || [0, 0, 0]).map((x) => x * 0.001), gr = (op.g || 0) * 0.001;
    for (const i of idx) {
      if (i * 3 >= a.length) continue;
      v.fromArray(a, i * 3).sub(c).multiply(new THREE.Vector3(...sc)).applyQuaternion(q).add(c);
      v.x += t[0] + st.dir[i * 3] * gr; v.y += t[1] + st.dir[i * 3 + 1] * gr; v.z += t[2] + st.dir[i * 3 + 2] * gr;
      v.toArray(a, i * 3);
      if (op.hide) hidden.add(i);
    }
  }
  const M = geo.userData.mid;
  if (M && ops.length) for (let k = 0; k < M.pairs.length / 2; k++) {
    const i = M.n + k, p = M.pairs[2 * k], q = M.pairs[2 * k + 1];
    for (let j = 0; j < 3; j++) a[i * 3 + j] = (a[p * 3 + j] + a[q * 3 + j]) / 2;
    if (hidden.has(p) && hidden.has(q)) hidden.add(i);
  }
  if (thick) for (let i = 0; i < a.length; i++) a[i] += st.dir[i] * thick;
  geo.attributes.position.needsUpdate = true;
  if (st.index) {
    // faces retirees : au moins 2 de leurs 3 sommets sont dans un bout masque
    const src = st.index, keep = [];
    for (let f = 0; f < src.length; f += 3) {
      const n = hidden.has(src[f]) + hidden.has(src[f + 1]) + hidden.has(src[f + 2]);
      if (n < 2) keep.push(src[f], src[f + 1], src[f + 2]);
    }
    geo.setIndex(keep.length === src.length ? [...src] : keep);
  }
  geo.computeBoundingSphere(); geo.computeBoundingBox();
}
export function setArmTune(values) {
  Object.assign(ARM_TUNE, values);
  localStorage.setItem(ARM_KEY, JSON.stringify(ARM_TUNE));
  for (const f of ALL) f.applyTune();
}

// centre du trou de la main en C (la piece « main » comprend aussi le poignet, au-dessus) :
// moyenne des sommets de la partie basse de la piece (55 % de sa hauteur = l'anneau)
function gripCenter(geo) {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, top = min.y + (max.y - min.y) * 0.55, a = geo.attributes.position;
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity), hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity), v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (v.y <= top) { lo.min(v); hi.max(v); } }
  return lo.x === Infinity ? geo.boundingBox.getCenter(v) : lo.add(hi).multiplyScalar(0.5);
}

// reglage d'une arme (editeur, onglet Arme) ; values === null = retour au reglage valide
export function setWeaponTune(id, values) {
  if (values === null) delete WEAPON_TUNE[id];
  else WEAPON_TUNE[id] = { ...weaponTune(id), ...values };
  localStorage.setItem(WEAPON_KEY, JSON.stringify(WEAPON_TUNE));
  applyWeaponColors(id);
  for (const f of ALL) f.applyWeapon();
}
// une arme creee a change de modele ou a ete supprimee : on refait les copies tenues
export function refreshWeapon(id) {
  for (const f of ALL) {
    if (!f.weapons[id]) continue;
    f.weapons[id].removeFromParent(); delete f.weapons[id];
    if (f.look.weapon === id) f.showWeapon(id);
  }
}

export class Figure {
  constructor(look) {
    this.root = new THREE.Group();
    this.root.scale.setScalar(FIG_SCALE);
    this.model = TEMPLATE.clone(true);
    this.root.add(this.model);

    this.faceCanvas = document.createElement('canvas');
    this.torsoCanvas = document.createElement('canvas');
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.torsoTex = new THREE.CanvasTexture(this.torsoCanvas);
    for (const t of [this.faceTex, this.torsoTex]) { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
    this.torsoTex.wrapS = THREE.RepeatWrapping;   // les UV du torse depassent 1 a la couture du dos
    // vetements : couleur + relief pour le torse, les manches et les jambes
    this.cloth = {}; this.bump = {}; this.clothTex = {}; this.bumpTex = {};
    for (const k of ['torso', 'sleeve', 'legs']) {
      this.cloth[k] = k === 'torso' ? this.torsoCanvas : document.createElement('canvas');
      this.bump[k] = document.createElement('canvas');
      this.clothTex[k] = k === 'torso' ? this.torsoTex : new THREE.CanvasTexture(this.cloth[k]);
      this.bumpTex[k] = new THREE.CanvasTexture(this.bump[k]);
      for (const t of [this.clothTex[k], this.bumpTex[k]]) { t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; }
      this.clothTex[k].colorSpace = THREE.SRGBColorSpace;
    }
    this.shape = {};

    const toon = (opts = {}) => new THREE.MeshToonMaterial({ gradientMap: TOON, ...opts });
    this.mats = {
      skin: toon(), head: toon({ map: this.faceTex }), hair: toon(), shirt: toon(), torso: toon({ map: this.torsoTex }),
      pants: toon(), shoes: toon(), hat: toon(), skirt: toon(),
      ink: toon({ color: 0x2a1a10 }), // yeux + sourire sculptes
      teeth: toon({ color: 0xf0ede4 }), // dents blanches des masques
    };
    this.hairs = {}; this.hats = {}; this.beards = {};
    const groups = { Hair: this.hairs, Hat: this.hats, Beard: this.beards };
    this.legs = []; this.boots = [];
    this.model.traverse((o) => {
      if (/^LegBoots/.test(o.name)) this.boots.push(o); else if (/^Leg[LR]/.test(o.name)) this.legs.push(o);
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; // pas d'auto-ombre : la rampe toon suffit
      o.userData.cat = CATEGORY[o.material.name] || 'skin';
      o.material = this.mats[o.userData.cat];
      const m = o.name.match(/^(Hair|Hat|Beard)_([a-z0-9]+)/);
      if (m) (groups[m[1]][m[2]] ||= []).push(o);
      if (o.name === 'Skirt') this.skirt = o;
      o.userData.figure = this;
    });

    // pivots de reglage : os du bras > armTune > (piece du bras, follow > os de la main > handTune > piece de la main)
    // les animations ne touchent que les os, donc ces groupes gardent le reglage quelle que soit la pose
    this.tune = [];
    for (const [side, s] of [['L', 1], ['R', -1]]) {
      const g = (n) => this.model.getObjectByName(n);
      const armB = g('arm' + side), handB = g('hand' + side), armM = g('Arm' + side), handM = g('Hand' + side);
      if (!armB || !handB || !armM || !handM) continue;
      const aG = new THREE.Group(), follow = new THREE.Group(), hG = new THREE.Group();
      armB.add(aG); aG.add(armM); aG.add(follow); follow.add(handB); handB.add(hG); hG.add(handM);
      this.tune.push({ s, aG, follow, hG, armM, handM, armPos: armM.position.clone(), handPos: handM.position.clone(), handRest: handB.position.clone() });
    }
    ALL.add(this);
    this.applyTune();

    // arme dans la main droite : reglage de la main > hold (centre de la main) > « arme » (anime par l'editeur
    // d'animation) > reglage de l'arme > modele. Le noeud « arme » existe toujours, meme sans arme tenue.
    const tR = this.tune.find((t) => t.s < 0);
    this.armeNode = new THREE.Group(); this.armeNode.name = 'arme';
    this.weapons = {};
    if (tR) {
      const hold = new THREE.Group();
      tR.hG.add(hold); hold.add(this.armeNode);
      tR.hold = hold; tR.handCenter = gripCenter(tR.handM.geometry);
      this.applyTune();
    }

    // pivots des pieces : os > pivot > decale (-centre) > piece(s). Les coiffures d'un meme id (ex. chignon + bun)
    // partagent un pivot ; bras et mains ont leur propre reglage (plus haut).
    this.parts = {};
    this.root.updateMatrixWorld(true);
    const headM = this.model.getObjectByName('Head');
    const headC = headM && headM.parent.worldToLocal(new THREE.Box3().setFromObject(headM).getCenter(new THREE.Vector3()));
    const pieces = {};
    const bones = []; this.model.traverse((o) => { if (o.isBone) bones.push(o); });
    for (const b of bones) {
      for (const o of [...b.children]) {
        if (o.isBone || !o.name || /^(Arm|Hand)[LR]/.test(o.name)) continue;
        if (!(o.isMesh || o.isGroup || o.type === 'Object3D')) continue;
        const m = o.name.match(/^(Hair|Hat|Beard)_([a-z0-9]+)/);
        const key = m ? `${m[1]}_${m[2]}` : o.name;
        (pieces[key] ||= []).push(o);
      }
    }
    for (const [key, list] of Object.entries(pieces)) {
      const onHead = /^(Hair|Hat|Beard)_/.test(key) || key === 'Head';
      const parent = list[0].parent;
      const c = onHead && headC ? headC.clone() : (() => {
        const box = new THREE.Box3(); for (const o of list) box.expandByObject(o);
        return parent.worldToLocal(box.getCenter(new THREE.Vector3()));
      })();
      const piv = new THREE.Group(), off = new THREE.Group();
      parent.add(piv); piv.add(off); off.position.copy(c).negate();
      for (const o of list) off.add(o);
      const meshes = []; for (const o of list) o.traverse((x) => { if (x.isMesh) meshes.push(x); });
      const bx = new THREE.Box3(); for (const o of list) bx.expandByObject(o);
      const hy = Math.abs(parent.worldToLocal(bx.max.clone()).y - parent.worldToLocal(bx.min.clone()).y) / 2;
      this.parts[key] = { piv, c, meshes, hy };
      if (!PIECE_MESHES[key]) {
        PIECE_MESHES[key] = meshes.map((x, i) => { const mk = `${key}/${i}`; GEOS[mk] = { geo: x.geometry, piece: key }; return mk; });
        for (const mk of PIECE_MESHES[key]) rebuildGeo(mk);
      }
      meshes.forEach((x, i) => { x.userData.piece = key; x.userData.meshKey = `${key}/${i}`; });
      this.applyPartTune(key);
    }

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    this.setupActions();
    this.current = null;
    this.oneShot = null;
    this.mixer.addEventListener('finished', (e) => {
      if (e.action === this.actions[this.oneShot]) { this.oneShot = null; this.play(this.base || 'Idle', 0.25, true); }
    });
    this.play('Idle', 0);
    this.mixer.update(Math.random() * 2);

    // etat de jeu
    this.vel = new THREE.Vector3();
    this.vy = 0;
    this.heading = 0;
    this.targetHeading = 0;
    this.radius = 0.2 * FIG_SCALE;
    this.ai = { t: Math.random() * 3, goal: null };
    this.sitting = false;
    this.setLook(look);
  }

  // une action par animation ; celles qui ont change sont refaites, celles qui ont disparu retirees
  setupActions() {
    const keep = new Set();
    for (const clip of CLIPS) {
      keep.add(clip.name);
      const old = this.actions[clip.name];
      if (old?.getClip() === clip) continue;
      const wasCurrent = old && old === this.current;
      if (old) { old.stop(); this.mixer.uncacheAction(old.getClip()); }
      const a = this.mixer.clipAction(clip);
      if (ONCE.has(clip.name) || HOLD.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[clip.name] = a;
      if (wasCurrent) { this.current = null; this.oneShot = null; this.play(BUILTIN.includes(this.base) ? this.base : 'Idle', 0, true); }
    }
    for (const [n, a] of Object.entries(this.actions)) {
      if (keep.has(n)) continue;
      if (a === this.current) { this.current = null; this.oneShot = null; this.play('Idle', 0, true); }
      a.stop(); this.mixer.uncacheAction(a.getClip()); delete this.actions[n];
    }
  }

  setLook(look) {
    this.look = { ...look };
    const L = this.look, M = this.mats;
    M.skin.color.set(L.skin); M.hair.color.set(L.hairColor); M.shirt.color.set(L.shirt);
    M.pants.color.set(L.pants); M.shoes.color.set(L.shoes); M.hat.color.set(L.hatColor); M.skirt.color.set(L.pants);
    drawFace(this.faceCanvas, L); this.faceTex.needsUpdate = true;
    this.drawClothes();
    for (const [id, list] of Object.entries(this.hairs)) for (const o of list) o.visible = id === L.hair && !HIDE_HAIR.has(L.hat);
    for (const [id, list] of Object.entries(this.hats)) for (const o of list) o.visible = id === L.hat;
    for (const [id, list] of Object.entries(this.beards)) for (const o of list) o.visible = id === L.beard;
    const legwear = this.clothBottom?.legwear || L.legwear;
    if (this.skirt) this.skirt.visible = legwear === 'jupe';
    const boots = legwear === 'bottes' && this.boots.length;
    for (const o of this.legs) o.visible = !boots;
    for (const o of this.boots) o.visible = !!boots;
    this.showWeapon(L.weapon);
  }

  // vetements (src/clothes.js) : textures, relief et forme 3D ; sans vetement choisi = motif simple + couleurs
  drawClothes() {
    const L = this.look, M = this.mats;
    const top = wornClothing('haut', L.top, L.topCols), bot = wornClothing('bas', L.bottom, L.bottomCols);
    this.clothTop = top; this.clothBottom = bot;
    const late = () => { if (this.look === L) this.drawClothes(); };
    if (top) drawTop(top, L, this.cloth, this.bump, late); else drawTorso(this.torsoCanvas, L);
    if (bot) drawBottom(bot, L, this.cloth, this.bump, late);
    const set = (m, map, bump, scale, color) => {
      const changed = (m.map !== map) || (m.bumpMap !== bump);
      m.map = map; m.bumpMap = bump; m.bumpScale = scale;
      if (map && map !== this.torsoTex) m.color.set('#ffffff'); else if (color) m.color.set(color);
      if (changed) m.needsUpdate = true;
    };
    set(M.torso, this.torsoTex, top ? this.bumpTex.torso : null, top?.relief || 0);
    set(M.shirt, top ? this.clothTex.sleeve : null, top ? this.bumpTex.sleeve : null, top?.relief || 0, L.shirt);
    set(M.pants, bot ? this.clothTex.legs : null, bot ? this.bumpTex.legs : null, bot?.relief || 0, L.pants);
    set(M.skirt, bot ? this.clothTex.legs : null, bot ? this.bumpTex.legs : null, bot?.relief || 0, L.pants);
    for (const t of [...Object.values(this.clothTex), ...Object.values(this.bumpTex)]) t.needsUpdate = true;
    // forme 3D : largeur / epaisseur du torse, des manches, des jambes ; longueur et evasement de la jupe
    const ts = top?.shape || {}, bs = bot?.shape || {}, pc = (v) => (v ?? 100) / 100;
    const leg = [pc(bs.leg), 1, pc(bs.leg)];
    this.shape = { Torso: [pc(ts.w), 1, pc(ts.d)], LegL: leg, LegR: leg, LegBootsL: leg, LegBootsR: leg,
      Skirt: [pc(bs.skirtFlare), pc(bs.skirtLen), pc(bs.skirtFlare)] };
    this.armThick = pc(ts.arm);
    if (this.parts) { this.applyPartTune(); this.applyTune(); }
    this.refreshSculpt();
  }

  // sculpture des vetements (editeur, mode « Sculpter ») : chaque sommet sort ou rentre le long de sa normale.
  // Les geometries sont partagees : une figurine qui porte un vetement sculpte recoit ses propres copies.
  refreshSculpt() {
    const want = new Map();
    for (const [it, cats] of [[this.clothTop, ['torso', 'shirt']], [this.clothBottom, ['pants', 'skirt']]]) {
      const sc = it && sculptData(it); if (!sc) continue;
      this.model.traverse((o) => { if (o.isMesh && sc[o.name] && cats.includes(o.userData.cat)) want.set(o, sc[o.name]); });
    }
    this.sculpted ||= new Map();
    for (const [o, shared] of this.sculpted) if (!want.has(o)) { o.geometry.dispose(); o.geometry = shared; this.sculpted.delete(o); }
    for (const [o, off] of want) {
      let shared = this.sculpted.get(o);
      if (!shared) { shared = o.geometry; o.geometry = shared.clone(); this.sculpted.set(o, shared); }
      const g = o.geometry, st = geoState(shared), n = shared.attributes.position.count;
      const d = off instanceof Float32Array ? off : denseSculpt(off, n);
      const pos = g.attributes.position.array; pos.set(shared.attributes.position.array);
      for (let i = 0; i < n; i++) if (d[i]) for (let k = 0; k < 3; k++) pos[i * 3 + k] += st.dir[i * 3 + k] * d[i];
      if (shared.index) g.setIndex(shared.index.clone());
      g.attributes.position.needsUpdate = true;
      // normales recalculees (le relief se voit a la lumiere), communes aux sommets doubles d'une meme position
      const nor0 = shared.attributes.normal.array; g.computeVertexNormals();
      const nor = g.attributes.normal.array, grp = posGroups(shared), acc = new Float32Array(nor.length);
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) acc[grp[i] * 3 + k] += nor[i * 3 + k];
      for (let i = 0; i < n; i++) {
        const a = grp[i] * 3, l = Math.hypot(acc[a], acc[a + 1], acc[a + 2]) || 1;
        for (let k = 0; k < 3; k++) nor[i * 3 + k] = near(d, i, grp) ? acc[a + k] / l : nor0[i * 3 + k];
      }
      g.attributes.normal.needsUpdate = true;
      g.computeBoundingSphere(); g.computeBoundingBox();
    }
  }

  // arme tenue (id de WEAPONS ou rien) : le modele est clone a la premiere utilisation
  showWeapon(id) {
    const tpl = id && !this.weapons[id] && weaponTemplate(id);
    if (tpl) {
      const tuneG = new THREE.Group(), m = tpl.clone(true);
      m.traverse((o) => { if (o.isMesh) { o.userData.weapon = id; o.userData.figure = this; } });
      tuneG.add(m); this.armeNode.add(tuneG);
      this.weapons[id] = tuneG;
      this.applyWeapon(id);
    }
    for (const [k, g] of Object.entries(this.weapons)) g.visible = k === id;
  }

  applyWeapon(only) {
    const r = THREE.MathUtils.degToRad;
    for (const [id, g] of Object.entries(this.weapons)) {
      if (only && id !== only) continue;
      const T = weaponGrip(id);
      g.position.set(T.x * 0.001, T.y * 0.001, T.z * 0.001);
      g.rotation.set(r(T.rx), r(T.ry), r(T.rz));
      // taille generale x epaisseur (X), hauteur (Y), longueur (Z) de l'arme
      const s = T.size / 100;
      g.scale.set(s * T.w / 100, s * T.h / 100, s * T.d / 100);
    }
  }

  applyTune(T = ARM_TUNE) {
    const r = THREE.MathUtils.degToRad, k = 0.001;
    const th = this.armThick || 1;
    const sc = new THREE.Vector3(T.armSize / 100 * th, (T.armSize / 100) * (T.armLen / 100), T.armSize / 100 * th);
    const hs = T.handSize / 100;
    for (const t of this.tune) {
      const s = t.s;
      t.aG.position.set(s * T.armX * k, T.armY * k, T.armZ * k);
      t.aG.rotation.set(-r(T.armSwing), s * r(T.armTwist), s * r(T.armTilt));
      t.armM.scale.copy(sc);
      t.armM.position.copy(t.armPos).multiply(sc);
      // la main suit le bout du bras quand on l'allonge
      t.follow.position.copy(t.handRest).multiply(sc).sub(t.handRest);
      t.hG.position.set(s * T.handX * k, T.handY * k, T.handZ * k);
      t.hG.rotation.set(-r(T.handSwing), s * r(T.handTwist), s * r(T.handTilt));
      t.handM.scale.setScalar(hs);
      t.handM.position.copy(t.handPos).multiplyScalar(hs);
      // l'arme suit le centre de la main (taille et position de la main comprises)
      if (t.hold) { t.handM.updateMatrix(); t.hold.position.copy(t.handCenter).applyMatrix4(t.handM.matrix); }
    }
  }

  applyPartTune(only) {
    const r = THREE.MathUtils.degToRad, k = 0.001;
    for (const [key, p] of Object.entries(this.parts)) {
      if (only && key !== only) continue;
      const T = partTune(key), s = T.size / 100;
      p.piv.position.set(p.c.x + T.x * k, p.c.y + T.y * k, p.c.z + T.z * k);
      p.piv.rotation.set(-r(T.rx), r(T.ry), r(T.rz));
      const sh = this.shape?.[key] || [1, 1, 1];
      p.piv.scale.set(s * T.w / 100 * sh[0], s * T.h / 100 * sh[1], s * T.d / 100 * sh[2]);
      // jupe plus longue : elle descend, le haut reste a la taille
      if (sh[1] !== 1) p.piv.position.y -= p.hy * (sh[1] - 1) * s * T.h / 100;
      p.piv.visible = !T.hide && !VIEW_HIDDEN.has(key);
    }
  }

  play(name, fade = 0.2, force = false) {
    const next = this.actions[name];
    if (!next) return;
    if (this.oneShot && !force) { if (!ONCE.has(name)) this.base = name; return; }
    if (!ONCE.has(name)) this.base = name;
    if (this.current === next) return;
    next.reset().setEffectiveWeight(1).play();
    if (this.current) next.crossFadeFrom(this.current, fade, false);
    this.current = next;
  }

  // animation de combat (« viser » ou « frapper ») pour l'arme tenue : celles cochees pour cette arme
  // (ou pour sa façon de tenir de base, ou « mains nues » sans arme) ; au hasard s'il y en a plusieurs
  // force (« frapper ») : 'rapide' ou 'lourd' ; renvoie la definition de l'animation (nom, duree, degats...)
  // step (coups rapides) : numero dans l'enchainement ; les coups qui ont « combo » se jouent dans l'ordre
  combatAnim(type, force = 'rapide', step = 0) {
    const w = this.look.weapon, id = CUSTOM[w]?.base || w;
    const of = (k) => COMBAT.filter((a) => animType(a) === type && (a.armes || []).includes(k) && this.actions[a.name]
      && (type !== 'frapper' || (a.force || 'rapide') === force));
    let list = id ? of(id) : of('mains');
    if (!list.length && id && weaponBase(id) !== id) list = of(weaponBase(id));
    const chain = type === 'frapper' && force === 'rapide' ? list.filter((a) => a.combo).sort((a, b) => a.combo - b.combo) : [];
    if (chain.length) return chain[(Math.max(1, step) - 1) % chain.length];
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
  }

  // animation de course de cette figurine (choisie dans le createur), « Run » du jeu par defaut
  runName() { return this.look?.run && this.actions[this.look.run] ? this.look.run : 'Run'; }

  // geste fait dans l'editeur : une fois, ou en boucle jusqu'au prochain deplacement
  gesture(name) {
    const g = GESTURES.find((a) => a.name === name);
    if (!g) return;
    if (g.loop) { this.oneShot = null; this.emoting = name; this.play(name, 0.2, true); } else { this.emoting = null; this.playOnce(name); }
  }

  // dire bonjour : l'animation « bonjour » (bras leve, coucou du poignet, voir ANIMATIONS.md) ; « Wave » du modele
  // seulement si elle n'existe pas (elle deboite le bras sur le cote : pas faisable avec un vrai jouet)
  greet() { this.playOnce(this.actions[GREET] ? GREET : 'Wave'); }

  playOnce(name) {
    if (this.oneShot === name) return;
    this.oneShot = null;
    this.play(name, 0.15, true);
    this.oneShot = name;
  }

  // coup joue seulement sur le haut du corps (en marchant / en courant) : torse, tete, bras, mains, arme.
  // La rotation de toute la figurine (« corps ») devient une rotation du torse, sans le reste (ni saut ni salto).
  // t : ou en est deja le coup (quand on se met a bouger au milieu d'un coup joue en entier)
  upperStrike(name, t = 0) {
    const clip = this.actions[name]?.getClip();
    if (!clip) return;
    const it = {};
    for (const tr of clip.tracks) if (UPPER.has(tr.name.split('.')[0]) || tr.name === 'corps.quaternion') it[tr.name] = tr.createInterpolant();
    this.upper = { name, dur: clip.duration, it, t, fadeIn: t > 0 ? 0 : 0.08 };
  }
  stopUpper() { this.upper = null; }   // les articulations reprennent leur valeur au debut de la frame suivante
  // remet les articulations comme le mixeur les avait laissees : il ne reecrit une articulation que si SA valeur change,
  // donc sans ca une main tournee par le coup resterait tournee (et l'arme de travers) apres le coup
  restoreUpper() {
    const r = this.upperSaved;
    if (!r) return;
    for (const [o, prop, v] of r) o[prop].copy(v);
    this.upperSaved = null;
  }
  applyUpper(dt) {
    const u = this.upper;
    if (!u) return;
    u.t += dt;
    if (u.t >= u.dur) { this.stopUpper(); return; }
    const w = Math.min(1, u.fadeIn ? u.t / u.fadeIn : 1, (u.dur - u.t) / 0.15);
    let yaw = 0;
    if (u.it['corps.quaternion']) {
      _qc.fromArray(u.it['corps.quaternion'].evaluate(u.t)).premultiply(_q.copy(CORPS_REST.q).invert());
      yaw = _e.setFromQuaternion(_qc).y;
    }
    const saved = this.upperSaved = [];
    for (const [name, f] of Object.entries(u.it)) {
      const [b, prop] = name.split('.');
      if (b === 'corps') continue;
      const o = b === 'arme' ? this.armeNode : (this.bones ||= {})[b] ||= this.model.getObjectByName(b);
      if (!o || (prop !== 'quaternion' && prop !== 'position')) continue;
      saved.push([o, prop, o[prop].clone()]);
      const v = f.evaluate(u.t);
      if (prop === 'quaternion') {
        _q.fromArray(v);
        if (b === 'spine') _q.premultiply(_qy.setFromAxisAngle(Y_AXIS, yaw));
        if (b === 'arme') o.quaternion.identity();
        o.quaternion.slerp(_q, w);
      } else if (prop === 'position') {
        if (b === 'arme') o.position.set(0, 0, 0);
        o.position.lerp(_v.fromArray(v), w);
      }
    }
  }

  update(dt) {
    this.restoreUpper();
    this.mixer.update(dt);
    this.applyUpper(dt);
    // rotation douce vers le cap voulu
    let d = this.targetHeading - this.heading;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.heading += d * Math.min(1, dt * 12);
    this.root.rotation.y = this.heading;
  }

  get pos() { return this.root.position; }

  dispose() {
    ALL.delete(this);
    this.root.removeFromParent();
    this.faceTex.dispose();
    for (const t of [...Object.values(this.clothTex), ...Object.values(this.bumpTex)]) t.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
