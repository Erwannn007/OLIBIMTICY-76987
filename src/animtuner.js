// Editeur d'animations (ouvrir le jeu avec #anim). Outil de dev : les gestes crees ici apparaissent
// dans la barre « Gestes » du jeu (sur cet appareil apres rechargement ; pour tout le monde une fois la ligne ANIMS integree).
import * as THREE from 'three';
import { HIPS_REST } from './figure.js';
import { BONES, MIRROR, BUILTIN, loadAnims, saveAnims, newAnim, poseAt, buildClip, clipToAnim, emptyPose } from './anims.js';

const ANGLES = [['Face', 0], ['3/4', -0.75], ['Profil', -Math.PI / 2], ['Dos', Math.PI]];
const AXES = [['Bascule ↕ (X)', -180, 180], ['Tourner ↻ (Y)', -180, 180], ['Pencher ↔ (Z)', -180, 180]];
const R = THREE.MathUtils.radToDeg;
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const round = (v, n = 2) => +(+v).toFixed(n);

export function openAnimTuner({ studio, creator, toggleHD }) {
  document.body.classList.add('arms');
  const fig = studio.fig;
  fig.mixer.stopAllAction();
  fig.oneShot = null;
  creator.setView('body');

  let list = loadAnims();
  if (!list.length) list.push(newAnim('Salut'));
  let ai = 0, ki = 0, bone = 'armR', time = 0, playing = false, action = null, clip = null, clipboard = null;
  const A = () => list[ai];
  const K = () => A().keys[ki];

  const el = document.createElement('aside');
  el.id = 'arm-tuner';
  el.classList.add('anim');
  el.innerHTML = `
    <h2>Éditeur d'animations</h2>
    <label class="at-pick"><span>Anim</span><select class="a-list"></select></label>
    <div class="at-row">
      <button data-a="new">+ Nouvelle</button>
      <select class="a-from"><option value="">Copier depuis…</option>${BUILTIN.map((n) => `<option value="b:${n}">${n} (jeu)</option>`).join('')}</select>
      <button data-a="del" class="danger">Supprimer</button>
    </div>
    <div class="at-row at-fields">
      <label>Nom <input class="a-name" maxlength="24"></label>
      <label>Durée (s) <input class="a-dur" type="number" min="0.1" max="20" step="0.05"></label>
      <label><input class="a-stretch" type="checkbox"> étirer les clés</label>
      <label><input class="a-loop" type="checkbox"> en boucle</label>
      <label>Mouvement <select class="a-ease"><option value="doux">doux</option><option value="lineaire">linéaire</option></select></label>
    </div>
    <h3>Timeline</h3>
    <div class="at-row at-time">
      <button data-a="play">▶ Lire</button><button data-a="start">⏮ Début</button><output class="a-t"></output>
    </div>
    <input class="a-scrub" type="range" min="0" step="0.01">
    <div class="at-keys"></div>
    <div class="at-row">
      <button data-a="addkey" class="primary">+ Clé ici</button>
      <button data-a="delkey" class="danger">Supprimer la clé</button>
      <button data-a="copypose">Copier la pose</button>
      <button data-a="pastepose">Coller la pose</button>
      <label class="at-ktime">Clé à <input class="a-kt" type="number" min="0" step="0.05"> s</label>
    </div>
    <h3>Articulation</h3>
    <div class="at-row at-bones">${BONES.map(([b, n]) => `<button data-bone="${b}">${n}</button>`).join('')}</div>
    <div class="at-sliders"></div>
    <div class="at-row">
      <button data-a="zero">Articulation à zéro</button>
      <button data-a="mirLR">Copier G → D (miroir)</button>
      <button data-a="mirRL">Copier D → G (miroir)</button>
    </div>
    <h3>Vue</h3>
    <div class="at-row">${ANGLES.map(([n], i) => `<button data-yaw="${i}">${n}</button>`).join('')}<button data-a="hd">HD / Pixel</button></div>
    <div class="at-row"><button data-a="copy" class="primary">Copier toutes les animations</button></div>
    <textarea readonly rows="3"></textarea>
    <p>Choisis une clé, une articulation, puis bouge les curseurs. Glisse les ◆ pour les déplacer dans le temps (Maj = au centième). « + Clé ici » ajoute une clé à l'endroit de la timeline (avec la pose qu'on y voit).
    Tout est enregistré sur cet appareil ; recharge le jeu sans #anim pour essayer tes gestes (bouton Gestes ou touche B puis 1-9).</p>`;
  document.body.appendChild(el);
  const $ = (s) => el.querySelector(s);
  const out = $('textarea'), scrub = $('.a-scrub'), sliders = $('.at-sliders');

  // ---------------------------------------------------------------- aperçu sur la figurine du studio
  function rebuild() {
    if (action) { action.stop(); fig.mixer.uncacheAction(clip); fig.mixer.uncacheClip(clip); }
    clip = buildClip(A(), HIPS_REST);
    action = fig.mixer.clipAction(clip);
    action.setLoop(A().loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = true;
    action.play();
    action.paused = !playing;
    action.time = Math.min(time, A().dur);
    fig.mixer.update(0);
    save();
  }
  function save() {
    saveAnims(list);
    out.value = 'ANIMS ' + JSON.stringify(list.filter((a) => !BUILTIN.includes(a.name)));
  }
  function seek(t) {
    time = THREE.MathUtils.clamp(t, 0, A().dur);
    if (action) { action.time = time; action.paused = !playing; fig.mixer.update(0); }
    scrub.value = time; $('.a-t').textContent = time.toFixed(2) + ' s';
  }

  // ---------------------------------------------------------------- interface
  function drawList() {
    $('.a-list').innerHTML = list.map((a, i) => `<option value="${i}">${esc(a.name)}${a.loop ? ' ↻' : ''}</option>`).join('');
    $('.a-list').value = ai;
    $('.a-from').innerHTML = `<option value="">Copier depuis…</option>${BUILTIN.map((n) => `<option value="b:${n}">${n} (jeu)</option>`).join('')}${list.map((a, i) => `<option value="l:${i}">${esc(a.name)}</option>`).join('')}`;
  }
  function drawFields() {
    $('.a-name').value = A().name; $('.a-dur').value = A().dur; $('.a-loop').checked = A().loop; $('.a-ease').value = A().ease;
    scrub.max = A().dur;
  }
  function drawKeys() {
    A().keys.sort((a, b) => a.t - b.t);
    ki = Math.min(ki, A().keys.length - 1);
    $('.at-keys').innerHTML = A().keys.map((k, i) =>
      `<button data-key="${i}" class="${i === ki ? 'on' : ''}" style="left:${(k.t / A().dur) * 100}%">◆<small>${k.t.toFixed(2)}</small></button>`).join('');
    $('.a-kt').value = K() ? K().t : 0;
  }
  function drawBone() {
    for (const b of el.querySelectorAll('[data-bone]')) b.classList.toggle('on', b.dataset.bone === bone);
    const k = K();
    const rows = AXES.map(([n, min, max], i) => [`r${i}`, n, min, max, 1, k.r[bone][i]]);
    if (bone === 'hips') rows.push(['p0', 'Monter / descendre', -400, 400, 1, k.p[0]], ['p1', 'Avancer / reculer', -300, 300, 1, k.p[1]]);
    sliders.innerHTML = '';
    for (const [id, name, min, max, step, v] of rows) {
      const row = document.createElement('label');
      row.innerHTML = `<span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${v}"><input type="number" step="${step}" value="${v}">`;
      const [rng, num] = row.querySelectorAll('input');
      const set = (val) => {
        val = THREE.MathUtils.clamp(+val || 0, min, max);
        rng.value = num.value = val;
        if (id[0] === 'r') K().r[bone][+id[1]] = val; else K().p[+id[1]] = val;
        rebuild();
      };
      rng.oninput = () => set(rng.value);
      num.onchange = () => set(num.value);
      rng.ondblclick = () => set(0);
      sliders.appendChild(row);
    }
  }
  // glisser une cle sur la timeline (pas de 0,05 s ; Maj = au centieme)
  let drag = null;
  const keysEl = $('.at-keys');
  keysEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-key]'); if (!b) return;
    const i = +b.dataset.key;
    if (i !== ki) selectKey(i);
    const btn = keysEl.querySelector(`[data-key="${ki}"]`);
    drag = { key: K(), btn, id: e.pointerId, moved: false, x0: e.clientX };
    btn.setPointerCapture(e.pointerId);
    playing = false; $('[data-a=play]').textContent = '▶ Lire';
  });
  keysEl.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x0) < 3) return;
    drag.moved = true;
    const r = keysEl.getBoundingClientRect(), step = e.shiftKey ? 0.01 : 0.05;
    const t = round(THREE.MathUtils.clamp(Math.round(((e.clientX - r.left) / r.width) * A().dur / step) * step, 0, A().dur), 3);
    drag.key.t = t;
    drag.btn.style.left = (t / A().dur) * 100 + '%';
    drag.btn.querySelector('small').textContent = t.toFixed(2);
    $('.a-kt').value = t;
    rebuild(); seek(t);
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const k = drag.key, moved = drag.moved;
    drag = null;
    if (moved) { drawKeys(); ki = A().keys.indexOf(k); drawKeys(); rebuild(); seek(k.t); keysEl.dataset.justDragged = 1; }
  };
  keysEl.addEventListener('pointerup', endDrag);
  keysEl.addEventListener('pointercancel', endDrag);

  function selectKey(i) { ki = i; drawKeys(); drawBone(); seek(K().t); }
  function all() { drawList(); drawFields(); drawKeys(); drawBone(); rebuild(); seek(time); }

  // pose visible a l'instant t, convertie en cle modifiable
  function poseKey(t) {
    const P = poseAt(A(), t), k = { t: round(t), ...emptyPose() };
    for (const [b] of BONES) { const e = new THREE.Euler().setFromQuaternion(P.q[b]); k.r[b] = [e.x, e.y, e.z].map((v) => round(R(v), 1)); }
    k.p = P.p.map((v) => round(v, 1));
    return k;
  }
  function uniqueName(base) {
    let n = base, i = 2;
    while (list.some((a) => a.name === n) || BUILTIN.includes(n)) n = `${base} ${i++}`;
    return n;
  }

  $('.a-list').onchange = () => { ai = +$('.a-list').value; ki = 0; time = 0; playing = false; all(); };
  $('.a-from').onchange = () => {
    const v = $('.a-from').value; if (!v) return;
    let a;
    if (v[0] === 'b') a = clipToAnim(fig.actions[v.slice(2)].getClip(), uniqueName(v.slice(2) + ' perso'), HIPS_REST);
    else { a = structuredClone(list[+v.slice(2)]); a.name = uniqueName(a.name + ' copie'); }
    list.push(a); ai = list.length - 1; ki = 0; time = 0; all();
  };
  $('.a-name').onchange = () => {
    const n = $('.a-name').value.trim();
    if (!n || BUILTIN.includes(n) || list.some((a, i) => i !== ai && a.name === n)) { $('.a-name').value = A().name; return; }
    const old = A().name; A().name = n; saveAnims(list, [old]); drawList(); rebuild();
  };
  $('.a-dur').onchange = () => {
    const d = THREE.MathUtils.clamp(+$('.a-dur').value || 1, 0.1, 20), k = d / A().dur;
    // cases cochee : les cles s'etirent avec la duree ; sinon elles gardent leur temps (ramenees dans la duree si besoin)
    for (const key of A().keys) key.t = round($('.a-stretch').checked ? key.t * k : Math.min(key.t, d), 3);
    A().dur = d; drawFields(); drawKeys(); rebuild(); seek($('.a-stretch').checked ? time * k : time);
  };
  $('.a-loop').onchange = () => { A().loop = $('.a-loop').checked; drawList(); rebuild(); };
  $('.a-ease').onchange = () => { A().ease = $('.a-ease').value; rebuild(); };
  scrub.oninput = () => { playing = false; seek(+scrub.value); $('[data-a=play]').textContent = '▶ Lire'; };
  $('.a-kt').onchange = () => {
    K().t = round(THREE.MathUtils.clamp(+$('.a-kt').value || 0, 0, A().dur), 3);
    const k = K(); drawKeys(); ki = A().keys.indexOf(k); drawKeys(); rebuild(); seek(k.t);
  };

  el.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a;
    if (b.dataset.key !== undefined) { if (keysEl.dataset.justDragged) delete keysEl.dataset.justDragged; else selectKey(+b.dataset.key); }
    if (b.dataset.bone) { bone = b.dataset.bone; drawBone(); }
    if (b.dataset.yaw) studio.yaw = ANGLES[+b.dataset.yaw][1];
    if (a === 'hd') toggleHD();
    if (a === 'play') {
      if (!playing && !A().loop && time >= A().dur - 0.01) seek(0);
      playing = !playing; b.textContent = playing ? '⏸ Pause' : '▶ Lire'; rebuild();
    }
    if (a === 'start') seek(0);
    if (a === 'new') { list.push(newAnim(uniqueName('Geste'))); ai = list.length - 1; ki = 0; time = 0; all(); }
    if (a === 'del') {
      if (b.dataset.armed) {
        const [gone] = list.splice(ai, 1);
        saveAnims(list, [gone.name]);
        if (!list.length) list.push(newAnim('Geste'));
        ai = 0; ki = 0; time = 0; all();
        delete b.dataset.armed; b.textContent = 'Supprimer';
      } else { b.dataset.armed = 1; b.textContent = 'Sûr ? Re-clique'; setTimeout(() => { delete b.dataset.armed; b.textContent = 'Supprimer'; }, 2500); }
    }
    if (a === 'addkey') {
      const t = round(time, 3);
      const same = A().keys.findIndex((k) => Math.abs(k.t - t) < 0.005);
      if (same >= 0) { selectKey(same); return; }
      const k = poseKey(t); A().keys.push(k); drawKeys(); selectKey(A().keys.indexOf(k)); rebuild();
    }
    if (a === 'delkey' && A().keys.length > 1) { A().keys.splice(ki, 1); ki = Math.max(0, ki - 1); drawKeys(); drawBone(); rebuild(); seek(K().t); }
    if (a === 'copypose') { clipboard = structuredClone({ r: K().r, p: K().p }); b.textContent = 'Pose copiée'; setTimeout(() => { b.textContent = 'Copier la pose'; }, 1200); }
    if (a === 'pastepose' && clipboard) { Object.assign(K(), structuredClone(clipboard)); drawBone(); rebuild(); }
    if (a === 'zero') { K().r[bone] = [0, 0, 0]; if (bone === 'hips') K().p = [0, 0]; drawBone(); rebuild(); }
    if (a === 'mirLR' || a === 'mirRL') {
      const from = a === 'mirLR' ? 'L' : 'R';
      for (const [src, dst] of Object.entries(MIRROR)) if (src.endsWith(from)) { const [x, y, z] = K().r[src]; K().r[dst] = [x, -y, -z]; }
      drawBone(); rebuild();
    }
    if (a === 'copy') {
      out.select();
      (navigator.clipboard?.writeText(out.value) || Promise.reject()).then(
        () => { b.textContent = 'Copié !'; }, () => { document.execCommand('copy'); b.textContent = 'Copié !'; });
      setTimeout(() => { b.textContent = 'Copier toutes les animations'; }, 1500);
    }
  });
  el.addEventListener('focusin', () => { creator.typing = true; });
  el.addEventListener('focusout', () => { creator.typing = false; });
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });

  // la timeline suit la lecture
  (function tick() {
    if (playing && action) {
      time = action.time;
      if (!A().loop && time >= A().dur - 1e-3) { playing = false; $('[data-a=play]').textContent = '▶ Lire'; }
      scrub.value = time; $('.a-t').textContent = time.toFixed(2) + ' s';
    }
    requestAnimationFrame(tick);
  })();

  all();
}
