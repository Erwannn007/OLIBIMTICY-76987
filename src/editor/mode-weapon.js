// Onglet « Arme » : placer chaque arme dans la main droite (position, rotation, taille, epaisseur...) et ses couleurs.
// « Copier les armes » = ARMES {...} : seulement les reglages des armes (les animations restent dans ANIMS).
// Les fleches dans la vue deplacent l'arme ; le reglage vaut pour toutes les figurines qui tiennent cette arme.
import * as THREE from 'three';
import { setWeaponTune } from '../figure.js';
import { WEAPONS, WEAPON_TEMPLATES, WEAPON_ZERO, WEAPON_COLORS0, weaponTune, weaponDefault, weaponBase, matLabel } from '../weapons.js';
import { setTint } from './tint.js';

const SLIDERS = [
  ['Position', [['x', 'Gauche / droite', -300, 300, 1], ['y', 'Monter / descendre', -300, 300, 1], ['z', 'Avant / arrière', -300, 300, 1]]],
  ['Rotation', [['rx', 'Bascule ↕ (X)', -180, 180, 0.5], ['ry', 'Tourner ↻ (Y)', -180, 180, 0.5], ['rz', 'Pencher ↔ (Z)', -180, 180, 0.5]]],
  ['Taille', [['size', 'Taille générale (%)', 20, 300, 1], ['w', 'Épaisseur (%)', 20, 400, 1], ['h', 'Hauteur (%)', 20, 300, 1], ['d', 'Longueur (%)', 20, 300, 1]]],
];
const AX = ['x', 'y', 'z'];

export function weaponMode({ fig, changed, commit, toast, showLook, gizmo, copyWeapons }) {
  const KEY = 'olibimticy.editor.weapon';
  let id = WEAPONS.some(([w]) => w === localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : WEAPONS[0]?.[0];
  let shown = false;
  const root = document.createElement('div');
  root.innerHTML = `
    <label class="at-pick"><span>Arme</span><select class="w-list">${WEAPONS.map(([w, n]) => `<option value="${w}">${n}</option>`).join('')}</select></label>
    <p class="ed-note w-missing" hidden>Le modèle de cette arme n'est pas chargé (fichier manquant ?).</p>
    <div class="ed-sliders"></div>
    <h3>Couleurs</h3><div class="at-row at-colors w-colors"></div>
    <div class="at-row"><button data-w="saved">Arme au réglage validé</button><button data-w="zero">Arme à zéro (sortie de Blender)</button></div>
    <div class="at-row"><button data-w="copy" class="primary">Copier les armes (pour Claude)</button></div>`;
  const $ = (s) => root.querySelector(s);

  function draw() {
    $('.w-list').value = id;
    $('.w-missing').hidden = !!WEAPON_TEMPLATES[id];
    const box = $('.ed-sliders'); box.innerHTML = '';
    const T = weaponTune(id);
    for (const [title, list] of SLIDERS) {
      const h = document.createElement('h3'); h.textContent = title; box.appendChild(h);
      for (const [key, name, min, max, step] of list) {
        const r = document.createElement('label');
        r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${T[key]}"><input type="number" step="${step}" value="${T[key]}">`;
        const [rng, num] = r.querySelectorAll('input');
        const go = (v) => { v = +v || 0; rng.value = num.value = v; setWeaponTune(id, { [key]: v }); changed(); };
        rng.oninput = () => go(rng.value); num.onchange = () => go(num.value);
        rng.ondblclick = () => go(weaponDefault(id)[key]);
        box.appendChild(r);
      }
    }
    // une pastille par matiere du modele (lame, manche...)
    const cbox = $('.w-colors'); cbox.innerHTML = '';
    const cid = weaponBase(id);   // les couleurs se reglent sur l'arme de base (communes a toutes ses façons de tenir)
    const cols = { ...WEAPON_COLORS0[id], ...(weaponTune(cid).colors || {}) };
    for (const [n, c] of Object.entries(cols)) {
      const l = document.createElement('label'); l.className = 'at-color';
      l.innerHTML = `<input type="color" value="${c}"><span>${matLabel(n)}</span>`;
      const inp = l.querySelector('input');
      inp.oninput = () => { setWeaponTune(cid, { colors: { ...(weaponTune(cid).colors || {}), [n]: inp.value } }); changed(); };
      l.ondblclick = () => { const c2 = { ...(weaponTune(cid).colors || {}) }; delete c2[n]; setWeaponTune(cid, { colors: c2 }); changed(); draw(); };
      cbox.appendChild(l);
    }
  }
  const meshes = () => { const m = []; fig.weapons[id]?.traverse((x) => { if (x.isMesh) m.push(x); }); return m; };
  const retint = () => setTint(shown ? meshes() : []);
  function attachGizmo() {
    const g = fig.weapons[id];
    if (!shown || !g) { gizmo.attach(null); return; }
    gizmo.attach({
      frame: g.parent,
      origin: () => g.getWorldPosition(new THREE.Vector3()),
      move: (axis, d) => setWeaponTune(id, { [AX[axis]]: +(weaponTune(id)[AX[axis]] + d * 1000).toFixed(1) }),
      end: () => { commit(); draw(); },
    });
  }
  function select(w) {
    id = w; localStorage.setItem(KEY, id);
    showLook({ weapon: id });
    draw(); retint(); attachGizmo();
  }
  $('.w-list').onchange = () => select($('.w-list').value);
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    if (b.dataset.w === 'copy') { copyWeapons(); return; }
    setWeaponTune(id, b.dataset.w === 'zero' ? { ...WEAPON_ZERO } : null);
    commit(); draw();
    toast(b.dataset.w === 'zero' ? 'Arme remise à zéro' : 'Arme revenue au réglage validé');
  });
  // pose neutre (debout, bras le long du corps) pour bien voir l'arme dans la main
  function neutral() {
    fig.mixer.stopAllAction(); fig.oneShot = null; fig.current = null;
    const a = fig.actions.Idle; if (a) { a.reset().play(); a.paused = false; }
  }

  return {
    root,
    help: 'Flèches dans la vue = déplacer l\'arme. Double-clic sur un curseur = valeur validée, sur une couleur = couleur d\'origine. Ctrl+Z / Ctrl+Y annuler / rétablir. Le réglage vaut pour toutes les figurines.',
    show() { shown = true; neutral(); select(id); },
    hide() { shown = false; gizmo.attach(null); setTint([]); showLook({ weapon: '' }); },
    reload() { if (shown) { draw(); attachGizmo(); } },
    resetSelection() { setWeaponTune(id, null); if (shown) draw(); },
    retint,
    onPick(hit) { const w = hit?.object.userData.weapon; if (w && WEAPONS.some((x) => x[0] === w)) select(w); },
  };
}
