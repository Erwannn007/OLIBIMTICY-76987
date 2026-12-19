// Interface du createur : onglets par categorie, vignettes 3D, nuancier + couleur libre.
// Tactile/souris : on touche. Clavier : fleches (choisir), Tab (onglet), Entree (valider), Echap (annuler), G (hasard), V (vue).
// Manette : croix/stick (choisir), LB/RB (onglet), A (ligne suivante), Start (valider), B (annuler), Y (hasard), X (vue), stick droit (tourner).
import { SKINS, HAIR_COLORS, CLOTH, HAIRS, HATS, EYES, BEARDS, PATTERNS, LEGWEAR, RUNS, randomLook } from './look.js';
import { TOP_OPTS, BOTTOM_OPTS } from './clothes.js';

const CATS = [
  { id: 'visage', label: 'Visage', view: 'head', rows: [
    { key: 'skin', label: 'Peau', colors: SKINS },
    { key: 'eyes', label: 'Yeux', opts: EYES, view: 'head' },
    { key: 'beard', label: 'Barbe', opts: BEARDS, view: 'head' },
  ] },
  { id: 'cheveux', label: 'Cheveux', view: 'head', rows: [
    { key: 'hair', label: 'Coiffure', opts: HAIRS, view: 'head' },
    { key: 'hairColor', label: 'Couleur', colors: HAIR_COLORS },
  ] },
  { id: 'chapeau', label: 'Chapeau', view: 'head', rows: [
    { key: 'hat', label: 'Chapeau', opts: HATS, view: 'head' },
    { key: 'hatColor', label: 'Couleur', colors: CLOTH },
  ] },
  { id: 'haut', label: 'Haut', view: 'torso', rows: [
    { key: 'top', label: 'Vêtement', opts: TOP_OPTS, view: 'torso' },
    { key: 'shirt', label: 'Couleur', colors: CLOTH },
    { key: 'pattern', label: 'Motif', opts: PATTERNS, view: 'torso' },
    { key: 'shirt2', label: 'Couleur du motif', colors: CLOTH },
  ] },
  { id: 'bas', label: 'Bas', view: 'legs', rows: [
    { key: 'bottom', label: 'Vêtement', opts: BOTTOM_OPTS, view: 'legs' },
    { key: 'legwear', label: 'Type', opts: LEGWEAR, view: 'legs' },
    { key: 'pants', label: 'Couleur', colors: CLOTH },
    { key: 'shoes', label: 'Chaussures', colors: CLOTH },
  ] },
  { id: 'style', label: 'Style', view: 'body', rows: [
    { key: 'run', label: 'Course (avec Maj)', opts: RUNS, view: 'body', anim: true },
  ] },
];

export class Creator {
  constructor(root, { onChange, onDone, onCancel, onDelete, onView, onHD, onPreview, thumbs }) {
    Object.assign(this, { root, onChange, onDone, onCancel, onDelete, onView, onHD, onPreview, thumbs });
    this.open = false; this.cat = 0; this.row = 0; this.look = null; this.view = 'body';
    root.innerHTML = `
      <div class="st-drag"></div>
      <div class="st-top">
        <input class="st-name" maxlength="14" spellcheck="false" aria-label="Nom">
        <div class="st-toggles">
          <button data-v="body">Corps</button><button data-v="head">Visage</button>
          <button class="st-hd">HD</button>
        </div>
      </div>
      <div class="st-turn"><button data-turn="-1">&#10226;</button><button data-turn="1">&#10227;</button></div>
      <aside class="st-panel">
        <nav class="st-tabs"></nav>
        <div class="st-rows"></div>
        <div class="st-actions">
          <button data-a="random">Hasard</button>
          <button data-a="delete" class="danger">Supprimer</button>
          <button data-a="cancel">Annuler</button>
          <button data-a="ok" class="primary">Valider</button>
        </div>
        <div class="st-help"></div>
      </aside>`;
    const q = (s) => root.querySelector(s);
    this.panel = q('.st-panel'); this.rowsEl = q('.st-rows'); this.tabsEl = q('.st-tabs'); this.nameEl = q('.st-name');
    CATS.forEach((c, i) => {
      const b = document.createElement('button');
      b.textContent = c.label;
      b.onclick = () => this.setCat(i);
      this.tabsEl.appendChild(b);
    });
    q('[data-a=random]').onclick = () => this.randomize();
    q('[data-a=ok]').onclick = () => this.finish(true);
    q('[data-a=cancel]').onclick = () => this.finish(false);
    q('[data-a=delete]').onclick = () => { this.close(); this.onDelete(); };
    for (const b of root.querySelectorAll('[data-v]')) b.onclick = () => this.setView(b.dataset.v);
    q('.st-hd').onclick = () => { this.hd = !this.hd; q('.st-hd').classList.toggle('on', this.hd); this.onHD(this.hd); };
    this.nameEl.addEventListener('input', () => { this.look.name = this.nameEl.value || '?'; this.onChange(this.look); });
    this.nameEl.addEventListener('focus', () => { this.typing = true; });
    this.nameEl.addEventListener('blur', () => { this.typing = false; });

    // tourner la figurine : glisser sur la scene, ou boutons
    this.spin = 0; this.drag = 0;
    const drag = q('.st-drag');
    let px = null;
    drag.addEventListener('pointerdown', (e) => { px = e.clientX; drag.setPointerCapture(e.pointerId); });
    drag.addEventListener('pointermove', (e) => { if (px !== null) { this.drag += (e.clientX - px) * 0.012; px = e.clientX; } });
    const up = () => { px = null; };
    drag.addEventListener('pointerup', up); drag.addEventListener('pointercancel', up);
    for (const b of root.querySelectorAll('[data-turn]')) {
      b.addEventListener('pointerdown', () => { this.spin = +b.dataset.turn * 2.5; });
      for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { this.spin = 0; });
    }
  }

  // zone libre a cote du panneau, pour cadrer la figurine
  freeArea() {
    const W = innerWidth, H = innerHeight;
    const r = this.panel.getBoundingClientRect();
    const top = 56;
    if (W > H) return { x: 0, y: top, w: Math.max(120, r.left), h: H - top };
    return { x: 0, y: top, w: W, h: Math.max(120, r.top - top) };
  }

  show(look, mode, canDelete) {
    this.look = { ...look }; this.mode = mode; this.open = true;
    this.root.querySelector('[data-a=delete]').style.display = mode === 'edit' && canDelete ? '' : 'none';
    this.root.classList.add('open');
    this.setCat(this.cat);
  }
  close() { this.open = false; this.root.classList.remove('open'); this.nameEl.blur(); this.thumbs.clear(); }
  finish(ok) { this.close(); ok ? this.onDone(this.look) : this.onCancel(); }

  setCat(i) {
    this.cat = (i + CATS.length) % CATS.length; this.row = 0;
    [...this.tabsEl.children].forEach((b, k) => b.classList.toggle('on', k === this.cat));
    this.tabsEl.children[this.cat].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.setView(CATS[this.cat].view);
    this.build();
    // onglet Style : la figurine montre sa course (et revient au repos quand on quitte l'onglet)
    const style = CATS[this.cat].id === 'style';
    if (style) this.onPreview?.(this.look.run || 'Run'); else if (this.wasStyle) this.onPreview?.(null);
    this.wasStyle = style;
  }
  setView(v) {
    this.view = v;
    for (const b of this.root.querySelectorAll('[data-v]')) b.classList.toggle('on', b.dataset.v === v);
    this.onView(v);
  }

  // construit les lignes de la categorie courante
  build() {
    this.thumbs.clear();
    this.rowsEl.innerHTML = '';
    this.rowEls = CATS[this.cat].rows.map((row, ri) => {
      const el = document.createElement('section');
      el.className = 'st-row';
      el.innerHTML = `<h3>${row.label}</h3><div class="st-grid ${row.colors ? 'colors' : 'opts'}"></div>`;
      const grid = el.querySelector('.st-grid');
      if (row.colors) {
        for (const c of row.colors) {
          const b = document.createElement('button');
          b.className = 'st-sw'; b.style.background = c; b.dataset.val = c; b.title = c;
          b.onclick = () => { this.row = ri; this.set(row.key, c); };
          grid.appendChild(b);
        }
        const custom = document.createElement('label');
        custom.className = 'st-sw st-custom'; custom.title = 'Couleur libre';
        custom.innerHTML = '<input type="color"><span>+</span>';
        const inp = custom.querySelector('input');
        inp.addEventListener('input', () => { this.row = ri; this.set(row.key, inp.value); });
        grid.appendChild(custom);
      } else {
        for (const [id, label] of row.opts) {
          const b = document.createElement('button');
          b.className = 'st-opt'; b.dataset.val = id;
          b.innerHTML = row.anim ? `<span class="st-anim">🏃</span><span>${label}</span>` : `<img alt=""><span>${label}</span>`;
          b.onclick = () => { this.row = ri; this.set(row.key, id); };
          grid.appendChild(b);
        }
      }
      el.addEventListener('pointerdown', () => { this.row = ri; this.mark(); });
      this.rowsEl.appendChild(el);
      return el;
    });
    this.mark();
    this.loadThumbs();
  }

  loadThumbs() {
    CATS[this.cat].rows.forEach((row, ri) => {
      if (!row.opts || row.anim) return;
      for (const b of this.rowEls[ri].querySelectorAll('.st-opt')) {
        const look = { ...this.look, [row.key]: b.dataset.val, name: '' };
        if (row.key === 'hair' || row.key === 'beard' || row.key === 'eyes') look.hat = 'none';
        const img = b.querySelector('img');
        this.thumbs.request(look, row.view, (url) => { img.src = url; });
      }
    });
  }

  // met en evidence la valeur choisie et la ligne active
  mark() {
    CATS[this.cat].rows.forEach((row, ri) => {
      const el = this.rowEls[ri];
      el.classList.toggle('sel', ri === this.row);
      const v = this.look[row.key];
      let found = false;
      for (const b of el.querySelectorAll('[data-val]')) { const on = b.dataset.val === v; b.classList.toggle('on', on); found ||= on; }
      const custom = el.querySelector('.st-custom');
      if (custom) { custom.classList.toggle('on', !found); if (!found) custom.style.background = v; else custom.style.background = ''; custom.querySelector('input').value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff'; }
    });
    this.nameEl.value = this.look.name;
    const sel = this.rowEls[this.row]?.querySelector('.on');
    (sel || this.rowEls[this.row])?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  set(key, val) {
    const colorChange = this.look[key] !== val && /^#/.test(val);
    this.look[key] = val;
    this.onChange(this.look);
    if (key === 'run') this.onPreview?.(val);
    this.mark();
    // les vignettes dependent des couleurs (peau, cheveux...) : on les refait
    if (colorChange) this.loadThumbs();
  }

  step(d) {
    const row = CATS[this.cat].rows[this.row];
    const ids = row.colors ? row.colors : row.opts.map((o) => o[0]);
    let i = ids.indexOf(this.look[row.key]);
    i = i < 0 ? 0 : (i + d + ids.length) % ids.length;
    this.set(row.key, ids[i]);
  }

  randomize() {
    const name = this.look.name;
    this.look = randomLook();
    if (this.mode === 'edit') this.look.name = name;
    this.onChange(this.look); this.mark(); this.loadThumbs();
  }

  setHelp(device) {
    this.root.querySelector('.st-help').textContent =
      device === 'pad' ? 'Croix: choisir · LB/RB: onglet · A: ligne · X: vue · Start: valider · B: annuler · Y: hasard'
        : device === 'keyboard' ? 'Fleches: choisir · Tab: onglet · V: vue · R/E: tourner · Entree: valider · Echap: annuler · G: hasard'
          : 'Glisse sur la figurine pour la tourner';
  }

  handle(input) {
    // rotation : glisser, boutons, stick droit, touches R/E
    let spin = this.spin + input.rightX * 3;
    if (input.held('rotL')) spin -= 2.5;
    if (input.held('rotR')) spin += 2.5;
    const r = { spin, drag: this.drag }; this.drag = 0;
    if (this.typing) return r;
    const rows = CATS[this.cat].rows.length;
    if (input.pressed('up')) { this.row = (this.row - 1 + rows) % rows; this.mark(); }
    if (input.pressed('down') || input.pressed('pick')) { this.row = (this.row + 1) % rows; this.mark(); }
    if (input.pressed('left')) this.step(-1);
    if (input.pressed('right')) this.step(1);
    if (input.pressed('catNext') || input.pressed('next')) this.setCat(this.cat + 1);
    if (input.pressed('catPrev')) this.setCat(this.cat - 1);
    if (input.pressed('view')) this.setView(this.view === 'body' ? CATS[this.cat].view === 'body' ? 'head' : CATS[this.cat].view : 'body');
    if (input.pressed('random')) this.randomize();
    if (input.pressed('ok')) this.finish(true);
    else if (input.pressed('back')) this.finish(false);
    return r;
  }
}
