// Petite ville generee en code. Toute la geometrie statique est fusionnee en un seul mesh
// (couleurs par sommet) => 1 seul draw call, leger sur mobile.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOON } from './figure.js';

export const HALF = 30; // la ville va de -30 a +30

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }

export class World {
  constructor(scene) {
    this.scene = scene;
    this.rects = [];   // colliders {x0,z0,x1,z1}
    this.circles = []; // colliders {x,z,r}
    this.seats = [];   // bancs {x,z,heading}
    this.parts = [];
    this.rand = rng(7);
    this.build();
  }

  // ---------------------------------------------------------------- outils
  add(geo, color, x = 0, y = 0, z = 0, ry = 0, sx = 1, sy = 1, sz = 1) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz)));
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.parts.push(g);
    return g;
  }
  box(w, h, d, color, x, y, z, ry = 0) { return this.add(new THREE.BoxGeometry(w, h, d), color, x, y + h / 2, z, ry); }
  solid(x0, z0, x1, z1) { this.rects.push({ x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) }); }

  // ---------------------------------------------------------------- sol en tuiles
  tileKind(x, z) {
    const ax = Math.abs(x + 0.5), az = Math.abs(z + 0.5);
    const r = Math.hypot(x + 0.5, z + 0.5);
    if (r < 7.5) return 'plaza';
    if ((ax < 2 || az < 2) && Math.max(ax, az) < HALF) return 'road';
    if ((ax < 3 || az < 3)) return 'walk';
    if (Math.abs(ax - 16) < 1.5 || Math.abs(az - 16) < 1.5) return 'path';
    return 'grass';
  }

  ground() {
    const pal = {
      grass: ['#7fc25b', '#79bb55', '#86c862', '#74b552'], road: ['#8d8f99', '#898b95'], walk: ['#d9d2c3', '#d2cabb'],
      plaza: ['#e6c9a0', '#dcbe93', '#e9cfa9'], path: ['#d8b27c', '#d1aa73'],
    };
    const pos = [], col = [];
    const c = new THREE.Color();
    for (let z = -HALF; z < HALF; z++) for (let x = -HALF; x < HALF; x++) {
      const k = this.tileKind(x, z);
      const list = pal[k];
      let hex = list[Math.floor(this.rand() * list.length)];
      if (k === 'plaza' && ((x + z) & 1)) hex = '#e0c296';
      c.set(hex);
      const q = [[x, z], [x, z + 1], [x + 1, z + 1], [x, z], [x + 1, z + 1], [x + 1, z]];
      for (const [px, pz] of q) { pos.push(px, 0, pz); col.push(c.r, c.g, c.b); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    this.parts.push(g);
  }

  // ---------------------------------------------------------------- elements
  house(x, z, w, d, h, wall, roof, ry = 0) {
    this.box(w, h, d, wall, x, 0, z);
    // toit pyramidal
    const r = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1);
    r.rotateY(Math.PI / 4);
    this.add(r, roof, x, h + 0.9, z, 0, w + 0.5, 1.8, d + 0.5);
    this.box(w + 0.1, 0.25, d + 0.1, '#e9e3d6', x, 0, z); // soubassement
    // porte + fenetres sur la face tournee vers la route (ry: 0=+z, PI/2=+x, PI=-z, -PI/2=-x)
    const fx = Math.sin(ry), fz = Math.cos(ry), sx = Math.cos(ry), sz = -Math.sin(ry);
    const front = (ry === 0 || Math.abs(ry) === Math.PI) ? d / 2 : w / 2;
    const span = (ry === 0 || Math.abs(ry) === Math.PI) ? w : d;
    const at = (u, y, wdt, hgt, color, depth = 0.12) =>
      this.add(new THREE.BoxGeometry(wdt, hgt, depth), color, x + fx * front + sx * u, y + hgt / 2, z + fz * front + sz * u, ry);
    at(0, 0, 0.9, 1.5, '#7a4a2a');
    at(0.28, 0.65, 0.1, 0.1, '#e8c04a', 0.2);
    for (const u of [-span / 2 + 0.9, span / 2 - 0.9]) {
      for (let y = 0.9; y < h - 0.7; y += 1.5) {
        at(u, y, 0.85, 0.8, '#ffffff', 0.1);
        at(u, y + 0.06, 0.65, 0.62, '#5fa9d6', 0.16);
      }
    }
    // fenetres laterales
    for (let y = 0.9; y < h - 0.7; y += 1.5) {
      for (const s of [-1, 1]) {
        const lx = x + sx * s * (span / 2), lz = z + sz * s * (span / 2);
        this.add(new THREE.BoxGeometry(0.65, 0.62, 0.16), '#5fa9d6', lx, y + 0.37, lz, ry + Math.PI / 2);
      }
    }
    this.solid(x - w / 2 - 0.05, z - d / 2 - 0.05, x + w / 2 + 0.05, z + d / 2 + 0.05);
  }

  tree(x, z, s = 1) {
    this.add(new THREE.CylinderGeometry(0.12 * s, 0.16 * s, 1.1 * s, 6), '#7a4f2d', x, 0.55 * s, z);
    const greens = ['#3f9a46', '#4fae4f', '#368a3e'];
    this.add(new THREE.IcosahedronGeometry(0.75 * s, 0), greens[Math.floor(this.rand() * 3)], x, 1.5 * s, z, this.rand() * 3);
    this.add(new THREE.IcosahedronGeometry(0.55 * s, 0), greens[Math.floor(this.rand() * 3)], x + 0.15 * s, 2.1 * s, z - 0.1, this.rand() * 3);
    this.circles.push({ x, z, r: 0.25 * s });
  }

  bench(x, z, ry) {
    const fx = Math.sin(ry), fz = Math.cos(ry);
    this.add(new THREE.BoxGeometry(1.4, 0.08, 0.42), '#b0743d', x, 0.36, z, ry);
    this.add(new THREE.BoxGeometry(1.4, 0.36, 0.08), '#b0743d', x - fx * 0.2, 0.62, z - fz * 0.2, ry);
    for (const s of [-0.6, 0.6]) this.add(new THREE.BoxGeometry(0.08, 0.36, 0.4), '#3b3b44', x + Math.cos(ry) * s, 0.18, z - Math.sin(ry) * s, ry);
    this.seats.push({ x: x + fx * 0.05, z: z + fz * 0.05, heading: ry });
    this.circles.push({ x, z, r: 0.35 });
  }

  lamp(x, z) {
    this.add(new THREE.CylinderGeometry(0.05, 0.07, 2.6, 6), '#33343d', x, 1.3, z);
    this.add(new THREE.BoxGeometry(0.28, 0.32, 0.28), '#fff1b0', x, 2.7, z);
    this.add(new THREE.ConeGeometry(0.26, 0.2, 4), '#33343d', x, 2.95, z, Math.PI / 4);
    this.circles.push({ x, z, r: 0.12 });
  }

  fountain() {
    this.add(new THREE.CylinderGeometry(2.4, 2.5, 0.5, 16), '#c8c3b8', 0, 0.25, 0);
    this.add(new THREE.CylinderGeometry(2.1, 2.1, 0.52, 16), '#4aa3dd', 0, 0.27, 0);
    this.add(new THREE.CylinderGeometry(0.35, 0.45, 1.3, 8), '#c8c3b8', 0, 0.65, 0);
    this.add(new THREE.CylinderGeometry(0.9, 0.7, 0.2, 12), '#c8c3b8', 0, 1.35, 0);
    this.add(new THREE.CylinderGeometry(0.75, 0.75, 0.22, 12), '#7cc4ee', 0, 1.36, 0);
    this.add(new THREE.ConeGeometry(0.3, 0.7, 8), '#bfe6fb', 0, 1.8, 0);
    this.circles.push({ x: 0, z: 0, r: 2.55 });
  }

  flowers(x, z, w, d) {
    this.box(w, 0.25, d, '#7a5236', x, 0, z);
    const cols = ['#e8414e', '#f5d73a', '#e46aa8', '#ffffff', '#7b3fb6'];
    for (let i = 0; i < w * d * 3; i++) {
      this.add(new THREE.BoxGeometry(0.14, 0.14, 0.14), cols[Math.floor(this.rand() * cols.length)],
        x + (this.rand() - 0.5) * (w - 0.2), 0.32, z + (this.rand() - 0.5) * (d - 0.2));
    }
    this.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2);
  }

  fence(x0, z0, x1, z1) {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    const n = Math.round(len / 0.6);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.add(new THREE.BoxGeometry(0.1, 0.6, 0.1), '#f2efe6', x0 + (x1 - x0) * t, 0.3, z0 + (z1 - z0) * t);
    }
    this.add(new THREE.BoxGeometry(0.06, 0.08, len), '#f2efe6', (x0 + x1) / 2, 0.45, (z0 + z1) / 2, ry);
    this.add(new THREE.BoxGeometry(0.06, 0.08, len), '#f2efe6', (x0 + x1) / 2, 0.22, (z0 + z1) / 2, ry);
    const pad = 0.08;
    this.solid(Math.min(x0, x1) - pad, Math.min(z0, z1) - pad, Math.max(x0, x1) + pad, Math.max(z0, z1) + pad);
  }

  // ---------------------------------------------------------------- plan de la ville
  build() {
    this.ground();
    this.fountain();
    const walls = ['#f4e4c1', '#f6c6b4', '#cfe3f2', '#f9f3e7', '#d9ecc9', '#f3d7e8', '#ffe28a', '#e7d3b8'];
    const roofs = ['#c9473a', '#3d6ea8', '#6b4a3a', '#2f7d5b', '#8a3f6e', '#d9822b'];
    const R = () => this.rand();
    // maisons le long des 2 rues principales, facade vers la rue
    for (const sx of [-1, 1]) {
      for (const t of [6.5, 12.5, 21.5]) {
        const w = 4 + Math.floor(R() * 2), d = 4, h = 2.6 + Math.floor(R() * 2) * 1.5;
        // rue nord-sud (x ~ 0) : maisons a x = sx*6.5, facade vers -sx
        for (const sz of [-1, 1]) {
          if (t < 8) continue;
          this.house(sx * 6, sz * t, d, w, h, walls[Math.floor(R() * walls.length)], roofs[Math.floor(R() * roofs.length)], sx > 0 ? -Math.PI / 2 : Math.PI / 2);
        }
        // rue est-ouest (z ~ 0)
        if (t < 8) continue;
        const h2 = 2.6 + Math.floor(R() * 2) * 1.5;
        this.house(sx * t, 6, w, d, h2, walls[Math.floor(R() * walls.length)], roofs[Math.floor(R() * roofs.length)], Math.PI);
        this.house(sx * t, -6, w, d, h2, walls[Math.floor(R() * walls.length)], roofs[Math.floor(R() * roofs.length)], 0);
      }
    }
    // place : bancs, lampadaires, fleurs
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      this.bench(Math.cos(a) * 4.6, Math.sin(a) * 4.6, Math.atan2(-Math.cos(a), -Math.sin(a)));
      this.lamp(Math.cos(a + 0.3) * 6.4, Math.sin(a + 0.3) * 6.4);
      this.lamp(Math.cos(a - 0.3) * 6.4, Math.sin(a - 0.3) * 6.4);
    }
    // parcs dans les coins : arbres, fleurs, barrieres
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const cx = sx * 16, cz = sz * 16;
      this.flowers(cx, cz, 2, 2);
      for (let i = 0; i < 7; i++) {
        const a = R() * Math.PI * 2, r = 3.5 + R() * 6;
        const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
        if ((Math.abs(x) < 9 && Math.abs(z) < 9) || this.blocked(x, z, 0.9)) continue;
        if (Math.abs(Math.abs(x) - 16) < 2 || Math.abs(Math.abs(z) - 16) < 2) continue;
        this.tree(x, z, 0.8 + R() * 0.5);
      }
      this.bench(cx + sx * 2.6, cz, sx > 0 ? -Math.PI / 2 : Math.PI / 2);
      this.fence(cx - 4, cz + sz * 9.5, cx + 4, cz + sz * 9.5);
    }
    // arbres le long du bord
    for (let i = -HALF + 2; i <= HALF - 2; i += 4) {
      for (const [x, z] of [[i, -HALF + 1], [i, HALF - 1], [-HALF + 1, i], [HALF - 1, i]]) {
        if (Math.abs(x) > 3 && Math.abs(z) > 3) this.tree(x, z, 0.9 + R() * 0.4);
      }
    }

    const geo = mergeGeometries(this.parts, false);
    this.parts = null;
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: TOON }));
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.mesh = mesh;
    this.scene.add(mesh);
  }

  // ---------------------------------------------------------------- collisions (cercle du perso vs decor)
  collide(p, r) {
    for (const b of this.rects) {
      const cx = Math.max(b.x0, Math.min(p.x, b.x1)), cz = Math.max(b.z0, Math.min(p.z, b.z1));
      const dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r; }
        else { // centre dans la boite : sortir par le cote le plus proche
          const opts = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0]);
          const [, ox, oz] = opts[0];
          if (ox) p.x = ox < 0 ? b.x0 - r : b.x1 + r; else p.z = oz < 0 ? b.z0 - r : b.z1 + r;
        }
      }
    }
    for (const c of this.circles) {
      const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m && d > 1e-6) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; }
    }
    p.x = Math.max(-HALF + 0.5, Math.min(HALF - 0.5, p.x));
    p.z = Math.max(-HALF + 0.5, Math.min(HALF - 0.5, p.z));
  }

  blocked(x, z, r = 0.3) {
    for (const b of this.rects) if (x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r) return true;
    for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
    return Math.abs(x) > HALF - 1 || Math.abs(z) > HALF - 1;
  }
}
