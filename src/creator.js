// Interface du createur : onglets par categorie, vignettes 3D, nuancier + couleur libre.
// Tactile/souris : on touche. Clavier : fleches (choisir), Tab (onglet), Entree (valider), Echap (annuler), G (hasard), V (vue).
// Manette : croix/stick (choisir), LB/RB (onglet), A (ligne suivante), Start (valider), B (annuler), Y (hasard), X (vue), stick droit (tourner).
import { SKINS, HAIR_COLORS, CLOTH, HAIRS, HATS, EYES, BEARDS, PATTERNS, LEGWEAR, RUNS, randomLook } from './look.js';
import { TOP_OPTS, BOTTOM_OPTS, wornClothing } from './clothes.js';

// couleurs du vetement choisi (2 a 4 selon le vetement) : look.topCols / look.bottomCols
const clothColorRows = (kind, key, colsKey) => [0, 1, 2, 3].map((i) => ({
  key: `${colsKey}${i}`, label: i ? `Couleur ${i + 1} du vêtement` : 'Couleur principale du vêtement', colors: CLOTH,
  only: (L) => (wornClothing(kind, L[key])?.cols.length || 0) > i,
  get: (L) => wornClothing(kind, L[key], L[colsKey])?.cols[i],
  put: (L, v) => { const c = [...(L[colsKey] || [])]; c[i] = v; L[colsKey] = c; },
}));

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
    ...clothColorRows('haut', 'top', 'topCols'),
    { key: 'shirt', label: 'Couleur', colors: CLOTH, only: (L) => !L.top || L.top === 'none' },
    { key: 'pattern', label: 'Motif', opts: PATTERNS, view: 'torso', only: (L) => !L.top || L.top === 'none' },
    { key: 'shirt2', label: 'Couleur du motif', colors: CLOTH, only: (L) => !L.top || L.top === 'none' },
  ] },
  { id: 'bas', label: 'Bas', view: 'legs', rows: [
    { key: 'bottom', label: 'Vêtement', opts: BOTTOM_OPTS, view: 'legs' },
    ...clothColorRows('bas', 'bottom', 'bottomCols'),
    { key: 'legwear', label: 'Type', opts: LEGWEAR, view: 'legs', only: (L) => !L.bottom || L.bottom === 'none' },
    { key: 'pants', label: 'Couleur', colors: CLOTH, only: (L) => !L.bottom || L.bottom === 'none' },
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
          <button data-v="body">Corps</button><button data-v="head">Visage</button><span class="st-key" data-pad="X" data-kb="V"></span>
          <button class="st-hd">HD</button>
        </div>
      </div>
      <div class="st-turn"><button data-turn="-1">&#10226;</button><button data-turn="1">&#10227;</button></div>
      <aside class="st-panel">
        <div class="st-tabbar"><span class="st-key" data-pad="LB" data-kb="PgUp"></span><nav class="st-tabs"></nav><span class="st-key" data-pad="RB" data-kb="PgDn"></span></div>
        <div class="st-rows"></div>
        <div class="st-actions">
          <button data-a="random"><span class="st-key" data-pad="Y" data-kb="G"></span> Hasard</button>
          <button data-a="delete" class="danger">Supprimer</button>
          <button data-a="cancel"><span class="st-key" data-pad="B" data-kb="Échap"></span> Annuler</button>
          <button data-a="ok" class="primary"><span class="st-key" data-pad="Start" data-kb="Entrée"></span> Valider</button>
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
      el.innerHTML = `<h3><span class="st-arrow">▶</span>${row.label}<span class="st-val"></span><span class="st-nav"><span class="st-key" data-pad="◀ ▶" data-kb="← →"></span></span></h3><div class="st-grid ${row.colors ? 'colors' : 'opts'}"></div>`;
      const grid = el.querySelector('.st-grid');
      // longues listes (vetements) : grille a hauteur fixe qui defile, les couleurs restent juste dessous
      if (row.opts && row.opts.length > 12) grid.classList.add('tall');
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
      // au doigt / a la souris : jamais de defilement automatique (sinon la liste bouge sous le doigt avant le clic)
      el.addEventListener('pointerdown', () => { if (this.row !== ri) { this.row = ri; this.mark(false); } });
      this.rowsEl.appendChild(el);
      return el;
    });
    this.mark(false);
    this.loadThumbs();
  }

  // lignes affichees (ex. « Motif » disparait quand un vetement tout fait est choisi)
  visible(ri) { const r = CATS[this.cat].rows[ri]; return !r.only || r.only(this.look); }
  moveRow(d) {
    const n = CATS[this.cat].rows.length;
    let r = this.row;
    for (let k = 0; k < n; k++) { r = (r + d + n) % n; if (this.visible(r)) break; }
    this.row = r; this.mark(true);
  }

  loadThumbs() {
    CATS[this.cat].rows.forEach((row, ri) => {
      if (!row.opts || row.anim) return;
      for (const b of this.rowEls[ri].querySelectorAll('.st-opt')) {
        const look = { ...this.look, [row.key]: b.dataset.val, name: '' };
        if (row.key === 'top') delete look.topCols;
        if (row.key === 'bottom') delete look.bottomCols;
        if (row.key === 'hair' || row.key === 'beard' || row.key === 'eyes') look.hat = 'none';
        const img = b.querySelector('img');
        this.thumbs.request(look, row.view, (url) => { img.src = url; });
      }
    });
  }

  // met en evidence la valeur choisie et la ligne active
  // scroll : seulement au clavier / a la manette (le choix courant reste visible)
  mark(scroll = false) {
    if (!this.visible(this.row)) { const r = CATS[this.cat].rows.findIndex((_, i) => this.visible(i)); this.row = r < 0 ? 0 : r; }
    CATS[this.cat].rows.forEach((row, ri) => {
      const el = this.rowEls[ri];
      el.hidden = !this.visible(ri);
      el.classList.toggle('sel', ri === this.row);
      const v = this.get(row);
      let found = false;
      for (const b of el.querySelectorAll('[data-val]')) { const on = b.dataset.val === v; b.classList.toggle('on', on); found ||= on; }
      const custom = el.querySelector('.st-custom');
      if (custom) { custom.classList.toggle('on', !found); if (!found) custom.style.background = v; else custom.style.background = ''; custom.querySelector('input').value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff'; }
      // en-tete : valeur choisie et position (« Chemise à carreaux · 2 / 46 »)
      const ids = row.colors ? row.colors : row.opts.map((o) => o[0]), i = ids.indexOf(v);
      const name = row.opts ? row.opts.find((o) => o[0] === v)?.[1] : null;
      el.querySelector('.st-val').textContent = row.colors ? (i < 0 ? ' · couleur libre' : ` · ${i + 1} / ${ids.length}`) : ` · ${name || v}${i < 0 ? '' : ` (${i + 1} / ${ids.length})`}`;
    });
    this.nameEl.value = this.look.name;
    if (scroll) {
      const sel = this.rowEls[this.row]?.querySelector('.on');
      this.rowEls[this.row]?.querySelector('h3')?.scrollIntoView({ block: 'nearest' });
      (sel || this.rowEls[this.row])?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  get(row) { return row.get ? row.get(this.look) : this.look[row.key]; }
  set(key, val, scroll = false) {
    const row = CATS[this.cat].rows.find((r) => r.key === key);
    const colorChange = (row ? this.get(row) : this.look[key]) !== val && /^#/.test(val);
    if (row?.put) row.put(this.look, val); else this.look[key] = val;
    // autre vetement : ses propres couleurs d'origine
    if (key === 'top') delete this.look.topCols;
    if (key === 'bottom') delete this.look.bottomCols;
    this.onChange(this.look);
    if (key === 'run') this.onPreview?.(val);
    this.mark(scroll);
    // les vignettes dependent des couleurs (peau, cheveux...) : on les refait
    if (colorChange) this.loadThumbs();
  }

  step(d) {
    const row = CATS[this.cat].rows[this.row];
    const ids = row.colors ? row.colors : row.opts.map((o) => o[0]);
    let i = ids.indexOf(this.get(row));
    i = i < 0 ? 0 : (i + d + ids.length) % ids.length;
    this.set(row.key, ids[i], true);
  }
  // nombre de vignettes par ligne de la grille (LT / RT sautent une ligne)
  cols() {
    const g = this.rowEls[this.row]?.querySelector('.st-grid'), b = g?.firstElementChild;
    return b ? Math.max(1, Math.round(g.clientWidth / (b.offsetWidth + 7))) : 1;
  }

  randomize() {
    const name = this.look.name;
    this.look = randomLook();
    if (this.mode === 'edit') this.look.name = name;
    this.onChange(this.look); this.mark(true); this.loadThumbs();
  }

  setHelp(device) {
    this.root.querySelector('.st-help').textContent =
      device === 'pad' ? '◀ ▶ changer · ▲ ▼ ou A : ligne · LT / RT : une rangée de vignettes · LB / RB : onglet · stick droit : tourner'
        : device === 'keyboard' ? '← → changer · ↑ ↓ : ligne · Début / Fin : une rangée · Tab, PgUp / PgDn : onglet · R / E : tourner'
          : 'Touche un choix · glisse sur la figurine pour la tourner';
  }

  handle(input) {
    // rotation : glisser, boutons, stick droit, touches R/E
    let spin = this.spin + input.rightX * 3;
    if (input.held('rotL')) spin -= 2.5;
    if (input.held('rotR')) spin += 2.5;
    const r = { spin, drag: this.drag }; this.drag = 0;
    if (this.typing) return r;
    if (input.pressed('up')) this.moveRow(-1);
    if (input.pressed('down') || input.pressed('pick')) this.moveRow(1);
    if (input.pressed('left')) this.step(-1);
    if (input.pressed('right')) this.step(1);
    if (input.pressed('pageL')) this.step(-this.cols());
    if (input.pressed('pageR')) this.step(this.cols());
    if (input.pressed('catNext') || input.pressed('next')) this.setCat(this.cat + 1);
    if (input.pressed('catPrev')) this.setCat(this.cat - 1);
    if (input.pressed('view')) this.setView(this.view === 'body' ? CATS[this.cat].view === 'body' ? 'head' : CATS[this.cat].view : 'body');
    if (input.pressed('random')) this.randomize();
    if (input.pressed('ok')) this.finish(true);
    else if (input.pressed('back')) this.finish(false);
    return r;
  }
}
