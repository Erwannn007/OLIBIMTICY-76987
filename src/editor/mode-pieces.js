// Onglet « Pieces » : choisir une ou plusieurs pieces (liste ou clic sur la figurine), les deplacer / tourner /
// agrandir / gonfler, les masquer dans la vue, les isoler, les retirer du jeu.
// Sous-mode « Bouts » : choisir des sommets d'une piece (rectangle, clic = morceau relie) et ne modifier que ce bout.
import * as THREE from 'three';
import {
  PIECE_MESHES, GEOS, EDITS, VIEW_HIDDEN, partTune, partDefault, setPartTune, setEdits, geoState, packIdx, unpackIdx, refreshAll,
} from '../figure.js';
import { HAIRS, HATS, BEARDS } from '../look.js';
import { PART_ZERO } from '../figure.js';
import { setTint } from './tint.js';

const NAMES = { Head: 'Tête', Torso: 'Torse', Hips: 'Pièce intérieure (bassin)', Skirt: 'Jupe', LegL: 'Jambe G', LegR: 'Jambe D', LegBootsL: 'Botte G', LegBootsR: 'Botte D' };
const KIND = { Hair: ['Cheveux', HAIRS], Hat: ['Chapeaux', HATS], Beard: ['Barbes', BEARDS] };
const SLIDERS = [
  ['Position', [['x', 'Gauche / droite', -150, 150, 1], ['y', 'Monter / descendre', -200, 200, 1], ['z', 'Avant / arrière', -150, 150, 1]]],
  ['Rotation', [['rx', 'Bascule avant / arrière', -180, 180, 0.5], ['ry', 'Tourner', -180, 180, 0.5], ['rz', 'Pencher sur le côté', -180, 180, 0.5]]],
  ['Taille', [['size', 'Taille globale (%)', 10, 250, 1], ['w', 'Largeur (%)', 10, 250, 1], ['h', 'Hauteur (%)', 10, 250, 1], ['d', 'Profondeur (%)', 10, 250, 1],
    ['thick', 'Épaisseur (gonfler / amincir)', -30, 40, 0.5]]],
];
const BIT_SLIDERS = [
  ['Déplacer le bout', [['t0', 'Gauche / droite', -150, 150, 1], ['t1', 'Monter / descendre', -150, 150, 1], ['t2', 'Avant / arrière', -150, 150, 1]]],
  ['Tourner le bout', [['r0', 'Bascule (X)', -180, 180, 0.5], ['r1', 'Tourner (Y)', -180, 180, 0.5], ['r2', 'Pencher (Z)', -180, 180, 0.5]]],
  ['Taille du bout', [['s0', 'Largeur (%)', 0, 300, 1], ['s1', 'Hauteur (%)', 0, 300, 1], ['s2', 'Profondeur (%)', 0, 300, 1], ['g', 'Gonfler / amincir', -30, 40, 0.5]]],
];
const BIT_ZERO = { t0: 0, t1: 0, t2: 0, r0: 0, r1: 0, r2: 0, s0: 100, s1: 100, s2: 100, g: 0 };

export function piecesMode({ studio, fig, changed, toast, showLook }) {
  const label = (key) => {
    const m = key.match(/^(Hair|Hat|Beard)_(.+)$/);
    if (m) return (KIND[m[1]][1].find((o) => o[0] === m[2]) || [m[2], m[2]])[1];
    return NAMES[key] || key;
  };
  const group = (key) => (key.match(/^(Hair|Hat|Beard)_/) ? KIND[key.split('_')[0]][0] : 'Corps');
  const ORDER = ['Head', 'Torso', 'Hips', 'LegL', 'LegR', 'LegBootsL', 'LegBootsR', 'Skirt'];
  const keys = () => Object.keys(fig.parts).sort((a, b) => ((ORDER.indexOf(a) + 1) || 99) - ((ORDER.indexOf(b) + 1) || 99) || a.localeCompare(b));
  // bras et mains (onglet Bras) : masques avec « Isoler », reaffiches avec « Tout reafficher »
  const limbs = (show) => { for (const t of fig.tune) { t.armM.visible = show; t.handM.visible = show; } };

  let sel = [];            // pieces choisies (la premiere = celle dont on voit les valeurs)
  let bits = false;        // sous-mode bouts
  let vsel = new Map();    // bouts : meshKey -> Set d'indices de sommets
  let curOp = null;        // operation en cours sur le bout choisi : { sig, ops: Map(meshKey -> op) }
  let through = false;     // rectangle : prendre aussi les sommets caches derriere
  const points = new Map();

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="at-row"><button data-p="bits" class="ed-bits">✂ Bouts de pièce : non</button>
      <button data-p="hideview" title="H">Masquer (vue)</button><button data-p="isolate" title="I">Isoler</button>
      <button data-p="showall" title="Alt+H">Tout réafficher</button><button data-p="remove" class="danger" title="Suppr">Retirer du jeu</button></div>
    <div class="ed-pieces"></div>
    <div class="ed-piece-ui">
      <h3 class="ed-sel-title"></h3>
      <div class="ed-sliders"></div>
      <div class="at-row"><button data-p="resetpiece">Réinitialiser la pièce</button><button data-p="zero">Mettre tout à zéro</button></div>
    </div>
    <div class="ed-bit-ui" hidden>
      <h3 class="ed-bit-title"></h3>
      <div class="at-row"><button data-p="vall" title="Ctrl+A">Tout</button><button data-p="vnone" title="Échap">Rien</button>
        <button data-p="vinv" title="Ctrl+I">Inverser</button><button data-p="vlink" title="L">+ morceaux reliés</button>
        <label class="at-check"><input type="checkbox" class="ed-through"> à travers (prendre aussi l'arrière)</label></div>
      <div class="ed-bit-sliders"></div>
      <div class="at-row"><button data-p="vnew">Nouvelle opération</button><button data-p="vdel" class="danger" title="Suppr">Supprimer ce bout</button>
        <button data-p="vreset">Annuler les bouts de la pièce</button></div>
    </div>`;
  const $ = (s) => root.querySelector(s);

  // ---------------------------------------------------------------- liste des pieces
  function drawList() {
    const by = {};
    for (const k of keys()) (by[group(k)] ||= []).push(k);
    $('.ed-pieces').innerHTML = ['Corps', 'Cheveux', 'Chapeaux', 'Barbes'].filter((g) => by[g]).map((g) => `
      <div class="ed-grp"><span>${g}</span>${by[g].map((k) => {
        const T = partTune(k), mod = JSON.stringify(T) !== JSON.stringify(partDefault(k)) || PIECE_MESHES[k].some((mk) => EDITS[mk]);
        return `<button data-k="${k}" class="${sel.includes(k) ? 'on' : ''} ${T.hide ? 'gone' : ''} ${VIEW_HIDDEN.has(k) ? 'veiled' : ''}">${mod ? '● ' : ''}${label(k)}</button>`;
      }).join('')}</div>`).join('');
  }
  function select(k, add) {
    if (!k) { sel = []; }
    else if (add) sel = sel.includes(k) ? sel.filter((x) => x !== k) : [...sel, k];
    else sel = [k];
    if (sel[0]) reveal(sel[0]);
    vsel = new Map(); curOp = null;
    draw();
  }
  // montrer sur la figurine la piece choisie (coiffure, chapeau, barbe, bottes, jupe)
  function reveal(k) {
    const m = k.match(/^(Hair|Hat|Beard)_(.+)$/);
    if (m) showLook({ [{ Hair: 'hair', Hat: 'hat', Beard: 'beard' }[m[1]]]: m[2] });
    else if (/^LegBoots/.test(k)) showLook({ legwear: 'bottes' });
    else if (/^Leg[LR]$/.test(k) && fig.look.legwear === 'bottes') showLook({ legwear: 'pantalon' });
    else if (k === 'Skirt') showLook({ legwear: 'jupe' });
    VIEW_HIDDEN.delete(k); fig.applyPartTune(k);
  }

  // ---------------------------------------------------------------- curseurs de piece
  function drawSliders() {
    const box = $('.ed-sliders'); box.innerHTML = '';
    $('.ed-sel-title').textContent = sel.length ? (sel.length > 1 ? `${sel.length} pièces : ${sel.map(label).join(', ')} (les curseurs décalent tout)` : label(sel[0])) : 'Clique une pièce sur la figurine ou dans la liste (Ctrl/Maj = plusieurs)';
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
  function row(name, min, max, step, v, set, dbl) {
    const r = document.createElement('label');
    r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" step="${step}" value="${v}">`;
    const [rng, num] = r.querySelectorAll('input');
    const go = (x) => { x = +x || 0; rng.value = num.value = x; set(x); };
    rng.oninput = () => go(rng.value); num.onchange = () => go(num.value); rng.ondblclick = () => go(dbl);
    return r;
  }

  // ---------------------------------------------------------------- bouts : selection de sommets
  const meshOf = (mk) => fig.parts[GEOS[mk].piece].meshes[+mk.split('/')[1]];
  const total = () => [...vsel.values()].reduce((n, s) => n + s.size, 0);
  const sig = () => [...vsel.entries()].map(([k, s]) => k + ':' + [...s].sort((a, b) => a - b).join(',')).join('|');
  function refreshPoints() {
    for (const p of points.values()) { p.removeFromParent(); p.geometry.dispose(); }
    points.clear();
    if (!bits) return;
    for (const [mk, set] of vsel) {
      if (!set.size) continue;
      const mesh = meshOf(mk), a = mesh.geometry.attributes.position.array, arr = new Float32Array(set.size * 3);
      let j = 0; for (const i of set) { arr[j++] = a[i * 3]; arr[j++] = a[i * 3 + 1]; arr[j++] = a[i * 3 + 2]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd84a', size: 5, sizeAttenuation: false, depthTest: false, transparent: true }));
      p.renderOrder = 999; p.raycast = () => {};
      mesh.add(p); points.set(mk, p);
    }
  }
  function pieceMeshKeys() { return sel[0] ? PIECE_MESHES[sel[0]] : []; }
  function boxSelect(r, mode) {
    const cam = studio.camera, v = new THREE.Vector3(), n = new THREE.Vector3(), camPos = cam.getWorldPosition(new THREE.Vector3());
    for (const mk of pieceMeshKeys()) {
      const mesh = meshOf(mk), a = mesh.geometry.attributes.position.array, st = geoState(mesh.geometry);
      const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
      const set = vsel.get(mk) || new Set();
      for (let i = 0; i < a.length / 3; i++) {
        v.fromArray(a, i * 3).applyMatrix4(mesh.matrixWorld);
        if (!through) { n.fromArray(st.dir, i * 3).applyMatrix3(nm); if (n.dot(camPos.clone().sub(v)) < 0) continue; }
        v.project(cam);
        const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
        if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && v.z < 1) { if (mode === 'remove') set.delete(i); else set.add(i); }
      }
      vsel.set(mk, set);
    }
    curOp = null; drawBits();
  }
  // morceaux relies : sommets d'une meme face + sommets a la meme position (coutures)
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

  // operation sur le bout choisi : creee au premier mouvement de curseur, modifiee ensuite
  function opFor() {
    const s = sig();
    if (curOp && curOp.sig === s) return curOp;
    if (!total()) { toast('Choisis d\'abord un bout (rectangle ou clic sur la pièce)'); return null; }
    // centre du bout (repere du monde -> repere de chaque mesh)
    const cw = new THREE.Vector3(); let n = 0;
    for (const [mk, set] of vsel) { const m = meshOf(mk), a = m.geometry.attributes.position.array; for (const i of set) { cw.add(new THREE.Vector3().fromArray(a, i * 3).applyMatrix4(m.matrixWorld)); n++; } }
    cw.divideScalar(n);
    const ops = new Map();
    for (const [mk, set] of vsel) {
      if (!set.size) continue;
      const m = meshOf(mk), c = m.worldToLocal(cw.clone()), st = geoState(m.geometry);
      // centre exprime dans la geometrie d'origine (les operations s'appliquent l'une apres l'autre)
      const op = { v: packIdx([...set]), c: c.toArray().map((x) => +x.toFixed(5)), t: [0, 0, 0], r: [0, 0, 0], s: [100, 100, 100], g: 0 };
      void st;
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
    changed(); refreshPoints(); drawList();
  }
  function drawBits() {
    $('.ed-bit-title').textContent = sel[0]
      ? `Bouts de « ${label(sel[0])} » : ${total()} sommets choisis. Glisse dans la vue pour un rectangle (Maj = ajouter, Alt = enlever), clic = morceau relié.`
      : 'Choisis d\'abord une pièce';
    const box = $('.ed-bit-sliders'); box.innerHTML = '';
    const vals = curOp && curOp.sig === sig() ? curOp.vals : BIT_ZERO;
    for (const [title, list] of BIT_SLIDERS) {
      const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
      for (const [k, name, min, max, step] of list) box.appendChild(row(name, min, max, step, vals[k], (v) => setBit(k, v), BIT_ZERO[k]));
    }
    refreshPoints();
  }

  function draw() {
    drawList();
    $('.ed-bits').textContent = `✂ Bouts de pièce : ${bits ? 'oui' : 'non'}`;
    $('.ed-bits').classList.toggle('on', bits);
    $('.ed-piece-ui').hidden = bits; $('.ed-bit-ui').hidden = !bits;
    if (bits) drawBits(); else { drawSliders(); refreshPoints(); }
    retint();
  }

  // ---------------------------------------------------------------- actions
  function act(p) {
    if (p === 'bits') { bits = !bits; if (bits && sel.length > 1) sel = [sel[0]]; vsel = new Map(); curOp = null; draw(); }
    if (p === 'hideview') { for (const k of sel) VIEW_HIDDEN.add(k); refreshAll(); drawList(); }
    if (p === 'isolate') { if (!sel.length) return; for (const k of keys()) if (!sel.includes(k)) VIEW_HIDDEN.add(k); limbs(false); refreshAll(); drawList(); }
    if (p === 'showall') { VIEW_HIDDEN.clear(); limbs(true); refreshAll(); drawList(); }
    if (p === 'remove') {
      if (!sel.length) return;
      const hide = partTune(sel[0]).hide ? 0 : 1;
      for (const k of sel) setPartTune(k, { hide });
      changed(); toast(hide ? 'Retirée du jeu (Ctrl+Z pour annuler)' : 'Remise dans le jeu'); drawList();
    }
    if (p === 'resetpiece') resetSelection('saved');
    if (p === 'zero') { for (const k of sel) setPartTune(k, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, size: 100, w: 100, h: 100, d: 100, thick: 0, hide: 0 }); changed(); draw(); }
    if (p === 'vall') { for (const mk of pieceMeshKeys()) vsel.set(mk, new Set(Array.from({ length: meshOf(mk).geometry.attributes.position.count }, (_, i) => i))); curOp = null; drawBits(); }
    if (p === 'vnone') { vsel = new Map(); curOp = null; drawBits(); }
    if (p === 'vinv') {
      for (const mk of pieceMeshKeys()) { const s = vsel.get(mk) || new Set(), n = meshOf(mk).geometry.attributes.position.count, inv = new Set(); for (let i = 0; i < n; i++) if (!s.has(i)) inv.add(i); vsel.set(mk, inv); }
      curOp = null; drawBits();
    }
    if (p === 'vlink') { for (const mk of vsel.keys()) growLinked(mk); curOp = null; drawBits(); }
    if (p === 'vnew') { curOp = null; drawBits(); toast('Les curseurs repartent de zéro pour ce bout'); }
    if (p === 'vdel') {
      if (!total()) { toast('Aucun bout choisi'); return; }
      for (const [mk, set] of vsel) if (set.size) setEdits(mk, [...(EDITS[mk] || []), { v: packIdx([...set]), hide: 1 }]);
      vsel = new Map(); curOp = null; changed(); drawBits(); drawList(); toast('Bout supprimé (Ctrl+Z pour annuler)');
    }
    if (p === 'vreset') { for (const mk of pieceMeshKeys()) setEdits(mk, null); vsel = new Map(); curOp = null; changed(); drawBits(); drawList(); }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) select(b.dataset.k, e.ctrlKey || e.metaKey || e.shiftKey);
    if (b.dataset.p) act(b.dataset.p);
  });
  $('.ed-through').onchange = (e) => { through = e.target.checked; };

  // to = 'saved' (reglage valide du code) ou 'zero' (piece d'origine, sans reglage)
  function resetPiece(k, to) {
    setPartTune(k, to === 'zero' ? { ...PART_ZERO } : null);
    for (const mk of PIECE_MESHES[k]) setEdits(mk, null);
  }
  function resetSelection(to = 'saved') {
    if (bits && total()) { act('vreset'); return; }
    if (!sel.length) { toast('Rien de sélectionné : clique d\'abord une pièce'); return; }
    for (const k of sel) resetPiece(k, to);
    draw();
  }
  function resetMode(to = 'saved') {
    for (const k of keys()) resetPiece(k, to);
    VIEW_HIDDEN.clear(); limbs(true); refreshAll(); vsel = new Map(); curOp = null;
    if (root.isConnected) draw();
  }
  const retint = () => setTint(root.isConnected ? sel.flatMap((k) => fig.parts[k]?.meshes || []) : []);

  // pose neutre pour choisir et modifier les pieces
  function neutral() {
    fig.mixer.stopAllAction(); fig.oneShot = null; fig.current = null;
    const a = fig.actions.Idle; if (a) { a.reset().play(); a.paused = true; a.time = 0; fig.mixer.update(0); }
  }

  return {
    root,
    help: 'Clic sur la figurine = choisir (Ctrl/Maj = plusieurs). Ctrl+A tout · Échap rien · H masquer · I isoler · Alt+H tout réafficher · Suppr retirer du jeu (ou supprimer le bout) · Ctrl+Z / Ctrl+Y annuler / rétablir.',
    show() { neutral(); draw(); },
    hide() { bits = false; vsel = new Map(); refreshPoints(); VIEW_HIDDEN.clear(); limbs(true); refreshAll(); setTint([]); },
    retint,
    reload() { curOp = null; draw(); },
    resetSelection, resetMode,
    wantsBox: () => bits && !!sel[0],
    onBox(r, e) { if (!e.shiftKey && !e.altKey) vsel = new Map(); boxSelect(r, e.altKey ? 'remove' : 'add'); },
    onPick(hit, e) {
      if (bits) {
        if (!hit || hit.object.userData.piece !== sel[0]) { if (hit) { bits = false; select(hit.object.userData.piece); bits = true; draw(); } return; }
        const mk = hit.object.userData.meshKey, f = hit.face;
        if (!e.shiftKey && !e.altKey) vsel = new Map();
        const set = vsel.get(mk) || new Set(); vsel.set(mk, set);
        const comp = components(hit.object.geometry), root0 = comp[f.a];
        for (let i = 0; i < comp.length; i++) if (comp[i] === root0) (e.altKey ? set.delete(i) : set.add(i));
        curOp = null; drawBits(); return;
      }
      if (!hit) { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) select(null); return; }
      select(hit.object.userData.piece, e.ctrlKey || e.metaKey || e.shiftKey);
    },
    onKey(e) {
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'a') { if (bits) act('vall'); else { sel = keys().filter((x) => fig.parts[x].piv.visible); draw(); } return true; }
      if (mod && k === 'i' && bits) { act('vinv'); return true; }
      if (k === 'escape') { if (bits && total()) act('vnone'); else select(null); return true; }
      if (k === 'delete' || k === 'backspace') { act(bits ? 'vdel' : 'remove'); return true; }
      if (k === 'h' && e.altKey) { act('showall'); return true; }
      if (k === 'h') { act('hideview'); return true; }
      if (k === 'i') { act('isolate'); return true; }
      if (k === 'l' && bits) { act('vlink'); return true; }
      return false;
    },
  };
}
