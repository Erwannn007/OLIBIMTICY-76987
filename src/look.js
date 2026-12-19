// Catalogue des options d'apparence + generation aleatoire.
import { TOPS, BOTTOMS } from './clothes.js';
// Les ids de cheveux / chapeaux correspondent aux objets Hair_<id> / Hat_<id> du GLB (tools/blender/build_figure.py).

export const SKINS = ['#f6cfae', '#efb48e', '#e09a70', '#c47d52', '#9a5b36', '#6b3c22'];
export const HAIR_COLORS = ['#3b1c0c', '#5a2d12', '#1d1512', '#e5b85a', '#f1dc96', '#b4471c', '#8c8c8c', '#efefef', '#3f6fd8', '#e46aa8'];
export const CLOTH = ['#f2f2f2', '#2b2b33', '#d8302b', '#f0a11c', '#f5d73a', '#3fa34d', '#1f7a6b', '#2c63c9',
  '#1e3a7a', '#7b3fb6', '#e46aa8', '#8a5330', '#c9b48a', '#6b7a3a', '#9aa3ad', '#59c3e6'];

export const HAIRS = [
  ['court', 'Court'], ['long', 'Long'], ['carre', 'Carre'], ['herisse', 'Herisse'], ['queue', 'Queue'],
  ['chignon', 'Chignon'], ['afro', 'Afro'], ['meche', 'Meche'], ['none', 'Chauve'],
];
export const HATS = [
  ['none', 'Aucun'], ['casquette', 'Casquette'], ['haut', 'Haut-de-forme'], ['cowboy', 'Cowboy'],
  ['casque', 'Casque'], ['bonnet', 'Bonnet'],
];
export const EYES = [['simples', 'Simples'], ['cils', 'Cils'], ['lunettes', 'Lunettes'], ['soleil', 'Soleil']];
export const BEARDS = [['none', 'Aucune'], ['moustache', 'Moustache'], ['barbe', 'Barbe'], ['bouc', 'Bouc'], ['fournie', 'Barbe fournie']];
export const PATTERNS = [['uni', 'Uni'], ['rayures', 'Rayures'], ['boutons', 'Boutons'], ['cravate', 'Cravate'],
  ['veste', 'Veste'], ['salopette', 'Salopette'], ['etoile', 'Etoile'], ['ceinture', 'Ceinture']];
// types de course : « Run » du jeu + ceux faits dans l'editeur (#edit, onglet Anim, case « type de course »)
export const RUNS = [['Run', 'Classique']];
export function registerRuns(names) { for (const n of names) if (!RUNS.some((r) => r[0] === n)) RUNS.push([n, n.charAt(0).toUpperCase() + n.slice(1)]); }
export const LEGWEAR = [['pantalon', 'Pantalon'], ['bottes', 'Bottes'], ['jupe', 'Jupe']];

// ajoute au catalogue les pieces trouvees dans le GLB (ex. coiffures importees depuis des STL)
const LISTS = { Hair: HAIRS, Hat: HATS, Beard: BEARDS };
const BUILTIN_HAIRS = new Set(HAIRS.map((h) => h[0]));
let REAL_HAIRS = [];
export function registerParts(ids) {
  for (const [kind, set] of Object.entries(ids)) {
    const list = LISTS[kind];
    const fresh = [...set].filter((id) => !list.some((o) => o[0] === id)).map((id) => [id, id.charAt(0).toUpperCase() + id.slice(1)]);
    // les vraies coiffures (STL) passent en tete de liste
    if (kind === 'Hair') list.unshift(...fresh); else list.push(...fresh);
    if (kind === 'Hair') REAL_HAIRS = HAIRS.map((h) => h[0]).filter((h) => !BUILTIN_HAIRS.has(h));
  }
}

const FIRST = ['Lou', 'Max', 'Nina', 'Tom', 'Zoe', 'Leo', 'Ines', 'Hugo', 'Mila', 'Noe', 'Lina', 'Sacha', 'Jade', 'Enzo',
  'Rose', 'Gaby', 'Eli', 'Yuna', 'Malo', 'Lea', 'Ziggy', 'Paco', 'Olga', 'Bibi', 'Kiko', 'Tito', 'Momo', 'Lili'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const id = (list) => pick(list)[0];

export function randomLook() {
  const long = Math.random() < 0.4;
  return {
    name: pick(FIRST),
    skin: pick(SKINS),
    hair: pick(REAL_HAIRS.length && Math.random() < 0.7 ? REAL_HAIRS : long ? ['long', 'carre', 'queue', 'chignon'] : ['court', 'herisse', 'afro', 'meche', 'none']),
    hairColor: pick(HAIR_COLORS.slice(0, 8)) ,
    hat: Math.random() < 0.3 ? id(HATS.slice(1)) : 'none',
    hatColor: pick(CLOTH),
    eyes: Math.random() < 0.7 ? 'simples' : id(EYES),
    beard: !long && Math.random() < 0.25 ? id(BEARDS.slice(1)) : 'none',
    shirt: pick(CLOTH),
    pattern: Math.random() < 0.35 ? 'uni' : id(PATTERNS),
    shirt2: pick(CLOTH),
    legwear: long && Math.random() < 0.35 ? 'jupe' : Math.random() < 0.25 ? 'bottes' : 'pantalon',
    pants: pick(CLOTH),
    // vetements tout faits (src/clothes.js) pour une partie des passants
    top: Math.random() < 0.45 ? pick(TOPS).id : 'none',
    bottom: Math.random() < 0.4 ? pick(BOTTOMS).id : 'none',
    shoes: pick(['#2b2b33', '#6b3c22', '#f2f2f2', '#8a5330', '#d8302b', '#1e3a7a']),
  };
}

export const DEFAULT_LOOK = {
  name: 'Toi', skin: '#efb48e', hair: 'classique', hairColor: '#3b1c0c', hat: 'none', hatColor: '#d8302b',
  eyes: 'simples', beard: 'none', shirt: '#f2f2f2', pattern: 'uni', shirt2: '#2c63c9',
  legwear: 'pantalon', pants: '#f2f2f2', shoes: '#f2f2f2', run: 'Run', top: 'none', bottom: 'none',
};

// ----------------------------------------------------------------------------- textures canvas
// Tete : UV cylindrique, u=0.5 = face avant, haut du canvas = haut de la tete (flipY=false).
// Yeux sculptes de Head_V2 dans cette texture : sortie "FACE UV" de tools/blender/easy_body.py.
const FW = 512, FH = 160;
const EYE_DU = 0.0665, EYE_V = 0.408;
const MMX = FW / (2 * Math.PI * 8.5); // pixels canvas par mm reel de la piece (tour de tete ~ 8.5 mm de rayon)
const MMY = FH / 13.2;                // hauteur de la tete texturee ~ 13.2 mm

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * k));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * k));
  const b = Math.min(255, Math.round((n & 255) * k));
  return `rgb(${r},${g},${b})`;
}

export function drawFace(canvas, look) {
  canvas.width = FW; canvas.height = FH;
  const c = canvas.getContext('2d');
  c.fillStyle = look.skin;
  c.fillRect(0, 0, FW, FH);
  // les yeux et le sourire sont sculptes dans la tete (Easy body) et peints par le materiau "encre" :
  // le canvas ne dessine que les accessoires, centres sur les yeux sculptes
  const eyeY = EYE_V * FH;
  const ink = '#2a1a10';
  c.strokeStyle = ink; c.lineCap = 'round';
  const ring = (x, rx, ry) => { c.beginPath(); c.ellipse(x, eyeY, rx * MMX, ry * MMY, 0, 0, Math.PI * 2); c.stroke(); };
  for (const s of [-1, 1]) {
    const x = (0.5 + s * EYE_DU) * FW;
    switch (look.eyes) {
      case 'cils':
        c.lineWidth = 0.35 * MMX;
        for (const k of [0, 1]) {
          c.beginPath(); c.moveTo(x + s * (0.6 + 0.5 * k) * MMX, eyeY - (1.1 - 0.15 * k) * MMY);
          c.lineTo(x + s * (1.3 + 0.6 * k) * MMX, eyeY - (1.9 - 0.3 * k) * MMY); c.stroke();
        }
        break;
      case 'lunettes':
        c.lineWidth = 0.4 * MMX; ring(x, 2.0, 1.9);
        c.beginPath(); c.moveTo(x + s * 2.0 * MMX, eyeY); c.lineTo(x + s * 9 * MMX, eyeY - 0.3 * MMY); c.stroke();
        break;
      case 'soleil':
        c.fillStyle = '#15151c'; c.beginPath();
        c.roundRect(x - 2.1 * MMX, eyeY - 1.6 * MMY, 4.2 * MMX, 3.2 * MMY, 0.9 * MMX); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(x - 1.3 * MMX, eyeY - 1.0 * MMY, 0.9 * MMX, 0.5 * MMY);
        c.strokeStyle = '#15151c'; c.lineWidth = 0.4 * MMX;
        c.beginPath(); c.moveTo(x + s * 2.1 * MMX, eyeY - 0.5 * MMY); c.lineTo(x + s * 9 * MMX, eyeY - 0.7 * MMY); c.stroke();
        c.strokeStyle = ink;
        break;
    }
  }
  if (look.eyes === 'lunettes' || look.eyes === 'soleil') {
    c.strokeStyle = look.eyes === 'soleil' ? '#15151c' : ink;
    c.beginPath(); c.moveTo((0.5 - EYE_DU) * FW + 2 * MMX, eyeY - 0.3 * MMY); c.lineTo((0.5 + EYE_DU) * FW - 2 * MMX, eyeY - 0.3 * MMY); c.stroke();
  }
  return canvas;
}

// Torse : UV cylindrique (ellipse), u=0.5 devant ; v=0 en bas (z=0.40), 1 en haut (z=0.71).
const TW = 256, TH = 128;
export function drawTorso(canvas, look) {
  canvas.width = TW; canvas.height = TH;
  const c = canvas.getContext('2d');
  const main = look.shirt, alt = look.shirt2;
  c.fillStyle = main; c.fillRect(0, 0, TW, TH);
  const cx = TW / 2;
  switch (look.pattern) {
    case 'rayures':
      c.fillStyle = alt;
      for (let y = 10; y < TH; y += 22) c.fillRect(0, y, TW, 10);
      break;
    case 'boutons':
      c.fillStyle = shade(main, 0.75); c.fillRect(cx - 2, 0, 4, TH);
      c.fillStyle = alt; for (let y = 22; y < TH - 8; y += 24) { c.beginPath(); c.arc(cx + 7, y, 4.5, 0, Math.PI * 2); c.fill(); }
      c.fillStyle = shade(main, 1.15); c.beginPath(); c.moveTo(cx - 26, 0); c.lineTo(cx, 22); c.lineTo(cx + 26, 0); c.fill();
      break;
    case 'cravate':
      c.fillStyle = alt;
      c.beginPath(); c.moveTo(cx - 7, 0); c.lineTo(cx + 7, 0); c.lineTo(cx + 5, 12); c.lineTo(cx + 11, 78); c.lineTo(cx, 92);
      c.lineTo(cx - 11, 78); c.lineTo(cx - 5, 12); c.fill();
      break;
    case 'veste':
      c.fillStyle = alt; c.fillRect(0, 0, TW, TH);
      c.fillStyle = main; c.beginPath(); c.moveTo(cx - 20, 0); c.lineTo(cx - 9, TH); c.lineTo(cx + 9, TH); c.lineTo(cx + 20, 0); c.fill();
      c.fillStyle = shade(alt, 0.7); c.fillRect(cx - 12, 0, 3, TH); c.fillRect(cx + 9, 0, 3, TH);
      break;
    case 'salopette':
      c.fillStyle = look.pants; c.fillRect(cx - 34, 46, 68, TH); c.fillRect(0, 100, TW, TH);
      c.fillRect(cx - 30, 0, 10, 50); c.fillRect(cx + 20, 0, 10, 50);
      c.fillStyle = '#f5d73a'; for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * 25, 50, 4, 0, Math.PI * 2); c.fill(); }
      // bretelles dans le dos
      c.fillStyle = look.pants; c.fillRect(0, 0, 10, TH); c.fillRect(TW - 10, 0, 10, TH);
      break;
    case 'etoile': {
      c.fillStyle = alt; c.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? 11 : 26, a = -Math.PI / 2 + i * Math.PI / 5;
        c.lineTo(cx + Math.cos(a) * r, 62 + Math.sin(a) * r);
      }
      c.fill(); break;
    }
    case 'ceinture':
      c.fillStyle = alt; c.fillRect(0, TH - 22, TW, 12);
      c.fillStyle = '#e8c04a'; c.fillRect(cx - 9, TH - 25, 18, 18); c.fillStyle = alt; c.fillRect(cx - 4, TH - 20, 8, 8);
      break;
  }
  // ourlet en bas
  c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(0, TH - 5, TW, 5);
  return canvas;
}
