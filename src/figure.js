// Une figurine : clone du modele Blender (assets/figure.glb) + apparence + animations.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drawFace, drawTorso, registerParts } from './look.js';

let TEMPLATE = null;
let CLIPS = [];

export async function loadFigureAsset(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  TEMPLATE = gltf.scene;
  CLIPS = gltf.animations;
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
const ONCE = new Set(['Wave', 'Jump']);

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
