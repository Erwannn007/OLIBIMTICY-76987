// Catalogue des options d'apparence + generation aleatoire.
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
export const EYES = [['points', 'Points'], ['ovales', 'Ovales'], ['joie', 'Rieurs'], ['cils', 'Cils'], ['lunettes', 'Lunettes'], ['soleil', 'Soleil']];
export const MOUTHS = [['sourire', 'Sourire'], ['grand', 'Grand sourire'], ['neutre', 'Neutre'], ['o', 'Surpris'], ['moue', 'Moue']];
export const BEARDS = [['none', 'Aucune'], ['moustache', 'Moustache'], ['barbe', 'Barbe'], ['bouc', 'Bouc']];
export const PATTERNS = [['uni', 'Uni'], ['rayures', 'Rayures'], ['boutons', 'Boutons'], ['cravate', 'Cravate'],
  ['veste', 'Veste'], ['salopette', 'Salopette'], ['etoile', 'Etoile'], ['ceinture', 'Ceinture']];
export const LEGWEAR = [['pantalon', 'Pantalon'], ['jupe', 'Jupe']];

const FIRST = ['Lou', 'Max', 'Nina', 'Tom', 'Zoe', 'Leo', 'Ines', 'Hugo', 'Mila', 'Noe', 'Lina', 'Sacha', 'Jade', 'Enzo',
  'Rose', 'Gaby', 'Eli', 'Yuna', 'Malo', 'Lea', 'Ziggy', 'Paco', 'Olga', 'Bibi', 'Kiko', 'Tito', 'Momo', 'Lili'];

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const id = (list) => pick(list)[0];

export function randomLook() {
  const long = Math.random() < 0.4;
  return {
    name: pick(FIRST),
    skin: pick(SKINS),
    hair: long ? pick(['long', 'carre', 'queue', 'chignon']) : pick(['court', 'court', 'herisse', 'afro', 'meche', 'none']),
    hairColor: pick(HAIR_COLORS.slice(0, 8)) ,
    hat: Math.random() < 0.3 ? id(HATS.slice(1)) : 'none',
    hatColor: pick(CLOTH),
    eyes: Math.random() < 0.6 ? 'points' : id(EYES),
    mouth: Math.random() < 0.6 ? 'sourire' : id(MOUTHS),
    beard: !long && Math.random() < 0.25 ? id(BEARDS.slice(1)) : 'none',
    shirt: pick(CLOTH),
    pattern: Math.random() < 0.35 ? 'uni' : id(PATTERNS),
    shirt2: pick(CLOTH),
    legwear: long && Math.random() < 0.35 ? 'jupe' : 'pantalon',
    pants: pick(CLOTH),
    shoes: pick(['#2b2b33', '#6b3c22', '#f2f2f2', '#8a5330', '#d8302b', '#1e3a7a']),
  };
}

export const DEFAULT_LOOK = {
  name: 'Toi', skin: '#efb48e', hair: 'court', hairColor: '#3b1c0c', hat: 'none', hatColor: '#d8302b',
  eyes: 'points', mouth: 'sourire', beard: 'none', shirt: '#f2f2f2', pattern: 'uni', shirt2: '#2c63c9',
  legwear: 'pantalon', pants: '#f2f2f2', shoes: '#f2f2f2',
};

// ----------------------------------------------------------------------------- textures canvas
// Tete : UV cylindrique, u=0.5 = face avant, haut du canvas = haut de la tete (flipY=false).
const FW = 512, FH = 160;
const HEAD_Z0 = 0.735, HEAD_Z1 = 0.935, HEAD_CIRC = 2 * Math.PI * 0.106;
const fy = (z) => (1 - (z - HEAD_Z0) / (HEAD_Z1 - HEAD_Z0)) * FH; // z monde -> y canvas
const fx = (dx) => FW / 2 + (dx / HEAD_CIRC) * FW;                // distance sur la surface -> x canvas
const PX = FW / HEAD_CIRC * 0.001; // pixels canvas par mm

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
  const ink = '#3a2214';
  const eyeY = fy(0.842), eyeDX = 0.034, mouthY = fy(0.79);
  c.fillStyle = ink; c.strokeStyle = ink; c.lineCap = 'round';
  const dot = (x, y, rx, ry) => { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  for (const s of [-1, 1]) {
    const x = fx(s * eyeDX);
    switch (look.eyes) {
      case 'ovales': dot(x, eyeY, 8 * PX, 14 * PX); break;
      case 'joie':
        c.lineWidth = 5 * PX; c.beginPath(); c.arc(x, eyeY + 4 * PX, 9 * PX, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
      case 'cils':
        dot(x, eyeY, 10 * PX, 10 * PX);
        c.lineWidth = 3 * PX; c.beginPath(); c.moveTo(x + s * 7 * PX, eyeY - 7 * PX); c.lineTo(x + s * 15 * PX, eyeY - 14 * PX); c.stroke();
        break;
      case 'lunettes':
        dot(x, eyeY, 8 * PX, 8 * PX);
        c.lineWidth = 3.5 * PX; c.beginPath(); c.arc(x, eyeY, 17 * PX, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.moveTo(x + s * 17 * PX, eyeY); c.lineTo(x + s * 80 * PX, eyeY - 4 * PX); c.stroke();
        break;
      case 'soleil':
        c.fillStyle = '#15151c'; c.beginPath(); c.roundRect(x - 19 * PX, eyeY - 12 * PX, 38 * PX, 24 * PX, 8 * PX); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x - 12 * PX, eyeY - 7 * PX, 8 * PX, 5 * PX);
        c.fillStyle = '#15151c'; c.fillRect(Math.min(x, fx(0)), eyeY - 8 * PX, Math.abs(x - fx(0)), 4 * PX);
        c.lineWidth = 3.5 * PX; c.beginPath(); c.moveTo(x + s * 19 * PX, eyeY - 4 * PX); c.lineTo(x + s * 80 * PX, eyeY - 6 * PX); c.stroke();
        c.fillStyle = ink;
        break;
      default: dot(x, eyeY, 12 * PX, 12 * PX);
    }
  }
  if (look.eyes === 'lunettes') { c.lineWidth = 3.5 * PX; c.beginPath(); c.moveTo(fx(-0.017), eyeY); c.lineTo(fx(0.017), eyeY); c.stroke(); }

  // barbe sous la bouche
  const hc = look.hairColor;
  if (look.beard === 'barbe') {
    c.fillStyle = hc;
    c.beginPath();
    c.moveTo(fx(-0.085), fy(0.835)); c.lineTo(fx(-0.06), fy(0.80));
    c.quadraticCurveTo(fx(0), fy(0.81), fx(0.06), fy(0.80));
    c.lineTo(fx(0.085), fy(0.835)); c.lineTo(fx(0.09), FH); c.lineTo(fx(-0.09), FH); c.closePath(); c.fill();
    c.fillStyle = look.skin; dot(fx(0), mouthY + 2 * PX, 22 * PX, 10 * PX);
  } else if (look.beard === 'bouc') {
    c.fillStyle = hc; c.beginPath(); c.ellipse(fx(0), fy(0.765), 18 * PX, 14 * PX, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = ink; c.strokeStyle = ink;
  const mx = fx(0);
  c.lineWidth = 6 * PX;
  switch (look.mouth) {
    case 'grand':
      c.beginPath(); c.moveTo(mx - 22 * PX, mouthY - 6 * PX); c.quadraticCurveTo(mx, mouthY + 26 * PX, mx + 22 * PX, mouthY - 6 * PX);
      c.closePath(); c.fill(); break;
    case 'neutre': c.beginPath(); c.moveTo(mx - 13 * PX, mouthY); c.lineTo(mx + 13 * PX, mouthY); c.stroke(); break;
    case 'o': dot(mx, mouthY, 7 * PX, 9 * PX); break;
    case 'moue': c.beginPath(); c.arc(mx, mouthY + 14 * PX, 14 * PX, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); break;
    default: c.beginPath(); c.arc(mx, mouthY - 12 * PX, 17 * PX, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
  }
  if (look.beard === 'moustache' || look.beard === 'barbe') {
    c.fillStyle = hc;
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(mx + s * 13 * PX, mouthY - 14 * PX, 15 * PX, 7 * PX, s * -0.25, 0, Math.PI * 2); c.fill(); }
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
