// Sculpteur de barbe (comme le mode Sculpt de Blender, en simple).
// Charge assets/source/beard/fournie.obj (coordonnees de la vraie tete du jeu) + la tete et le torse de assets/figure.glb.
// « Enregistrer le fichier » telecharge fournie_sculpt.obj : meme ordre de sommets et memes faces que la source.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const SRC = '../assets/source/beard/fournie.obj';
const KEY = 'olibimticy.sculpt.fournie';
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(devicePixelRatio);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9e9ec);
const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 10);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a95, 1.6));
const key = new THREE.DirectionalLight(0xffffff, 2.2); camera.add(key); key.position.set(0.6, 0.8, 0.3);
key.target.position.set(0, 0, -1); camera.add(key.target);
scene.add(camera);

function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// ------------------------------------------------------------------ camera orbitale
const cam = { yaw: 0, pitch: 0.05, dist: 0.75, target: new THREE.Vector3(0, 0.775, 0.02) };
const VIEWS = { face: [0, 0.05], '34': [0.65, 0.12], profil: [Math.PI / 2, 0.02], dessous: [0, -0.7], dos: [Math.PI, 0.1] };
function placeCam() {
  const c = Math.cos(cam.pitch);
  camera.position.set(Math.sin(cam.yaw) * c, Math.sin(cam.pitch), Math.cos(cam.yaw) * c).multiplyScalar(cam.dist).add(cam.target);
  camera.lookAt(cam.target);
}

// ------------------------------------------------------------------ OBJ (garde le fichier pour le reecrire a l'identique)
let objLines = [], vLine = [], faces = [];
function parseObj(txt) {
  objLines = txt.split('\n'); vLine = []; faces = [];
  const pos = [];
  objLines.forEach((l, i) => {
    if (l.startsWith('v ')) { const p = l.split(/\s+/); pos.push(+p[1], +p[2], +p[3]); vLine.push(i); }
    else if (l.startsWith('f ')) faces.push(l.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1));
  });
  return new Float32Array(pos);
}

let geo, beard, P, ORIG, NB;
const mat = new THREE.MeshStandardMaterial({ color: 0x8e8e96, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });

function buildBeard(pos) {
  P = pos; ORIG = pos.slice();
  const idx = [];
  const nb = Array.from({ length: P.length / 3 }, () => new Set());
  for (const f of faces) {
    for (let k = 1; k + 1 < f.length; k++) idx.push(f[0], f[k], f[k + 1]);
    for (let k = 0; k < f.length; k++) { const a = f[k], b = f[(k + 1) % f.length]; nb[a].add(b); nb[b].add(a); }
  }
  NB = nb.map((s) => [...s]);
  geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  beard = new THREE.Mesh(geo, mat);
  scene.add(beard);
}
function refresh() {
  geo.attributes.position.needsUpdate = true;
  geo.computeVertexNormals(); geo.computeBoundingSphere(); geo.computeBoundingBox();
}

// ------------------------------------------------------------------ tete et torse du jeu (pour voir la barbe en place)
const body = [];
new GLTFLoader().load('../assets/figure.glb', (g) => {
  const want = { Head: 0xf2c9a6 };          // pas le torse : il cachait le bas de la barbe
  g.scene.traverse((o) => {
    const n = o.isMesh && o.name.replace(/\.\d+$/, '').replace(/_\d+$/, '');
    if (!n || !(n in want)) return;
    const m = new THREE.Mesh(o.geometry, new THREE.MeshStandardMaterial({ color: want[n], roughness: 0.7 }));
    m.userData.n = n; body.push(m); scene.add(m);
  });
});

// ------------------------------------------------------------------ reglages
const st = { tool: 'grab', radius: 0.02, strength: 0.5, sym: true };
const $r = $('#radius'), $s = $('#strength');
function ui() {
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === st.tool));
  $('#sym').classList.toggle('on', st.sym);
  $r.value = Math.round(st.radius * 1000); $('#rv').textContent = Math.round(st.radius * 1000) + ' mm';
  $s.value = Math.round(st.strength * 100); $('#sv').textContent = Math.round(st.strength * 100) + ' %';
}
$r.oninput = () => { st.radius = $r.value / 1000; ui(); };
$s.oninput = () => { st.strength = $s.value / 100; ui(); };
document.querySelectorAll('[data-tool]').forEach((b) => b.onclick = () => { st.tool = b.dataset.tool; ui(); });
document.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => view(b.dataset.view));
$('#sym').onclick = () => { st.sym = !st.sym; ui(); };
$('#head').onclick = () => { const v = !body[0]?.visible; body.forEach((m) => m.visible = v); $('#head').classList.toggle('on', !v); };
$('#facets').onclick = () => { mat.flatShading = !mat.flatShading; mat.needsUpdate = true; $('#facets').classList.toggle('on', mat.flatShading); };
$('#refbtn').onclick = () => { const r = $('#ref'); r.style.display = r.style.display === 'block' ? 'none' : 'block'; $('#refbtn').classList.toggle('on'); };
function view(n) { [cam.yaw, cam.pitch] = VIEWS[n]; }

// ------------------------------------------------------------------ annuler / retablir / sauvegarde locale
const undo = [], redo = [];
function pushUndo() { undo.push(P.slice()); if (undo.length > 80) undo.shift(); redo.length = 0; }
function swap(from, to) { if (!from.length) return; to.push(P.slice()); P.set(from.pop()); refresh(); store(); }
$('#undo').onclick = () => swap(undo, redo);
$('#redo').onclick = () => swap(redo, undo);
$('#reset').onclick = () => { pushUndo(); P.set(ORIG); refresh(); store(); msg('Revenu à la barbe d\'origine (Ctrl+Z pour annuler).'); };
function store() {
  try {
    const b = new Uint8Array(P.buffer); let s = '';
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
    localStorage.setItem(KEY, JSON.stringify({ n: P.length, d: btoa(s) }));
  } catch (e) { /* plein : tant pis */ }
}
function restore() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!j || j.n !== P.length) return false;
    const s = atob(j.d), b = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    P.set(new Float32Array(b.buffer)); refresh(); return true;
  } catch (e) { return false; }
}
let msgT;
function msg(t) { $('#msg').textContent = t; clearTimeout(msgT); msgT = setTimeout(() => $('#msg').textContent = '', 9000); }

// ------------------------------------------------------------------ enregistrer pour Claude
$('#save').onclick = () => {
  const out = objLines.slice();
  vLine.forEach((li, i) => { out[li] = `v ${P[i * 3].toFixed(6)} ${P[i * 3 + 1].toFixed(6)} ${P[i * 3 + 2].toFixed(6)}`; });
  const txt = out.filter((l) => !l.startsWith('vn ') && !l.startsWith('vt '))
    .map((l) => l.startsWith('f ') ? 'f ' + l.trim().split(/\s+/).slice(1).map((t) => t.split('/')[0]).join(' ') : l)
    .join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
  a.download = 'fournie_sculpt.obj'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  msg('Enregistré dans Téléchargements : fournie_sculpt.obj. Dis à Claude « c\'est fait ».');
};

// ------------------------------------------------------------------ pinceaux
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function pick(e) {
  ndc.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const h = beard && ray.intersectObject(beard, false)[0];
  if (!h) return null;
  const n = h.face.normal.clone();
  if (n.dot(ray.ray.direction) > 0) n.negate();          // normale tournee vers moi (surface vue)
  return { p: h.point.clone(), n };
}
const fall = (d, r) => { const t = 1 - d / r; return t <= 0 ? 0 : t * t * (3 - 2 * t); };

// pour chaque sommet proche : poids et cote (0 = centre du coup, 1 = son miroir en symetrie)
function gather(p) {
  const r = st.radius, out = [];
  const m = new THREE.Vector3(-p.x, p.y, p.z);
  for (let i = 0, n = P.length / 3; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    const d0 = Math.hypot(x - p.x, y - p.y, z - p.z);
    const d1 = st.sym ? Math.hypot(x - m.x, y - m.y, z - m.z) : Infinity;
    const side = d1 < d0 ? 1 : 0, d = Math.min(d0, d1);
    if (d < r) out.push([i, fall(d, r), side]);
  }
  return out;
}
const mir = (v, side) => side ? new THREE.Vector3(-v.x, v.y, v.z) : v;

function dab(tool, hit, stroke, invert) {
  const list = gather(hit.p);
  const k = st.strength;
  if (tool === 'smooth') {
    const np = new Map();
    for (const [i, w] of list) {
      const nb = NB[i]; if (!nb.length) continue;
      let ax = 0, ay = 0, az = 0;
      for (const j of nb) { ax += P[j * 3]; ay += P[j * 3 + 1]; az += P[j * 3 + 2]; }
      const f = Math.min(1, w * k);
      np.set(i, [P[i * 3] + (ax / nb.length - P[i * 3]) * f, P[i * 3 + 1] + (ay / nb.length - P[i * 3 + 1]) * f, P[i * 3 + 2] + (az / nb.length - P[i * 3 + 2]) * f]);
    }
    for (const [i, v] of np) P.set(v, i * 3);
  } else if (tool === 'push') {
    const amt = 0.0012 * k * (invert ? -1 : 1);
    for (const [i, w, side] of list) {
      const n = mir(hit.n, side);
      P[i * 3] += n.x * amt * w; P[i * 3 + 1] += n.y * amt * w; P[i * 3 + 2] += n.z * amt * w;
    }
  } else if (tool === 'scrape') {
    // plan fixe pendant tout le coup : ce qui depasse est ramene dessus
    for (const [i, w, side] of list) {
      const n = mir(stroke.n0, side), o = mir(stroke.p0, side);
      const h = (P[i * 3] - o.x) * n.x + (P[i * 3 + 1] - o.y) * n.y + (P[i * 3 + 2] - o.z) * n.z;
      if (h <= 0) continue;
      const f = h * Math.min(1, w * (0.25 + k));
      P[i * 3] -= n.x * f; P[i * 3 + 1] -= n.y * f; P[i * 3 + 2] -= n.z * f;
    }
  }
}

// ------------------------------------------------------------------ souris
let drag = null;
const el = renderer.domElement;
el.addEventListener('contextmenu', (e) => e.preventDefault());
el.addEventListener('pointerdown', (e) => {
  el.setPointerCapture(e.pointerId);
  const hit = e.button === 0 && !e.altKey ? pick(e) : null;
  if (hit) {
    pushUndo();
    const tool = e.shiftKey ? 'smooth' : st.tool;
    drag = { mode: 'sculpt', tool, p0: hit.p, n0: hit.n, x: e.clientX, y: e.clientY, inv: e.ctrlKey || e.metaKey };
    if (tool === 'grab') {
      drag.list = gather(hit.p);
      drag.orig = P.slice();
      drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), hit.p);
    } else { dab(tool, hit, drag, drag.inv); refresh(); }
  } else {
    drag = { mode: (e.button === 1 || (e.button === 2 && e.shiftKey)) ? 'pan' : 'orbit', x: e.clientX, y: e.clientY };
  }
});
el.addEventListener('pointermove', (e) => {
  showRing(e);
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (drag.mode === 'orbit') {
    cam.yaw -= dx * 0.008; cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + dy * 0.008));
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (drag.mode === 'pan') {
    const s = cam.dist * 0.0012;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    cam.target.addScaledVector(right, -dx * s).addScaledVector(up, dy * s);
    drag.x = e.clientX; drag.y = e.clientY;
  } else if (drag.tool === 'grab') {
    ndc.set(e.clientX / innerWidth * 2 - 1, -e.clientY / innerHeight * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const q = ray.ray.intersectPlane(drag.plane, new THREE.Vector3());
    if (!q) return;
    const d = q.sub(drag.p0);
    for (const [i, w, side] of drag.list) {
      const f = w * (0.35 + 0.65 * st.strength);
      P[i * 3] = drag.orig[i * 3] + (side ? -d.x : d.x) * f;
      P[i * 3 + 1] = drag.orig[i * 3 + 1] + d.y * f;
      P[i * 3 + 2] = drag.orig[i * 3 + 2] + d.z * f;
    }
    refresh();
  } else {
    const hit = pick(e);
    if (hit) { dab(drag.tool, hit, drag, drag.inv || e.ctrlKey || e.metaKey); refresh(); }
  }
});
const end = () => { if (drag?.mode === 'sculpt') store(); drag = null; };
el.addEventListener('pointerup', end);
el.addEventListener('pointercancel', end);
el.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.dist = Math.max(0.12, Math.min(3, cam.dist * Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
}, { passive: false });

const ring = $('#ring');
function showRing(e) {
  const hit = (!drag || drag.mode === 'sculpt') && pick(e);
  if (!hit) { ring.style.display = 'none'; return; }
  const a = hit.p.clone().project(camera);
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  const b = hit.p.clone().addScaledVector(right, st.radius).project(camera);
  const px = Math.abs(b.x - a.x) * innerWidth / 2;
  ring.style.display = 'block';
  ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
  ring.style.width = ring.style.height = 2 * px + 'px';
}

// ------------------------------------------------------------------ clavier
addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? swap(redo, undo) : swap(undo, redo); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); swap(redo, undo); return; }
  if (e.ctrlKey || e.metaKey) return;
  const tools = { g: 'grab', r: 'scrape', p: 'push', s: 'smooth' };
  if (tools[k]) { st.tool = tools[k]; ui(); }
  else if (k === 'x') { st.sym = !st.sym; ui(); }
  else if (k === 'h') $('#head').click();
  else if (k === '1') view('face');
  else if (k === '3') view('profil');
  else if (k === '7') view('dessous');
  else if (e.key === '[') { st.radius = Math.max(0.003, st.radius / 1.15); ui(); }
  else if (e.key === ']') { st.radius = Math.min(0.08, st.radius * 1.15); ui(); }
});

// ------------------------------------------------------------------ demarrage
fetch(SRC, { cache: 'no-store' }).then((r) => r.text()).then((t) => {
  buildBeard(parseObj(t));
  if (restore()) msg('Ton travail précédent est rechargé.');
  ui();
});
ui();
(function loop() { placeCam(); renderer.render(scene, camera); requestAnimationFrame(loop); })();
