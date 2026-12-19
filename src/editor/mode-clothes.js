// Onglet « Vêtements » : créateur de hauts et de bas, en 3 étapes.
//   1. Choisir : haut ou bas, un modèle (src/clothes.js) ou une de ses créations. Toucher un modèle en fait une copie à soi.
//   2. Couleurs et coupe : couleurs du modèle, manches / type de bas / longueur.
//   3. Sur la figurine (glisser dessus) :
//        🖌 Dessiner  : pinceau, gomme, tampons, texte, remplir ; chaque trait peut être plat, en bosse ou en creux ;
//        ✋ Sculpter  : gonfler, creuser, lisser, effacer : la forme 3D du vêtement change vraiment ;
//                      + forme générale (largeur, épaisseur, longueur de jupe...) ;
//        ↻ Tourner   : glisser fait tourner la vue.
// « Copier les vêtements » = VETEMENTS {...} a coller dans CLOTHES_SAVED (src/clothes.js).
import * as THREE from 'three';
import { TOPS, BOTTOMS, TW, TH, LW, LH, SW, SH, LIVE, clothing, customClothes, saveClothes, reloadClothes, presetOf, layerSize } from '../clothes.js';

const DRAW_TOOLS = [['pinceau', '🖌 Pinceau'], ['gomme', '⌫ Gomme'], ['tampon', '✱ Tampon'], ['texte', 'T Texte'], ['remplir', '🪣 Tout remplir']];
const SCULPT_TOOLS = [['gonfler', '⬆ Gonfler'], ['creuser', '⬇ Creuser'], ['lisser', '〰 Lisser'], ['effacer', '⌫ Effacer']];
const STAMPS = [['etoile', 'Étoile'], ['coeur', 'Cœur'], ['rond', 'Rond'], ['bouton', 'Bouton'], ['croix', 'Croix'], ['poche', 'Poche'], ['ecusson', 'Écusson'], ['eclair', 'Éclair'], ['crane', 'Tête de mort']];
const KIND_KEY = 'olibimticy.editor.clothes';
const UNIT = 0.0033;        // taille du pinceau 1 = 0,0033 unite du modele (≈ 1 pixel de texture)
const MAXOFF = 0.06;        // creux / bosse maximum de la sculpture
const CATS = { haut: ['torso', 'shirt'], bas: ['pants', 'skirt'] };

export function clothesMode({ fig, changed, commit, toast, showLook, creator, hitAt, studio }) {
  const st = JSON.parse(localStorage.getItem(KIND_KEY) || '{}');
  let kind = st.kind === 'bas' ? 'bas' : 'haut';
  const sel = { haut: st.haut || TOPS[0].id, bas: st.bas || BOTTOMS[0].id };
  let mode = ['dessiner', 'sculpter', 'tourner'].includes(st.mode) ? st.mode : 'dessiner', dtool = 'pinceau', stool = 'gonfler';
  let color = '#d8302b', size = 5, alpha = 100, sym = true, stamp = 'etoile', words = 'TEXTE', relief = 'plat', reliefOnly = false;
  let ssize = 10, force = 50, view = 'couleur';
  let last = null;

  const root = document.createElement('div');
  root.className = 'clothes-ed';
  root.innerHTML = `
    <style>
      .clothes-ed .step { border-top: 2px dashed rgba(0,0,0,.15); margin-top: 8px; padding-top: 6px; }
      .clothes-ed .step > h3 { margin: 2px 0 6px; }
      .clothes-ed .big button { font-size: 14px; padding: 8px 10px; }
      .clothes-ed .swatches { display: flex; flex-wrap: wrap; gap: 4px; }
      .clothes-ed .swatches button { width: 22px; height: 22px; padding: 0; border-radius: 4px; }
      .clothes-ed [hidden] { display: none !important; }
      .clothes-ed .c-flat { width: 100%; image-rendering: pixelated; background: #222; border-radius: 6px; touch-action: none; cursor: crosshair; margin-top: 4px; }
      .clothes-ed .c-check { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; }
    </style>
    <div class="step"><h3>1 · Choisir</h3>
      <div class="at-row big"><button data-k="haut">👕 Haut</button><button data-k="bas">👖 Bas</button></div>
      <label class="at-pick"><span>Vêtement</span><select class="c-list"></select></label>
      <div class="at-row"><button data-c="new">+ Nouvelle création</button><button data-c="del" class="danger">Supprimer</button></div>
      <label class="at-pick c-name-row"><span>Nom</span><input type="text" class="c-name" maxlength="32"></label>
      <p class="ed-note c-note"></p></div>
    <div class="step"><h3>2 · Couleurs et coupe</h3>
      <div class="at-row at-colors c-cols"></div>
      <div class="at-row c-cut"></div>
      <div class="ed-sliders c-cutlen"></div></div>
    <div class="step"><h3>3 · Sur la figurine <small>(glisse dessus)</small></h3>
      <div class="at-row big"><button data-m="dessiner">🖌 Dessiner</button><button data-m="sculpter">✋ Sculpter la forme</button><button data-m="tourner">↻ Tourner la vue</button></div>
      <div class="c-draw">
        <div class="at-row c-dtools"></div>
        <div class="at-row"><label class="at-color"><input type="color" class="c-color"><span>Couleur</span></label><div class="swatches c-sw"></div></div>
        <div class="ed-sliders c-dsl"></div>
        <div class="at-row c-relief"></div>
        <div class="at-row c-stamp-row"><label class="at-pick"><span>Tampon</span><select class="c-stamp">${STAMPS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label></div>
        <div class="at-row c-text-row"><label class="at-pick"><span>Texte</span><input type="text" class="c-text" maxlength="14"></label></div>
        <div class="at-row"><label class="c-check"><input type="checkbox" class="c-sym"> Symétrie (les deux côtés)</label></div>
        <div class="at-row"><button data-v="couleur">Patron : couleurs</button><button data-v="relief">Patron : relief</button></div>
        <canvas class="c-flat" width="256" height="192"></canvas>
        <div class="at-row"><button data-c="clearpaint">Effacer le dessin</button><button data-c="clearbump">Effacer le relief dessiné</button></div>
      </div>
      <div class="c-sculpt">
        <div class="at-row c-stools"></div>
        <div class="ed-sliders c-ssl"></div>
        <div class="at-row"><label class="c-check"><input type="checkbox" class="c-sym2"> Symétrie (les deux côtés)</label></div>
        <h3>Forme générale</h3><div class="ed-sliders c-shape"></div>
        <div class="at-row"><button data-c="clearsculpt">Effacer la sculpture</button></div>
      </div>
      <p class="ed-note c-tourner">Glisse dans la vue pour tourner autour de la figurine (les boutons Face / 3/4 / Profil / Dos aussi).</p>
    </div>
    <div class="step"><div class="at-row"><button data-c="copy" class="primary">Copier les vêtements (pour Claude)</button></div></div>`;
  const $ = (s) => root.querySelector(s);
  const flat = $('.c-flat'), fctx = flat.getContext('2d');

  // ---------------------------------------------------------------- donnees
  const all = () => ({ ...customClothes() });
  const cur = () => clothing(kind, sel[kind]);
  const isOwn = () => !!customClothes()[sel[kind]];
  const save = (item) => { const a = all(); a[item.id] = item; saveClothes(a); };
  const remember = () => localStorage.setItem(KIND_KEY, JSON.stringify({ kind, mode, ...sel }));
  function own() {
    // un modele de base ne change pas : on en fait une copie a soi
    if (isOwn()) return customClothes()[sel[kind]];
    const p = presetOf(kind, sel[kind]);
    const id = 'v' + Date.now().toString(36);
    const item = { id, kind, name: `${p?.name || 'Vêtement'} (perso)`, base: p?.id || sel[kind] };
    save(item); sel[kind] = id; remember(); wear(); head();
    toast('Copie créée : « ' + item.name + ' »');
    return customClothes()[id];
  }
  function set(patch) { const it = { ...own(), ...patch }; save(it); redraw(); changed(); }
  function setShape(k, v) { const it = own(); save({ ...it, shape: { ...(it.shape || {}), [k]: v } }); redraw(); changed(); }

  // calques vivants de la creation courante : dessin, relief dessine, sculpture
  function live() {
    const id = sel[kind];
    if (LIVE[id]) return LIVE[id];
    const [w, h] = layerSize(kind), mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const L = (LIVE[id] = { paint: mk(), bump: mk(), sculpt: {} });
    const it = customClothes()[id];
    for (const k of ['paint', 'bump']) {
      if (!it?.[k]) continue;
      const img = new Image(); img.onload = () => { L[k].getContext('2d').drawImage(img, 0, 0); redraw(); }; img.src = it[k];
    }
    loadSculpt(L, it);
    return L;
  }
  const empty = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; };
  function storeLayers() {
    const L = LIVE[sel[kind]]; if (!L) return;
    const out = { ...own() };
    for (const k of ['paint', 'bump']) out[k] = empty(L[k]) ? undefined : L[k].toDataURL('image/png');
    const sc = {};
    for (const [name, d] of Object.entries(L.sculpt)) { const list = []; d.forEach((v, i) => { const q = Math.round(v * 1e5); if (q) list.push([i, q]); }); if (list.length) sc[name] = list; }
    out.sculpt = Object.keys(sc).length ? sc : undefined;
    save(out); changed(); commit();
  }
  // sculpture enregistree -> tableaux
  function loadSculpt(L, it) {
    if (!it?.sculpt) return;
    fig.model.traverse((o) => {
      const list = it.sculpt[o.name]; if (!o.isMesh || !list || L.sculpt[o.name]) return;
      const n = (fig.sculpted?.get(o) || o.geometry).attributes.position.count, d = new Float32Array(n);
      for (const [i, v] of list) if (i < n) d[i] = v / 1e5;
      L.sculpt[o.name] = d;
    });
  }

  // ---------------------------------------------------------------- figurine
  function wear() { showLook(kind === 'haut' ? { top: sel.haut, topCols: undefined } : { bottom: sel.bas, bottomCols: undefined }); }
  function redraw() { fig.drawClothes(); drawFlat(); }
  function drawFlat() {
    const c = fig[view === 'relief' ? 'bump' : 'cloth'];
    fctx.fillStyle = '#222'; fctx.fillRect(0, 0, 256, 192);
    fctx.fillStyle = '#aaa'; fctx.font = '10px sans-serif';
    if (kind === 'haut') { fctx.drawImage(c.torso, 0, 0, TW, TH); fctx.drawImage(c.sleeve, 0, TH, SW, SH); fctx.fillText('↑ torse (devant au milieu)', 134, TH + 14); fctx.fillText('← manches', 134, TH + 30); }
    else { fctx.drawImage(c.legs, 0, 0, LW, LH); fctx.fillText('jambe droite', 4, LH + 14); fctx.fillText('jambe gauche', 132, LH + 14); }
  }

  // ---------------------------------------------------------------- interface
  function fillList() {
    const list = kind === 'haut' ? TOPS : BOTTOMS;
    const mine = Object.values(customClothes()).filter((c) => c.kind === kind);
    $('.c-list').innerHTML = (mine.length ? `<optgroup label="Mes créations">${mine.map((c) => `<option value="${c.id}">★ ${c.name}</option>`).join('')}</optgroup>` : '')
      + `<optgroup label="Modèles">${list.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</optgroup>`;
    if (!clothing(kind, sel[kind])) sel[kind] = list[0].id;
    $('.c-list').value = sel[kind];
  }
  function head() {
    fillList();
    const it = cur();
    $('.c-note').textContent = isOwn() ? `★ Ta création (à partir de « ${presetOf(kind, it.base)?.name || it.base} »).` : 'Modèle de base : dès que tu le modifies, une copie à toi est créée.';
    $('[data-c=del]').disabled = !isOwn();
    $('.c-name-row').hidden = !isOwn(); if (isOwn() && document.activeElement !== $('.c-name')) $('.c-name').value = it.name;
  }
  function slider(box, name, min, max, step, value, go) {
    const r = document.createElement('label');
    r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><input type="number" step="${step}" value="${value}">`;
    const [rng, num] = r.querySelectorAll('input');
    const f = (v) => { v = +v || 0; rng.value = num.value = v; go(v); };
    rng.oninput = () => f(rng.value); num.onchange = () => f(num.value);
    box.appendChild(r);
  }
  function buttons(box, list, on, go) {
    box.innerHTML = '';
    for (const [v, n] of list) { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', on === v); b.onclick = () => go(v); box.appendChild(b); }
  }
  function draw() {
    for (const b of root.querySelectorAll('[data-k]')) b.classList.toggle('on', b.dataset.k === kind);
    for (const b of root.querySelectorAll('[data-m]')) b.classList.toggle('on', b.dataset.m === mode);
    head();
    const it = cur();
    // 2 · couleurs et coupe
    const cb = $('.c-cols'); cb.innerHTML = '';
    it.cols.forEach((col, i) => {
      const l = document.createElement('label'); l.className = 'at-color';
      l.innerHTML = `<input type="color" value="${col}"><span>${i ? 'Couleur ' + (i + 1) : 'Principale'}</span>`;
      l.querySelector('input').oninput = (e) => { const c2 = [...cur().cols]; c2[i] = e.target.value; set({ cols: c2 }); };
      cb.appendChild(l);
    });
    const cl = $('.c-cutlen'); cl.innerHTML = '';
    if (kind === 'haut') {
      const l = document.createElement('label'); l.className = 'at-color';
      l.innerHTML = `<input type="color" value="${it.sleeveColor || '#888888'}"><span>Manches${it.sleeveColor ? '' : ' (motif)'}</span>`;
      l.querySelector('input').oninput = (e) => set({ sleeveColor: e.target.value });
      l.ondblclick = () => { set({ sleeveColor: '' }); draw(); };
      l.title = 'Double-clic : manches au motif du modèle';
      cb.appendChild(l);
      buttons($('.c-cut'), [['longues', 'Manches longues'], ['courtes', 'Courtes'], ['sans', 'Sans manches']], it.sleeves, (v) => { set({ sleeves: v }); draw(); });
    } else {
      buttons($('.c-cut'), [['pantalon', 'Pantalon'], ['bottes', 'Bottes'], ['jupe', 'Jupe / robe']], it.legwear, (v) => { set({ legwear: v }); fig.setLook(fig.look); draw(); });
      slider(cl, 'Longueur (100 = long, 40 = short)', 10, 100, 1, it.cut ? it.cut : 100, (v) => set({ cut: v >= 100 ? 0 : v }));
    }
    // 3 · outils
    $('.c-draw').hidden = mode !== 'dessiner'; $('.c-sculpt').hidden = mode !== 'sculpter'; $('.c-tourner').hidden = mode !== 'tourner';
    buttons($('.c-dtools'), DRAW_TOOLS, dtool, (v) => { dtool = v; draw(); });
    buttons($('.c-stools'), SCULPT_TOOLS, stool, (v) => { stool = v; draw(); });
    $('.c-color').value = color; $('.c-sym').checked = $('.c-sym2').checked = sym; $('.c-stamp').value = stamp; $('.c-text').value = words;
    const sw = $('.c-sw'); sw.innerHTML = '';
    for (const c of [...new Set([...it.cols, '#ffffff', '#1b1b1f', '#e8c04a', '#d8302b', '#2c63c9', '#3fa34d'])]) {
      const b = document.createElement('button'); b.style.background = c; b.title = c; b.onclick = () => { color = c; $('.c-color').value = c; }; sw.appendChild(b);
    }
    const ds = $('.c-dsl'); ds.innerHTML = '';
    slider(ds, 'Taille', 1, 30, 1, size, (v) => { size = v; });
    slider(ds, 'Opacité (%)', 5, 100, 1, alpha, (v) => { alpha = v; });
    slider(ds, 'Force du relief', 0, 3, 0.1, it.relief ?? 1.2, (v) => set({ relief: v }));
    const rb = $('.c-relief'); rb.innerHTML = '<span style="font-size:12px">Relief du trait :</span>';
    const rbb = document.createElement('span'); rb.appendChild(rbb);
    buttons(rbb, [['plat', 'Plat'], ['bosse', '⬆ Bosse'], ['creux', '⬇ Creux']], relief, (v) => { relief = v; draw(); });
    const only = document.createElement('label'); only.className = 'c-check'; only.innerHTML = '<input type="checkbox"> relief seul (sans couleur)';
    only.querySelector('input').checked = reliefOnly; only.querySelector('input').onchange = (e) => { reliefOnly = e.target.checked; };
    only.hidden = relief === 'plat'; rb.appendChild(only);
    $('.c-stamp-row').hidden = dtool !== 'tampon'; $('.c-text-row').hidden = dtool !== 'texte';
    for (const b of root.querySelectorAll('[data-v]')) b.classList.toggle('on', b.dataset.v === view);
    const ss = $('.c-ssl'); ss.innerHTML = '';
    slider(ss, 'Taille', 3, 40, 1, ssize, (v) => { ssize = v; });
    slider(ss, 'Force (%)', 5, 100, 1, force, (v) => { force = v; });
    const sh = $('.c-shape'); sh.innerHTML = '';
    const S = it.shape;
    if (kind === 'haut') {
      slider(sh, 'Largeur du torse (%)', 80, 130, 1, S.w, (v) => setShape('w', v));
      slider(sh, 'Épaisseur du torse (%)', 80, 140, 1, S.d, (v) => setShape('d', v));
      slider(sh, 'Épaisseur des manches (%)', 80, 140, 1, S.arm, (v) => setShape('arm', v));
    } else {
      slider(sh, 'Épaisseur des jambes (%)', 80, 130, 1, S.leg, (v) => setShape('leg', v));
      slider(sh, 'Longueur de la jupe (%)', 60, 260, 1, S.skirtLen, (v) => setShape('skirtLen', v));
      slider(sh, 'Évasement de la jupe (%)', 70, 160, 1, S.skirtFlare, (v) => setShape('skirtFlare', v));
    }
    drawFlat();
  }
  $('.c-color').oninput = (e) => { color = e.target.value; };
  $('.c-sym').onchange = $('.c-sym2').onchange = (e) => { sym = e.target.checked; $('.c-sym').checked = $('.c-sym2').checked = sym; };
  $('.c-stamp').onchange = (e) => { stamp = e.target.value; };
  $('.c-text').oninput = (e) => { words = e.target.value; };
  $('.c-name').oninput = (e) => { if (!isOwn() || !e.target.value.trim()) return; save({ ...own(), name: e.target.value.trim() }); fillList(); changed(); };
  $('.c-list').onchange = (e) => { sel[kind] = e.target.value; remember(); wear(); draw(); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) { kind = b.dataset.k; remember(); creator.setView(kind === 'haut' ? 'torso' : 'legs'); wear(); draw(); }
    if (b.dataset.m) { mode = b.dataset.m; remember(); draw(); }
    if (b.dataset.v) { view = b.dataset.v; draw(); }
    const c = b.dataset.c;
    if (c === 'new') {
      const base = cur().base, name = `${presetOf(kind, base)?.name || 'Vêtement'} (perso)`;
      const id = 'v' + Date.now().toString(36);
      save({ id, kind, name, base, cols: [...cur().cols] }); sel[kind] = id; remember(); wear(); draw(); commit(); toast('Création ajoutée : change son nom dans « Nom »');
    }
    if (c === 'del' && isOwn()) {
      const a = all(); const base = a[sel[kind]].base; delete a[sel[kind]]; delete LIVE[sel[kind]]; saveClothes(a);
      sel[kind] = base; remember(); wear(); draw(); commit(); toast('Création supprimée (Ctrl+Z pour revenir)');
    }
    if (c === 'clearpaint' || c === 'clearbump') {
      if (!isOwn()) return toast('Rien à effacer sur un modèle de base');
      const L = live(), k = c === 'clearpaint' ? 'paint' : 'bump'; L[k].getContext('2d').clearRect(0, 0, L[k].width, L[k].height);
      redraw(); storeLayers();
    }
    if (c === 'clearsculpt') {
      if (!isOwn()) return toast('Rien à effacer sur un modèle de base');
      const L = live(); L.sculpt = {}; storeLayers(); fig.drawClothes();
    }
    if (c === 'copy') {
      const text = 'VETEMENTS ' + JSON.stringify(customClothes());
      (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast('Vêtements copiés !'), () => toast('Copie impossible : réessaie'));
    }
  });

  // ---------------------------------------------------------------- dessin (dans les calques, en pixels de texture)
  const meshCat = (o) => o?.userData.cat;
  function regionOf(hit) {
    if (!hit?.uv || !CATS[kind].includes(meshCat(hit.object))) return null;
    const cat = meshCat(hit.object), u = ((hit.uv.x % 1) + 1) % 1, v = hit.uv.y;
    if (cat === 'torso') return { r: 'torse', x: u * TW, y: v * TH };
    if (cat === 'shirt') return { r: 'manches', x: u * SW, y: TH + v * SH };
    return { r: 'jambes', x: u * LW, y: v * LH };
  }
  const BOX = { torse: [0, 0, TW, TH], manches: [0, TH, SW, SH], jambes: [0, 0, LW, LH] };
  const mirror = (p) => { const [x0, , w] = BOX[p.r]; return { ...p, x: x0 + w - (p.x - x0) }; };
  function flatPoint(e) {
    const r = flat.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 256, y = (e.clientY - r.top) / r.height * 192;
    if (kind === 'haut') { if (y < TH) return { r: 'torse', x, y }; if (x < SW && y < TH + SH) return { r: 'manches', x, y }; return null; }
    return y < LH ? { r: 'jambes', x, y } : null;
  }
  const once = () => ['tampon', 'texte', 'remplir'].includes(dtool);
  function paint(p, first) {
    if (!p) { last = null; return; }
    own(); const L = live();
    const pts = [p]; if (sym) pts.push(mirror(p));
    const prev = last && last.r === p.r && Math.hypot(last.x - p.x, last.y - p.y) < 40 ? last : null;
    const prevs = prev ? [prev, ...(sym ? [mirror(prev)] : [])] : [];
    const [bx, by, bw, bh] = BOX[p.r];
    // couches touchees : la couleur (sauf « relief seul ») et le relief (bosse / creux) ; la gomme efface les deux
    const layers = [];
    if (dtool === 'gomme') layers.push([L.paint, null], [L.bump, null]);
    else {
      if (!(reliefOnly && relief !== 'plat')) layers.push([L.paint, color]);
      if (relief !== 'plat') layers.push([L.bump, relief === 'bosse' ? '#ffffff' : '#000000']);
    }
    for (const [cv, col] of layers) {
      const c = cv.getContext('2d');
      c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
      c.globalAlpha = alpha / 100;
      c.globalCompositeOperation = col ? 'source-over' : 'destination-out';
      if (cv === L.bump) c.filter = 'blur(0.8px)';
      c.fillStyle = c.strokeStyle = col || '#000'; c.lineCap = 'round'; c.lineWidth = size * 2;
      if (dtool === 'pinceau' || dtool === 'gomme') {
        pts.forEach((q, i) => { c.beginPath(); if (prevs[i]) { c.moveTo(prevs[i].x, prevs[i].y); c.lineTo(q.x, q.y); c.stroke(); } else { c.arc(q.x, q.y, size, 0, Math.PI * 2); c.fill(); } });
      } else if (first && dtool === 'remplir') c.fillRect(bx, by, bw, bh);
      else if (first) for (const q of pts) drawStamp(c, q, col);
      c.restore();
    }
    last = p;
    redraw();
  }
  function drawStamp(c, q, col) {
    const r = size * 1.6; c.fillStyle = col; c.strokeStyle = col;
    if (dtool === 'texte') { c.font = `bold ${Math.max(6, size * 2)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, q.x, q.y); return; }
    c.beginPath();
    switch (stamp) {
      case 'etoile': for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr); } c.fill(); break;
      case 'coeur': c.moveTo(q.x, q.y + r * 0.8); c.bezierCurveTo(q.x - r * 1.4, q.y - r * 0.2, q.x - r * 0.6, q.y - r * 1.2, q.x, q.y - r * 0.4); c.bezierCurveTo(q.x + r * 0.6, q.y - r * 1.2, q.x + r * 1.4, q.y - r * 0.2, q.x, q.y + r * 0.8); c.fill(); break;
      case 'rond': c.arc(q.x, q.y, r, 0, 7); c.fill(); break;
      case 'bouton': c.arc(q.x, q.y, r * 0.5, 0, 7); c.fill(); break;
      case 'croix': c.fillRect(q.x - r * 0.25, q.y - r, r * 0.5, r * 2); c.fillRect(q.x - r, q.y - r * 0.25, r * 2, r * 0.5); break;
      case 'poche': c.lineWidth = Math.max(1.5, r * 0.15); c.strokeRect(q.x - r, q.y - r * 0.8, r * 2, r * 1.8); c.fillRect(q.x - r, q.y - r * 0.8, r * 2, r * 0.45); break;
      case 'ecusson': c.moveTo(q.x - r, q.y - r); c.lineTo(q.x + r, q.y - r); c.lineTo(q.x + r, q.y + r * 0.1); c.quadraticCurveTo(q.x + r, q.y + r, q.x, q.y + r * 1.3); c.quadraticCurveTo(q.x - r, q.y + r, q.x - r, q.y + r * 0.1); c.fill(); break;
      case 'eclair': for (const [dx, dy] of [[0.3, -1.2], [-0.5, 0.1], [0.05, 0.1], [-0.3, 1.2], [0.5, -0.1], [-0.05, -0.1]]) c.lineTo(q.x + dx * r, q.y + dy * r); c.fill(); break;
      case 'crane': c.arc(q.x, q.y - r * 0.2, r * 0.8, 0, 7); c.fill(); c.fillRect(q.x - r * 0.45, q.y + r * 0.3, r * 0.9, r * 0.6);
        if (col) { c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(q.x - r * 0.32, q.y - r * 0.2, r * 0.22, 0, 7); c.arc(q.x + r * 0.32, q.y - r * 0.2, r * 0.22, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; } break;
    }
  }

  // ---------------------------------------------------------------- sculpture (sommets du vetement, le long de leur normale)
  const twin = (name) => name.replace(/^(LegBoots|Leg|Arm)([LR])/, (m, a, s) => a + (s === 'L' ? 'R' : 'L'));
  const v3 = new THREE.Vector3();
  function sculpt(hit) {
    if (!hit || !CATS[kind].includes(meshCat(hit.object))) return;
    own(); const L = live();
    const p = hit.object.worldToLocal(hit.point.clone());
    const targets = [[hit.object, p]];
    if (sym) {
      const self = hit.object.name === twin(hit.object.name);
      const other = self ? hit.object : findMesh(twin(hit.object.name));
      if (other) targets.push([other, new THREE.Vector3(-p.x, p.y, p.z)]);
    }
    const r = ssize * UNIT, amt = 0.008 * force / 100;
    for (const [o, q] of targets) {
      const base = fig.sculpted?.get(o) || o.geometry, P = base.attributes.position, n = P.count;
      const d = (L.sculpt[o.name] ||= new Float32Array(n));
      const hits = [];
      for (let i = 0; i < n; i++) { const dist = v3.fromBufferAttribute(P, i).distanceTo(q); if (dist < r) { const t = 1 - (dist / r) ** 2; hits.push([i, t * t]); } }
      if (stool === 'lisser') { let s = 0, w = 0; for (const [i, f] of hits) { s += d[i] * f; w += f; } const avg = w ? s / w : 0; for (const [i, f] of hits) d[i] += (avg - d[i]) * 0.5 * f; }
      else for (const [i, f] of hits) {
        if (stool === 'effacer') d[i] *= 1 - 0.6 * f;
        else d[i] = Math.max(-MAXOFF, Math.min(MAXOFF, d[i] + (stool === 'gonfler' ? 1 : -1) * amt * f));
      }
    }
    fig.refreshSculpt();
  }
  function findMesh(name) { let m = null; fig.model.traverse((o) => { if (!m && o.isMesh && o.name === name) m = o; }); return m; }

  // peinture sur le patron a plat
  let flatDown = false;
  flat.addEventListener('pointerdown', (e) => { if (mode !== 'dessiner') return; flatDown = true; flat.setPointerCapture(e.pointerId); last = null; paint(flatPoint(e), true); e.preventDefault(); });
  flat.addEventListener('pointermove', (e) => { if (flatDown && !once()) paint(flatPoint(e), false); });
  flat.addEventListener('pointerup', () => { if (!flatDown) return; flatDown = false; last = null; storeLayers(); });

  // taille du cercle du pinceau a l'ecran (meme echelle que le trait)
  const wp = new THREE.Vector3();
  function screenRadius(units) {
    const cam = studio.camera; fig.root.getWorldPosition(wp); wp.y += 0.6 * fig.root.scale.y;
    const d = cam.position.distanceTo(wp);
    return units * fig.root.scale.x / (d * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2))) * (innerHeight / 2);
  }

  return {
    root,
    help: 'Vêtements : 1 choisis, 2 couleurs et coupe, 3 sur la figurine : Dessiner (trait plat, en bosse ou en creux) ou Sculpter la forme (gonfler, creuser, lisser). Glisse sur le vêtement ; ailleurs, glisser fait tourner la vue.',
    show() { creator.setView(kind === 'haut' ? 'torso' : 'legs'); wear(); draw(); },
    hide() {},
    reload() { reloadClothes(); for (const k of Object.keys(LIVE)) delete LIVE[k]; if (!clothing(kind, sel[kind])) sel[kind] = (kind === 'haut' ? TOPS : BOTTOMS)[0].id; wear(); draw(); },
    dragTool(e) { if (mode === 'tourner') return null; const h = hitAt(e.clientX, e.clientY); return h && CATS[kind].includes(meshCat(h.object)) ? 'brush' : null; },
    onBrush(x, y, e, first) {
      const h = hitAt(x, y);
      if (mode === 'sculpter') { sculpt(h); return; }
      if (first) last = null;
      if (!first && once()) return;
      paint(regionOf(h), first);
    },
    onBrushEnd() { last = null; storeLayers(); },
    brushRadius: () => (mode === 'sculpter' ? screenRadius(ssize * UNIT) : mode === 'dessiner' && !once() ? screenRadius(size * UNIT) : 0),
  };
}
