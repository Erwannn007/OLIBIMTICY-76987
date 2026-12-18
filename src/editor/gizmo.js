// Fleches de deplacement a la souris : rouge = gauche/droite (X), vert = monter/descendre (Y), bleu = avant/arriere (Z).
// On attrape une fleche et on tire : la cible recoit le deplacement le long de cet axe, dans le repere de `frame`.
import * as THREE from 'three';

const COLORS = ['#ff4040', '#3fd34f', '#3b7bff'];
const DIRS = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

export class Gizmo {
  constructor(scene, camera) {
    this.camera = camera;
    this.root = new THREE.Group();
    this.root.visible = false;
    this.root.renderOrder = 1000;
    this.handles = [];
    for (let a = 0; a < 3; a++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: COLORS[a], depthTest: false, depthWrite: false, transparent: true });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.8, 8), mat);
      shaft.position.y = 0.4;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 12), mat);
      tip.position.y = 0.94;
      // zone de prise plus large que la fleche
      const grab = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 6), new THREE.MeshBasicMaterial({ visible: false }));
      grab.position.y = 0.55;
      for (const m of [shaft, tip]) m.renderOrder = 1000;
      g.add(shaft, tip, grab);
      if (a === 0) g.rotation.z = -Math.PI / 2;
      if (a === 2) g.rotation.x = Math.PI / 2;
      g.userData.axis = a; grab.userData.axis = a;
      this.handles.push({ g, mat, grab });
      this.root.add(g);
    }
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
    dot.renderOrder = 1001;
    this.root.add(dot);
    scene.add(this.root);
    this.target = null; this.drag = null; this.hover = -1;
    this.ray = new THREE.Raycaster();
  }

  // target = { origin(): Vector3 monde, frame: Object3D (axes), move(axis, d) d en unites locales de frame, end() }
  attach(target) { this.target = target; this.root.visible = !!target; }

  update() {
    const t = this.target;
    if (!t) { this.root.visible = false; return; }
    this.root.visible = true;
    const o = t.origin();
    this.root.position.copy(o);
    t.frame.updateWorldMatrix(true, false);
    this.root.quaternion.copy(t.frame.getWorldQuaternion(new THREE.Quaternion()));
    // taille constante a l'ecran
    this.root.scale.setScalar(this.camera.position.distanceTo(o) * 0.085);
    this.root.updateMatrixWorld(true);
    this.handles.forEach((h, i) => { h.mat.opacity = this.drag?.axis === i || this.hover === i ? 1 : 0.85; h.mat.color.set(this.drag?.axis === i || this.hover === i ? '#ffd84a' : COLORS[i]); });
  }

  pickAxis(x, y) {
    if (!this.root.visible) return -1;
    this.ray.setFromCamera(new THREE.Vector2((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.handles.map((h) => h.grab), false)[0];
    return hit ? hit.object.userData.axis : -1;
  }

  // axe de l'ecran (pixels) correspondant a 1 unite locale le long de l'axe choisi
  screenAxis(axis) {
    const t = this.target, o = t.origin();
    const s = new THREE.Vector3(); t.frame.getWorldScale(s);
    const dirW = DIRS[axis].clone().applyQuaternion(t.frame.getWorldQuaternion(new THREE.Quaternion())).multiplyScalar(s.getComponent(axis));
    const p = (v) => { const q = v.clone().project(this.camera); return new THREE.Vector2((q.x + 1) / 2 * innerWidth, (1 - q.y) / 2 * innerHeight); };
    return p(o.clone().add(dirW)).sub(p(o));
  }

  down(x, y) {
    const axis = this.pickAxis(x, y);
    if (axis < 0) return false;
    this.drag = { axis, x, y, sa: this.screenAxis(axis) };
    return true;
  }
  move(x, y) {
    if (!this.drag) { this.hover = this.pickAxis(x, y); return; }
    const { sa } = this.drag, len2 = sa.lengthSq();
    if (len2 < 1e-6) return;
    const d = ((x - this.drag.x) * sa.x + (y - this.drag.y) * sa.y) / len2;
    this.drag.x = x; this.drag.y = y;
    if (d) this.target.move(this.drag.axis, d);
  }
  up() { if (!this.drag) return false; this.drag = null; this.target?.end?.(); return true; }
}
