// Editeur unique (ouvrir le jeu avec #edit ; #arms, #hair et #anim ouvrent directement le bon onglet).
// Onglets : Pieces (pieces entieres et bouts de pieces), Bras, Anim. Annuler / retablir communs a tout l'editeur.
// Tout est enregistre sur l'appareil (localStorage) ; « Copier tout » donne une ligne OLIBIMTICY {...} a integrer au code.
import * as THREE from 'three';
import { STORE_KEYS, ARM_TUNE, ARM_ZERO, PART_ZERO, EDITS, partTune, reloadStores, PIECE_MESHES } from '../figure.js';
import { BUILTIN, loadAnims } from '../anims.js';
import { piecesMode } from './mode-pieces.js';
import { armsMode } from './mode-arms.js';
import { animMode } from './mode-anim.js';

const ANIM_KEY = 'olibimticy.anims';
const KEYS = [STORE_KEYS.arms, STORE_KEYS.parts, STORE_KEYS.edits, ANIM_KEY];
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
      <div class="ed-tabs"><button data-mode="pieces">Pièces</button><button data-mode="arms">Bras</button><button data-mode="anim">Anim</button></div></div>
    <div class="at-row ed-tools">
      <button data-a="undo" title="Ctrl+Z">↶ Annuler</button><button data-a="redo" title="Ctrl+Maj+Z ou Ctrl+Y">↷ Rétablir</button>
      <button data-a="copy" class="primary">Copier tout</button>
    </div>
    <div class="at-row ed-tools ed-resets"><b>↺ Réinitialiser</b>
      <button data-reset="sel">la sélection</button><button data-reset="mode">tout l'onglet</button><button data-reset="all" title="pièces, bouts et bras (pas les animations)">tout</button>
      <label>vers <select class="ed-to"><option value="saved">le réglage validé</option><option value="zero">zéro (modèle d'origine)</option></select></label>
    </div>
    <details class="ed-view"><summary>Vue et couleurs</summary>
      <div class="at-row">${ANGLES.map(([n], i) => `<button data-yaw="${i}">${n}</button>`).join('')}
        <button data-v="head">Zoom tête</button><button data-v="body">Corps</button><button data-a="hd">HD / Pixel</button></div>
      <div class="at-row at-colors">${COLORS.map(([k, n]) => `<label class="at-color"><input type="color" data-c="${k}"><span>${n}</span></label>`).join('')}
        <button data-a="contrast">Contraste</button><button data-a="colreset">Couleurs d'origine</button></div>
    </details>
    <div class="ed-body"></div>
    <textarea readonly rows="2" class="ed-out"></textarea>
    <p class="ed-help"></p>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const box = document.createElement('div'); box.id = 'ed-box'; document.body.appendChild(box);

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
    const anims = loadAnims().filter((a) => !BUILTIN.includes(a.name));
    return 'OLIBIMTICY ' + JSON.stringify({ bras, pieces, bouts: EDITS, anims });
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
  const ctx = { studio, creator, fig, changed, commit, toast, showLook, el };
  const modes = { pieces: piecesMode(ctx), arms: armsMode(ctx), anim: animMode(ctx) };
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
    if (a === 'contrast') { cols = { ...CONTRAST }; paint(); }
    if (a === 'colreset') { cols = orig(); paint(); }
    if (a === 'copy') {
      refreshOut(); const out = $('.ed-out'); out.select();
      (navigator.clipboard?.writeText(out.value) || Promise.reject()).then(() => toast('Copié !'), () => { document.execCommand('copy'); toast('Copié !'); });
    }
  });
  // reinitialiser : vers le reglage valide (celui du code) ou vers zero (modele d'origine, sans aucun reglage)
  function reset(what) {
    const to = $('.ed-to').value, before = exportAll();
    if (what === 'sel') mode.resetSelection?.(to);
    if (what === 'mode') mode.resetMode?.(to);
    if (what === 'all') { for (const id of ['pieces', 'arms']) modes[id].resetMode(to); mode.reload?.(); }
    commit();
    const where = to === 'zero' ? 'à zéro' : 'au réglage validé';
    toast(exportAll() === before ? `Rien n'a changé : c'était déjà ${where}` : `Remis ${where} (Ctrl+Z pour revenir)`);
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
    if (mode.onKey?.(e)) { e.preventDefault(); commit(); }
  }, true);

  // ---------------------------------------------------------------- souris dans la vue 3D : clic = choisir, glisser = rectangle
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down = null;
  const inView = (e) => e.target.classList?.contains('st-drag') || e.target.id === 'game';
  addEventListener('pointerdown', (e) => {
    if (!inView(e) || e.button !== 0) return;
    down = { x: e.clientX, y: e.clientY, box: !!mode.wantsBox?.(e) };
    if (down.box) { e.stopPropagation(); e.preventDefault(); }   // pas de rotation pendant un rectangle
  }, true);
  addEventListener('pointermove', (e) => {
    if (!down?.box) return;
    const x0 = Math.min(down.x, e.clientX), y0 = Math.min(down.y, e.clientY);
    Object.assign(box.style, { display: 'block', left: x0 + 'px', top: y0 + 'px', width: Math.abs(e.clientX - down.x) + 'px', height: Math.abs(e.clientY - down.y) + 'px' });
  }, true);
  addEventListener('pointerup', (e) => {
    if (!down) return;
    const d = Math.hypot(e.clientX - down.x, e.clientY - down.y), wasBox = down.box, s = down;
    down = null; box.style.display = 'none';
    if (d < 5) {
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, studio.camera);
      const hit = ray.intersectObject(fig.root, true).find((h) => {
        let o = h.object; while (o) { if (!o.visible) return false; o = o.parent; } return h.object.isMesh;
      });
      mode.onPick?.(hit || null, e);
    } else if (wasBox) {
      mode.onBox?.({ x0: Math.min(s.x, e.clientX), y0: Math.min(s.y, e.clientY), x1: Math.max(s.x, e.clientX), y1: Math.max(s.y, e.clientY) }, e);
    }
  }, true);

  paint();
  setMode(start || localStorage.getItem('olibimticy.editor.mode') || 'pieces');
  refreshOut();
}
