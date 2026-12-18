// Createur de figurines. Navigation : tactile/souris (fleches), clavier (fleches + Entree/Echap),
// manette (croix ou stick, A valider, B annuler, Y hasard).
import { SKINS, HAIR_COLORS, CLOTH, HAIRS, HATS, EYES, MOUTHS, BEARDS, PATTERNS, LEGWEAR, randomLook } from './look.js';

const ROWS = [
  ['Peau', 'skin', SKINS],
  ['Cheveux', 'hair', HAIRS],
  ['Couleur cheveux', 'hairColor', HAIR_COLORS],
  ['Chapeau', 'hat', HATS],
  ['Couleur chapeau', 'hatColor', CLOTH],
  ['Yeux', 'eyes', EYES],
  ['Bouche', 'mouth', MOUTHS],
  ['Barbe', 'beard', BEARDS],
  ['Haut', 'shirt', CLOTH],
  ['Motif', 'pattern', PATTERNS],
  ['Couleur motif', 'shirt2', CLOTH],
  ['Bas', 'legwear', LEGWEAR],
  ['Couleur bas', 'pants', CLOTH],
  ['Chaussures', 'shoes', CLOTH],
];

export class Creator {
  constructor(root, { onChange, onDone, onCancel, onDelete }) {
    this.root = root; this.onChange = onChange; this.onDone = onDone; this.onCancel = onCancel; this.onDelete = onDelete;
    this.open = false; this.sel = 0; this.look = null;
    root.innerHTML = `
      <div class="cr-head">
        <input class="cr-name" maxlength="14" spellcheck="false" aria-label="Nom">
        <span class="cr-title"></span>
      </div>
      <div class="cr-rows"></div>
      <div class="cr-actions">
        <button data-a="random">Hasard</button>
        <button data-a="delete" class="danger">Supprimer</button>
        <button data-a="cancel">Annuler</button>
        <button data-a="ok" class="primary">Valider</button>
      </div>
      <div class="cr-help"></div>`;
    this.rowsEl = root.querySelector('.cr-rows');
    this.nameEl = root.querySelector('.cr-name');
    this.rowEls = ROWS.map(([label, key, list], i) => {
      const el = document.createElement('div');
      el.className = 'cr-row';
      el.innerHTML = `<span class="cr-label">${label}</span><button class="cr-arrow" data-d="-1">&lt;</button><span class="cr-val"></span><button class="cr-arrow" data-d="1">&gt;</button>`;
      el.addEventListener('pointerdown', () => { this.sel = i; this.refresh(); });
      for (const b of el.querySelectorAll('.cr-arrow')) b.addEventListener('click', (e) => { e.stopPropagation(); this.sel = i; this.step(+b.dataset.d); });
      this.rowsEl.appendChild(el);
      return el;
    });
    root.querySelector('[data-a=random]').onclick = () => this.randomize();
    root.querySelector('[data-a=ok]').onclick = () => this.finish(true);
    root.querySelector('[data-a=cancel]').onclick = () => this.finish(false);
    root.querySelector('[data-a=delete]').onclick = () => { this.close(); this.onDelete(); };
    this.nameEl.addEventListener('input', () => { this.look.name = this.nameEl.value || '?'; this.onChange(this.look); });
    this.nameEl.addEventListener('focus', () => { this.typing = true; });
    this.nameEl.addEventListener('blur', () => { this.typing = false; });
  }

  show(look, mode, canDelete) {
    this.look = { ...look }; this.mode = mode; this.open = true; this.sel = 0;
    this.root.querySelector('.cr-title').textContent = mode === 'new' ? 'Nouvelle figurine' : 'Modifier';
    this.root.querySelector('[data-a=delete]').style.display = mode === 'edit' && canDelete ? '' : 'none';
    this.root.classList.add('open');
    this.refresh();
  }
  close() { this.open = false; this.root.classList.remove('open'); this.nameEl.blur(); }
  finish(ok) { this.close(); ok ? this.onDone(this.look) : this.onCancel(); }

  step(d) {
    const [, key, list] = ROWS[this.sel];
    const ids = list.map((v) => (Array.isArray(v) ? v[0] : v));
    let i = ids.indexOf(this.look[key]);
    i = (i + d + ids.length) % ids.length;
    this.look[key] = ids[i];
    this.onChange(this.look);
    this.refresh();
  }

  randomize() {
    const name = this.look.name;
    this.look = randomLook();
    if (this.mode === 'edit') this.look.name = name;
    this.onChange(this.look); this.refresh();
  }

  refresh() {
    this.nameEl.value = this.look.name;
    ROWS.forEach(([, key, list], i) => {
      const el = this.rowEls[i];
      el.classList.toggle('sel', i === this.sel);
      const val = el.querySelector('.cr-val');
      const v = this.look[key];
      if (Array.isArray(list[0])) { val.textContent = (list.find((o) => o[0] === v) || [v, v])[1]; val.style.background = ''; val.classList.remove('sw'); }
      else { val.textContent = ''; val.style.background = v; val.classList.add('sw'); }
    });
    this.rowEls[this.sel].scrollIntoView({ block: 'nearest' });
  }

  setHelp(device) {
    this.root.querySelector('.cr-help').textContent =
      device === 'pad' ? 'Croix: choisir  -  A: valider  -  B: annuler  -  Y: hasard'
        : device === 'keyboard' ? 'Fleches: choisir  -  Entree: valider  -  Echap: annuler  -  G: hasard' : '';
  }

  // appele chaque frame quand le createur est ouvert
  handle(input) {
    if (this.typing) return;
    if (input.pressed('up')) { this.sel = (this.sel - 1 + ROWS.length) % ROWS.length; this.refresh(); }
    if (input.pressed('down')) { this.sel = (this.sel + 1) % ROWS.length; this.refresh(); }
    if (input.pressed('left')) this.step(-1);
    if (input.pressed('right')) this.step(1);
    if (input.pressed('random')) this.randomize();
    if (input.pressed('ok')) this.finish(true);
    else if (input.pressed('back')) this.finish(false);
  }
}
