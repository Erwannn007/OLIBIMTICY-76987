// Onglet « Vêtements » : créateur de hauts et de bas.
//   - partir d'un modèle (src/clothes.js) : toucher un réglage d'un modèle en fait une copie « (perso) » ;
//   - couleurs du modèle, manches / longueur, type de bas ;
//   - forme 3D (largeur, épaisseur du torse, des manches, des jambes ; longueur et évasement de la jupe) ;
//   - relief (force, relief du motif) + pinceaux bosse / creux ;
//   - peinture directement sur la figurine ou sur le patron à plat : pinceau, gomme, tampons, texte, remplir, symétrie.
// « Copier les vêtements » = VETEMENTS {...} a coller dans CLOTHES_SAVED (src/clothes.js).
import { TOPS, BOTTOMS, TW, TH, LW, LH, SW, SH, LIVE, clothing, customClothes, saveClothes, reloadClothes, presetOf, layerSize } from '../clothes.js';

const TOOLS = [['peindre', '🖌 Peindre'], ['gomme', '⌫ Gomme'], ['bosse', '⬆ Bosse'], ['creux', '⬇ Creux'], ['lisser', '〰 Lisser le relief'],
  ['tampon', '✱ Tampon'], ['texte', 'T Texte'], ['remplir', '🪣 Remplir la zone'], ['tourner', '↻ Tourner la vue']];
const STAMPS = [['etoile', 'Étoile'], ['coeur', 'Cœur'], ['rond', 'Rond'], ['bouton', 'Bouton'], ['croix', 'Croix'], ['poche', 'Poche'], ['ecusson', 'Écusson'], ['eclair', 'Éclair'], ['crane', 'Tête de mort']];
const KIND_KEY = 'olibimticy.editor.clothes';

export function clothesMode({ fig, changed, commit, toast, showLook, creator, hitAt }) {
  const st = JSON.parse(localStorage.getItem(KIND_KEY) || '{}');
  let kind = st.kind === 'bas' ? 'bas' : 'haut';
  const sel = { haut: st.haut || TOPS[0].id, bas: st.bas || BOTTOMS[0].id };
  let tool = 'peindre', color = '#d8302b', size = 6, alpha = 100, sym = true, stamp = 'etoile', words = 'TEXTE', stampRelief = true, view = 'couleur';
  let last = null;   // dernier point du trait { region, x, y }

  const root = document.createElement('div');
  root.innerHTML = `
    <div class="at-row"><button data-k="haut">Haut</button><button data-k="bas">Bas</button></div>
    <label class="at-pick"><span>Vêtement</span><select class="c-list"></select></label>
    <div class="at-row"><button data-c="new">+ Nouvelle création</button><button data-c="rename">Renommer</button><button data-c="del" class="danger">Supprimer</button></div>
    <p class="ed-note c-note"></p>
    <h3>Couleurs</h3><div class="at-row at-colors c-cols"></div>
    <div class="c-kind-haut"><h3>Manches</h3><div class="at-row c-sleeves"></div></div>
    <div class="c-kind-bas"><h3>Type</h3><div class="at-row c-legwear"></div></div>
    <h3>Forme 3D</h3><div class="ed-sliders c-shape"></div>
    <h3>Relief</h3><div class="ed-sliders c-relief"></div>
    <h3>Peinture <small>(sur la figurine ou sur le patron)</small></h3>
    <div class="at-row c-tools"></div>
    <div class="at-row at-colors"><label class="at-color"><input type="color" class="c-color"><span>Couleur</span></label>
      <label class="c-check"><input type="checkbox" class="c-sym"> Symétrie</label></div>
    <div class="ed-sliders c-brush"></div>
    <div class="at-row c-stamp-row"><label class="at-pick"><span>Tampon</span><select class="c-stamp">${STAMPS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
      <label class="c-check"><input type="checkbox" class="c-srel"> en relief</label></div>
    <div class="at-row c-text-row"><label class="at-pick"><span>Texte</span><input type="text" class="c-text" maxlength="14"></label></div>
    <div class="at-row"><button data-c="clearpaint">Effacer ma peinture</button><button data-c="clearbump">Effacer mon relief</button></div>
    <div class="at-row"><button data-v="couleur">Patron : couleurs</button><button data-v="relief">Patron : relief</button></div>
    <canvas class="c-flat" width="256" height="192"></canvas>
    <div class="at-row"><button data-c="copy" class="primary">Copier les vêtements (pour Claude)</button></div>`;
  const $ = (s) => root.querySelector(s);
  const flat = $('.c-flat'), fctx = flat.getContext('2d');
  Object.assign(flat.style, { width: '100%', imageRendering: 'pixelated', background: '#222', borderRadius: '6px', touchAction: 'none', cursor: 'crosshair' });

  // ---------------------------------------------------------------- donnees
  const all = () => ({ ...customClothes() });
  const cur = () => clothing(kind, sel[kind]);
  const isOwn = () => !!customClothes()[sel[kind]];
  const save = (item) => { const a = all(); a[item.id] = item; saveClothes(a); };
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
  const remember = () => localStorage.setItem(KIND_KEY, JSON.stringify({ kind, ...sel }));

  // calques peints vivants de la creation courante
  function live(make = false) {
    const id = sel[kind];
    if (LIVE[id]) return LIVE[id];
    if (!make && !isOwn()) return null;
    const [w, h] = layerSize(kind), mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const L = (LIVE[id] = { paint: mk(), bump: mk() });
    const it = customClothes()[id];
    for (const k of ['paint', 'bump']) {
      if (!it?.[k]) continue;
      const img = new Image(); img.onload = () => { L[k].getContext('2d').drawImage(img, 0, 0); redraw(); }; img.src = it[k];
    }
    return L;
  }
  function storeLayers() {
    const L = LIVE[sel[kind]]; if (!L) return;
    const it = own(), out = { ...it };
    for (const k of ['paint', 'bump']) out[k] = empty(L[k]) ? undefined : L[k].toDataURL('image/png');
    save(out); changed(); commit();
  }
  const empty = (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; };

  // ---------------------------------------------------------------- figurine
  function wear() { showLook(kind === 'haut' ? { top: sel.haut } : { bottom: sel.bas }); }
  function redraw() { fig.drawClothes(); drawFlat(); }
  function drawFlat() {
    const c = fig[view === 'relief' ? 'bump' : 'cloth'];
    fctx.fillStyle = '#222'; fctx.fillRect(0, 0, 256, 192);
    if (kind === 'haut') { fctx.drawImage(c.torso, 0, 0, TW, TH); fctx.drawImage(c.sleeve, 0, TH, SW, SH); fctx.fillStyle = '#aaa'; fctx.font = '10px sans-serif'; fctx.fillText('torse (devant au milieu)', 4, 10); fctx.fillText('manches', SW + 6, TH + 12); }
    else { fctx.drawImage(c.legs, 0, 0, LW, LH); fctx.fillStyle = '#aaa'; fctx.font = '10px sans-serif'; fctx.fillText('jambe droite', 4, LH + 12); fctx.fillText('jambe gauche', 132, LH + 12); }
  }

  // ---------------------------------------------------------------- interface
  function fillList() {
    const list = kind === 'haut' ? TOPS : BOTTOMS;
    const mine = Object.values(customClothes()).filter((c) => c.kind === kind);
    $('.c-list').innerHTML = `<optgroup label="Mes créations">${mine.map((c) => `<option value="${c.id}">★ ${c.name}</option>`).join('')}</optgroup>`
      + `<optgroup label="Modèles">${list.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</optgroup>`;
    if (!clothing(kind, sel[kind])) sel[kind] = list[0].id;
    $('.c-list').value = sel[kind];
  }
  function slider(box, key, name, min, max, step, value, go) {
    const r = document.createElement('label');
    r.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}"><input type="number" step="${step}" value="${value}">`;
    const [rng, num] = r.querySelectorAll('input');
    const f = (v) => { v = +v || 0; rng.value = num.value = v; go(v); };
    rng.oninput = () => f(rng.value); num.onchange = () => f(num.value);
    box.appendChild(r);
  }
  function head() {
    fillList();
    const it = cur();
    $('.c-note').textContent = isOwn() ? `Ta création (à partir de « ${presetOf(kind, it.base)?.name || it.base} »).` : 'Modèle de base : le premier changement en fait une copie à toi.';
    $('[data-c=rename]').disabled = $('[data-c=del]').disabled = !isOwn();
  }
  function draw() {
    for (const b of root.querySelectorAll('[data-k]')) b.classList.toggle('on', b.dataset.k === kind);
    $('.c-kind-haut').hidden = kind !== 'haut'; $('.c-kind-bas').hidden = kind !== 'bas';
    head();
    const it = cur();
    // couleurs du modele
    const cb = $('.c-cols'); cb.innerHTML = '';
    it.cols.forEach((col, i) => {
      const l = document.createElement('label'); l.className = 'at-color';
      l.innerHTML = `<input type="color" value="${col}"><span>${i ? 'Couleur ' + (i + 1) : 'Principale'}</span>`;
      l.querySelector('input').oninput = (e) => { const c2 = [...cur().cols]; c2[i] = e.target.value; set({ cols: c2 }); };
      cb.appendChild(l);
    });
    if (kind === 'haut') {
      const l = document.createElement('label'); l.className = 'at-color';
      l.innerHTML = `<input type="color" value="${it.sleeveColor || '#888888'}"><span>Manches${it.sleeveColor ? '' : ' (motif)'}</span>`;
      l.querySelector('input').oninput = (e) => set({ sleeveColor: e.target.value });
      l.ondblclick = () => { set({ sleeveColor: '' }); draw(); };
      l.title = 'Double-clic : manches au motif du modèle';
      cb.appendChild(l);
      const sb = $('.c-sleeves'); sb.innerHTML = '';
      for (const [v, n] of [['longues', 'Longues'], ['courtes', 'Courtes'], ['sans', 'Sans manches']]) {
        const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', it.sleeves === v);
        b.onclick = () => { set({ sleeves: v }); draw(); }; sb.appendChild(b);
      }
    } else {
      const lb = $('.c-legwear'); lb.innerHTML = '';
      for (const [v, n] of [['pantalon', 'Pantalon'], ['bottes', 'Bottes'], ['jupe', 'Jupe / robe']]) {
        const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', it.legwear === v);
        b.onclick = () => { set({ legwear: v }); fig.setLook(fig.look); draw(); }; lb.appendChild(b);
      }
    }
    // forme 3D
    const sh = $('.c-shape'); sh.innerHTML = '';
    const S = it.shape;
    if (kind === 'haut') {
      slider(sh, 'w', 'Largeur du torse (%)', 80, 130, 1, S.w, (v) => setShape('w', v));
      slider(sh, 'd', 'Épaisseur du torse (%)', 80, 140, 1, S.d, (v) => setShape('d', v));
      slider(sh, 'arm', 'Épaisseur des manches (%)', 80, 140, 1, S.arm, (v) => setShape('arm', v));
    } else {
      slider(sh, 'cut', 'Jambe nue à partir de (% depuis la hanche, 0 = long)', 0, 100, 1, it.cut, (v) => set({ cut: v }));
      slider(sh, 'leg', 'Épaisseur des jambes (%)', 80, 130, 1, S.leg, (v) => setShape('leg', v));
      slider(sh, 'skirtLen', 'Longueur de la jupe (%)', 60, 260, 1, S.skirtLen, (v) => setShape('skirtLen', v));
      slider(sh, 'skirtFlare', 'Évasement de la jupe (%)', 70, 160, 1, S.skirtFlare, (v) => setShape('skirtFlare', v));
    }
    const rb = $('.c-relief'); rb.innerHTML = '';
    slider(rb, 'relief', 'Force du relief', 0, 6, 0.1, it.relief, (v) => set({ relief: v }));
    slider(rb, 'auto', 'Relief du motif (%)', 0, 100, 1, it.auto, (v) => set({ auto: v }));
    // outils
    const tb = $('.c-tools'); tb.innerHTML = '';
    for (const [v, n] of TOOLS) { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('on', tool === v); b.onclick = () => { tool = v; draw(); }; tb.appendChild(b); }
    $('.c-color').value = color; $('.c-sym').checked = sym; $('.c-stamp').value = stamp; $('.c-text').value = words; $('.c-srel').checked = stampRelief;
    const bb = $('.c-brush'); bb.innerHTML = '';
    slider(bb, 'size', 'Taille du pinceau', 1, 40, 1, size, (v) => { size = v; });
    slider(bb, 'alpha', 'Opacité (%)', 5, 100, 1, alpha, (v) => { alpha = v; });
    $('.c-stamp-row').hidden = tool !== 'tampon'; $('.c-text-row').hidden = tool !== 'texte';
    for (const b of root.querySelectorAll('[data-v]')) b.classList.toggle('on', b.dataset.v === view);
    drawFlat();
  }
  $('.c-color').oninput = (e) => { color = e.target.value; };
  $('.c-sym').onchange = (e) => { sym = e.target.checked; };
  $('.c-stamp').onchange = (e) => { stamp = e.target.value; };
  $('.c-srel').onchange = (e) => { stampRelief = e.target.checked; };
  $('.c-text').oninput = (e) => { words = e.target.value; };
  $('.c-list').onchange = (e) => { sel[kind] = e.target.value; remember(); wear(); draw(); };
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k) { kind = b.dataset.k; remember(); creator.setView(kind === 'haut' ? 'torso' : 'legs'); wear(); draw(); }
    if (b.dataset.v) { view = b.dataset.v; draw(); }
    const c = b.dataset.c;
    if (c === 'new') {
      const base = cur().base, name = prompt('Nom de la nouvelle création ?', `${presetOf(kind, base)?.name || 'Vêtement'} (perso)`); if (!name) return;
      const id = 'v' + Date.now().toString(36);
      save({ id, kind, name, base, cols: [...cur().cols] }); sel[kind] = id; remember(); wear(); draw(); commit(); toast('Création ajoutée');
    }
    if (c === 'rename' && isOwn()) { const n = prompt('Nouveau nom ?', cur().name); if (n) { set({ name: n }); draw(); commit(); } }
    if (c === 'del' && isOwn() && confirm(`Supprimer « ${cur().name} » ?`)) {
      const a = all(); const base = a[sel[kind]].base; delete a[sel[kind]]; delete LIVE[sel[kind]]; saveClothes(a);
      sel[kind] = base; remember(); wear(); draw(); commit(); toast('Création supprimée (Ctrl+Z pour revenir)');
    }
    if (c === 'clearpaint' || c === 'clearbump') {
      if (!isOwn()) return toast('Rien à effacer sur un modèle de base');
      const L = live(true), k = c === 'clearpaint' ? 'paint' : 'bump'; L[k].getContext('2d').clearRect(0, 0, L[k].width, L[k].height);
      redraw(); storeLayers();
    }
    if (c === 'copy') copyOut();
  });
  function copyOut() {
    const text = 'VETEMENTS ' + JSON.stringify(customClothes());
    (navigator.clipboard?.writeText(text) || Promise.reject()).then(() => toast('Vêtements copiés !'), () => { prompt('Copie cette ligne :', text); });
  }

  // ---------------------------------------------------------------- peinture
  // zone d'un point : torse / manches (haut) ou jambes (bas), en pixels du calque peint
  function regionOf(hit) {
    if (!hit?.uv) return null;
    const m = hit.object.userData.origMat || hit.object.material, M = fig.mats;
    const u = ((hit.uv.x % 1) + 1) % 1, v = hit.uv.y;
    if (kind === 'haut' && m === M.torso) return { r: 'torse', x: u * TW, y: v * TH };
    if (kind === 'haut' && m === M.shirt) return { r: 'manches', x: u * SW, y: TH + v * SH };
    if (kind === 'bas' && (m === M.pants || m === M.skirt)) return { r: 'jambes', x: u * LW, y: v * LH };
    return null;
  }
  const BOX = { torse: [0, 0, TW, TH], manches: [0, TH, SW, SH], jambes: [0, 0, LW, LH] };
  const mirror = (p) => { const [x0, , w] = BOX[p.r]; return { ...p, x: x0 + w - (p.x - x0) }; };
  function flatPoint(e) {
    const r = flat.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 256, y = (e.clientY - r.top) / r.height * 192;
    if (kind === 'haut') { if (y < TH) return { r: 'torse', x, y }; if (x < SW) return { r: 'manches', x, y }; return null; }
    return y < LH ? { r: 'jambes', x, y } : null;
  }
  function stroke(p, first) {
    if (!p) { last = null; return; }
    own(); const L = live(true);
    const pts = [p]; if (sym) pts.push(mirror(p));
    const prev = last && last.r === p.r && Math.hypot(last.x - p.x, last.y - p.y) < 40 ? last : null;
    const prevs = prev ? [prev, ...(sym ? [mirror(prev)] : [])] : [];
    const relief = tool === 'bosse' || tool === 'creux' || tool === 'lisser';
    const c = L[relief ? 'bump' : 'paint'].getContext('2d');
    const [bx, by, bw, bh] = BOX[p.r];
    c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip();
    c.globalAlpha = alpha / 100;
    c.globalCompositeOperation = tool === 'gomme' || tool === 'lisser' ? 'destination-out' : 'source-over';
    const col = tool === 'bosse' ? '#ffffff' : tool === 'creux' ? '#000000' : color;
    c.fillStyle = c.strokeStyle = col; c.lineCap = 'round'; c.lineWidth = size * 2;
    if (['peindre', 'gomme', 'bosse', 'creux', 'lisser'].includes(tool)) {
      pts.forEach((q, i) => { c.beginPath(); if (prevs[i]) { c.moveTo(prevs[i].x, prevs[i].y); c.lineTo(q.x, q.y); c.stroke(); } else { c.arc(q.x, q.y, size, 0, Math.PI * 2); c.fill(); } });
    } else if (first && tool === 'remplir') {
      c.fillRect(bx, by, bw, bh);
    } else if (first && (tool === 'tampon' || tool === 'texte')) {
      for (const q of pts) {
        drawStamp(c, q, col);
        if (tool === 'tampon' && stampRelief) { const b = L.bump.getContext('2d'); b.save(); b.beginPath(); b.rect(bx, by, bw, bh); b.clip(); b.globalAlpha = 0.8; drawStamp(b, q, '#ffffff'); b.restore(); }
      }
    }
    c.restore();
    last = p;
    redraw();
  }
  function drawStamp(c, q, col) {
    const r = size * 1.6; c.fillStyle = col; c.strokeStyle = col;
    if (tool === 'texte') { c.font = `bold ${Math.max(6, size * 2)}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(words, q.x, q.y); return; }
    c.beginPath();
    switch (stamp) {
      case 'etoile': for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.45 : r, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(q.x + Math.cos(a) * rr, q.y + Math.sin(a) * rr); } c.fill(); break;
      case 'coeur': c.moveTo(q.x, q.y + r * 0.8); c.bezierCurveTo(q.x - r * 1.4, q.y - r * 0.2, q.x - r * 0.6, q.y - r * 1.2, q.x, q.y - r * 0.4); c.bezierCurveTo(q.x + r * 0.6, q.y - r * 1.2, q.x + r * 1.4, q.y - r * 0.2, q.x, q.y + r * 0.8); c.fill(); break;
      case 'rond': c.arc(q.x, q.y, r, 0, 7); c.fill(); break;
      case 'bouton': c.arc(q.x, q.y, r * 0.5, 0, 7); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { c.moveTo(q.x + dx * r * 0.15 + 1, q.y + dy * r * 0.15); c.arc(q.x + dx * r * 0.15, q.y + dy * r * 0.15, Math.max(0.6, r * 0.07), 0, 7); } c.fill(); c.globalCompositeOperation = 'source-over'; break;
      case 'croix': c.fillRect(q.x - r * 0.25, q.y - r, r * 0.5, r * 2); c.fillRect(q.x - r, q.y - r * 0.25, r * 2, r * 0.5); break;
      case 'poche': c.lineWidth = Math.max(1.5, r * 0.15); c.strokeRect(q.x - r, q.y - r * 0.8, r * 2, r * 1.8); c.fillRect(q.x - r, q.y - r * 0.8, r * 2, r * 0.45); break;
      case 'ecusson': c.moveTo(q.x - r, q.y - r); c.lineTo(q.x + r, q.y - r); c.lineTo(q.x + r, q.y + r * 0.1); c.quadraticCurveTo(q.x + r, q.y + r, q.x, q.y + r * 1.3); c.quadraticCurveTo(q.x - r, q.y + r, q.x - r, q.y + r * 0.1); c.fill(); break;
      case 'eclair': for (const [dx, dy] of [[0.3, -1.2], [-0.5, 0.1], [0.05, 0.1], [-0.3, 1.2], [0.5, -0.1], [-0.05, -0.1]]) c.lineTo(q.x + dx * r, q.y + dy * r); c.fill(); break;
      case 'crane': c.arc(q.x, q.y - r * 0.2, r * 0.8, 0, 7); c.fill(); c.fillRect(q.x - r * 0.45, q.y + r * 0.3, r * 0.9, r * 0.6);
        c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(q.x - r * 0.32, q.y - r * 0.2, r * 0.22, 0, 7); c.arc(q.x + r * 0.32, q.y - r * 0.2, r * 0.22, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; break;
    }
  }
  // peinture sur le patron a plat
  let flatDown = false;
  flat.addEventListener('pointerdown', (e) => { if (tool === 'tourner') return; flatDown = true; flat.setPointerCapture(e.pointerId); last = null; stroke(flatPoint(e), true); e.preventDefault(); });
  flat.addEventListener('pointermove', (e) => { if (flatDown && !['tampon', 'texte', 'remplir'].includes(tool)) stroke(flatPoint(e), false); });
  flat.addEventListener('pointerup', () => { if (!flatDown) return; flatDown = false; last = null; storeLayers(); });

  return {
    root,
    help: 'Vêtements : choisis un modèle, change couleurs, manches, forme 3D et relief, puis peins directement sur la figurine (glisser) ou sur le patron. « Tourner la vue » pour faire pivoter. Symétrie = les deux côtés en même temps.',
    show() { creator.setView(kind === 'haut' ? 'torso' : 'legs'); wear(); draw(); },
    hide() {},
    reload() { reloadClothes(); for (const k of Object.keys(LIVE)) delete LIVE[k]; if (!clothing(kind, sel[kind])) sel[kind] = (kind === 'haut' ? TOPS : BOTTOMS)[0].id; live(); wear(); draw(); },
    dragTool(e) { return tool !== 'tourner' && regionOf(hitAt(e.clientX, e.clientY)) ? 'brush' : null; },
    onBrush(x, y, e, first) { if (first) last = null; if (!first && ['tampon', 'texte', 'remplir'].includes(tool)) return; stroke(regionOf(hitAt(x, y)), first); },
    onBrushEnd() { last = null; storeLayers(); },
    brushRadius: () => (['peindre', 'gomme', 'bosse', 'creux', 'lisser'].includes(tool) ? Math.max(4, size * 1.6) : 0),
  };
}
