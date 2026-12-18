// Panneau de reglage des coiffures, chapeaux et barbes (ouvrir le jeu avec #hair). Outil de dev.
import * as THREE from 'three';
import { PART_ZERO, partDefault, partTune, setPartTune, resetAllParts } from './figure.js';
import { HAIRS, HATS, BEARDS } from './look.js';

const SLIDERS = [
  ['Position', [
    ['x', 'Gauche / droite', -80, 80, 1],
    ['y', 'Monter / descendre', -120, 120, 1],
    ['z', 'Avant / arrière', -80, 80, 1],
  ]],
  ['Rotation', [
    ['rx', 'Bascule avant / arrière', -45, 45, 0.5],
    ['ry', 'Tourner', -180, 180, 1],
    ['rz', 'Pencher sur le côté', -45, 45, 0.5],
  ]],
  ['Taille', [
    ['size', 'Taille globale (%)', 50, 160, 1],
    ['w', 'Largeur (%)', 50, 160, 1],
    ['h', 'Hauteur (%)', 50, 160, 1],
    ['d', 'Profondeur (%)', 50, 160, 1],
    ['thick', 'Épaisseur (gonfler / amincir)', -15, 30, 0.5],
  ]],
];
const KINDS = [['Hair', 'Cheveux', HAIRS, 'hair'], ['Hat', 'Chapeaux', HATS, 'hat'], ['Beard', 'Barbes', BEARDS, 'beard']];
const ANGLES = [['Face', 0], ['3/4', -0.75], ['Profil', -Math.PI / 2], ['Dos', Math.PI], ['Dessus', null]];
const COLORS = [['hair', 'Cheveux'], ['hat', 'Chapeau'], ['skin', 'Peau'], ['bg', 'Fond']];
const CONTRAST = { hair: '#f0a11c', hat: '#2c63c9', skin: '#f6cfae', bg: '#20232b' };
const COLOR_KEY = 'olibimticy.hair.colors';

export function openHairTuner({ studio, creator, toggleHD }) {
  document.body.classList.add('arms');
  const fig = studio.fig, look0 = { ...fig.look }, bg0 = studio.scene.background;
  const keys = Object.keys(fig.parts);
  const label = (key) => {
    const [kind, id] = key.split('_');
    const k = KINDS.find((x) => x[0] === kind);
    return (k[2].find((o) => o[0] === id) || [id, id])[1];
  };

  const el = document.createElement('aside');
  el.id = 'arm-tuner';
  el.innerHTML = `
    <h2>Réglage des coiffures</h2>
    <label class="at-pick"><span>Pièce</span><select>${KINDS.map(([kind, name]) =>
      `<optgroup label="${name}">${keys.filter((k) => k.startsWith(kind + '_')).map((k) =>
        `<option value="${k}">${label(k)}</option>`).join('')}</optgroup>`).join('')}</select></label>
    <div class="at-row"><button data-a="prev">◀ Précédente</button><button data-a="next">Suivante ▶</button>
      <label class="at-check"><input type="checkbox" data-a="withhair" checked> cheveux sous le chapeau / la barbe :</label>
      <select class="at-under">${keys.filter((k) => k.startsWith('Hair_')).map((k) => `<option value="${k.slice(5)}">${label(k)}</option>`).join('')}</select></div>
    <div class="at-row">${ANGLES.map(([n], i) => `<button data-yaw="${i}">${n}</button>`).join('')}
      <button data-v="head">Zoom tête</button><button data-v="body">Corps entier</button></div>
    <h3>Couleurs</h3>
    <div class="at-row at-colors">${COLORS.map(([k, n]) => `<label class="at-color"><input type="color" data-c="${k}"><span>${n}</span></label>`).join('')}
      <button data-a="contrast">Contraste</button><button data-a="colreset">Couleurs d'origine</button></div>
    <div class="at-sliders"></div>
    <div class="at-row">
      <button data-a="copy" class="primary">Copier toutes les valeurs</button>
      <button data-a="resetone" class="danger">Remettre cette pièce</button>
      <button data-a="resetall" class="danger">Tout remettre</button>
      <button data-a="hd">HD / Pixel</button>
    </div>
    <textarea readonly rows="4"></textarea>
    <p>Double-clic sur un curseur = valeur validée. Les pièces modifiées depuis le dernier réglage validé ont un ● dans la liste. Les réglages s'appliquent aussi aux figurines de la ville (sur cet appareil).</p>`;
  document.body.appendChild(el);

  const sel = el.querySelector('.at-pick select'), box = el.querySelector('.at-sliders'), out = el.querySelector('textarea');
  const withHair = el.querySelector('[data-a=withhair]'), under = el.querySelector('.at-under');
  let cur = keys.find((k) => k === 'Hair_' + look0.hair) || keys[0];
  let baseHair = look0.hair !== 'none' ? look0.hair : 'classique';

  // ---- curseurs
  const inputs = {};
  for (const [title, list] of SLIDERS) {
    const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
    for (const [key, name, min, max, step] of list) {
      const row = document.createElement('label');
      row.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}"><output></output>`;
      const inp = row.querySelector('input'), o = row.querySelector('output');
      inp.oninput = () => { o.textContent = inp.value; setPartTune(cur, { [key]: +inp.value }); refresh(); };
      inp.ondblclick = () => { inp.value = partDefault(cur)[key]; inp.oninput(); };
      inputs[key] = inp;
      box.appendChild(row);
    }
  }
  function syncSliders() {
    const T = partTune(cur);
    for (const [k, inp] of Object.entries(inputs)) { inp.value = T[k]; inp.nextElementSibling.textContent = T[k]; }
  }

  // ---- texte a copier : seulement les valeurs differentes du neutre, piece par piece
  function changed() {
    const all = {};
    for (const key of keys) {
      const T = partTune(key), d = {};
      for (const k of Object.keys(PART_ZERO)) if (T[k] !== PART_ZERO[k]) d[k] = T[k];
      if (Object.keys(d).length) all[key] = d;
    }
    return all;
  }
  function refresh() {
    const c = changed();
    out.value = 'CHEVEUX ' + JSON.stringify(c);
    for (const o of sel.options) o.textContent = (JSON.stringify(partTune(o.value)) !== JSON.stringify(partDefault(o.value)) ? '● ' : '') + label(o.value);
  }

  // ---- piece montree sur la figurine
  function show(key) {
    cur = key; sel.value = key;
    const [kind, id] = key.split('_');
    if (kind === 'Hair') baseHair = id;
    under.value = baseHair;
    const L = { ...fig.look, hat: 'none', beard: 'none', hair: withHair.checked || kind === 'Hair' ? baseHair : 'none' };
    if (kind === 'Hat') L.hat = id;
    if (kind === 'Beard') L.beard = id;
    fig.setLook(L);
    paint();
    syncSliders(); refresh();
  }

  // ---- couleurs
  const orig = () => ({ hair: look0.hairColor, hat: look0.hatColor, skin: look0.skin, bg: '' });
  let cols = { ...orig(), ...JSON.parse(localStorage.getItem(COLOR_KEY) || '{}') };
  const pickers = Object.fromEntries([...el.querySelectorAll('[data-c]')].map((i) => [i.dataset.c, i]));
  function paint() {
    fig.setLook({ ...fig.look, hairColor: cols.hair, hatColor: cols.hat, skin: cols.skin });
    studio.scene.background = cols.bg ? new THREE.Color(cols.bg) : bg0;
    for (const [k, i] of Object.entries(pickers)) i.value = cols[k] || '#6fa3e3';
    localStorage.setItem(COLOR_KEY, JSON.stringify(cols));
  }
  for (const [k, i] of Object.entries(pickers)) i.oninput = () => { cols[k] = i.value; paint(); };

  // ---- boutons
  sel.onchange = () => show(sel.value);
  under.onchange = () => { baseHair = under.value; show(cur); };
  withHair.onchange = () => show(cur);
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.yaw) {
      const a = ANGLES[+b.dataset.yaw][1];
      if (a === null) { studio.yaw = 0; studio.view = 'head'; VIEW_TOP(studio, true); } else { studio.yaw = a; VIEW_TOP(studio, false); }
    }
    if (b.dataset.v) { VIEW_TOP(studio, false); creator.setView(b.dataset.v); }
    const i = keys.indexOf(cur);
    if (b.dataset.a === 'prev') show(keys[(i - 1 + keys.length) % keys.length]);
    if (b.dataset.a === 'next') show(keys[(i + 1) % keys.length]);
    if (b.dataset.a === 'resetone') { setPartTune(cur, null); syncSliders(); refresh(); }
    if (b.dataset.a === 'resetall') { resetAllParts(); syncSliders(); refresh(); }
    if (b.dataset.a === 'contrast') { cols = { ...CONTRAST }; paint(); }
    if (b.dataset.a === 'colreset') { cols = orig(); paint(); }
    if (b.dataset.a === 'hd') toggleHD();
    if (b.dataset.a === 'copy') {
      out.select();
      (navigator.clipboard?.writeText(out.value) || Promise.reject()).then(
        () => { b.textContent = 'Copié !'; }, () => { document.execCommand('copy'); b.textContent = 'Copié !'; });
      setTimeout(() => { b.textContent = 'Copier toutes les valeurs'; }, 1500);
    }
  });
  el.addEventListener('focusin', () => { creator.typing = true; });
  el.addEventListener('focusout', () => { creator.typing = false; });
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  creator.setView('head');
  show(cur);
}

// vue de dessus : la camera du studio monte presque a la verticale (studio.topView)
function VIEW_TOP(studio, on) { studio.topView = on; }
