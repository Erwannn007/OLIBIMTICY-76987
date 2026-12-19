// Editeur unique (ouvrir le jeu avec #edit ; #arms, #hair et #anim ouvrent directement le bon onglet).
// Onglets : Pieces (pieces entieres et bouts de pieces), Bras, Arme (placement dans la main), Anim, Vetements (createur de hauts et de bas). Annuler / retablir communs a tout l'editeur.
// Tout est enregistre sur l'appareil (localStorage). Pour Claude, deux copies separees :
//   onglet Anim -> « Copier les animations » = ANIMS [...] ; onglet Arme -> « Copier les armes » = ARMES {...} ;
//   « Plus » -> « Copier pieces, bouts et bras » = OLIBIMTICY {...}
import * as THREE from 'three';
import { STORE_KEYS, ARM_TUNE, ARM_ZERO, PART_ZERO, EDITS, partTune, reloadStores, PIECE_MESHES } from '../figure.js';
import { BUILTIN, loadAnims } from '../anims.js';
import { piecesMode } from './mode-pieces.js';
import { armsMode } from './mode-arms.js';
import { animMode } from './mode-anim.js';
import { weaponMode } from './mode-weapon.js';
import { clothesMode } from './mode-clothes.js';
import { CLOTHES_KEY } from '../clothes.js';
import { WEAPONS, WEAPON_ZERO, weaponTune } from '../weapons.js';
import { Gizmo } from './gizmo.js';
import { setTint, setXray, xrayOn } from './tint.js';

const ANIM_KEY = 'olibimticy.anims';
const KEYS = [STORE_KEYS.arms, STORE_KEYS.parts, STORE_KEYS.edits, STORE_KEYS.weapons, ANIM_KEY, CLOTHES_KEY];
const ANGLES = [['Face', 0], ['3/4', -0.75], ['Profil', -Math.PI / 2], ['Dos', Math.PI], ['Dessus', null]];
const COLORS = [['skin', 'Peau'], ['hairColor', 'Cheveux'], ['shirt', 'Haut'], ['pants', 'Bas'], ['hatColor', 'Chapeau'], ['bg', 'Fond']];
const CONTRAST = { skin: '#f6cfae', hairColor: '#f0a11c', shirt: '#2c63c9', pants: '#5b5b66', hatColor: '#e0392f', bg: '#20232b' };
const COLOR_KEY = 'olibimticy.editor.colors';

export function openEditor({ studio, creator, toggleHD, start = 'pieces' }) {
  document.body.classList.add('arms');
  creator.typing = true;            // le createur cache n'ecoute plus le clavier (Retour arriere, fleches...)
  creator.setView('body');
  const fig = studio.fig;

  const el = document.createElement('aside');
  el.id = 'arm-tuner';
  el.classList.add('ed', 'anim');
  el.innerHTML = `
    <div class="ed-head"><h2>Éditeur</h2>
      <div class="ed-tabs"><button data-mode="pieces">Pièces</button><button data-mode="arms">Bras</button><button data-mode="weapon">Arme</button><button data-mode="anim">Anim</button><button data-mode="clothes">Vêtements</button></div></div>
    <div class="at-row ed-tools">
      <button data-a="undo" title="Ctrl+Z">↶ Annuler</button><button data-a="redo" title="Ctrl+Y">↷ Rétablir</button>
      <button data-a="xray" title="X : voir à travers les autres pièces">Rayons X</button>
      <button data-reset="all" class="danger ed-zero" title="Pièces, bouts, bras, armes et animations reviennent au réglage validé (Ctrl+Z pour revenir)">↺ Tout remettre à zéro</button>
      ${ANGLES.slice(0, 4).map(([n], i) => `<button data-yaw="${i}" class="ed-mini">${n}</button>`).join('')}
    </div>
    <details class="ed-more"><summary>Plus : réinitialiser, vue, couleurs, copier</summary>
      <div class="at-row"><button data-reset="sel">↺ Remettre seulement la sélection au réglage validé</button></div>
      <div class="at-row"><button data-yaw="4">Dessus</button><button data-v="head">Zoom tête</button><button data-v="body">Corps</button><button data-a="hd">HD / Pixel</button></div>
      <div class="at-row at-colors">${COLORS.map(([k, n]) => `<label class="at-color"><input type="color" data-c="${k}"><span>${n}</span></label>`).join('')}
        <button data-a="contrast">Contraste</button><button data-a="colreset">Couleurs d'origine</button></div>
      <div class="at-row"><button data-a="copy" class="primary">Copier pièces, bouts et bras (pour Claude)</button></div>
      <textarea readonly rows="2" class="ed-out"></textarea>
    </details>
    <div class="ed-body"></div>
    <p class="ed-help"></p>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const box = document.createElement('div'); box.id = 'ed-box'; document.body.appendChild(box);
  const ring = document.createElement('div'); ring.id = 'ed-brush'; document.body.appendChild(ring);
  const gizmo = new Gizmo(studio.scene, studio.camera);
  setTint([], { root: fig.root });
  (function loop() { gizmo.update(); requestAnimationFrame(loop); })();

  // ---------------------------------------------------------------- historique (annuler / retablir)
  const snap = () => JSON.stringify(KEYS.map((k) => localStorage.getItem(k)));
  const hist = [snap()]; let pos = 0, timer = 0;
  function changed() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const s = snap();
      if (s !== hist[pos]) { hist.splice(pos + 1); hist.push(s); pos = hist.length - 1; if (hist.length > 300) { hist.shift(); pos--; } }
      refreshOut();
    }, 250);
    refreshOut();
  }
  function restore(s) {
    JSON.parse(s).forEach((v, i) => { if (v === null) localStorage.removeItem(KEYS[i]); else localStorage.setItem(KEYS[i], v); });
    reloadStores();
    for (const m of Object.values(modes)) m.reload?.();
    refreshOut();
  }
  function undo() { flush(); if (pos > 0) { pos--; restore(hist[pos]); toast('Annulé'); } else toast('Rien à annuler'); }
  function redo() { flush(); if (pos < hist.length - 1) { pos++; restore(hist[pos]); toast('Rétabli'); } else toast('Rien à rétablir'); }
  function flush() { if (timer) { clearTimeout(timer); timer = 0; const s = snap(); if (s !== hist[pos]) { hist.splice(pos + 1); hist.push(s); pos = hist.length - 1; } } }

  // ---------------------------------------------------------------- export
  function exportAll() {
    const bras = {}; for (const k of Object.keys(ARM_ZERO)) if (ARM_TUNE[k] !== ARM_ZERO[k]) bras[k] = ARM_TUNE[k];
    const pieces = {};
    for (const key of Object.keys(PIECE_MESHES)) {
      const T = partTune(key), d = {};
      for (const k of Object.keys(PART_ZERO)) if (T[k] !== PART_ZERO[k]) d[k] = T[k];
      if (Object.keys(d).length) pieces[key] = d;
    }
    return 'OLIBIMTICY ' + JSON.stringify({ bras, pieces, bouts: EDITS });
  }
  // armes seules : tout le reglage de chaque arme (position, rotation, tailles, couleurs changees)
  function exportWeapons() {
    const armes = {};
    for (const [id] of WEAPONS) {
      const T = weaponTune(id), d = {};
      for (const k of Object.keys(WEAPON_ZERO)) if (T[k] !== WEAPON_ZERO[k]) d[k] = T[k];
      if (T.colors && Object.keys(T.colors).length) d.colors = T.colors;
      if (Object.keys(d).length) armes[id] = d;
    }
    return 'ARMES ' + JSON.stringify(armes);
  }
  const exportAnims = () => 'ANIMS ' + JSON.stringify(loadAnims().filter((a) => !BUILTIN.includes(a.name)));
  // copie dans le presse-papiers (et dans la zone de texte, pour copier a la main si besoin)
  function copyText(text, what) {
    const out = $('.ed-out'); out.value = text; out.select();
    (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast(`${what} copiées !`), () => { document.execCommand('copy'); toast(`${what} copiées !`); });
  }
  function refreshOut() { $('.ed-out').value = exportAll(); }

  let toastT = 0;
  function toast(msg) {
    const h = $('.ed-help'); h.dataset.msg = msg; h.classList.add('flash');
    clearTimeout(toastT); toastT = setTimeout(() => { h.classList.remove('flash'); delete h.dataset.msg; }, 1400);
  }

  // ---------------------------------------------------------------- couleurs d'aide (figurine de l'editeur seulement)
  const look0 = { ...fig.look }, bg0 = studio.scene.background;
  const orig = () => ({ ...Object.fromEntries(COLORS.map(([k]) => [k, look0[k]])), bg: '' });
  let cols = { ...orig(), ...JSON.parse(localStorage.getItem(COLOR_KEY) || '{}') };
  const pickers = Object.fromEntries([...el.querySelectorAll('[data-c]')].map((i) => [i.dataset.c, i]));
  function paint() {
    const L = { ...fig.look }; for (const [k] of COLORS) if (k !== 'bg' && cols[k]) L[k] = cols[k];
    fig.setLook(L);
    studio.scene.background = cols.bg ? new THREE.Color(cols.bg) : bg0;
    for (const [k, i] of Object.entries(pickers)) i.value = cols[k] || '#6fa3e3';
    localStorage.setItem(COLOR_KEY, JSON.stringify(cols));
    mode?.retint?.();
  }
  for (const [k, i] of Object.entries(pickers)) i.oninput = () => { cols[k] = i.value; paint(); };
  // les onglets changent l'apparence (montrer une coiffure...) : les couleurs d'aide restent appliquees
  const showLook = (patch) => { fig.setLook({ ...fig.look, ...patch }); paint(); };

  // ---------------------------------------------------------------- modes
  // action ponctuelle (bouton, touche) : une etape d'historique a elle seule
  function commit() { clearTimeout(timer); timer = 0; const s = snap(); if (s !== hist[pos]) { hist.splice(pos + 1); hist.push(s); pos = hist.length - 1; } refreshOut(); }
  let mode = null;
  const ctx = { studio, creator, fig, changed, commit, toast, showLook, el, gizmo, copyAnims: () => copyText(exportAnims(), 'Animations'), copyAnim: (name) => copyText('ANIMS ' + JSON.stringify(loadAnims().filter((x) => x.name === name)), `Animation « ${name} »`), copyWeapons: () => copyText(exportWeapons(), 'Armes'), hitAt: (x, y) => hitAt(x, y) };
  const modes = { pieces: piecesMode(ctx), arms: armsMode(ctx), weapon: weaponMode(ctx), anim: animMode(ctx), clothes: clothesMode(ctx) };
  function setMode(id) {
    if (mode) mode.hide?.();
    mode = modes[id];
    for (const b of el.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === id);
    const body = $('.ed-body'); body.innerHTML = ''; body.appendChild(mode.root);
    mode.show?.();
    $('.ed-help').textContent = mode.help;
    localStorage.setItem('olibimticy.editor.mode', id);
  }

  // ---------------------------------------------------------------- boutons communs
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !el.contains(b)) return;
    if (b.dataset.a !== 'undo' && b.dataset.a !== 'redo') setTimeout(commit, 0);
    if (b.dataset.mode) setMode(b.dataset.mode);
    if (b.dataset.reset) reset(b.dataset.reset);
    if (b.dataset.yaw) { const a = ANGLES[+b.dataset.yaw][1]; studio.topView = a === null; if (a !== null) studio.yaw = a; else studio.yaw = 0; }
    if (b.dataset.v) { studio.topView = false; creator.setView(b.dataset.v); }
    const a = b.dataset.a;
    if (a === 'undo') undo();
    if (a === 'redo') redo();
    if (a === 'hd') toggleHD();
    if (a === 'xray') { setXray(!xrayOn()); b.classList.toggle('on', xrayOn()); }
    if (a === 'contrast') { cols = { ...CONTRAST }; paint(); }
    if (a === 'colreset') { cols = orig(); paint(); }
    if (a === 'copy') copyText(exportAll(), 'Pièces, bouts et bras');
  });
  // reinitialiser : le « zero » est le reglage valide (celui qui est dans le jeu)
  function reset(what) {
    const before = exportAll() + exportAnims() + exportWeapons();
    if (what === 'sel') mode.resetSelection?.('saved');
    if (what === 'all') {
      for (const k of KEYS) localStorage.removeItem(k);
      reloadStores(); for (const m of Object.values(modes)) m.reload?.();
    }
    commit();
    toast(exportAll() + exportAnims() + exportWeapons() === before ? 'Rien n\'a changé : tout était déjà au réglage validé' : 'Tout est revenu au réglage validé (Ctrl+Z pour revenir)');
  }
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  // ---------------------------------------------------------------- clavier
  addEventListener('keydown', (e) => {
    const t = e.target;
    const field = t.closest?.('input[type=number], input:not([type]), input[type=text], textarea, select');
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (mod && k === 'z' && !field) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod && k === 'y' && !field) { e.preventDefault(); redo(); return; }
    if (field) return;
    if (k === 'x' && !mod) { setXray(!xrayOn()); $('[data-a=xray]').classList.toggle('on', xrayOn()); e.preventDefault(); return; }
    if (mode.onKey?.(e)) { e.preventDefault(); commit(); }
  }, true);

  // ---------------------------------------------------------------- souris dans la vue 3D
  // fleches = deplacer ; pinceau / rectangle selon l'onglet ; clic court = choisir ; sinon glisser = tourner la vue
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null, hoverT = 0;
  const inView = (e) => e.target.classList?.contains('st-drag') || e.target.id === 'game';
  const hitAt = (x, y) => {
    ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, studio.camera);
    return ray.intersectObject(fig.root, true).find((h) => {
      if (!h.object.isMesh || h.object.userData.editorHelper) return false;
      let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return true;
    }) || null;
  };
  addEventListener('pointerdown', (e) => {
    if (!inView(e) || e.button !== 0) return;
    if (gizmo.down(e.clientX, e.clientY)) { down = { gizmo: true }; e.stopPropagation(); e.preventDefault(); return; }
    const tool = mode.dragTool?.(e);
    down = { x: e.clientX, y: e.clientY, tool };
    if (tool) { e.stopPropagation(); e.preventDefault(); }
    if (tool === 'brush') mode.onBrush(e.clientX, e.clientY, e, true);
  }, true);
  addEventListener('pointermove', (e) => {
    const r = mode.brushRadius?.() || 0;
    if (r && inView(e)) Object.assign(ring.style, { display: 'block', left: e.clientX - r + 'px', top: e.clientY - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px' });
    else ring.style.display = 'none';
    if (down?.gizmo) { gizmo.move(e.clientX, e.clientY); return; }
    if (!down) {
      gizmo.move(e.clientX, e.clientY);
      // survol (au plus 20 fois par seconde)
      const now = performance.now();
      if (inView(e) && now - hoverT > 50) { hoverT = now; mode.onHover?.(gizmo.hover >= 0 ? null : hitAt(e.clientX, e.clientY)); }
      return;
    }
    if (down.tool === 'brush') { mode.onBrush(e.clientX, e.clientY, e, false); return; }
    if (down.tool === 'box') {
      const x0 = Math.min(down.x, e.clientX), y0 = Math.min(down.y, e.clientY);
      Object.assign(box.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: Math.abs(e.clientX - down.x) + 'px', height: Math.abs(e.clientY - down.y) + 'px' });
    }
  }, true);
  addEventListener('pointerup', (e) => {
    if (!down) return;
    const s = down; down = null; box.style.display = 'none';
    if (s.gizmo) { gizmo.up(); return; }
    const d = Math.hypot(e.clientX - s.x, e.clientY - s.y);
    if (s.tool === 'brush') { mode.onBrushEnd?.(); return; }
    if (s.tool === 'box' && d >= 5) {
      mode.onBox({ x0: Math.min(s.x, e.clientX), y0: Math.min(s.y, e.clientY), x1: Math.max(s.x, e.clientX), y1: Math.max(s.y, e.clientY) }, e);
      return;
    }
    if (d < 5) mode.onPick?.(hitAt(e.clientX, e.clientY), e);
  }, true);

  paint();
  setMode(start || localStorage.getItem('olibimticy.editor.mode') || 'pieces');
  refreshOut();
}
