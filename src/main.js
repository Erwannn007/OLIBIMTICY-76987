import * as THREE from 'three';
import { Figure, loadFigureAsset, GESTURES } from './figure.js';
import { World } from './world.js';
import { Input } from './input.js';
import { PixelPass } from './pixel.js';
import { Creator } from './creator.js';
import { Studio, Thumbs } from './studio.js';
import { randomLook, DEFAULT_LOOK } from './look.js';
import { Armory } from './armory.js';
import { weaponName } from './weapons.js';
import { Combat } from './combat.js';

const SAVE_KEY = 'olibimticy.v1';
const WALK = 1.6, RUN = 3.6, GRAV = 18, JUMP_V = 5.2;
const PIXEL_MODES = [[300, 'Pixel moyen'], [220, 'Pixel gros'], [420, 'Pixel fin'], [0, 'Sans filtre']];

// ----------------------------------------------------------------------------- rendu
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const pixel = new PixelPass(renderer);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fd3f2');
scene.add(new THREE.HemisphereLight('#dff1ff', '#7f9a62', 1.6));
const sun = new THREE.DirectionalLight('#fff4dc', 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 60 });
sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

// camera isometrique (ortho, 30 deg de haut => pixels 2:1)
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
const cam = { yaw: Math.PI / 4, yawGoal: Math.PI / 4, pitch: Math.PI / 6, viewH: 7, viewGoal: 7, focus: new THREE.Vector3(), dist: 60 };

let pixelMode = +(localStorage.getItem(SAVE_KEY + '.pixel') || 0);
if (location.hash.includes('nopix')) pixelMode = 3;
// resolution : jeu = mode pixel choisi ; createur = pixel fin (360) ou HD
let curRes = -1, studioHD = false;
function resize(force = true) {
  const h = editing ? (studioHD ? 0 : 360) : PIXEL_MODES[pixelMode][0];
  if (force || h !== curRes) { curRes = h; pixel.resize(h); }
}
addEventListener('resize', () => resize(true));

// ----------------------------------------------------------------------------- monde + figurines
const world = new World(scene);
const input = new Input();
const figures = [];
let player = null;
const combat = new Combat(scene, { toast: (m) => toast(m), getPlayer: () => player });
let editing = null; // { mode: 'new'|'edit', fig }
resize();
const studio = new Studio();
const thumbs = new Thumbs(128);

const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: '#ffd84a' }));
marker.scale.y = 1.4;
scene.add(marker);

function addFigure(look, x, z) {
  const f = new Figure(look);
  f.pos.set(x, 0, z);
  f.heading = f.targetHeading = Math.random() * Math.PI * 2;
  f.inv = [];   // inventaire d'armes (ids) ; l'arme tenue = f.look.weapon
  combat.init(f);
  scene.add(f.root);
  figures.push(f);
  return f;
}

function freeSpot(cx = 0, cz = 0, spread = 10) {
  for (let i = 0; i < 200; i++) {
    const x = cx + (Math.random() - 0.5) * spread * 2, z = cz + (Math.random() - 0.5) * spread * 2;
    if (!world.blocked(x, z, 0.5) && !figures.some((f) => f.pos.distanceTo(new THREE.Vector3(x, 0, z)) < 0.8)) return [x, z];
  }
  return [cx + 3, cz + 3];
}

function save() {
  const data = {
    player: figures.indexOf(player),
    figs: figures.map((f) => ({ look: f.look, x: +f.pos.x.toFixed(2), z: +f.pos.z.toFixed(2), h: +f.heading.toFixed(2), inv: f.inv })),
    ...armory.dump(),
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { /* quota */ }
}

function loadSave() {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!d || !d.figs?.length) return false;
    armory.load(d);
    for (const s of d.figs) {
      const f = addFigure({ ...DEFAULT_LOOK, ...s.look }, s.x, s.z); f.heading = f.targetHeading = s.h || 0;
      armory.fixInv(f, s.inv);
    }
    player = figures[d.player] || figures[0];
    return true;
  } catch { return false; }
}

function control(f) {
  if (player && player !== f) { player.ai.t = 1 + Math.random() * 2; player.ai.goal = null; }
  if (f.sitting) standUp(f);
  if (player) stopAim(player);
  player = f;
  hud.name.textContent = f.look.name;
  toast(`Tu joues ${f.look.name}`);
  if (armory.open) armory.render();
  save();
}

// ----------------------------------------------------------------------------- HUD
const $ = (s) => document.querySelector(s);
const hud = { name: $('#who-name'), toast: $('#toast'), pixelBtn: $('#pixel-btn'), pickup: $('#pickup') };
let toastT = 0;
function toast(msg) { hud.toast.textContent = msg; hud.toast.classList.add('on'); toastT = 2.2; }
hud.pixelBtn.textContent = PIXEL_MODES[pixelMode][1];

const creator = new Creator($('#creator'), {
  thumbs,
  onChange: (look) => studio.setLook(look),
  onView: (v) => studio.setView(v),
  // apercu de la course choisie (onglet Style) ; null = retour au repos
  onPreview: (name) => { const f = studio.fig; if (!f) return; f.oneShot = null; f.play(name ? (f.actions[name] ? name : 'Run') : 'Idle', 0.2, true); },
  onHD: (hd) => { studioHD = hd; resize(false); },
  onDone: (look) => {
    let { fig, mode } = editing; editing = null;
    if (mode === 'new') fig = addFigure(look, ...freeSpot(player.pos.x, player.pos.z, 2.5));
    else fig.setLook(look);
    resize(false);
    control(fig); fig.greet();
  },
  onCancel: () => { editing = null; resize(false); },
  onDelete: () => {
    const { fig } = editing; editing = null;
    resize(false);
    removeFigure(fig);
    if (!figures.length) addFigure(randomLook(), ...freeSpot(0, 8, 2));
    control(figures[0]);
  },
});

// armurerie : catalogue, armes posees sur la carte, inventaire de chaque figurine
const armory = new Armory($('#armory'), {
  scene, thumbs, toast, figures, getPlayer: () => player, save: () => save(),
  onPickupHint: (name) => { hud.pickup.hidden = !name; if (name) hud.pickup.textContent = `Ramasser ${name}`; },
});
hud.pickup.addEventListener('pointerdown', (e) => e.stopPropagation());
hud.pickup.addEventListener('click', (e) => { e.stopPropagation(); if (player && armory.near) armory.pickup(player, armory.near); });

function removeFigure(f) {
  figures.splice(figures.indexOf(f), 1);
  f.dispose();
  if (player === f) player = figures[0] || null;
  save();
}

function openCreator(mode) {
  if (editing || !player) return;
  if (armory.open) armory.close();
  const look = mode === 'new' ? randomLook() : { ...player.look };
  editing = { mode, fig: mode === 'edit' ? player : null };
  resize(false);
  studio.open(look);
  creator.show(look, mode, figures.length > 1);
  creator.setHelp(input.lastDevice);
}

function spawnRandom() {
  const [x, z] = freeSpot(player ? player.pos.x : 0, player ? player.pos.z : 8, 3);
  const f = addFigure(randomLook(), x, z);
  f.greet();
  toast(`${f.look.name} arrive en ville !`);
  save();
}

function nextFigure(dir = 1) {
  if (figures.length < 2) return;
  const i = figures.indexOf(player);
  control(figures[(i + dir + figures.length) % figures.length]);
}

// boutons HUD (souris / tactile)
for (const b of document.querySelectorAll('[data-hud]')) {
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    const a = b.dataset.hud;
    if (a === 'new') openCreator('new');
    else if (a === 'edit') openCreator('edit');
    else if (a === 'spawn') spawnRandom();
    else if (a === 'next') nextFigure();
    else if (a === 'pixel') cyclePixel();
    else if (a === 'help') $('#help').classList.toggle('open');
    else if (a === 'gestures') toggleGestureBar();
    else if (a === 'armory') armory.toggle();
  });
}
// barre des gestes (animations faites dans l'editeur #anim)
const gestureBar = $('#gestures');
const gestureBarOpen = () => gestureBar.classList.contains('open');
function toggleGestureBar() {
  if (!gestureBarOpen()) {
    gestureBar.innerHTML = GESTURES.length
      ? GESTURES.map((g, i) => `<button data-g="${i}"><small>${i + 1}</small> ${g.name.replace(/[<&]/g, '')}</button>`).join('')
      : '<span>Aucun geste pour l\'instant : crée-en avec l\'éditeur (adresse du jeu + #anim)</span>';
  }
  gestureBar.classList.toggle('open');
}
gestureBar.addEventListener('pointerdown', (e) => e.stopPropagation());
gestureBar.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('[data-g]');
  if (b && player && !player.sitting && player.pos.y <= 0.0001) player.gesture(GESTURES[+b.dataset.g].name);
});
$('#help').addEventListener('click', () => $('#help').classList.remove('open'));

function cyclePixel() {
  pixelMode = (pixelMode + 1) % PIXEL_MODES.length;
  localStorage.setItem(SAVE_KEY + '.pixel', pixelMode);
  hud.pixelBtn.textContent = PIXEL_MODES[pixelMode][1];
  resize();
  toast(PIXEL_MODES[pixelMode][1]);
}

input.bindTouch($('#stick-zone'), $('#stick'), $('#stick-knob'), $('#touch-buttons'));

// tap / clic sur une figurine => on la controle
const tmpV = new THREE.Vector3();
canvas.addEventListener('click', (e) => {
  if (editing) return;
  const nx = (e.clientX / innerWidth) * 2 - 1, ny = -(e.clientY / innerHeight) * 2 + 1;
  if (!armory.open && armory.pickAt(nx, ny, camera)) return;
  let best = null, bd = 0.09;
  for (const f of figures) {
    tmpV.copy(f.pos); tmpV.y += 0.5; tmpV.project(camera);
    const d = Math.hypot((tmpV.x - nx) * innerWidth / innerHeight, tmpV.y - ny);
    if (d < bd) { bd = d; best = f; }
  }
  if (best && best !== player) control(best);
});
// pinch zoom
const pts = new Map(); let pinch0 = 0;
canvas.addEventListener('pointerdown', (e) => { pts.set(e.pointerId, e); });
canvas.addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, e);
  if (pts.size === 2) {
    const [a, b] = [...pts.values()];
    const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch0) cam.viewGoal = THREE.MathUtils.clamp(cam.viewGoal * pinch0 / d, 4, 18);
    pinch0 = d;
  }
});
const endPt = (e) => { pts.delete(e.pointerId); pinch0 = 0; };
canvas.addEventListener('pointerup', endPt); canvas.addEventListener('pointercancel', endPt);

// ----------------------------------------------------------------------------- logique
function standUp(f) {
  f.sitting = false; f.play('Idle'); f.pos.y = 0;
}
function trySit(f) {
  for (const s of world.seats) {
    if (Math.hypot(s.x - f.pos.x, s.z - f.pos.z) < 1.1 && !figures.some((o) => o !== f && o.sitting && Math.hypot(o.pos.x - s.x, o.pos.z - s.z) < 0.4)) {
      f.sitting = true; f.pos.set(s.x, 0, s.z); f.heading = f.targetHeading = s.heading; f.play('Sit', 0.15, true);
      f.oneShot = null;
      return true;
    }
  }
  return false;
}

const camRight = new THREE.Vector3(), camFwd = new THREE.Vector3();
function steer(f, dx, dz, speed, dt) {
  const m = Math.hypot(dx, dz);
  if (m > 0.01) {
    f.targetHeading = Math.atan2(dx, dz);
    f.pos.x += dx / m * speed * dt; f.pos.z += dz / m * speed * dt;
  }
}

// combat : J / Frapper = animation « frapper » de l'arme tenue (ou mains nues) ; tenir K / Viser = animation « viser »
// (on ne marche plus, le joystick oriente la visee). Les animations se font dans l'editeur, onglet Anim.
let noAnimT = 0;
function noCombatAnim(f, type) {
  if (noAnimT > 0) return; noAnimT = 2.5;
  const w = f.look.weapon ? weaponName(f.look.weapon) : 'mains nues';
  toast(`Pas d'animation « ${type} » pour ${w} : crée-la dans l'éditeur (onglet Anim)`);
}
// coup rapide (J) ou lourd (L) : le coup lourd fait plus de degats et repousse plus loin
// Enchainement : J pendant un coup qui a « combo » = le coup suivant partira vers la fin de celui-ci ;
// J juste apres la fin d'un coup (COMBO_WINDOW s) = coup suivant aussi ; sinon on repart du 1er.
const COMBO_WINDOW = 0.45, COMBO_AT = 0.8;
function strike(f, force = 'rapide', chained = false) {
  if (!chained && force === 'rapide' && f.striking?.combo && strikePlaying(f)) { f.comboNext = true; return; }
  if (f.attack && f.attack.t < f.attack.dur * 0.5) return;   // pas de nouveau coup avant le milieu du precedent
  const step = force === 'rapide' && (chained || f.comboT > 0) ? (f.comboStep || 0) + 1 : 1;
  // un seul type de coup fait pour cette arme : J et L le jouent tous les deux
  const a = f.combatAnim('frapper', force, step) || f.combatAnim('frapper', force === 'lourd' ? 'rapide' : 'lourd');
  if (!a) { noCombatAnim(f, force === 'lourd' ? 'frapper (lourd)' : 'frapper'); return; }
  f.emoting = null;
  // en marchant / en courant avec une arme : le coup ne se joue que sur le haut du corps, les jambes continuent
  // (a mains nues, le coup se joue en entier meme en bougeant)
  if (f.moving && f.look.weapon) { if (f.oneShot && f.oneShot !== 'Jump') { f.oneShot = null; f.play(f.base || 'Walk', 0.1, true); } f.upperStrike(a.name); }
  else { f.stopUpper(); f.oneShot = null; f.play(a.name, chained ? 0.12 : 0.06, true); f.oneShot = a.name; }
  f.striking = a; f.strikeT = 0; f.comboNext = false; f.comboT = 0;
  f.comboStep = a.combo ? a.combo : 0;
  combat.strike(f, a);
}
const strikePlaying = (f) => !!f.striking && (f.oneShot === f.striking.name || f.upper?.name === f.striking.name);
function updateCombo(f, dt) {
  f.comboT = (f.comboT || 0) - dt;
  const a = f.striking;
  if (!a) return;
  f.strikeT += dt;
  if (!strikePlaying(f)) { f.striking = null; f.comboNext = false; if (a.combo) f.comboT = COMBO_WINDOW; return; }   // fini ou interrompu
  if (f.comboNext && f.strikeT >= a.dur * COMBO_AT) strike(f, 'rapide', true);
}
function stopAim(f) { if (!f.aiming) return; f.aiming = null; if (!f.oneShot) f.play('Idle', 0.15, true); else f.base = 'Idle'; }

function updatePlayer(f, dt) {
  const mv = input.move();
  f.moving = mv.m > 0.05 && !f.sitting;
  noAnimT -= dt;
  updateCombo(f, dt);
  if (f.sitting) {
    if (mv.m > 0.3 || input.pressed('jump') || input.pressed('sit')) standUp(f);
    return;
  }
  // direction relative a la camera
  camFwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  camRight.set(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw));
  const dx = camRight.x * mv.x + camFwd.x * mv.y, dz = camRight.z * mv.x + camFwd.z * mv.y;
  const onGround = f.pos.y <= 0.0001;
  // manette : LT a cote d'un banc = s'asseoir, sinon viser
  if (input.lastDevice === 'pad' && input.pressed('aim') && onGround && !f.aiming && trySit(f)) return;
  if (input.held('aim') && onGround) {
    if (!f.aiming) {
      const n = f.combatAnim('viser')?.name;
      if (n) { f.aiming = n; f.emoting = null; f.oneShot = null; f.play(n, 0.12, true); }
      else noCombatAnim(f, 'viser');
    }
    if (f.aiming) {
      if (mv.m > 0.05) f.targetHeading = Math.atan2(dx, dz);
      if (input.pressed('hit')) strike(f);   // en visant, Frapper joue l'animation puis on revient en visee
      if (input.pressed('heavy')) strike(f, 'lourd');
      return;
    }
  } else stopAim(f);
  if (input.pressed('hit') && onGround && !(input.lastDevice === 'pad' && armory.near)) strike(f);
  if (input.pressed('heavy') && onGround) strike(f, 'lourd');
  const running = input.held('run');
  const speed = (running ? RUN : WALK) * Math.max(mv.m, mv.m > 0.05 ? 0.35 : 0);
  if (mv.m > 0.05) {
    steer(f, dx, dz, speed, dt);
    f.emoting = null;
    const bareStrike = !f.look.weapon && f.striking && f.oneShot === f.striking.name;   // mains nues : coup en entier
    if (f.oneShot && f.oneShot !== 'Jump' && !bareStrike) {
      // un coup commence a l'arret continue sur le haut du corps
      const a = f.striking && f.oneShot === f.striking.name ? f.actions[f.oneShot] : null;
      if (a) f.upperStrike(f.oneShot, a.time);
      f.oneShot = null; f.play(running ? f.runName() : 'Walk', 0.15, true);
    }
  }
  const grounded = f.pos.y <= 0.0001;
  if (grounded && !(f.emoting && mv.m <= 0.05)) f.play(mv.m > 0.05 ? (running ? f.runName() : 'Walk') : 'Idle');
  // gestes : barre ouverte avec B ou le bouton Gestes, puis 1..9 (ou clic sur le geste)
  if (input.pressed('gestures')) toggleGestureBar();
  if (gestureBarOpen()) for (let i = 1; i <= 9; i++) if (input.pressed('g' + i) && GESTURES[i - 1] && grounded) f.gesture(GESTURES[i - 1].name);
  const walkAct = f.actions.Walk, runAct = f.actions[f.runName()];
  if (walkAct) walkAct.timeScale = THREE.MathUtils.clamp(speed / WALK, 0.5, 1.4);
  if (runAct) runAct.timeScale = THREE.MathUtils.clamp(speed / RUN * 1.2, 0.6, 1.3);
  if (input.pressed('jump') && grounded) { f.vy = JUMP_V; f.playOnce('Jump'); }
  // ramasser l'arme a cote (T ; a la manette, X sert a ramasser quand une arme est a portee)
  if ((input.pressed('take') || (input.lastDevice === 'pad' && input.pressed('hit'))) && armory.near) armory.pickup(f, armory.near);
  else if (input.pressed('wave') && grounded && mv.m < 0.05) f.greet();
  if (input.pressed('armory')) armory.openPanel();
  if (input.pressed('sit') && grounded) { if (!trySit(f)) toast('Approche-toi d\'un banc pour t\'asseoir'); }
}

function updateNPC(f, dt) {
  const ai = f.ai;
  if (f.sitting) {
    ai.t -= dt;
    if (ai.t < 0) { standUp(f); ai.t = 1 + Math.random() * 3; }
    return;
  }
  if (ai.goal) {
    const dx = ai.goal.x - f.pos.x, dz = ai.goal.z - f.pos.z, d = Math.hypot(dx, dz);
    const before = f.pos.clone();
    steer(f, dx, dz, WALK * 0.8, dt);
    f.play('Walk');
    if (f.actions.Walk) f.actions.Walk.timeScale = 0.85;
    ai.stuck = (ai.stuck || 0) + (before.distanceTo(f.pos) < WALK * 0.8 * dt * 0.3 ? dt : -dt);
    ai.stuck = Math.max(0, ai.stuck);
    if (d < 0.3 || ai.stuck > 0.6) {
      ai.goal = null; ai.t = 1.5 + Math.random() * 4; f.play('Idle'); ai.stuck = 0;
      if (ai.toSeat && d < 1) { trySit(f); ai.t = 5 + Math.random() * 10; }
      ai.toSeat = false;
    }
  } else {
    ai.t -= dt;
    f.play('Idle');
    // dit bonjour au joueur qui passe pres
    if (player && f.pos.distanceTo(player.pos) < 1.6 && !ai.waved) {
      f.targetHeading = Math.atan2(player.pos.x - f.pos.x, player.pos.z - f.pos.z);
      f.greet(); ai.waved = true; ai.t = Math.max(ai.t, 1.6);
    }
    if (player && f.pos.distanceTo(player.pos) > 3) ai.waved = false;
    if (ai.t < 0) {
      if (Math.random() < 0.15 && world.seats.length) {
        const s = world.seats[Math.floor(Math.random() * world.seats.length)];
        ai.goal = { x: s.x + Math.sin(s.heading) * 0.5, z: s.z + Math.cos(s.heading) * 0.5 }; ai.toSeat = true;
      } else {
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 6;
          const x = f.pos.x + Math.cos(a) * r, z = f.pos.z + Math.sin(a) * r;
          if (!world.blocked(x, z, 0.4)) { ai.goal = { x, z }; break; }
        }
      }
      ai.t = 2;
    }
  }
}

function physics(dt) {
  for (const f of figures) {
    if (f.sitting) continue;
    // saut
    if (f.pos.y > 0 || f.vy > 0) {
      f.vy -= GRAV * dt; f.pos.y += f.vy * dt;
      if (f.pos.y <= 0) { f.pos.y = 0; f.vy = 0; }
    }
    world.collide(f.pos, f.radius);
  }
  // les figurines se poussent entre elles
  for (let i = 0; i < figures.length; i++) for (let j = i + 1; j < figures.length; j++) {
    const a = figures[i], b = figures[j];
    if (a.sitting || b.sitting) continue;
    const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = a.radius + b.radius;
    if (d < m && d > 1e-5) {
      const push = (m - d) / 2, nx = dx / d, nz = dz / d;
      const wa = a === player ? 0.3 : 1, wb = b === player ? 0.3 : 1;
      a.pos.x -= nx * push * wa; a.pos.z -= nz * push * wa; b.pos.x += nx * push * wb; b.pos.z += nz * push * wb;
    }
  }
}

function updateCamera(dt) {
  if (!editing) {
    if (input.pressed('rotL')) cam.yawGoal -= Math.PI / 2;
    if (input.pressed('rotR')) cam.yawGoal += Math.PI / 2;
    if (input.pressed('zoomIn')) cam.viewGoal = Math.max(4, cam.viewGoal - 1.5);
    // sur clavier AZERTY, '-' est la touche 6 : elle zoome tant que la barre des gestes est fermee
    if (input.pressed('zoomOut') || (!gestureBarOpen() && input.pressed('g6'))) cam.viewGoal = Math.min(18, cam.viewGoal + 1.5);
    const z = input.takeZoom();
    if (z) cam.viewGoal = THREE.MathUtils.clamp(cam.viewGoal + z * 0.8, 4, 18);
  }
  cam.yaw += (cam.yawGoal - cam.yaw) * Math.min(1, dt * 10);
  cam.viewH += (cam.viewGoal - cam.viewH) * Math.min(1, dt * 8);
  const tgt = player ? player.pos : new THREE.Vector3();
  const desired = new THREE.Vector3(tgt.x, 0.5 + Math.min(tgt.y, 1) * 0.3, tgt.z);
  cam.focus.lerp(desired, Math.min(1, dt * 7));

  const aspect = innerWidth / innerHeight;
  camera.top = cam.viewH / 2; camera.bottom = -cam.viewH / 2;
  camera.left = -cam.viewH * aspect / 2; camera.right = cam.viewH * aspect / 2;
  camera.updateProjectionMatrix();

  // position camera + accrochage a la grille de pixels (evite le scintillement en mouvement)
  const dir = new THREE.Vector3(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  camera.position.copy(cam.focus).addScaledVector(dir, cam.dist);
  camera.lookAt(cam.focus);
  if (pixel.enabled && Math.abs(cam.yawGoal - cam.yaw) < 0.001) {
    camera.updateMatrixWorld();
    const texel = cam.viewH / pixel.h;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const pr = camera.position.dot(right), pu = camera.position.dot(up);
    camera.position.addScaledVector(right, Math.round(pr / texel) * texel - pr).addScaledVector(up, Math.round(pu / texel) * texel - pu);
  }
  camera.updateMatrixWorld();

  // l'ombre suit la camera
  sun.target.position.set(Math.round(cam.focus.x), 0, Math.round(cam.focus.z));
  sun.position.copy(sun.target.position).add(new THREE.Vector3(-8, 20, 10));
}

// ----------------------------------------------------------------------------- boucle
const timer = new THREE.Timer();
let saveT = 0, lastDevice = '';
function frame(t) {
  requestAnimationFrame(frame);
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 1 / 20);
  input.menu = !!editing || armory.open;
  document.body.classList.toggle('editing', !!editing);
  input.typing = creator.typing || armory.typing;
  input.update(dt);

  if (input.lastDevice !== lastDevice) {
    lastDevice = input.lastDevice;
    document.body.dataset.device = lastDevice;
    if (editing) creator.setHelp(lastDevice);
  }

  if (editing) {
    const r = creator.handle(input);
    studio.yaw += r.drag;
    studio.spin = r.spin;
  } else if (armory.open) {
    armory.handle(input);
    if (player && !player.sitting && player.pos.y <= 0.0001 && !player.oneShot) player.play('Idle');
  } else if (player) {
    if (input.pressed('creator')) openCreator('new');
    else if (input.pressed('edit')) openCreator('edit');
    if (input.pressed('spawn')) spawnRandom();
    if (input.pressed('next')) nextFigure();
    if (input.pressed('pixel')) cyclePixel();
    if (!editing && player.ko <= 0) updatePlayer(player, dt);
  }
  for (const f of figures) if (f !== player && f !== editing?.fig && f.ko <= 0) updateNPC(f, dt);
  if (!editing) combat.update(dt, figures);
  physics(dt);
  for (const f of figures) f.update(dt);
  if (!editing) combat.collide(dt, figures);   // apres l'animation : l'arme est a sa vraie place
  if (!editing) armory.update(dt, t);

  if (player && !editing) {
    marker.visible = true;
    marker.position.set(player.pos.x, player.pos.y + 1.55 + Math.sin(t / 250) * 0.05 + (player.look.hat === 'haut' ? 0.2 : 0), player.pos.z);
    marker.rotation.y += dt * 2;
  } else marker.visible = false;

  if (editing) {
    studio.update(dt, creator.freeArea());
    pixel.render(studio.scene, studio.camera);
  } else {
    updateCamera(dt);
    pixel.render(scene, camera);
  }

  if (toastT > 0) { toastT -= dt; if (toastT <= 0) hud.toast.classList.remove('on'); }
  saveT += dt;
  if (saveT > 4) { saveT = 0; if (!editing) save(); }
}

// ----------------------------------------------------------------------------- demarrage
(async () => {
  await loadFigureAsset('assets/figure.glb');
  if (!loadSave()) {
    player = addFigure({ ...DEFAULT_LOOK }, 0, 6.5);
    player.heading = player.targetHeading = Math.PI / 4;
    for (let i = 0; i < 9; i++) addFigure(randomLook(), ...freeSpot(0, 0, 11));
  }
  hud.name.textContent = player.look.name;
  cam.focus.copy(player.pos);
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
  save();
  if (location.hash.startsWith('#creator')) {
    openCreator(location.hash.includes('new') ? 'new' : 'edit');
    // debug : #creator-body-hd = vue corps en HD (captures de controle)
    if (location.hash.includes('body')) creator.setView('body');
    if (location.hash.includes('hd')) { studioHD = true; resize(false); }
  }
  // editeur (#edit ; #arms, #hair, #arme, #anim, #vetements ouvrent directement l'onglet correspondant)
  const ed = location.hash.match(/#(edit|arms|hair|anim|arme|vetements)/);
  if (ed) {
    if (!editing) openCreator('edit');
    const { openEditor } = await import('./editor/editor.js');
    openEditor({ studio, creator, start: { arms: 'arms', hair: 'pieces', anim: 'anim', arme: 'weapon', vetements: 'clothes', edit: null }[ed[1]],
      toggleHD: () => { studioHD = !studioHD; resize(false); } });
  }
  window.game = { figures, world, cam, openCreator, spawnRandom, armory };
})();

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
