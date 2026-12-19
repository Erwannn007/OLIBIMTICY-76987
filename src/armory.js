// Armurerie : catalogue des armes (modeles + armes creees avec nom, couleurs, taille), armes posees sur la carte
// (elles restent, sauvegardees avec la partie) et inventaire de chaque figurine (f.inv = liste d'ids d'armes ;
// l'arme tenue = f.look.weapon). Ouvrir : bouton « Armes » ou touche I. Ramasser : T, bouton « Ramasser », ou toucher l'arme.
import * as THREE from 'three';
import { WEAPONS, CUSTOM, weaponName, weaponModel, weaponColors, weaponTemplate, weaponGrip, weaponExists, isCustom,
  setCustom, deleteCustom, matLabel, WEAPON_MATS } from './weapons.js';
import { refreshWeapon } from './figure.js';

const V = THREE.Vector3;
const esc = (s) => String(s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const PREVIEW = '_apercu';
const PICK_D = 0.75;   // distance pour ramasser

// copie couchee d'une arme : plus grande longueur en X ; flat = posee a plat (sol), sinon face large vers la camera
function laid(id, flat) {
  const tpl = weaponTemplate(id);
  if (!tpl) return null;
  const m = tpl.clone(true);
  m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
  m.updateMatrixWorld(true);
  const size = new THREE.Box3().setFromObject(m).getSize(new V());
  const ax = [0, 1, 2].sort((a, b) => size.getComponent(b) - size.getComponent(a));   // longue, moyenne, courte
  const tgt = flat ? [new V(1, 0, 0), new V(0, 0, 1), new V(0, 1, 0)] : [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)];
  const cols = [];
  ax.forEach((a, i) => { cols[a] = tgt[i]; });
  const R = new THREE.Matrix4().makeBasis(cols[0], cols[1], cols[2]);
  if (R.determinant() < 0) { cols[ax[2]].negate(); R.makeBasis(cols[0], cols[1], cols[2]); }
  const g = new THREE.Group(), inner = new THREE.Group();
  inner.quaternion.setFromRotationMatrix(R);
  inner.add(m); g.add(inner);
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new V());
  inner.position.set(-c.x, flat ? -box.min.y : -c.y, -c.z);
  return g;
}

export class Armory {
  constructor(root, { scene, thumbs, toast, figures, getPlayer, save, onPickupHint }) {
    Object.assign(this, { root, scene, thumbs, toast, figures, getPlayer, save, onPickupHint });
    this.catalog = [];   // ids des armes creees, dans l'ordre de creation
    this.ground = [];    // { w, x, z, r, obj }
    this.open = false; this.typing = false; this.tab = 'inv'; this.near = null; this.hs = 0;
    root.innerHTML = `
      <div class="ar-box">
        <div class="ar-head">
          <nav class="ar-tabs"><button data-t="inv">Inventaire</button><button data-t="cat">Catalogue</button></nav>
          <button class="ar-close" title="Fermer (Echap)">&#10005;</button>
        </div>
        <div class="ar-body"></div>
      </div>`;
    this.body = root.querySelector('.ar-body');
    for (const b of root.querySelectorAll('[data-t]')) b.onclick = () => this.show(b.dataset.t);
    root.querySelector('.ar-close').onclick = () => this.close();
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    root.addEventListener('focusin', (e) => { if (e.target.matches('input[type=text]')) this.typing = true; });
    root.addEventListener('focusout', () => { this.typing = false; });
  }

  // ------------------------------------------------------------------ sauvegarde
  load(d) {
    for (const def of d?.catalog || []) {
      if (!def?.id || !WEAPONS.some((w) => w[0] === def.base)) continue;
      setCustom(def); this.catalog.push(def.id);
    }
    for (const g of d?.ground || []) if (weaponExists(g.w)) this.ground.push({ w: g.w, x: g.x, z: g.z, r: g.r || 0, obj: null });
  }
  dump() {
    return {
      catalog: this.catalog.map((id) => CUSTOM[id]),
      ground: this.ground.map(({ w, x, z, r }) => ({ w, x: +x.toFixed(2), z: +z.toFixed(2), r: +r.toFixed(2) })),
    };
  }
  // inventaire d'une figurine chargee : ids inconnus retires, l'arme tenue en fait partie
  fixInv(f, inv) {
    f.inv = (inv || []).filter(weaponExists);
    if (f.look.weapon && !weaponExists(f.look.weapon)) { f.look.weapon = ''; f.showWeapon(''); }
    if (f.look.weapon && !f.inv.includes(f.look.weapon)) f.inv.push(f.look.weapon);
  }

  // ------------------------------------------------------------------ actions
  hold(f, id) { f.look.weapon = id || ''; f.showWeapon(f.look.weapon); }
  give(f, id) {
    f.inv.push(id);
    if (!f.look.weapon) this.hold(f, id);
    this.save();
  }
  // retire l'arme n° i de l'inventaire ; l'arme tenue est rangee s'il n'en reste plus de pareille
  take(f, i) {
    const [id] = f.inv.splice(i, 1);
    if (f.look.weapon === id && !f.inv.includes(id)) this.hold(f, '');
    return id;
  }
  place(id, x, z, r = Math.random() * Math.PI * 2) {
    this.ground.push({ w: id, x, z, r, obj: null });
    this.save();
  }
  drop(f, i) {
    const id = this.take(f, i);
    const a = f.heading;
    this.place(id, f.pos.x + Math.sin(a) * 0.45, f.pos.z + Math.cos(a) * 0.45, a + Math.PI / 2);
    this.toast(`${f.look.name} pose ${weaponName(id)}`);
  }
  pickup(f, item) {
    this.removeGround(item);
    this.give(f, item.w);
    this.toast(`${f.look.name} ramasse ${weaponName(item.w)}`);
    if (this.open) this.render();
  }
  removeGround(item) {
    const k = this.ground.indexOf(item);
    if (k >= 0) this.ground.splice(k, 1);
    item.obj?.removeFromParent();
    if (this.near === item) this.near = null;
  }
  nearest(f, maxD = PICK_D) {
    let best = null, bd = maxD;
    for (const g of this.ground) {
      const d = Math.hypot(g.x - f.pos.x, g.z - f.pos.z);
      if (d < bd) { bd = d; best = g; }
    }
    return best;
  }
  // autre figurine la plus proche (pour donner une arme)
  buddy(f, maxD = 2.5) {
    let best = null, bd = maxD;
    for (const o of this.figures) {
      if (o === f) continue;
      const d = o.pos.distanceTo(f.pos);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // tap / clic a l'ecran (coordonnees normalisees) : ramasse l'arme visee si on est a cote
  pickAt(nx, ny, camera) {
    const f = this.getPlayer();
    if (!f) return false;
    const v = new V();
    let best = null, bd = 0.06;
    for (const g of this.ground) {
      v.set(g.x, 0.05, g.z).project(camera);
      const d = Math.hypot((v.x - nx) * innerWidth / innerHeight, v.y - ny);
      if (d < bd) { bd = d; best = g; }
    }
    if (!best) return false;
    if (Math.hypot(best.x - f.pos.x, best.z - f.pos.z) > 1.6) this.toast('Approche-toi pour ramasser');
    else this.pickup(f, best);
    return true;
  }

  // ------------------------------------------------------------------ armes au sol
  build(item) {
    item.obj?.removeFromParent();
    const m = laid(item.w, true);
    if (!m) { item.obj = null; return; }
    const g = new THREE.Group();
    m.scale.setScalar(this.hs * weaponGrip(item.w).size / 100);
    m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.add(m);
    const len = new THREE.Box3().setFromObject(m).getSize(new V());
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 24),
      new THREE.MeshBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.45, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012;
    ring.scale.setScalar(Math.max(0.16, Math.hypot(len.x, len.z) * 0.55));
    g.add(ring);
    g.userData.ring = ring;
    g.position.set(item.x, 0, item.z); g.rotation.y = item.r;
    this.scene.add(g);
    item.obj = g;
  }
  rebuild(id) { for (const g of this.ground) if (!id || g.w === id) this.build(g); }

  update(dt, t) {
    const f = this.getPlayer();
    if (!this.hs && f) {
      f.root.updateMatrixWorld(true);
      this.hs = f.armeNode.getWorldScale(new V()).x;
    }
    if (!this.hs) return;
    for (const g of this.ground) if (!g.obj) this.build(g);
    const near = f && !this.open ? this.nearest(f) : null;
    if (near !== this.near) { this.near = near; this.onPickupHint(near ? weaponName(near.w) : null); }
    for (const g of this.ground) {
      const ring = g.obj?.userData.ring;
      if (ring) ring.material.opacity = g === near ? 0.65 + Math.sin(t / 150) * 0.25 : 0.4;
    }
  }

  // ------------------------------------------------------------------ panneau
  toggle() { if (this.open) this.close(); else this.openPanel(); }
  openPanel(tab) {
    if (!this.getPlayer()) return;
    this.open = true; this.root.classList.add('open'); document.body.classList.add('armory');
    this.show(tab || 'inv');
  }
  close() {
    this.open = false; this.typing = false; this.root.classList.remove('open'); document.body.classList.remove('armory');
    deleteCustom(PREVIEW);
    document.activeElement?.blur?.();
  }
  show(tab) {
    this.tab = tab;
    for (const b of this.root.querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === tab);
    this.render();
  }
  render() { if (this.tab === 'form') return; if (this.tab === 'inv') this.renderInv(); else this.renderCat(); }

  thumb(id) {
    const key = 'w:' + id + JSON.stringify(isCustom(id) ? CUSTOM[id] : weaponColors(id));
    const g = laid(id, false);
    return g ? this.thumbs.object(key, g) : '';
  }
  card(id, extra, buttons, on = false) {
    return `<div class="ar-card${on ? ' on' : ''}" data-id="${esc(id)}"><img alt="" src="${this.thumb(id)}">
      <b>${esc(weaponName(id))}</b>${extra ? `<small>${esc(extra)}</small>` : ''}<div class="ar-btns">${buttons}</div></div>`;
  }

  renderInv() {
    const f = this.getPlayer();
    const pal = this.buddy(f);
    const held = f.look.weapon;
    let heldShown = false;
    const cards = f.inv.map((id, i) => {
      const on = id === held && !heldShown; if (on) heldShown = true;
      return this.card(id, isCustom(id) ? weaponName(CUSTOM[id].base) : '',
        `<button data-a="${on ? 'unhold' : 'hold'}" data-i="${i}">${on ? 'Ranger' : 'Tenir'}</button>
         <button data-a="drop" data-i="${i}">Poser</button>
         ${pal ? `<button data-a="givepal" data-i="${i}">Donner à ${esc(pal.look.name)}</button>` : ''}`, on);
    }).join('');
    this.body.innerHTML = `<h3>Armes de ${esc(f.look.name)}</h3>
      ${f.inv.length ? `<div class="ar-grid">${cards}</div>` : '<p class="ar-note">Aucune arme. Prends-en dans le Catalogue, ou ramasse celles posées sur la carte.</p>'}
      <p class="ar-note">Chaque figurine a son propre inventaire : change de figurine (Tab ou toucher) pour voir le sien.</p>`;
    this.body.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const i = +b.dataset.i, id = f.inv[i];
      if (b.dataset.a === 'hold') this.hold(f, id);
      else if (b.dataset.a === 'unhold') this.hold(f, '');
      else if (b.dataset.a === 'drop') this.drop(f, i);
      else if (b.dataset.a === 'givepal' && pal) {
        this.take(f, i); pal.inv.push(id); if (!pal.look.weapon) this.hold(pal, id);
        this.toast(`${f.look.name} donne ${weaponName(id)} à ${pal.look.name}`);
      }
      this.save(); this.renderInv();
    };
  }

  renderCat() {
    const f = this.getPlayer();
    const acts = (id) => `<button data-a="take" data-id="${esc(id)}">Prendre</button><button data-a="place" data-id="${esc(id)}">Poser ici</button>`;
    const mine = this.catalog.map((id) => this.card(id, weaponName(CUSTOM[id].base),
      acts(id) + `<button data-a="edit" data-id="${esc(id)}">Modifier</button><button data-a="del" data-id="${esc(id)}" class="danger">Suppr.</button>`)).join('');
    const models = WEAPONS.map(([id]) => this.card(id, '', acts(id) + `<button data-a="custom" data-id="${esc(id)}">Personnaliser</button>`)).join('');
    this.body.innerHTML = `<button class="primary ar-new" data-a="new">+ Créer une arme</button>
      <h3>Mes armes</h3>${mine ? `<div class="ar-grid">${mine}</div>` : '<p class="ar-note">Pas encore d\'arme créée : choisis un modèle, donne-lui un nom et des couleurs.</p>'}
      <h3>Modèles</h3><div class="ar-grid">${models}</div>`;
    this.body.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const id = b.dataset.id, a = b.dataset.a;
      if (a === 'take') { this.give(f, id); this.toast(`${weaponName(id)} va dans l'inventaire de ${f.look.name}`); }
      else if (a === 'place') {
        const ang = f.heading + (Math.random() - 0.5);
        this.place(id, f.pos.x + Math.sin(ang) * 0.6, f.pos.z + Math.cos(ang) * 0.6);
        this.toast(`${weaponName(id)} posée sur la carte`);
      } else if (a === 'new') this.form({ name: '', base: 'katana', colors: {}, size: 100 });
      else if (a === 'custom') this.form({ name: '', base: id, colors: { ...(weaponColors(id)) }, size: 100 });
      else if (a === 'edit') this.form({ ...CUSTOM[id], colors: { ...(CUSTOM[id].colors || {}) } });
      else if (a === 'del' && confirm(`Supprimer « ${weaponName(id)} » ? Elle disparaît aussi des inventaires et de la carte.`)) this.remove(id);
    };
  }

  remove(id) {
    this.catalog.splice(this.catalog.indexOf(id), 1);
    for (const f of this.figures) { f.inv = f.inv.filter((w) => w !== id); if (f.look.weapon === id) this.hold(f, ''); }
    for (const g of this.ground.filter((x) => x.w === id)) this.removeGround(g);
    deleteCustom(id); refreshWeapon(id);
    this.save(); this.renderCat();
  }

  // creation / modification d'une arme
  form(draft) {
    this.tab = 'form';
    for (const b of this.root.querySelectorAll('[data-t]')) b.classList.remove('on');
    const editing = !!draft.id;
    const opts = WEAPONS.map(([id, name]) => `<option value="${id}"${id === draft.base ? ' selected' : ''}>${esc(name)}</option>`).join('');
    this.body.innerHTML = `<h3>${editing ? 'Modifier l\'arme' : 'Nouvelle arme'}</h3>
      <div class="ar-form">
        <img class="ar-prev" alt="">
        <label>Nom <input type="text" class="ar-name" maxlength="22" spellcheck="false" placeholder="ex. Lame du dragon"></label>
        <label>Modèle <select class="ar-base">${opts}</select></label>
        <label>Taille <input type="range" class="ar-size" min="50" max="200" step="5"><output></output></label>
        <h3>Couleurs</h3><div class="ar-colors"></div>
        <button data-a="reset">Couleurs d'origine</button>
      </div>
      <div class="ar-actions"><button data-a="cancel">Annuler</button><button data-a="save" class="primary">Enregistrer</button>
        ${editing ? '' : '<button data-a="savetake" class="primary">Enregistrer et prendre</button>'}</div>`;
    const q = (s) => this.body.querySelector(s);
    const name = q('.ar-name'), base = q('.ar-base'), size = q('.ar-size'), out = this.body.querySelector('output');
    name.value = draft.name; size.value = draft.size || 100;
    const preview = () => {
      out.textContent = size.value + ' %';
      setCustom({ ...draft, id: PREVIEW });
      const g = laid(PREVIEW, false);
      if (g) q('.ar-prev').src = this.thumbs.object('p:' + JSON.stringify(draft), g);
    };
    const colors = () => {
      const m = weaponModel(draft.base), cur = { ...weaponColors(m), ...draft.colors };
      q('.ar-colors').innerHTML = Object.keys(WEAPON_MATS[m] || {}).map((n) =>
        `<label class="ar-col"><input type="color" data-m="${esc(n)}" value="${cur[n]}"><span>${esc(matLabel(n))}</span></label>`).join('');
    };
    name.oninput = () => { draft.name = name.value; };
    base.onchange = () => {
      // meme modele (autre façon de tenir) : on garde les couleurs ; autre modele : couleurs d'origine
      if (weaponModel(base.value) !== weaponModel(draft.base)) draft.colors = {};
      draft.base = base.value; colors(); preview();
    };
    size.oninput = () => { draft.size = +size.value; preview(); };
    q('.ar-colors').oninput = (e) => { const m = e.target.dataset.m; if (m) { draft.colors[m] = e.target.value; preview(); } };
    colors(); preview();
    this.body.onclick = (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      const a = b.dataset.a;
      if (a === 'reset') { draft.colors = {}; colors(); preview(); return; }
      if (a === 'cancel') { deleteCustom(PREVIEW); this.show('cat'); return; }
      if (a !== 'save' && a !== 'savetake') return;
      deleteCustom(PREVIEW);
      const def = { id: draft.id || 'c_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
        name: (draft.name || '').trim() || weaponName(draft.base), base: draft.base, colors: draft.colors, size: draft.size || 100 };
      setCustom(def);
      if (!this.catalog.includes(def.id)) this.catalog.push(def.id);
      refreshWeapon(def.id); this.rebuild(def.id);
      for (const f of this.figures) f.applyWeapon(def.id);
      if (a === 'savetake') this.give(this.getPlayer(), def.id);
      this.toast(`« ${def.name} » ${editing ? 'modifiée' : 'ajoutée au catalogue'}`);
      this.save(); this.show('cat');
    };
  }

  handle(input) {
    if (this.typing) return;
    if (input.pressed('back') || input.pressed('armory')) this.close();
  }
}
