// Onglet « Bras » : position, inclinaison et taille des bras et des mains (le cote droit est le miroir du gauche).
import { ARM_TUNE, ARM_DEFAULTS, ARM_ZERO, setArmTune } from '../figure.js';
import { setTint } from './tint.js';

const SLIDERS = [
  ['Bras', [
    ['armX', 'Écart du torse', -60, 60, 1], ['armY', 'Hauteur', -80, 80, 1], ['armZ', 'Avant / arrière', -60, 60, 1],
    ['armTilt', 'Inclinaison (écarté)', -30, 45, 0.5], ['armSwing', 'Balancé avant / arrière', -60, 60, 0.5],
    ['armTwist', 'Torsion', -60, 60, 0.5], ['armSize', 'Taille (%)', 60, 150, 1], ['armLen', 'Longueur (%)', 60, 150, 1],
  ]],
  ['Main', [
    ['handX', 'Écart', -40, 40, 1], ['handY', 'Hauteur', -60, 60, 1], ['handZ', 'Avant / arrière', -40, 40, 1],
    ['handTilt', 'Inclinaison', -60, 60, 0.5], ['handSwing', 'Bascule avant / arrière', -90, 90, 0.5],
    ['handTwist', 'Rotation (pince)', -180, 180, 1], ['handSize', 'Taille (%)', 50, 200, 1],
  ]],
];

export function armsMode({ fig, changed }) {
  const root = document.createElement('div');
  root.innerHTML = `<div class="ed-sliders"></div>
    <div class="at-row"><button data-r="arm">Bras au réglage validé</button><button data-r="hand">Mains au réglage validé</button></div>`;
  const inputs = {};
  function draw() {
    const box = root.querySelector('.ed-sliders'); box.innerHTML = '';
    for (const [title, list] of SLIDERS) {
      const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
      for (const [key, name, min, max, step] of list) {
        const r = document.createElement('label');
        r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${ARM_TUNE[key]}"><input type="number" step="${step}" value="${ARM_TUNE[key]}">`;
        const [rng, num] = r.querySelectorAll('input');
        const go = (v) => { v = +v || 0; rng.value = num.value = v; setArmTune({ [key]: v }); changed(); };
        rng.oninput = () => go(rng.value); num.onchange = () => go(num.value); rng.ondblclick = () => go(ARM_DEFAULTS[key]);
        inputs[key] = [rng, num];
        box.appendChild(r);
      }
    }
  }
  const resetKeys = (prefix) => { const v = {}; for (const k of Object.keys(ARM_DEFAULTS)) if (k.startsWith(prefix)) v[k] = ARM_DEFAULTS[k]; setArmTune(v); changed(); draw(); };
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) resetKeys(b.dataset.r); });
  function neutral() {
    fig.mixer.stopAllAction(); fig.oneShot = null; fig.current = null;
    const a = fig.actions.Idle; if (a) { a.reset().play(); a.paused = false; }
  }
  // bras et mains en bleu : c'est ce que cet onglet modifie
  const retint = () => setTint(root.isConnected ? fig.tune.flatMap((t) => [t.armM, t.handM]).flatMap((o) => { const m = []; o.traverse((x) => { if (x.isMesh) m.push(x); }); return m; }) : []);
  return {
    root,
    help: 'Double-clic sur un curseur = valeur validée. Ctrl+Z / Ctrl+Y annuler / rétablir. « ↺ Réinitialiser » : vers le réglage validé ou vers zéro.',
    show() { neutral(); draw(); retint(); },
    hide() { setTint([]); },
    reload() { if (root.isConnected) draw(); },
    resetSelection(to) { setArmTune({ ...(to === 'zero' ? ARM_ZERO : ARM_DEFAULTS) }); if (root.isConnected) draw(); },
    resetMode(to) { setArmTune({ ...(to === 'zero' ? ARM_ZERO : ARM_DEFAULTS) }); if (root.isConnected) draw(); },
    retint,
  };
}
