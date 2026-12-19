// Onglet « Anim » : animations faites main (gestes). Timeline avec cles a selectionner (plusieurs), glisser,
// copier / coller, supprimer ; rotation de chaque articulation ; clic sur la figurine = choisir l'articulation.
import * as THREE from 'three';
import { HIPS_REST } from '../figure.js';
import { BONES, MIRROR, BUILTIN, ANIM_TYPES, animType, SAVED_ANIMS, loadAnims, saveAnims, newAnim, poseAt, buildClip, clipToAnim, emptyPose } from '../anims.js';
import { setTint, boneMeshes } from './tint.js';
import { WEAPONS } from '../weapons.js';

const AXES = [['Bascule ↕ (X)', -180, 180], ['Tourner ↻ (Y)', -180, 180], ['Pencher ↔ (Z)', -180, 180]];
const R = THREE.MathUtils.radToDeg;
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const round = (v, n = 2) => +(+v).toFixed(n);

export function animMode({ fig, changed, toast, copyAnims, copyAnim, showLook, gizmo }) {
  let list = loadAnims();
  if (!list.length) list.push(newAnim('Geste'));
  let ai = 0, active = null, bone = 'armR', time = 0, playing = false, action = null, clip = null, clipboard = null, shown = false;
  let sel = new Set();
  const A = () => list[ai];
  const K = () => active;

  const root = document.createElement('div');
  root.innerHTML = `
    <label class="at-pick"><span>Anim</span><select class="a-list"></select></label>
    <div class="at-row">
      <button data-a="new">+ Nouvelle</button>
      <select class="a-from"></select>
      <button data-a="del" class="danger">Supprimer l'anim</button>
    </div>
    <div class="at-row at-fields">
      <label>Nom <input class="a-name" maxlength="24"></label>
      <label>Durée (s) <input class="a-dur" type="number" min="0.1" max="20" step="0.05"></label>
      <label><input class="a-stretch" type="checkbox"> étirer les clés</label>
      <label><input class="a-loop" type="checkbox"> en boucle</label>
      <label>Mouvement <select class="a-ease"><option value="doux">doux</option><option value="lineaire">linéaire</option></select></label>
    </div>
    <label class="at-pick" title="Geste = barre des gestes · Course = choisie dans le créateur (Maj) · Viser = tant qu'on tient Viser (K) · Frapper = Frapper (J)"><span>Sert à</span><select class="a-type">${ANIM_TYPES.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
    <div class="at-row at-fields a-hit"><label title="Rapide = touche J · Lourd = touche L">Coup <select class="a-force"><option value="rapide">rapide (J)</option><option value="lourd">lourd (L)</option></select></label>
      <label title="Points de vie retirés à la figurine touchée (elle en a 100)">Dégâts <input class="a-degats" type="number" min="0" max="100" step="1"></label>
      <label title="Coups rapides qui s'enchaînent quand on appuie plusieurs fois sur J : 1er, puis 2e, puis 3e…">Enchaînement <select class="a-combo"><option value="">seul</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}${n === 1 ? 'er' : 'e'} coup</option>`).join('')}</select></label></div>
    <div class="a-with-box"><p class="ed-note a-with-note"></p>
      <div class="at-row a-with">${[['mains', '✊ Mains nues'], ...WEAPONS].map(([id, n]) => `<button data-with="${id}">${esc(n)}</button>`).join('')}</div></div>
    <h3>Timeline</h3>
    <div class="at-row at-time">
      <button data-a="play" title="Espace">▶ Lire</button><button data-a="start">⏮ Début</button><output class="a-t"></output>
    </div>
    <input class="a-scrub" type="range" min="0" step="0.01">
    <div class="at-keys"></div>
    <div class="at-row">
      <button data-a="addkey" class="primary" title="K">+ Clé ici</button>
      <button data-a="selall" title="Ctrl+A">Tout sélectionner</button>
      <button data-a="delkey" class="danger" title="Suppr">Supprimer la sélection</button>
      <button data-a="copykeys" title="Ctrl+C">Copier</button>
      <button data-a="pastekeys" title="Ctrl+V">Coller ici</button>
      <label class="at-ktime">Clé à <input class="a-kt" type="number" min="0" step="0.05"> s</label>
    </div>
    <h3>Articulation <small>(clic sur la figurine ; double-clic = toute la figurine)</small></h3>
    <div class="at-row at-bones">${BONES.map(([b, n]) => `<button data-bone="${b}"${b === 'corps' ? ' class="a-corps"' : ''}>${b === 'corps' ? '🧍 ' : ''}${n}</button>`).join('')}</div>
    <div class="ed-sel-title"></div>
    <div class="at-sliders"></div>
    <div class="at-row">
      <button data-a="zero">Articulation à zéro</button>
      <button data-a="posezero">Pose entière à zéro</button>
      <button data-a="mirLR">Copier G → D (miroir)</button>
      <button data-a="mirRL">Copier D → G (miroir)</button>
    </div>
    <div class="at-row"><button data-a="copyanim" class="primary" title="Seulement l'animation affichée : Claude ne change qu'elle">Copier cette animation (pour Claude)</button>
      <button data-a="copyanims" title="Toutes les animations d'un coup">Copier toutes les animations</button></div>`;
  const $ = (s) => root.querySelector(s);
  const scrub = $('.a-scrub'), sliders = $('.at-sliders'), keysEl = $('.at-keys');

  // ---------------------------------------------------------------- aperçu
  function rebuild(save = true) {
    if (!shown) return;
    if (action) { action.stop(); fig.mixer.uncacheAction(clip); fig.mixer.uncacheClip(clip); }
    clip = buildClip(A(), HIPS_REST);
    action = fig.mixer.clipAction(clip);
    action.setLoop(A().loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.play(); action.paused = !playing; action.time = Math.min(time, A().dur);
    fig.mixer.update(0);
    if (save) { saveAnims(list); changed(); }
  }
  function seek(t) {
    time = THREE.MathUtils.clamp(t, 0, A().dur);
    if (action) { action.time = time; action.paused = !playing; fig.mixer.update(0); }
    scrub.value = time; $('.a-t').textContent = time.toFixed(2) + ' s';
  }
  function setPlaying(p) { playing = p; $('[data-a=play]').textContent = p ? '⏸ Pause' : '▶ Lire'; if (action) action.paused = !p; }

  // ---------------------------------------------------------------- interface
  function drawList() {
    $('.a-list').innerHTML = list.map((a, i) => `<option value="${i}">${esc(a.name)}${{ course: ' 🏃', viser: ' 🎯', frapper: a.force === 'lourd' ? ' 💥' : ' 👊' + (a.combo || '') }[animType(a)] || (a.loop ? ' ↻' : '')}</option>`).join('');
    $('.a-list').value = ai;
    $('.a-from').innerHTML = `<option value="">Copier depuis…</option>${BUILTIN.map((n) => `<option value="b:${n}">${n} (jeu)</option>`).join('')}${list.map((a, i) => `<option value="l:${i}">${esc(a.name)}</option>`).join('')}`;
  }
  function drawFields() {
    if (shown) showLook({ weapon: A().arme || '' });
    const type = animType(A()), combat = type === 'viser' || type === 'frapper';
    $('.a-type').value = type;
    $('.a-hit').style.display = type === 'frapper' ? '' : 'none';
    $('.a-force').value = A().force || 'rapide';
    $('.a-degats').value = A().degats ?? (A().force === 'lourd' ? 25 : 10);
    $('.a-combo').value = A().combo || ''; $('.a-combo').parentElement.style.display = (A().force || 'rapide') === 'rapide' ? '' : 'none';
    $('.a-with-note').textContent = combat
      ? `Coche avec quoi la figurine joue cette animation (plusieurs possibles). En jeu : ${type === 'viser' ? 'tenir K / Viser' : 'J / Frapper'} avec l'arme en main.`
      : 'Arme tenue pendant l\'animation (facultatif) : coche-la pour la voir et la faire bouger (articulation « Arme »).';
    const w = A().armes || (A().arme ? [A().arme] : []);
    for (const b of root.querySelectorAll('[data-with]')) {
      b.classList.toggle('on', w.includes(b.dataset.with));
      b.classList.toggle('prev', b.dataset.with === A().arme);
      b.hidden = !combat && b.dataset.with === 'mains';
    }
    $('.a-name').value = A().name; $('.a-dur').value = A().dur; $('.a-loop').checked = A().loop; $('.a-ease').value = A().ease;
    scrub.max = A().dur;
  }
  function drawKeys() {
    A().keys.sort((a, b) => a.t - b.t);
    if (!A().keys.includes(active)) active = A().keys[0];
    for (const k of [...sel]) if (!A().keys.includes(k)) sel.delete(k);
    if (!sel.size && active) sel.add(active);
    keysEl.innerHTML = A().keys.map((k, i) =>
      `<button data-key="${i}" class="${k === active ? 'on' : sel.has(k) ? 'sel' : ''}" style="left:${(k.t / A().dur) * 100}%" title="${k.t.toFixed(2)} s">◆${k === active ? `<small>${k.t.toFixed(2)}</small>` : ''}</button>`).join('');
    $('.a-kt').value = active ? active.t : 0;
  }
  const allMeshes = () => { const m = []; fig.model.traverse((o) => { if (o.isMesh) m.push(o); }); return m; };
  const retint = () => setTint(!shown ? [] : bone === 'corps' ? allMeshes() : boneMeshes(fig.model.getObjectByName(bone)));
  // toute la figurine : fleches a la souris pour la deplacer (rouge = cote, vert = monter, bleu = avancer)
  function attachGizmo() {
    if (!shown || bone !== 'corps' || !gizmo) { gizmo?.attach(null); return; }
    gizmo.attach({
      frame: fig.root,
      origin: () => fig.model.getWorldPosition(new THREE.Vector3()),
      move: (axis, d) => {
        for (const key of new Set([...sel, K()])) { key.c ||= [0, 0, 0]; key.c[axis] = round(THREE.MathUtils.clamp(key.c[axis] + d * 1000, -1500, 1500), 1); }
        rebuild(false); seek(time);
      },
      end: () => { rebuild(); drawBone(); },
    });
  }
  function drawBone() {
    retint(); attachGizmo();
    for (const b of root.querySelectorAll('[data-bone]')) b.classList.toggle('on', b.dataset.bone === bone);
    $('.ed-sel-title').textContent = sel.size > 1 ? `${sel.size} clés choisies : les curseurs décalent toutes ces clés` : '';
    const k = K(); sliders.innerHTML = ''; if (!k) return;
    if (bone === 'arme' && !A().arme) { sliders.innerHTML = '<p class="ed-note">Coche d\'abord une arme (cases « avec » plus haut).</p>'; return; }
    for (const key of A().keys) { key.r[bone] ||= [0, 0, 0]; key.w ||= [0, 0, 0]; key.c ||= [0, 0, 0]; }
    const rows = AXES.map(([n, min, max], i) => [`r${i}`, n, min, max, 1, k.r[bone][i]]);
    if (bone === 'hips') rows.push(['p0', 'Monter / descendre', -400, 400, 1, k.p[0]], ['p1', 'Avancer / reculer', -300, 300, 1, k.p[1]]);
    if (bone === 'corps') rows.push(['c0', 'Gauche / droite', -1500, 1500, 1, k.c[0]], ['c1', 'Monter / descendre', -1500, 1500, 1, k.c[1]], ['c2', 'Avancer / reculer', -1500, 1500, 1, k.c[2]]);
    if (bone === 'arme') rows.push(['w0', 'Gauche / droite', -300, 300, 1, k.w[0]], ['w1', 'Monter / descendre', -300, 300, 1, k.w[1]], ['w2', 'Avant / arrière', -300, 300, 1, k.w[2]]);
    for (const [id, name, min, max, step, v] of rows) {
      const row = document.createElement('label');
      row.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" step="${step}" value="${v}">`;
      const [rng, num] = row.querySelectorAll('input');
      const get = (key) => (id[0] === 'r' ? key.r[bone][+id[1]] : key[id[0]][+id[1]]);
      const put = (key, x) => { if (id[0] === 'r') key.r[bone][+id[1]] = x; else key[id[0]][+id[1]] = x; };
      const set = (val) => {
        val = THREE.MathUtils.clamp(+val || 0, min, max);
        rng.value = num.value = val;
        const delta = val - get(K());
        for (const key of sel) put(key, round(get(key) + delta, 2));
        if (!sel.has(K())) put(K(), val);
        rebuild();
      };
      rng.oninput = () => set(rng.value); num.onchange = () => set(num.value); rng.ondblclick = () => set(0);
      sliders.appendChild(row);
    }
  }
  function pick(k, add) {
    if (add) { if (sel.has(k) && sel.size > 1) { sel.delete(k); if (active === k) active = [...sel][0]; } else { sel.add(k); active = k; } }
    else { sel = new Set([k]); active = k; }
    drawKeys(); drawBone(); setPlaying(false); seek(active.t);
  }
  function all() { drawList(); drawFields(); drawKeys(); drawBone(); rebuild(false); seek(time); }

  // ---------------------------------------------------------------- glisser des cles (toutes celles choisies bougent ensemble)
  let drag = null;
  keysEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    const k = A().keys[+b.dataset.key], add = e.ctrlKey || e.metaKey || e.shiftKey;
    if (add) { pick(k, true); return; }
    if (!sel.has(k)) pick(k, false); else { active = k; drawKeys(); drawBone(); }
    drag = { id: e.pointerId, x0: e.clientX, moved: false, start: new Map([...sel].map((x) => [x, x.t])) };
    keysEl.setPointerCapture(e.pointerId);
    setPlaying(false);
  });
  keysEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 3) return;
    drag.moved = true;
    const r = keysEl.getBoundingClientRect(), step = e.altKey ? 0.01 : 0.05;
    let dt = ((e.clientX - drag.x0) / r.width) * A().dur;
    const ts = [...drag.start.values()], lo = Math.min(...ts), hi = Math.max(...ts);
    dt = THREE.MathUtils.clamp(dt, -lo, A().dur - hi);
    for (const [k, t0] of drag.start) k.t = round(THREE.MathUtils.clamp(Math.round((t0 + dt) / step) * step, 0, A().dur), 3);
    drawKeys(); rebuild(false); seek(active.t);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved; drag = null;
    if (moved) { drawKeys(); rebuild(); }
  };
  keysEl.addEventListener('pointerup', endDrag);
  keysEl.addEventListener('pointercancel', endDrag);

  // ---------------------------------------------------------------- outils
  function poseKey(t) {
    const P = poseAt(A(), t), k = { t: round(t, 3), ...emptyPose() };
    for (const [b] of BONES) { const e = new THREE.Euler().setFromQuaternion(P.q[b]); k.r[b] = [e.x, e.y, e.z].map((v) => round(R(v), 1)); }
    k.p = P.p.map((v) => round(v, 1));
    k.w = P.w.map((v) => round(v, 1));
    k.c = P.c.map((v) => round(v, 1));
    return k;
  }
  function uniqueName(base) {
    let n = base, i = 2;
    while (list.some((a) => a.name === n) || BUILTIN.includes(n)) n = `${base} ${i++}`;
    return n;
  }
  function deleteKeys() {
    A().keys = A().keys.filter((k) => !sel.has(k)); sel = new Set(); active = null;
    // tout efface : il reste une pose neutre au debut
    if (!A().keys.length) A().keys.push({ t: 0, ...emptyPose() });
    drawKeys(); drawBone(); rebuild(); seek(active.t);
    toast('Clés supprimées (Ctrl+Z pour annuler)');
  }
  function copyKeys() {
    const ks = [...sel].sort((a, b) => a.t - b.t), t0 = ks[0].t;
    clipboard = ks.map((k) => ({ ...structuredClone(k), t: k.t - t0 }));
    toast(`${ks.length} clé(s) copiée(s)`);
  }
  function pasteKeys() {
    if (!clipboard) { toast('Rien à coller : copie d\'abord des clés'); return; }
    const added = [];
    for (const c of clipboard) {
      const t = round(Math.min(A().dur, time + c.t), 3);
      A().keys = A().keys.filter((k) => Math.abs(k.t - t) > 0.005);
      const k = { ...structuredClone(c), t }; A().keys.push(k); added.push(k);
    }
    sel = new Set(added); active = added[0];
    drawKeys(); drawBone(); rebuild();
  }
  function stepKey(dir) {
    const ks = A().keys, i = ks.indexOf(active), j = THREE.MathUtils.clamp(i + dir, 0, ks.length - 1);
    pick(ks[j], false);
  }

  $('.a-list').onchange = () => { ai = +$('.a-list').value; active = null; sel = new Set(); time = 0; setPlaying(false); all(); };
  $('.a-from').onchange = () => {
    const v = $('.a-from').value; if (!v) return;
    let a;
    if (v[0] === 'b') a = clipToAnim(fig.actions[v.slice(2)].getClip(), uniqueName(v.slice(2) + ' perso'), HIPS_REST);
    else { a = structuredClone(list[+v.slice(2)]); a.name = uniqueName(a.name + ' copie'); }
    list.push(a); ai = list.length - 1; active = null; sel = new Set(); time = 0; all(); rebuild();
  };
  $('.a-name').onchange = () => {
    const n = $('.a-name').value.trim();
    if (!n || BUILTIN.includes(n) || list.some((a, i) => i !== ai && a.name === n)) { $('.a-name').value = A().name; return; }
    const old = A().name; A().name = n; saveAnims(list, [old]); changed(); drawList();
  };
  $('.a-dur').onchange = () => {
    const d = THREE.MathUtils.clamp(+$('.a-dur').value || 1, 0.1, 20), k = d / A().dur;
    for (const key of A().keys) key.t = round($('.a-stretch').checked ? key.t * k : Math.min(key.t, d), 3);
    A().dur = d; drawFields(); drawKeys(); rebuild(); seek($('.a-stretch').checked ? time * k : time);
  };
  $('.a-loop').onchange = () => { A().loop = $('.a-loop').checked; drawList(); rebuild(); };
  // a quoi sert l'animation ; une course tourne en boucle
  $('.a-type').onchange = () => {
    const t = $('.a-type').value;
    if (t === 'geste') delete A().type; else A().type = t;
    A().run = t === 'course'; if (!A().run) delete A().run;
    if (t === 'course') A().loop = true;
    if (t === 'frapper') { A().loop = false; A().force ||= 'rapide'; A().degats ??= 10; }
    // viser / frapper sans rien de coche : mains nues par defaut
    if ((t === 'viser' || t === 'frapper') && !(A().armes || []).length) A().armes = A().arme ? [A().arme] : ['mains'];
    drawList(); drawFields(); rebuild();
  };
  $('.a-ease').onchange = () => { A().ease = $('.a-ease').value; rebuild(); };
  // cases « avec quoi » : l'arme cochee en dernier est celle tenue dans l'apercu
  function toggleWith(id) {
    const combat = ['viser', 'frapper'].includes(animType(A()));
    let w = A().armes || (A().arme ? [A().arme] : []);
    if (w.includes(id)) w = w.filter((x) => x !== id); else w = combat ? [...w, id] : [id];
    if (w.length) A().armes = w; else delete A().armes;
    if (w.includes(id) && id !== 'mains') A().arme = id;
    else if (!w.includes(A().arme)) { const o = w.find((x) => x !== 'mains'); if (o) A().arme = o; else delete A().arme; }
    showLook({ weapon: A().arme || '' }); if (A().arme && id === A().arme) bone = 'arme';
    drawFields(); drawBone(); rebuild();
  }
  $('.a-force').onchange = () => {
    const was = A().degats ?? (A().force === 'lourd' ? 25 : 10), def = { rapide: 10, lourd: 25 };
    A().force = $('.a-force').value;
    if (was === def[A().force === 'lourd' ? 'rapide' : 'lourd']) A().degats = def[A().force];   // degats par defaut suivent le coup
    drawList(); drawFields(); saveAnims(list); changed();
  };
  $('.a-combo').onchange = () => { const n = +$('.a-combo').value; if (n) A().combo = n; else delete A().combo; drawList(); saveAnims(list); changed(); };
  $('.a-degats').onchange = () => { A().degats = THREE.MathUtils.clamp(Math.round(+$('.a-degats').value || 0), 0, 100); drawFields(); saveAnims(list); changed(); };
  scrub.oninput = () => { setPlaying(false); seek(+scrub.value); };
  $('.a-kt').onchange = () => { active.t = round(THREE.MathUtils.clamp(+$('.a-kt').value || 0, 0, A().dur), 3); drawKeys(); rebuild(); seek(active.t); };

  function act(a, b) {
    if (a === 'play') { if (!playing && !A().loop && time >= A().dur - 0.01) seek(0); setPlaying(!playing); rebuild(false); }
    if (a === 'start') seek(0);
    if (a === 'new') { list.push(newAnim(uniqueName('Geste'))); ai = list.length - 1; active = null; sel = new Set(); time = 0; all(); rebuild(); }
    if (a === 'del') {
      if (b?.dataset.armed) {
        const [gone] = list.splice(ai, 1);
        saveAnims(list, [gone.name]);
        if (!list.length) list.push(newAnim('Geste'));
        ai = 0; active = null; sel = new Set(); time = 0; all(); changed();
        delete b.dataset.armed; b.textContent = 'Supprimer l\'anim';
        toast('Animation supprimée (Ctrl+Z pour annuler)');
      } else if (b) { b.dataset.armed = 1; b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Supprimer l\'anim'; }, 2500); }
    }
    if (a === 'addkey') {
      const t = round(time, 3), same = A().keys.find((k) => Math.abs(k.t - t) < 0.005);
      if (same) { pick(same, false); return; }
      const k = poseKey(t); A().keys.push(k); pick(k, false); rebuild();
    }
    if (a === 'copyanims') copyAnims();
    if (a === 'copyanim') { saveAnims(list); copyAnim(A().name); }
    if (a === 'selall') { sel = new Set(A().keys); drawKeys(); drawBone(); }
    if (a === 'delkey') deleteKeys();
    if (a === 'copykeys') copyKeys();
    if (a === 'pastekeys') pasteKeys();
    if (a === 'zero') { for (const k of sel) { k.r[bone] = [0, 0, 0]; if (bone === 'hips') k.p = [0, 0]; if (bone === 'arme') k.w = [0, 0, 0]; if (bone === 'corps') k.c = [0, 0, 0]; } drawBone(); rebuild(); }
    if (a === 'posezero') { for (const k of sel) Object.assign(k, emptyPose()); drawBone(); rebuild(); }
    if (a === 'mirLR' || a === 'mirRL') {
      const from = a === 'mirLR' ? 'L' : 'R';
      for (const k of sel) for (const [src, dst] of Object.entries(MIRROR)) if (src.endsWith(from)) { const [x, y, z] = k.r[src]; k.r[dst] = [x, -y, -z]; }
      drawBone(); rebuild();
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.bone) { bone = b.dataset.bone; drawBone(); }
    if (b.dataset.with) toggleWith(b.dataset.with);
    if (b.dataset.a) act(b.dataset.a, b);
  });

  // la timeline suit la lecture
  (function tick() {
    if (shown && playing && action) {
      time = action.time;
      if (!A().loop && time >= A().dur - 1e-3) setPlaying(false);
      scrub.value = time; $('.a-t').textContent = time.toFixed(2) + ' s';
    }
    requestAnimationFrame(tick);
  })();

  return {
    root,
    help: 'Clic sur une clé = la choisir (Ctrl/Maj = plusieurs), glisser = déplacer (Alt = au centième). Ctrl+A toutes · Suppr supprimer · Ctrl+C / Ctrl+V copier / coller à l\'endroit du curseur · K clé ici · Espace lire · ← → clé précédente / suivante · Ctrl+Z / Ctrl+Y annuler / rétablir.',
    show() { shown = true; fig.mixer.stopAllAction(); fig.oneShot = null; fig.current = null; action = null; all(); },
    hide() { shown = false; gizmo?.attach(null); setPlaying(false); if (action) { action.stop(); action = null; } setTint([]); showLook({ weapon: '' }); },
    reload() {
      const name = A()?.name; list = loadAnims(); if (!list.length) list.push(newAnim('Geste'));
      ai = Math.max(0, list.findIndex((a) => a.name === name)); active = null; sel = new Set();
      if (shown) all();
    },
    // selection : les cles choisies repartent de la pose neutre
    resetSelection() { act('posezero'); },
    // onglet : l'animation affichee revient a sa version validee (si elle en a une) ou a zero
    resetMode(to) {
      const saved = SAVED_ANIMS.find((a) => a.name === A().name);
      if (to !== 'zero' && saved) list[ai] = structuredClone(saved);
      else A().keys = [{ t: 0, ...emptyPose() }, { t: A().dur, ...emptyPose() }];
      active = null; sel = new Set(); if (shown) { all(); rebuild(); } else saveAnims(list);
    },
    retint,
    onPick(hit) {
      if (!hit) return;
      // double-clic sur la figurine = toute la figurine
      const now = performance.now(), dbl = now - (this.lastPick || 0) < 350; this.lastPick = now;
      if (dbl) { bone = 'corps'; drawBone(); return; }
      if (hit.object.userData.weapon) { bone = 'arme'; drawBone(); return; }
      let o = hit.object; while (o && !o.isBone) o = o.parent;
      if (o && BONES.some(([b]) => b === o.name)) { bone = o.name; drawBone(); }
    },
    onKey(e) {
      const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
      if (mod && k === 'a') { act('selall'); return true; }
      if (mod && k === 'c') { copyKeys(); return true; }
      if (mod && k === 'v') { pasteKeys(); return true; }
      if (k === 'delete' || k === 'backspace') { deleteKeys(); return true; }
      if (k === 'escape') { sel = new Set([active]); drawKeys(); drawBone(); return true; }
      if (k === ' ') { act('play'); return true; }
      if (k === 'k') { act('addkey'); return true; }
      if (k === 'arrowleft') { stepKey(-1); return true; }
      if (k === 'arrowright') { stepKey(1); return true; }
      return false;
    },
  };
}
