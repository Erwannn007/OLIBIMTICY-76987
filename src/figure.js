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
    this.root.removeFromParent();
    this.faceTex.dispose(); this.torsoTex.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
