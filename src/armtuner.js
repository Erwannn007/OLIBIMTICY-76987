// Panneau de reglage des bras (ouvrir le jeu avec #arms). Outil de dev : rien n'est visible sans ce lien.
import * as THREE from 'three';
import { ARM_TUNE, ARM_DEFAULTS, ARM_ZERO, setArmTune } from './figure.js';

const SLIDERS = [
  ['Bras', [
    ['armX', 'Écart du torse', -60, 60, 1],
    ['armY', 'Hauteur', -80, 80, 1],
    ['armZ', 'Avant / arrière', -60, 60, 1],
    ['armTilt', 'Inclinaison (écarté)', -30, 45, 0.5],
    ['armSwing', 'Balancé avant / arrière', -60, 60, 0.5],
    ['armTwist', 'Torsion', -60, 60, 0.5],
    ['armSize', 'Taille (%)', 60, 150, 1],
    ['armLen', 'Longueur (%)', 60, 150, 1],
  ]],
  ['Main', [
    ['handX', 'Écart', -40, 40, 1],
    ['handY', 'Hauteur', -60, 60, 1],
    ['handZ', 'Avant / arrière', -40, 40, 1],
    ['handTilt', 'Inclinaison', -60, 60, 0.5],
    ['handSwing', 'Bascule avant / arrière', -90, 90, 0.5],
    ['handTwist', 'Rotation (pince)', -180, 180, 1],
    ['handSize', 'Taille (%)', 50, 200, 1],
  ]],
];
// couleurs d'aide a la lecture (figurine du reglage seulement) : [cle, libelle]
const COLORS = [['arm', 'Bras'], ['hand', 'Mains'], ['shirt', 'Torse'], ['pants', 'Jambes'], ['bg', 'Fond']];
const CONTRAST = { arm: '#e0392f', hand: '#ffd23f', shirt: '#2c63c9', pants: '#5b5b66', bg: '#20232b' };
const COLOR_KEY = 'olibimticy.arms.colors';
const ANIMS = ['Idle', 'Walk', 'Run', 'Wave', 'Jump', 'Sit'];
const ANGLES = [['Face', 0], ['3/4', -0.75], ['Profil', -Math.PI / 2], ['Dos', Math.PI]];

export function openArmTuner({ studio, creator, toggleHD }) {
  document.body.classList.add('arms');
  const el = document.createElement('aside');
  el.id = 'arm-tuner';
  el.innerHTML = `
    <h2>Réglage des bras</h2>
    <div class="at-row">${ANGLES.map(([n], i) => `<button data-yaw="${i}">${n}</button>`).join('')}</div>
    <div class="at-row">${ANIMS.map((a) => `<button data-anim="${a}">${a}</button>`).join('')}<button data-a="pause">Pause</button></div>
    <h3>Couleurs</h3>
    <div class="at-row at-colors">${COLORS.map(([k, n]) => `<label class="at-color"><input type="color" data-c="${k}"><span>${n}</span></label>`).join('')}
      <button data-a="contrast">Contraste</button><button data-a="colreset">Couleurs d'origine</button></div>
    <div class="at-sliders"></div>
    <div class="at-row">
      <button data-a="copy" class="primary">Copier les valeurs</button>
      <button data-a="reset" class="danger">Réglage validé</button>
      <button data-a="hd">HD / Pixel</button>
    </div>
    <textarea readonly rows="3"></textarea>
    <p>Double-clic sur un curseur = valeur validée. Les réglages s'appliquent aussi aux figurines de la ville (sur cet appareil).</p>`;
  document.body.appendChild(el);

  // ---- couleurs : bras et mains recoivent leur propre materiau, pour les distinguer du torse
  const fig = studio.fig, look0 = { ...fig.look }, bg0 = studio.scene.background;
  const armMat = fig.mats.shirt.clone(), handMat = fig.mats.skin.clone();
  for (const t of fig.tune) { t.armM.material = armMat; t.handM.material = handMat; }
  const hex = (c) => '#' + c.getHexString();
  const orig = () => ({ arm: look0.shirt, hand: look0.skin, shirt: look0.shirt, pants: look0.pants, bg: '' });
  let cols = { ...orig(), ...JSON.parse(localStorage.getItem(COLOR_KEY) || '{}') };
  const pickers = Object.fromEntries([...el.querySelectorAll('[data-c]')].map((i) => [i.dataset.c, i]));
  function paint() {
    armMat.color.set(cols.arm); handMat.color.set(cols.hand);
    fig.setLook({ ...fig.look, shirt: cols.shirt, pants: cols.pants });
    studio.scene.background = cols.bg ? new THREE.Color(cols.bg) : bg0;
    for (const [k, i] of Object.entries(pickers)) i.value = cols[k] || (k === 'bg' ? '#6fa3e3' : hex(armMat.color));
    localStorage.setItem(COLOR_KEY, JSON.stringify(cols));
  }
  for (const [k, i] of Object.entries(pickers)) i.oninput = () => { cols[k] = i.value; paint(); };
  paint();

  const box = el.querySelector('.at-sliders'), out = el.querySelector('textarea');
  const inputs = {};
  for (const [title, list] of SLIDERS) {
    const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
    for (const [key, label, min, max, step] of list) {
      const row = document.createElement('label');
      row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}"><output></output>`;
      const inp = row.querySelector('input'), o = row.querySelector('output');
      const show = () => { o.textContent = inp.value; };
      inp.value = ARM_TUNE[key]; show();
      inp.oninput = () => { show(); setArmTune({ [key]: +inp.value }); refresh(); };
      inp.ondblclick = () => { inp.value = ARM_DEFAULTS[key]; inp.oninput(); };
      inputs[key] = inp;
      box.appendChild(row);
    }
  }

  function changed() {
    const d = {};
    for (const k of Object.keys(ARM_ZERO)) if (ARM_TUNE[k] !== ARM_ZERO[k]) d[k] = ARM_TUNE[k];
    return d;
  }
  function refresh() { out.value = 'BRAS ' + JSON.stringify(changed()); }
  refresh();

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.yaw) studio.yaw = ANGLES[+b.dataset.yaw][1];
    if (b.dataset.anim && fig) {
      fig.mixer.timeScale = 1;
      if (b.dataset.anim === 'Wave' || b.dataset.anim === 'Jump') fig.playOnce(b.dataset.anim);
      else { fig.oneShot = null; fig.play(b.dataset.anim, 0.2, true); }
    }
    if (b.dataset.a === 'pause' && fig) fig.mixer.timeScale = fig.mixer.timeScale ? 0 : 1;
    if (b.dataset.a === 'reset') {
      setArmTune({ ...ARM_DEFAULTS });
      for (const [k, inp] of Object.entries(inputs)) { inp.value = ARM_DEFAULTS[k]; inp.nextElementSibling.textContent = inp.value; }
      refresh();
    }
    if (b.dataset.a === 'hd') toggleHD();
    if (b.dataset.a === 'contrast') { cols = { ...CONTRAST }; paint(); }
    if (b.dataset.a === 'colreset') { cols = orig(); paint(); }
    if (b.dataset.a === 'copy') {
      out.select();
      (navigator.clipboard?.writeText(out.value) || Promise.reject()).then(
        () => { b.textContent = 'Copié !'; }, () => { document.execCommand('copy'); b.textContent = 'Copié !'; });
      setTimeout(() => { b.textContent = 'Copier les valeurs'; }, 1500);
    }
  });
  // pendant qu'on touche aux curseurs, le clavier ne pilote pas le createur
  el.addEventListener('focusin', () => { creator.typing = true; });
  el.addEventListener('focusout', () => { creator.typing = false; });
  // la molette / le glisser sur le panneau ne font pas tourner la figurine
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
}
