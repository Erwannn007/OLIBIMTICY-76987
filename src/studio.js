// Studio du createur : fond degrade, podium, eclairage 3 points, figurine qui tourne.
// + Thumbs : petit rendu 3D separe pour fabriquer les vignettes des options.
import * as THREE from 'three';
import { Figure, FIG_SCALE } from './figure.js';

function gradientTexture(inner, outer, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size / 2, size * 0.45, size * 0.05, size / 2, size * 0.5, size * 0.75);
  grad.addColorStop(0, inner); grad.addColorStop(1, outer);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lights(scene, shadow) {
  scene.add(new THREE.HemisphereLight('#f4f9ff', '#b9c7dd', 1.5));
  const key = new THREE.DirectionalLight('#fff6e6', 2.3);
  key.position.set(2.2, 4, 3.2);
  if (shadow) {
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 1.4, bottom: -1.4, near: 0.5, far: 12 });
    key.shadow.bias = -0.002;
  }
  const rim = new THREE.DirectionalLight('#cfe4ff', 1.1);
  rim.position.set(-2.5, 2.5, -3);
  scene.add(key, rim);
}

// vues de camera : cible (y), hauteur a cadrer, elevation
export const VIEWS = {
  body: { y: 0.66, need: 1.75, elev: 0.16, thumb: 1.5 },
  head: { y: 1.08, need: 0.95, elev: 0.1, thumb: 0.4 },
  torso: { y: 0.74, need: 1.15, elev: 0.12, thumb: 0.62 },
  legs: { y: 0.36, need: 1.15, elev: 0.2, thumb: 0.72 },
};

export class Studio {
  constructor() {
    this.scene = new THREE.Scene();
    this.scene.background = gradientTexture('#e6f3ff', '#6fa3e3');
    lights(this.scene, true);
    const podium = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.14, 56),
      new THREE.MeshStandardMaterial({ color: '#f6f8fc', roughness: 0.6 }));
    top.position.y = -0.07; top.receiveShadow = true;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.665, 0.665, 0.035, 56),
      new THREE.MeshStandardMaterial({ color: '#ffd84a', roughness: 0.5 }));
    band.position.y = -0.1;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.12, 56),
      new THREE.MeshStandardMaterial({ color: '#dfe7f3', roughness: 0.7 }));
    base.position.y = -0.2; base.receiveShadow = true;
    podium.add(top, band, base);
    this.podium = podium;
    this.scene.add(podium);
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
    this.fig = null;
    this.yaw = 0; this.spin = 0;
    this.view = 'body';
    this.camY = VIEWS.body.y; this.camD = 5; this.camE = VIEWS.body.elev;
    this.hd = false;
  }

  open(look) {
    if (!this.fig) { this.fig = new Figure(look); this.fig.root.position.set(0, 0, 0); this.scene.add(this.fig.root); }
    this.fig.setLook(look);
    this.fig.heading = this.fig.targetHeading = 0;
    this.yaw = -0.45;
    this.fig.playOnce('Wave');
  }
  setLook(look) { this.fig?.setLook(look); }
  setView(v) { this.view = v; }

  // area = zone libre (px) ou poser la figurine : {x, y, w, h}
  update(dt, area) {
    const W = innerWidth, H = innerHeight;
    this.yaw += this.spin * dt;
    if (this.fig) {
      this.fig.root.rotation.y = this.yaw;
      this.fig.mixer.update(dt);
    }
    const v = VIEWS[this.view];
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const aspect = W / H;
    const d = Math.max((v.need * H) / area.h, (v.need * 0.62 * W) / (area.w * aspect)) / (2 * tan);
    const k = Math.min(1, dt * 7);
    this.camY += (v.y - this.camY) * k;
    this.camD += (d - this.camD) * k;
    this.camE += ((this.topView ? 1.25 : v.elev) - this.camE) * k;
    const c = this.camera;
    c.position.set(0, this.camY + Math.sin(this.camE) * this.camD, Math.cos(this.camE) * this.camD);
    c.lookAt(0, this.camY, 0);
    c.aspect = aspect;
    // centre de la figurine au milieu de la zone libre
    const cx = area.x + area.w / 2, cy = area.y + area.h / 2;
    c.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    c.updateProjectionMatrix();
  }
}

// ----------------------------------------------------------------------------- vignettes
export class Thumbs {
  constructor(size = 128) {
    this.size = size;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(size, size, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    lights(this.scene, false);
    this.camera = new THREE.PerspectiveCamera(24, 1, 0.1, 20);
    this.fig = null;
    this.cache = new Map();
    this.queue = [];
    this.busy = false;
  }

  // demande une vignette ; cb(dataURL) appele des qu'elle est prete
  request(look, view, cb) {
    const key = view + JSON.stringify(look);
    if (this.cache.has(key)) { cb(this.cache.get(key)); return; }
    this.queue.push({ look, view, cb, key });
    if (!this.busy) this.pump();
  }
  clear() { this.queue.length = 0; }

  // vignette d'un objet (ex. une arme couchee) : cadre automatiquement, rendu tout de suite
  object(key, obj) {
    if (this.cache.has(key)) return this.cache.get(key);
    if (!this.objScene) { this.objScene = new THREE.Scene(); lights(this.objScene, false); }
    this.objScene.add(obj);
    const s = new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere());
    const d = s.radius / Math.tan(THREE.MathUtils.degToRad(12)) * 1.02;
    this.camera.position.set(s.center.x, s.center.y + d * 0.25, s.center.z + d * 0.97);
    this.camera.lookAt(s.center);
    this.renderer.render(this.objScene, this.camera);
    this.objScene.remove(obj);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.cache.set(key, url);
    return url;
  }

  pump() {
    this.busy = true;
    const job = this.queue.shift();
    if (!job) { this.busy = false; return; }
    if (this.cache.has(job.key)) { job.cb(this.cache.get(job.key)); setTimeout(() => this.pump(), 0); return; }
    if (!this.fig) { this.fig = new Figure(job.look); this.scene.add(this.fig.root); this.fig.mixer.stopAllAction(); }
    this.fig.setLook(job.look);
    this.fig.root.rotation.y = -0.4;
    const v = VIEWS[job.view];
    const d = v.thumb / (2 * Math.tan(THREE.MathUtils.degToRad(12)));
    this.camera.position.set(0, v.y + Math.sin(v.elev) * d, Math.cos(v.elev) * d);
    this.camera.lookAt(0, v.y + (job.view === 'head' ? 0.02 : 0), 0);
    this.renderer.render(this.scene, this.camera);
    const url = this.renderer.domElement.toDataURL('image/png');
    this.cache.set(job.key, url);
    job.cb(url);
    setTimeout(() => this.pump(), 0);
  }
}

export { FIG_SCALE };
