// Une figurine : clone du modele Blender (assets/figure.glb) + apparence + animations.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drawFace, drawTorso, registerParts } from './look.js';
import { loadAnims, buildClip, BUILTIN } from './anims.js';

let TEMPLATE = null;
let CLIPS = [];
export let HIPS_REST = null;
export let GESTURES = [];

export async function loadFigureAsset(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  TEMPLATE = gltf.scene;
  CLIPS = gltf.animations;
  // animations faites dans l'editeur (#anim) : gestes du joueur
  HIPS_REST = TEMPLATE.getObjectByName('hips').position.clone();
  GESTURES = loadAnims().filter((a) => !BUILTIN.includes(a.name) && a.keys.length);
  for (const a of GESTURES) { CLIPS.push(buildClip(a, HIPS_REST)); if (!a.loop) ONCE.add(a.name); }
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
  return gltf;
}

// rampe toon 3 tons => ombrage en aplats, ideal pour le pixel art
export const TOON = (() => {
  const t = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
})();

const CATEGORY = { Skin: 'skin', Head: 'head', Hair: 'hair', Shirt: 'shirt', Torso: 'torso', Pants: 'pants', Shoes: 'shoes', Hat: 'hat', Skirt: 'skirt', Ink: 'ink' };
const FIG_HEIGHT = 1.18;   // hauteur de la figurine dans la ville (unites du monde)
export let FIG_SCALE = 1.3; // recalcule au chargement du modele
export const ONCE = new Set(['Wave', 'Jump']);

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
const ARM_KEY = 'olibimticy.arms';
export const ARM_TUNE = { ...ARM_DEFAULTS, ...JSON.parse(localStorage.getItem(ARM_KEY) || '{}') };
const ALL = new Set();

// ----------------------------------------------------------------------------- reglage des coiffures (#hair)
// Une entree par piece ("Hair_court", "Hat_cowboy", "Beard_barbe"...). Pivot = centre de la tete.
// Distances en milliemes, angles en degres, tailles en %, epaisseur = gonflement en milliemes.
export const PART_ZERO = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, size: 100, w: 100, h: 100, d: 100, thick: 0 };
// reglage valide le 2026-12-18 avec l'outil #hair (ligne CHEVEUX collee telle quelle).
// KIND_DEFAULTS = valeur de depart d'une nouvelle piece de cette famille ; PART_DEFAULTS = reglage piece par piece.
const KIND_DEFAULTS = { Hair: { y: 21 } };
export const PART_DEFAULTS = {"Hair_afro":{"y":21},"Hair_carre":{"y":21},"Hair_chignon":{"y":21},"Hair_classique":{"y":21},"Hair_court":{"y":20},"Hair_frange":{"y":20},"Hair_herisse":{"y":20},"Hair_lisse":{"y":20},"Hair_long":{"y":21},"Hair_meche":{"y":21},"Hair_perruque":{"y":21},"Hair_queue":{"y":21},"Hat_bonnet":{"y":10,"z":11,"rx":7},"Hat_cowboy":{"y":-40,"z":-14,"rx":-1.5,"rz":-0.5,"size":107},"Hat_haut":{"y":-57,"z":16,"rx":5,"size":118},"Beard_barbe":{"y":32,"thick":-8.5},"Beard_bouc":{"y":25,"z":-12},"Beard_moustache":{"y":25}};
export const partDefault = (key) => ({ ...PART_ZERO, ...KIND_DEFAULTS[key.split('_')[0]], ...PART_DEFAULTS[key] });
const PART_KEY = 'olibimticy.parts';
export const PART_TUNE = JSON.parse(localStorage.getItem(PART_KEY) || 'null') || {};
export const partTune = (key) => ({ ...partDefault(key), ...PART_TUNE[key] });
export function setPartTune(key, values) {
  if (values === null) delete PART_TUNE[key];
  else PART_TUNE[key] = { ...partTune(key), ...values };
  localStorage.setItem(PART_KEY, JSON.stringify(PART_TUNE));
  inflate(key);
  for (const f of ALL) f.applyPartTune(key);
}
export function resetAllParts() {
  for (const k of Object.keys(PART_TUNE)) delete PART_TUNE[k];
  localStorage.setItem(PART_KEY, JSON.stringify(PART_TUNE));
  for (const k of Object.keys(PART_MESHES)) inflate(k);
  for (const f of ALL) f.applyPartTune();
}
// epaisseur : les geometries sont partagees par toutes les figurines, on deplace les sommets le long
// d'une normale lissee (moyenne par position, pour ne pas ouvrir de fentes aux aretes vives)
const PART_MESHES = {};   // cle -> geometries du modele
const INFLATE = new WeakMap();
function inflate(key) {
  const amt = partTune(key).thick * 0.001;
  for (const geo of PART_MESHES[key] || []) {
    let st = INFLATE.get(geo);
    if (!st) {
      if (!amt) continue;
      const pos = geo.attributes.position, nor = geo.attributes.normal, acc = new Map(), keys = [];
      for (let i = 0; i < pos.count; i++) {
        const k = `${pos.getX(i).toFixed(5)},${pos.getY(i).toFixed(5)},${pos.getZ(i).toFixed(5)}`;
        keys.push(k);
        const v = acc.get(k) || [0, 0, 0];
        v[0] += nor.getX(i); v[1] += nor.getY(i); v[2] += nor.getZ(i); acc.set(k, v);
      }
      const dir = new Float32Array(pos.count * 3);
      keys.forEach((k, i) => { const v = acc.get(k), l = Math.hypot(...v) || 1; dir.set([v[0] / l, v[1] / l, v[2] / l], i * 3); });
      st = { orig: pos.array.slice(), dir };
      INFLATE.set(geo, st);
    }
    const a = geo.attributes.position.array;
    for (let i = 0; i < a.length; i++) a[i] = st.orig[i] + st.dir[i] * amt;
    geo.attributes.position.needsUpdate = true;
    geo.computeBoundingSphere(); geo.computeBoundingBox();
  }
}
export function setArmTune(values) {
  Object.assign(ARM_TUNE, values);
  localStorage.setItem(ARM_KEY, JSON.stringify(ARM_TUNE));
  for (const f of ALL) f.applyTune();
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

    const toon = (opts = {}) => new THREE.MeshToonMaterial({ gradientMap: TOON, ...opts });
    this.mats = {
      skin: toon(), head: toon({ map: this.faceTex }), hair: toon(), shirt: toon(), torso: toon({ map: this.torsoTex }),
      pants: toon(), shoes: toon(), hat: toon(), skirt: toon(),
      ink: toon({ color: 0x2a1a10 }), // yeux + sourire sculptes
    };
    this.hairs = {}; this.hats = {}; this.beards = {};
    const groups = { Hair: this.hairs, Hat: this.hats, Beard: this.beards };
    this.legs = []; this.boots = [];
    this.model.traverse((o) => {
      if (/^LegBoots/.test(o.name)) this.boots.push(o); else if (/^Leg[LR]/.test(o.name)) this.legs.push(o);
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; // pas d'auto-ombre : la rampe toon suffit
      o.material = this.mats[CATEGORY[o.material.name] || 'skin'];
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

    // pivots des coiffures / chapeaux / barbes : os de la tete > pivot (centre de la tete) > decale (-centre) > pieces
    this.parts = {};
    const headM = this.model.getObjectByName('Head');
    if (headM) {
      // centre de la tete, exprime dans le repere de l'os de la tete (la tete peut etre un groupe de plusieurs meshes)
      this.root.updateMatrixWorld(true);
      const c = headM.parent.worldToLocal(new THREE.Box3().setFromObject(headM).getCenter(new THREE.Vector3()));
      for (const [kind, groups] of Object.entries({ Hair: this.hairs, Hat: this.hats, Beard: this.beards })) {
        for (const [id, list] of Object.entries(groups)) {
          const key = `${kind}_${id}`, piv = new THREE.Group(), off = new THREE.Group();
          list[0].parent.add(piv); piv.add(off); off.position.copy(c).negate();
          for (const o of list) off.add(o);
          this.parts[key] = { piv, c };
          if (!PART_MESHES[key]) { PART_MESHES[key] = list.map((o) => o.geometry); inflate(key); }
          this.applyPartTune(key);
        }
      }
    }

    this.mixer = new THREE.AnimationMixer(this.model);
    this.actions = {};
    for (const clip of CLIPS) {
      const a = this.mixer.clipAction(clip);
      if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions[clip.name] = a;
    }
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

  setLook(look) {
    this.look = { ...look };
    const L = this.look, M = this.mats;
    M.skin.color.set(L.skin); M.hair.color.set(L.hairColor); M.shirt.color.set(L.shirt);
    M.pants.color.set(L.pants); M.shoes.color.set(L.shoes); M.hat.color.set(L.hatColor); M.skirt.color.set(L.pants);
    drawFace(this.faceCanvas, L); this.faceTex.needsUpdate = true;
    drawTorso(this.torsoCanvas, L); this.torsoTex.needsUpdate = true;
    for (const [id, list] of Object.entries(this.hairs)) for (const o of list) o.visible = id === L.hair;
    for (const [id, list] of Object.entries(this.hats)) for (const o of list) o.visible = id === L.hat;
    for (const [id, list] of Object.entries(this.beards)) for (const o of list) o.visible = id === L.beard;
    if (this.skirt) this.skirt.visible = L.legwear === 'jupe';
    const boots = L.legwear === 'bottes' && this.boots.length;
    for (const o of this.legs) o.visible = !boots;
    for (const o of this.boots) o.visible = !!boots;
  }

  applyTune(T = ARM_TUNE) {
    const r = THREE.MathUtils.degToRad, k = 0.001;
    const sc = new THREE.Vector3(T.armSize / 100, (T.armSize / 100) * (T.armLen / 100), T.armSize / 100);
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
    }
  }

  applyPartTune(only) {
    const r = THREE.MathUtils.degToRad, k = 0.001;
    for (const [key, p] of Object.entries(this.parts)) {
      if (only && key !== only) continue;
      const T = partTune(key), s = T.size / 100;
      p.piv.position.set(p.c.x + T.x * k, p.c.y + T.y * k, p.c.z + T.z * k);
      p.piv.rotation.set(-r(T.rx), r(T.ry), r(T.rz));
      p.piv.scale.set(s * T.w / 100, s * T.h / 100, s * T.d / 100);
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

  // geste fait dans l'editeur : une fois, ou en boucle jusqu'au prochain deplacement
  gesture(name) {
    const g = GESTURES.find((a) => a.name === name);
    if (!g) return;
    if (g.loop) { this.oneShot = null; this.emoting = name; this.play(name, 0.2, true); } else { this.emoting = null; this.playOnce(name); }
  }

  playOnce(name) {
    if (this.oneShot === name) return;
    this.oneShot = null;
    this.play(name, 0.15, true);
    this.oneShot = name;
  }

  update(dt) {
    this.mixer.update(dt);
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
    this.faceTex.dispose(); this.torsoTex.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
