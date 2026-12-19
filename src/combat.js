// Combat : points de vie, coups qui touchent les figurines que l'arme (ou les mains) traverse pendant le coup,
// recul, flash rouge, barre de vie au-dessus de la tete, KO (allongee quelques secondes puis se releve).
import * as THREE from 'three';

export const HP_MAX = 100;
const KO_TIME = 4;
const DEGATS = { rapide: 10, lourd: 25 };
// collision des coups : une figurine = un cylindre (rayon BODY_R, hauteur BODY_H) ; l'arme = des points de la poignee
// a la pointe ; a mains nues = les deux mains. Toute figurine traversee pendant le coup est touchee (une fois par coup),
// seulement quand la lame bouge assez vite et hors du tout debut / de la toute fin de l'animation.
const BODY_R = 0.22, BODY_H = 1.45, HAND_R = 0.08, MIN_SPEED = 1.2, WIN = [0.08, 0.9];
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4();

// segment de l'arme dans le repere de son groupe (axe le plus long de sa boite) + son epaisseur ; garde en cache
const SEG = new WeakMap();
function weaponSegment(g) {
  let s = SEG.get(g);
  if (s) return s;
  g.updateWorldMatrix(true, true);
  const inv = _m.copy(g.matrixWorld).invert(), box = new THREE.Box3(), b = new THREE.Box3();
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    box.union(b.copy(o.geometry.boundingBox).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
  });
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const ax = ['x', 'y', 'z'].sort((i, j) => size[j] - size[i]);
  const d = new THREE.Vector3(); d[ax[0]] = size[ax[0]] / 2;
  s = { a: c.clone().sub(d), b: c.clone().add(d), w: size[ax[1]] / 2 };
  SEG.set(g, s);
  return s;
}

export class Combat {
  constructor(scene, { toast, getPlayer }) {
    Object.assign(this, { scene, toast, getPlayer });
    this.bars = new Map();
  }

  init(f) {
    f.hp = HP_MAX; f.ko = 0; f.hpT = 0; f.flash = 0; f.attack = null;
    f.kb = new THREE.Vector3();
    f.root.rotation.order = 'YXZ';
  }

  // lance un coup : l'animation est jouee par l'appelant, les degats tombent quand l'arme touche quelqu'un
  strike(f, anim) {
    const dmg = anim.degats || DEGATS[anim.force || 'rapide'];
    f.attack = { t: 0, dur: anim.dur, dmg, lourd: anim.force === 'lourd', hit: new Set(), prev: null };
  }

  // points qui frappent (monde) et leur rayon : l'arme tenue, ou les deux mains
  hitPoints(f) {
    const g = f.look.weapon && f.weapons[f.look.weapon];
    if (g?.visible) {
      const s = weaponSegment(g), m = g.matrixWorld, sc = g.getWorldScale(_p).x;
      _a.copy(s.a).applyMatrix4(m); _b.copy(s.b).applyMatrix4(m);
      const n = Math.max(2, Math.ceil(_a.distanceTo(_b) / 0.08));
      const pts = [];
      for (let i = 0; i <= n; i++) pts.push(new THREE.Vector3().lerpVectors(_a, _b, i / n));
      return { pts, r: Math.min(0.12, Math.max(0.04, s.w * sc)) };
    }
    const pts = ['handL', 'handR'].map((b) => (f.bones ||= {})[b] ||= f.model.getObjectByName(b)).filter(Boolean).map((o) => o.getWorldPosition(new THREE.Vector3()));
    return { pts, r: HAND_R };
  }

  // apres l'animation de la frame : l'arme a sa vraie place
  collide(dt, figures) {
    for (const f of figures) {
      const A = f.attack;
      if (!A) continue;
      A.t += dt;
      if (A.t >= A.dur * WIN[1] || f.ko > 0) { f.attack = null; continue; }
      f.root.updateMatrixWorld(true);
      const { pts, r } = this.hitPoints(f);
      const prev = A.prev; A.prev = pts.map((p) => p.clone());
      if (A.t < A.dur * WIN[0] || !prev || prev.length !== pts.length || dt <= 0) continue;
      for (let i = 0; i < pts.length; i++) {
        if (pts[i].distanceTo(prev[i]) / dt < MIN_SPEED) continue;   // lame immobile : ne blesse pas
        const p = pts[i];
        for (const o of figures) {
          if (o === f || o.ko > 0 || A.hit.has(o)) continue;
          if (p.y < o.pos.y - r || p.y > o.pos.y + BODY_H + r) continue;
          if (Math.hypot(p.x - o.pos.x, p.z - o.pos.z) > BODY_R + r) continue;
          A.hit.add(o);
          this.hit(f, o, A.dmg, A.lourd);
        }
      }
    }
  }

  hit(attacker, o, dmg, lourd) {
    let fx = o.pos.x - attacker.pos.x, fz = o.pos.z - attacker.pos.z;
    const d = Math.hypot(fx, fz);
    if (d > 1e-3) { fx /= d; fz /= d; } else { fx = Math.sin(attacker.heading); fz = Math.cos(attacker.heading); }
    if (o.sitting) { o.sitting = false; o.pos.y = 0; }
    o.hp = Math.max(0, o.hp - dmg); o.hpT = 4; o.flash = 0.15;
    o.kb.set(fx, 0, fz).multiplyScalar(lourd ? 3.2 : 1.4);
    o.targetHeading = Math.atan2(-fx, -fz);   // se tourne vers l'attaquant
    if (o.hp <= 0) {
      o.ko = KO_TIME; o.oneShot = null; o.emoting = null; o.aiming = null; o.attack = null; o.stopUpper?.(); o.play('Idle', 0.1, true);
      this.toast(`${o.look.name} est KO !`);
    } else if (o !== this.getPlayer()) {
      // une figurine frappee s'enfuit
      o.ai.goal = { x: o.pos.x + fx * 3, z: o.pos.z + fz * 3 }; o.ai.toSeat = false; o.ai.stuck = 0;
    }
  }

  update(dt, figures) {
    for (const f of figures) {
      if (f.kb.lengthSq() > 1e-4) { f.pos.addScaledVector(f.kb, dt); f.kb.multiplyScalar(Math.exp(-9 * dt)); }
      // flash rouge quand on est touche
      if (f.flash > 0 || f.flashOn) {
        f.flash -= dt; const on = f.flash > 0;
        if (on !== f.flashOn) { f.flashOn = on; for (const m of Object.values(f.mats)) m.emissive.setRGB(on ? 0.7 : 0, 0, 0); }
      }
      // KO : allongee sur le dos, puis se releve avec toute sa vie
      const lie = f.ko > 0 ? -Math.PI / 2 : 0;
      f.root.rotation.x += (lie - f.root.rotation.x) * Math.min(1, dt * 12);
      if (f.ko > 0) {
        f.ko -= dt; f.hpT = Math.max(f.hpT, 0.5);
        if (f.ko <= 0) { f.hp = HP_MAX; f.hpT = 1.5; f.playOnce?.('Jump'); }
      }
      f.hpT -= dt;
      this.bar(f);
    }
    for (const [f, b] of this.bars) if (!figures.includes(f)) { b.sprite.removeFromParent(); b.tex.dispose(); this.bars.delete(f); }
  }

  bar(f) {
    let b = this.bars.get(f);
    const show = f.hpT > 0;
    if (!b) {
      if (!show) return;
      const c = document.createElement('canvas'); c.width = 64; c.height = 10;
      const tex = new THREE.CanvasTexture(c); tex.magFilter = THREE.NearestFilter; tex.colorSpace = THREE.SRGBColorSpace;
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false }));
      sprite.scale.set(0.42, 0.066, 1); sprite.renderOrder = 999;
      this.scene.add(sprite);
      b = { c, tex, sprite, hp: -1 }; this.bars.set(f, b);
    }
    b.sprite.visible = show;
    if (!show) return;
    b.sprite.position.set(f.pos.x, f.pos.y + (f.ko > 0 ? 0.45 : 1.62), f.pos.z);
    if (b.hp !== f.hp) {
      b.hp = f.hp;
      const g = b.c.getContext('2d'), k = f.hp / HP_MAX;
      g.fillStyle = '#2a2140'; g.fillRect(0, 0, 64, 10);
      g.fillStyle = '#5a1d1d'; g.fillRect(2, 2, 60, 6);
      g.fillStyle = k > 0.5 ? '#4fd34f' : k > 0.25 ? '#f0c419' : '#e8413b'; g.fillRect(2, 2, Math.round(60 * k), 6);
      b.tex.needsUpdate = true;
    }
  }
}
