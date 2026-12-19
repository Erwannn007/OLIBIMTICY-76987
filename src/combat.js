// Combat : points de vie, coups qui touchent la figurine en face (au milieu de l'animation « frapper »),
// recul, flash rouge, barre de vie au-dessus de la tete, KO (allongee quelques secondes puis se releve).
import * as THREE from 'three';

export const HP_MAX = 100;
const REACH = 0.8;          // portee d'un coup (centre a centre)
const KO_TIME = 4;
const DEGATS = { rapide: 10, lourd: 25 };

export class Combat {
  constructor(scene, { toast, getPlayer }) {
    Object.assign(this, { scene, toast, getPlayer });
    this.bars = new Map();
  }

  init(f) {
    f.hp = HP_MAX; f.ko = 0; f.hpT = 0; f.flash = 0; f.pendingHit = null;
    f.kb = new THREE.Vector3();
    f.root.rotation.order = 'YXZ';
  }

  // lance un coup : l'animation est jouee par l'appelant, les degats tombent au milieu
  strike(f, anim) {
    const dmg = anim.degats || DEGATS[anim.force || 'rapide'];
    f.pendingHit = { t: anim.dur * 0.5, dmg, lourd: anim.force === 'lourd' };
  }

  hit(attacker, figures) {
    const { dmg, lourd } = attacker.pendingHit; attacker.pendingHit = null;
    const fx = Math.sin(attacker.heading), fz = Math.cos(attacker.heading);
    let best = null, bd = REACH;
    for (const o of figures) {
      if (o === attacker || o.ko > 0) continue;
      const dx = o.pos.x - attacker.pos.x, dz = o.pos.z - attacker.pos.z, d = Math.hypot(dx, dz);
      if (d < bd && (dx * fx + dz * fz) / (d || 1) > 0.35) { bd = d; best = o; }
    }
    if (!best) return;
    const o = best;
    if (o.sitting) { o.sitting = false; o.pos.y = 0; }
    o.hp = Math.max(0, o.hp - dmg); o.hpT = 4; o.flash = 0.15;
    o.kb.set(fx, 0, fz).multiplyScalar(lourd ? 3.2 : 1.4);
    o.targetHeading = Math.atan2(-fx, -fz);   // se tourne vers l'attaquant
    if (o.hp <= 0) {
      o.ko = KO_TIME; o.oneShot = null; o.emoting = null; o.aiming = null; o.play('Idle', 0.1, true);
      this.toast(`${o.look.name} est KO !`);
    } else if (o !== this.getPlayer()) {
      // une figurine frappee s'enfuit
      o.ai.goal = { x: o.pos.x + fx * 3, z: o.pos.z + fz * 3 }; o.ai.toSeat = false; o.ai.stuck = 0;
    }
  }

  update(dt, figures) {
    for (const f of figures) {
      if (f.pendingHit && (f.pendingHit.t -= dt) <= 0) this.hit(f, figures);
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
