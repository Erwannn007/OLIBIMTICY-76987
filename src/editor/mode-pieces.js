// Onglet « Pieces ».
//  - Pieces entieres : liste a cases (choisir) + oeil (masquer), clic ou survol sur la figurine, fleches pour deplacer
//    a la souris, reglages precis replies. Isoler, tout montrer, retirer du jeu.
//  - Bouts : pinceau / rectangle / clic sur un morceau pour choisir des sommets, fleches pour les deplacer,
//    reglages precis replies, supprimer le bout.
import * as THREE from 'three';
import {
  PIECE_MESHES, GEOS, EDITS, VIEW_HIDDEN, PART_ZERO, partTune, partDefault, setPartTune, setEdits, geoState, packIdx, refreshAll,
} from '../figure.js';
import { HAIRS, HATS, BEARDS } from '../look.js';
import { setTint, setHover } from './tint.js';

const NAMES = { Head: 'Tête', Torso: 'Torse', Hips: 'Pièce intérieure (bassin)', Skirt: 'Jupe', LegL: 'Jambe G', LegR: 'Jambe D', LegBootsL: 'Botte G', LegBootsR: 'Botte D' };
const KIND = { Hair: ['Cheveux', HAIRS], Hat: ['Chapeaux', HATS], Beard: ['Barbes', BEARDS] };
const ORDER = ['Head', 'Torso', 'Hips', 'LegL', 'LegR', 'LegBootsL', 'LegBootsR', 'Skirt'];
const SLIDERS = [
  ['Position', [['x', 'Gauche / droite', -150, 150, 1], ['y', 'Monter / descendre', -200, 200, 1], ['z', 'Avant / arrière', -150, 150, 1]]],
  ['Rotation', [['rx', 'Bascule avant / arrière', -180, 180, 0.5], ['ry', 'Tourner', -180, 180, 0.5], ['rz', 'Pencher sur le côté', -180, 180, 0.5]]],
  ['Taille', [['size', 'Taille globale (%)', 10, 250, 1], ['w', 'Largeur (%)', 10, 250, 1], ['h', 'Hauteur (%)', 10, 250, 1], ['d', 'Profondeur (%)', 10, 250, 1],
    ['thick', 'Épaisseur (gonfler / amincir)', -30, 40, 0.5]]],
];
const BIT_SLIDERS = [
  ['Déplacer', [['t0', 'Gauche / droite', -300, 300, 1], ['t1', 'Monter / descendre', -300, 300, 1], ['t2', 'Avant / arrière', -300, 300, 1]]],
  ['Tourner', [['r0', 'Bascule (X)', -180, 180, 0.5], ['r1', 'Tourner (Y)', -180, 180, 0.5], ['r2', 'Pencher (Z)', -180, 180, 0.5]]],
  ['Taille', [['s0', 'Largeur (%)', 0, 300, 1], ['s1', 'Hauteur (%)', 0, 300, 1], ['s2', 'Profondeur (%)', 0, 300, 1], ['g', 'Gonfler / amincir', -30, 40, 0.5]]],
];
const BIT_ZERO = { t0: 0, t1: 0, t2: 0, r0: 0, r1: 0, r2: 0, s0: 100, s1: 100, s2: 100, g: 0 };
const AX = ['x', 'y', 'z'];

export function piecesMode({ studio, fig, changed, commit, toast, showLook, gizmo }) {
  const label = (key) => {
    const m = key.match(/^(Hair|Hat|Beard)_(.+)$/);
    if (m) return (KIND[m[1]][1].find((o) => o[0] === m[2]) || [m[2], m[2]])[1];
    return NAMES[key] || key;
  };
  const group = (key) => (key.match(/^(Hair|Hat|Beard)_/) ? KIND[key.split('_')[0]][0] : 'Corps');
  const keys = () => Object.keys(fig.parts).sort((a, b) => ((ORDER.indexOf(a) + 1) || 99) - ((ORDER.indexOf(b) + 1) || 99) || a.localeCompare(b));
  const limbs = (show) => { for (const t of fig.tune) { t.armM.visible = show; t.handM.visible = show; } };

  let sel = [];            // pieces choisies (la premiere = celle dont on voit les valeurs)
  let bits = false;        // sous-mode bouts
  let tool = 'brush';      // bouts : brush | box | island
  let brush = 22;          // rayon du pinceau (pixels)
  let through = false;     // prendre aussi les sommets caches derriere
  let vsel = new Map();    // bouts : meshKey -> Set d'indices
  let curOp = null;        // operation en cours sur le bout choisi
  let shown = false;
  const points = new Map();
  const open = new Set(['Corps']);

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="at-row ed-seg"><button data-p="whole">Pièces entières</button><button data-p="bits">✂ Bouts de pièce</button></div>
    <div class="ed-whole">
      <div class="ed-plist"></div>
      <div class="ed-sel-title"></div>
      <div class="at-row"><button data-p="isolate" title="I">Isoler</button><button data-p="showall" title="Alt+H">Tout montrer</button>
        <button data-p="remove" class="danger" title="Suppr">Retirer du jeu</button></div>
      <details class="ed-fine"><summary>Réglages précis</summary><div class="ed-sliders"></div>
        <div class="at-row"><button data-p="resetpiece">Revenir au réglage validé</button></div></details>
    </div>
    <div class="ed-bits-ui" hidden>
      <div class="ed-bit-title"></div>
      <div class="at-row ed-tools"><button data-tool="brush">🖌 Pinceau</button><button data-tool="box">▭ Rectangle</button><button data-tool="island">☝ Morceau</button></div>
      <label class="ed-brush"><span>Taille du pinceau</span><input type="range" min="4" max="80" step="1"><output></output></label>
      <div class="at-row"><button data-p="vall" title="Ctrl+A">Tout</button><button data-p="vnone" title="Échap">Rien</button><button data-p="vinv">Inverser</button>
        <label class="at-check"><input type="checkbox" class="ed-through"> à travers</label></div>
      <div class="at-row"><button data-p="vdel" class="danger" title="Suppr">Supprimer ce bout</button><button data-p="vnew">Nouveau déplacement</button></div>
      <details class="ed-fine"><summary>Réglages précis</summary><div class="ed-bit-sliders"></div>
        <div class="at-row"><button data-p="vlink">+ morceaux reliés</button><button data-p="vreset">Annuler tous les bouts de la pièce</button></div></details>
    </div>`;
  const $ = (s) => root.querySelector(s);

  // ---------------------------------------------------------------- liste a cases
  function drawList() {
    const by = {};
    for (const k of keys()) (by[group(k)] ||= []).push(k);
    $('.ed-plist').innerHTML = ['Corps', 'Cheveux', 'Chapeaux', 'Barbes'].filter((g) => by[g]).map((g) => `
      <details class="ed-pgrp" data-g="${g}" ${open.has(g) || by[g].some((k) => sel.includes(k)) ? 'open' : ''}><summary>${g}</summary>
      ${by[g].map((k) => {
        const T = partTune(k), mod = JSON.stringify(T) !== JSON.stringify(partDefault(k)) || PIECE_MESHES[k].some((mk) => EDITS[mk]);
        return `<div class="ed-prow ${sel.includes(k) ? 'on' : ''} ${T.hide ? 'gone' : ''}" data-k="${k}">
          <input type="checkbox" ${sel.includes(k) ? 'checked' : ''} title="choisir (plusieurs possibles)">
          <button class="ed-eye" title="masquer / montrer">${VIEW_HIDDEN.has(k) ? '◌' : '👁'}</button>
          <span>${label(k)}${mod ? ' ●' : ''}${T.hide ? ' (retirée du jeu)' : ''}</span></div>`;
      }).join('')}</details>`).join('');
    for (const d of root.querySelectorAll('.ed-pgrp')) d.ontoggle = () => { if (d.open) open.add(d.dataset.g); else open.delete(d.dataset.g); };
  }
  function select(k, add) {
    if (!k) sel = [];
    else if (add) sel = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
    else sel = [k];
    if (sel[0]) reveal(sel[0]);
    vsel = new Map(); curOp = null;
    draw();
  }
  function reveal(k) {
    const m = k.match(/^(Hair|Hat|Beard)_(.+)$/);
    if (m) showLook({ [{ Hair: 'hair', Hat: 'hat', Beard: 'beard' }[m[1]]]: m[2] });
    else if (/^LegBoots/.test(k)) showLook({ legwear: 'bottes' });
    else if (/^Leg[LR]$/.test(k) && fig.look.legwear === 'bottes') showLook({ legwear: 'pantalon' });
    else if (k === 'Skirt') showLook({ legwear: 'jupe' });
    VIEW_HIDDEN.delete(k); fig.applyPartTune(k);
  }

  // ---------------------------------------------------------------- curseurs
  function row(name, min, max, step, v, set, dbl) {
    const r = document.createElement('label');
    r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" step="${step}" value="${v}">`;
    const [rng, num] = r.querySelectorAll('input');
    const go = (x) => { x = +x || 0; rng.value = num.value = x; set(x); };
    rng.oninput = () => go(rng.value); num.onchange = () => go(num.value); rng.ondblclick = () => go(dbl);
    return r;
  }
  function drawSliders() {
    const box = $('.ed-sliders'); box.innerHTML = '';
    $('.ed-sel-title').textContent = sel.length
      ? `${sel.map(label).join(', ')} — tire les flèches sur la figurine pour déplacer`
      : 'Coche une pièce, ou clique-la sur la figurine (Ctrl/Maj = plusieurs).';
    if (!sel.length) return;
    const T = partTune(sel[0]);
    for (const [title, list] of SLIDERS) {
      const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
      for (const [k, name, min, max, step] of list) box.appendChild(row(name, min, max, step, T[k], (v) => {
        const delta = v - partTune(sel[0])[k];
        for (const key of sel) setPartTune(key, { [k]: +(partTune(key)[k] + delta).toFixed(3) });
        changed(); drawList(); refreshPoints();
      }, partDefault(sel[0])[k]));
    }
  }

  // ---------------------------------------------------------------- bouts : selection de sommets
  const meshOf = (mk) => fig.parts[GEOS[mk].piece].meshes[+mk.split('/')[1]];
  const total = () => [...vsel.values()].reduce((n, s) => n + s.size, 0);
  const sig = () => [...vsel.entries()].map(([k, s]) => k + ':' + s.size + ':' + [...s].slice(0, 50).join(',')).join('|');
  const pieceMeshKeys = () => (sel[0] ? PIECE_MESHES[sel[0]] : []);
  function refreshPoints() {
    for (const p of points.values()) { p.removeFromParent(); p.geometry.dispose(); }
    points.clear();
    if (!bits || !shown) return;
    for (const [mk, set] of vsel) {
      if (!set.size) continue;
      const mesh = meshOf(mk), a = mesh.geometry.attributes.position.array, arr = new Float32Array(set.size * 3);
      let j = 0; for (const i of set) { arr[j++] = a[i * 3]; arr[j++] = a[i * 3 + 1]; arr[j++] = a[i * 3 + 2]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd84a', size: 5, sizeAttenuation: false, depthTest: false, transparent: true }));
      p.renderOrder = 999; p.raycast = () => {}; p.userData.editorHelper = true;
      mesh.add(p); points.set(mk, p);
    }
  }
  // sommets de la piece vus a l'ecran (x, y), avec test « face a la camera » sauf en mode a travers
  function forEachScreenVertex(cb) {
    const cam = studio.camera, v = new THREE.Vector3(), n = new THREE.Vector3(), camPos = cam.getWorldPosition(new THREE.Vector3());
    for (const mk of pieceMeshKeys()) {
      const mesh = meshOf(mk); if (!mesh.visible) continue;
      const a = mesh.geometry.attributes.position.array, st = geoState(mesh.geometry);
      const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
      for (let i = 0; i < a.length / 3; i++) {
        v.fromArray(a, i * 3).applyMatrix4(mesh.matrixWorld);
        if (!through) { n.fromArray(st.dir, i * 3).applyMatrix3(nm); if (n.dot(camPos.clone().sub(v)) < 0) continue; }
        v.project(cam);
        if (v.z > 1) continue;
        cb(mk, i, (v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight);
      }
    }
  }
  function boxSelect(r, remove) {
    forEachScreenVertex((mk, i, x, y) => {
      if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1) return;
      const set = vsel.get(mk) || new Set(); vsel.set(mk, set);
      if (remove) set.delete(i); else set.add(i);
    });
    curOp = null; drawBits();
  }
  function paint(x, y, remove) {
    const r2 = brush * brush;
    forEachScreenVertex((mk, i, vx, vy) => {
      if ((vx - x) ** 2 + (vy - y) ** 2 > r2) return;
      const set = vsel.get(mk) || new Set(); vsel.set(mk, set);
      if (remove) set.delete(i); else set.add(i);
    });
    curOp = null; refreshPoints(); updateGizmo();
  }
  const LINKS = new WeakMap();
  function components(geo) {
    let c = LINKS.get(geo); if (c) return c;
    const st = geoState(geo), n = st.orig.length / 3, par = Int32Array.from({ length: n }, (_, i) => i);
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    if (st.index) for (let f = 0; f < st.index.length; f += 3) { join(st.index[f], st.index[f + 1]); join(st.index[f], st.index[f + 2]); }
    const byPos = new Map();
    for (let i = 0; i < n; i++) {
      const k = `${st.orig[i * 3].toFixed(5)},${st.orig[i * 3 + 1].toFixed(5)},${st.orig[i * 3 + 2].toFixed(5)}`;
      if (byPos.has(k)) join(i, byPos.get(k)); else byPos.set(k, i);
    }
    c = Int32Array.from({ length: n }, (_, i) => find(i)); LINKS.set(geo, c); return c;
  }
  function growLinked(mk) {
    const set = vsel.get(mk); if (!set?.size) return;
    const comp = components(meshOf(mk).geometry), roots = new Set([...set].map((i) => comp[i]));
    for (let i = 0; i < comp.length; i++) if (roots.has(comp[i])) set.add(i);
  }
  function centroidWorld() {
    const cw = new THREE.Vector3(); let n = 0;
    for (const [mk, set] of vsel) { const m = meshOf(mk), a = m.geometry.attributes.position.array; for (const i of set) { cw.add(new THREE.Vector3().fromArray(a, i * 3).applyMatrix4(m.matrixWorld)); n++; } }
    return n ? cw.divideScalar(n) : null;
  }
  // operation sur le bout choisi : creee au premier mouvement, modifiee ensuite
  function opFor() {
    const s = sig();
    if (curOp && curOp.sig === s) return curOp;
    if (!total()) { toast('Choisis d\'abord un bout (pinceau, rectangle ou clic)'); return null; }
    const cw = centroidWorld(), ops = new Map();
    for (const [mk, set] of vsel) {
      if (!set.size) continue;
      const m = meshOf(mk), c = m.worldToLocal(cw.clone());
      const op = { v: packIdx([...set]), c: c.toArray().map((x) => +x.toFixed(5)), t: [0, 0, 0], r: [0, 0, 0], s: [100, 100, 100], g: 0 };
      setEdits(mk, [...(EDITS[mk] || []), op]);
      ops.set(mk, op);
    }
    curOp = { sig: s, ops, vals: { ...BIT_ZERO } };
    return curOp;
  }
  function setBit(k, v) {
    const o = opFor(); if (!o) return;
    o.vals[k] = v;
    for (const [mk, op] of o.ops) {
      if (k[0] === 't') op.t[+k[1]] = v; else if (k[0] === 'r') op.r[+k[1]] = v; else if (k[0] === 's') op.s[+k[1]] = v; else op.g = v;
      setEdits(mk, EDITS[mk]);
    }
    changed(); refreshPoints();
  }
  function drawBits() {
    $('.ed-bit-title').textContent = sel[0]
      ? `« ${label(sel[0])} » : ${total()} points choisis. ${{ brush: 'Peins sur la pièce (Alt = effacer).', box: 'Trace un rectangle (Maj = ajouter, Alt = enlever).', island: 'Clique un morceau (Maj = ajouter).' }[tool]} Puis tire les flèches.`
      : 'Choisis d\'abord une pièce (onglet « Pièces entières » ou clic sur la figurine).';
    for (const b of root.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === tool);
    $('.ed-brush').hidden = tool !== 'brush';
    const box = $('.ed-bit-sliders'); box.innerHTML = '';
    const vals = curOp && curOp.sig === sig() ? curOp.vals : BIT_ZERO;
    for (const [title, list] of BIT_SLIDERS) {
      const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
      for (const [k, name, min, max, step] of list) box.appendChild(row(name, min, max, step, vals[k], (v) => setBit(k, v), BIT_ZERO[k]));
    }
    refreshPoints(); updateGizmo();
  }

  // ---------------------------------------------------------------- fleches (deplacer a la souris)
  function updateGizmo() {
    if (!shown) return;
    if (bits) {
      const first = [...vsel.entries()].find(([, s]) => s.size);
      if (!first) { gizmo.attach(null); return; }
      const mesh = meshOf(first[0]);
      gizmo.attach({
        frame: mesh,
        origin: () => centroidWorld() || new THREE.Vector3(),
        move: (axis, d) => { const o = opFor(); if (o) setBit('t' + axis, +(o.vals['t' + axis] + d * 1000).toFixed(2)); },
        end: () => { commit(); drawBits(); },
      });
    } else {
      const p = sel[0] && fig.parts[sel[0]];
      if (!p) { gizmo.attach(null); return; }
      gizmo.attach({
        frame: p.piv.parent,
        origin: () => p.piv.getWorldPosition(new THREE.Vector3()),
        move: (axis, d) => { for (const k of sel) setPartTune(k, { [AX[axis]]: +(partTune(k)[AX[axis]] + d * 1000).toFixed(2) }); refreshPoints(); },
        end: () => { commit(); drawSliders(); drawList(); },
      });
    }
  }

  function retint() { if (shown) setTint(sel.flatMap((k) => fig.parts[k]?.meshes || [])); }
  function draw() {
    for (const b of root.querySelectorAll('.ed-seg button')) b.classList.toggle('on', (b.dataset.p === 'bits') === bits);
    $('.ed-whole').hidden = bits; $('.ed-bits-ui').hidden = !bits;
    drawList();
    if (bits) drawBits(); else { drawSliders(); refreshPoints(); updateGizmo(); }
    retint();
  }

  // ---------------------------------------------------------------- actions
  function act(p) {
    if (p === 'whole') { bits = false; vsel = new Map(); curOp = null; draw(); }
    if (p === 'bits') { if (!sel[0]) { toast('Choisis d\'abord une pièce'); return; } bits = true; sel = [sel[0]]; vsel = new Map(); curOp = null; draw(); }
    if (p === 'isolate') { if (!sel.length) return; for (const k of keys()) if (!sel.includes(k)) VIEW_HIDDEN.add(k); limbs(false); refreshAll(); drawList(); }
    if (p === 'showall') { VIEW_HIDDEN.clear(); limbs(true); refreshAll(); drawList(); }
    if (p === 'remove') {
      if (!sel.length) return;
      const hide = partTune(sel[0]).hide ? 0 : 1;
      for (const k of sel) setPartTune(k, { hide });
      toast(hide ? 'Retirée du jeu (Ctrl+Z pour annuler)' : 'Remise dans le jeu'); drawList();
    }
    if (p === 'resetpiece') resetSelection('saved');
    if (p === 'vall') { for (const mk of pieceMeshKeys()) vsel.set(mk, new Set(Array.from({ length: meshOf(mk).geometry.attributes.position.count }, (_, i) => i))); curOp = null; drawBits(); }
    if (p === 'vnone') { vsel = new Map(); curOp = null; drawBits(); }
    if (p === 'vinv') {
      for (const mk of pieceMeshKeys()) { const s = vsel.get(mk) || new Set(), n = meshOf(mk).geometry.attributes.position.count, inv = new Set(); for (let i = 0; i < n; i++) if (!s.has(i)) inv.add(i); vsel.set(mk, inv); }
      curOp = null; drawBits();
    }
    if (p === 'vlink') { for (const mk of vsel.keys()) growLinked(mk); curOp = null; drawBits(); }
    if (p === 'vnew') { curOp = null; drawBits(); toast('Le prochain déplacement repart de zéro'); }
    if (p === 'vdel') {
      if (!total()) { toast('Aucun bout choisi'); return; }
      for (const [mk, set] of vsel) if (set.size) setEdits(mk, [...(EDITS[mk] || []), { v: packIdx([...set]), hide: 1 }]);
      vsel = new Map(); curOp = null; drawBits(); drawList(); toast('Bout supprimé (Ctrl+Z pour annuler)');
    }
    if (p === 'vreset') { for (const mk of pieceMeshKeys()) setEdits(mk, null); vsel = new Map(); curOp = null; drawBits(); drawList(); }
  }
  root.addEventListener('click', (e) => {
    const rowEl = e.target.closest('.ed-prow');
    if (rowEl) {
      const k = rowEl.dataset.k;
      if (e.target.closest('.ed-eye')) {
        if (VIEW_HIDDEN.has(k)) VIEW_HIDDEN.delete(k); else VIEW_HIDDEN.add(k);
        fig.applyPartTune(k); drawList(); return;
      }
      if (e.target.matches('input[type=checkbox]')) { select(k, true); return; }
      select(k, e.ctrlKey || e.metaKey || e.shiftKey); return;
    }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.tool) { tool = b.dataset.tool; drawBits(); }
    if (b.dataset.p) act(b.dataset.p);
  });
  $('.ed-through').onchange = (e) => { through = e.target.checked; };
  const br = $('.ed-brush input'), bo = $('.ed-brush output');
  br.value = brush; bo.textContent = brush;
  br.oninput = () => { brush = +br.value; bo.textContent = brush; };

  function resetPiece(k, to) {
    setPartTune(k, to === 'zero' ? { ...PART_ZERO } : null);
    for (const mk of PIECE_MESHES[k]) setEdits(mk, null);
  }
  function resetSelection(to = 'saved') {
    if (bits && total()) { act('vreset'); return; }
    if (!sel.length) { toast('Rien de sélectionné : choisis d\'abord une pièce'); return; }
    for (const k of sel) resetPiece(k, to);
    draw();
  }
  function resetMode(to = 'saved') {
    for (const k of keys()) resetPiece(k, to);
    VIEW_HIDDEN.clear(); limbs(true); refreshAll(); vsel = new Map(); curOp = null;
    if (shown) draw();
  }
  function neutral() {
    fig.mixer.stopAllAction(); fig.oneShot = null; fig.current = null;
    const a = fig.actions.Idle; if (a) { a.reset().play(); a.paused = true; a.time = 0; fig.mixer.update(0); }
  }
  // survol : la piece sous la souris s'allume
  const pieceUnder = (hit) => (hit ? fig.parts[hit.object.userData.piece]?.meshes || [] : []);

  return {
    root,
    help: 'Clic = choisir · flèches = déplacer · Ctrl+Z / Ctrl+Y annuler / rétablir · Suppr retirer (ou supprimer le bout) · Échap rien · I isoler.',
    show() { shown = true; neutral(); draw(); },
    hide() { shown = false; bits = false; vsel = new Map(); refreshPoints(); VIEW_HIDDEN.clear(); limbs(true); refreshAll(); gizmo.attach(null); setTint([]); setHover([]); },
    reload() { curOp = null; if (shown) draw(); },
    retint, resetSelection, resetMode,
    // outil de la souris dans la vue : 'brush' (peindre), 'box' (rectangle) ou rien (clic / rotation)
    dragTool: () => (bits && sel[0] && tool !== 'island' ? tool : null),
    onBox(r, e) { if (!e.shiftKey && !e.altKey) vsel = new Map(); boxSelect(r, e.altKey); },
    onBrush(x, y, e, first) { if (first && !e.shiftKey && !e.altKey && !total()) vsel = new Map(); paint(x, y, e.altKey); if (first) drawBits(); },
    onBrushEnd() { drawBits(); },
    brushRadius: () => (bits && tool === 'brush' && sel[0] ? brush : 0),
    onHover(hit) { setHover(bits ? [] : pieceUnder(hit)); },
    onPick(hit, e) {
      if (bits) {
        if (!hit) return;
        if (hit.object.userData.piece !== sel[0]) { sel = [hit.object.userData.piece]; reveal(sel[0]); vsel = new Map(); curOp = null; draw(); return; }
        if (tool !== 'island') return;
        const mk = hit.object.userData.meshKey;
        if (!e.shiftKey && !e.altKey) vsel = new Map();
        const set = vsel.get(mk) || new Set(); vsel.set(mk, set);
        const comp = components(hit.object.geometry), root0 = comp[hit.face.a];
        for (let i = 0; i < comp.length; i++) if (comp[i] === root0) (e.altKey ? set.delete(i) : set.add(i));
        curOp = null; drawBits(); return;
      }
      if (!hit) { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) select(null); return; }
      select(hit.object.userData.piece, e.ctrlKey || e.metaKey || e.shiftKey);
    },
    onKey(e) {
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'a') { if (bits) act('vall'); else { sel = keys().filter((x) => fig.parts[x].piv.visible); draw(); } return true; }
      if (k === 'escape') { if (bits && total()) act('vnone'); else select(null); return true; }
      if (k === 'delete' || k === 'backspace') { act(bits ? 'vdel' : 'remove'); return true; }
      if (k === 'h' && e.altKey) { act('showall'); return true; }
      if (k === 'i') { act('isolate'); return true; }
      if (k === 'b') { tool = 'brush'; drawBits(); return true; }
      if (k === 'r') { tool = 'box'; drawBits(); return true; }
      return false;
    },
  };
}
