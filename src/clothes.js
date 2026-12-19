// Vetements : hauts (torse + manches) et bas (jambes + bassin + jupe), dessines dans des canvas.
// Modeles de base (TOPS / BOTTOMS) + creations de l'editeur (#edit, onglet « Vêtements »).
// Creations : enregistrees sur l'appareil (localStorage CLOTHES_KEY) ; « Copier les vêtements » = VETEMENTS {...}
// a coller dans CLOTHES_SAVED ci-dessous.
//
// Plans des textures (y = 0 en haut) :
//   torse  256x128 : x = 128 devant, x = 0 / 256 milieu du dos, y = 0 cou.
//   jambes 256x128 : moitie gauche = jambe droite, moitie droite = jambe gauche (en miroir) ; un modele dessine
//                    UNE jambe 128x128 : x = 64 devant, x = 32 cote exterieur, x = 96 interieur, y = 0 hanche.
//                    Le bassin lit la bande du haut (y < 10) de la moitie gauche.
//   manches 128x64 : meme principe, une manche 64x64 : x = 32 devant, y = 0 epaule.

export const TW = 256, TH = 128, LW = 256, LH = 128, SW = 128, SH = 64;
export const CLOTHES_KEY = 'olibimticy.clothes';
// creations validees (ligne VETEMENTS collee par l'utilisateur)
export const CLOTHES_SAVED = {};

// ----------------------------------------------------------------------------- outils de dessin
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
export function shade(hex, k) {
  const n = parseInt(String(hex).slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f((n >> 16) & 255)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const noise = (c, w, h, a = 0.06, n = 900) => { for (let i = 0; i < n; i++) { c.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`; c.fillRect(rnd() * w, rnd() * h, 2, 2); } };
const blobs = (c, w, h, cols, n, r0, r1) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = cols[i % cols.length]; c.beginPath(); const x = rnd() * w, y = rnd() * h, r = r0 + rnd() * (r1 - r0);
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2, rr = r * (0.6 + rnd() * 0.5); c.lineTo(x + Math.cos(a) * rr * 1.4, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
    for (const dx of [-w, w]) { c.save(); c.translate(dx, 0); c.fill(); c.restore(); }
  }
};
const stitch = (c, x0, y0, x1, y1, col = 'rgba(240,200,120,0.9)') => { c.strokeStyle = col; c.lineWidth = 1.2; c.setLineDash([3, 2]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.setLineDash([]); };
const plaid = (c, w, h, base, a, b, step = 22) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += step) { c.fillStyle = a; c.globalAlpha = 0.55; c.fillRect(x, 0, step * 0.45, h); c.globalAlpha = 0.35; c.fillStyle = b; c.fillRect(x + step * 0.7, 0, 2, h); }
  for (let y = 0; y < h; y += step) { c.fillStyle = a; c.globalAlpha = 0.55; c.fillRect(0, y, w, step * 0.45); c.globalAlpha = 0.35; c.fillStyle = b; c.fillRect(0, y + step * 0.7, w, 2); }
  c.globalAlpha = 1;
};
const fill = (c, col, w, h) => { c.fillStyle = col; c.fillRect(0, 0, w, h); };
const star = (c, x, y, r1, r2, col, n = 5) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = -Math.PI / 2 + i * Math.PI / n; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); };
const dot = (c, x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); };
const buttons = (c, x, y0, y1, step, r, col) => { for (let y = y0; y < y1; y += step) dot(c, x, y, r, col); };
const pocket = (c, x, y, w, h, col, flap) => { c.strokeStyle = col; c.lineWidth = 2; c.strokeRect(x - w / 2, y, w, h); if (flap) { c.fillStyle = flap; c.fillRect(x - w / 2, y, w, 5); } };
const vcollar = (c, cx, d, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(cx - d, 0); c.lineTo(cx, d * 1.2); c.lineTo(cx + d, 0); c.fill(); };
const belt = (c, w, y, col, buckle = '#e8c04a', cx = 128) => { c.fillStyle = col; c.fillRect(0, y, w, 10); c.fillStyle = buckle; c.fillRect(cx - 7, y - 2, 14, 14); c.fillStyle = col; c.fillRect(cx - 3, y + 2, 6, 6); };
// texte : au dos il est a cheval sur la jointure (x = 0 / 256), on l'ecrit deux fois
const text = (c, s, x, y, size, col, w = TW) => { c.fillStyle = col; c.font = `bold ${size}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x, y); if (x === 0) c.fillText(s, w, y); };
const fur = (c, x0, y0, x1, y1, col, n = 120, len = 7) => { c.strokeStyle = col; c.lineWidth = 1.6; for (let i = 0; i < n; i++) { const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 4, y + len * (0.6 + rnd() * 0.6)); c.stroke(); } };
// bord dechire : dents irregulieres vers le bas a partir de y
const torn = (c, w, y, col, h = 10) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= w; x += 8) c.lineTo(x, y + rnd() * h); c.lineTo(w, 0); c.closePath(); c.fill(); };
const bandages = (c, w, h, base, seam = '#50381e') => { fill(c, base, w, h); for (let y = 0; y < h; y += 7) { c.fillStyle = shade(base, 0.86 + rnd() * 0.1); c.save(); c.translate(0, y); c.rotate((rnd() - 0.5) * 0.08); c.fillRect(-10, 0, w + 20, 5); c.restore(); c.globalAlpha = 0.3; c.fillStyle = seam; c.fillRect(0, y + 5, w, 1); c.globalAlpha = 1; } };
const chain = (c, w, h, base) => { fill(c, base, w, h); c.strokeStyle = 'rgba(40,44,50,0.65)'; c.lineWidth = 1; for (let y = 0; y < h; y += 5) for (let x = (y / 5) % 2 ? 2.5 : 0; x < w; x += 5) { c.beginPath(); c.arc(x, y, 2.4, 0, 7); c.stroke(); } };
const vstripes = (c, w, h, col, step, width) => { c.fillStyle = col; for (let x = 0; x < w; x += step) c.fillRect(x, 0, width, h); };
const hstripes = (c, w, h, col, step, width, y0 = 0) => { c.fillStyle = col; for (let y = y0; y < h; y += step) c.fillRect(0, y, w, width); };

// ----------------------------------------------------------------------------- HAUTS
// cols = couleurs modifiables dans l'editeur ; draw(c, k, L) dessine le torse ; sleeve(c, k, L) la manche (64x64)
// sleeves : 'longues' | 'courtes' | 'sans' ; shape : forme 3D par defaut { w, d, arm } en %
const cx = TW / 2;
export const TOPS = [
  { id: 'carreaux', name: 'Chemise à carreaux', cols: ['#b3261e', '#3a0d0b', '#f2d27a'], draw(c, k) {
    plaid(c, TW, TH, k[0], k[1], k[2]); c.fillStyle = shade(k[0], 0.7); c.fillRect(cx - 2, 0, 4, TH);
    buttons(c, cx + 6, 18, TH, 22, 3.5, '#f2efe6');
    c.fillStyle = shade(k[0], 0.8); c.beginPath(); c.moveTo(cx - 24, 0); c.lineTo(cx - 2, 18); c.lineTo(cx - 2, 0); c.fill(); c.beginPath(); c.moveTo(cx + 24, 0); c.lineTo(cx + 2, 18); c.lineTo(cx + 2, 0); c.fill();
    for (const s of [-1, 1]) pocket(c, cx + s * 26, 30, 18, 16, k[1]); },
    sleeve(c, k) { plaid(c, 64, 64, k[0], k[1], k[2]); } },
  { id: 'mariniere', name: 'Marinière', cols: ['#f4f1ea', '#1d2f6b'], draw(c, k) {
    fill(c, k[0], TW, TH); hstripes(c, TW, TH - 6, k[1], 13, 6, 14); c.fillStyle = k[0]; c.beginPath(); c.ellipse(cx, 0, 26, 11, 0, 0, 7); c.fill(); },
    sleeve(c, k) { fill(c, k[0], 64, 64); hstripes(c, 64, 64, k[1], 13, 6, 6); } },
  { id: 'sweat', name: 'Sweat à capuche', cols: ['#5b6b7a', '#c9ced4'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.05);
    c.fillStyle = shade(k[0], 0.82); c.fillRect(0, 0, 60, 34); c.fillRect(TW - 60, 0, 60, 34);
    c.strokeStyle = shade(k[0], 0.66); c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 58, 0, Math.PI / 2); c.stroke(); c.beginPath(); c.arc(TW, 0, 58, Math.PI / 2, Math.PI); c.stroke();
    c.fillStyle = k[1]; c.fillRect(cx - 1.5, 0, 3, TH); for (let y = 2; y < TH; y += 5) c.fillRect(cx - 3, y, 6, 2);
    c.fillStyle = shade(k[0], 0.86); c.beginPath(); c.moveTo(cx - 40, 120); c.lineTo(cx - 32, 78); c.lineTo(cx + 32, 78); c.lineTo(cx + 40, 120); c.fill();
    c.strokeStyle = '#eee'; c.lineWidth = 2.5; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 10, 2); c.lineTo(cx + s * 12, 34); c.stroke(); }
    c.fillStyle = shade(k[0], 0.86); c.fillRect(0, TH - 12, TW, 12); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = shade(k[0], 0.86); c.fillRect(0, 54, 64, 10); } },
  { id: 'fleurs', name: 'Chemise à fleurs', cols: ['#2aa7b8', '#ffe14d', '#ff6f91'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH);
    for (let i = 0; i < 26; i++) { const x = rnd() * TW, y = rnd() * TH, r = 6 + rnd() * 5, col = [k[1], k[2], '#ffffff'][i % 3];
      c.fillStyle = col; for (let j = 0; j < 5; j++) { const a = j / 5 * Math.PI * 2; dot(c, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.7, col); }
      dot(c, x, y, r * 0.45, '#ff9f1c'); c.fillStyle = '#1c7a3e'; c.beginPath(); c.ellipse(x + r * 1.8, y + r, r, r * 0.4, 0.6, 0, 7); c.fill(); }
    vcollar(c, cx, 26, shade(k[0], 0.85)); } },
  { id: 'camouflage', name: 'Camouflage', cols: ['#6b7a3a', '#4a5a2a', '#8a7a4a', '#2f3520'], draw(c, k) {
    fill(c, k[0], TW, TH); blobs(c, TW, TH, [k[1], k[2], k[3], shade(k[0], 1.15)], 40, 8, 16);
    c.fillStyle = shade(k[0], 0.6); c.fillRect(0, TH - 14, TW, 9); for (const s of [-1, 1]) pocket(c, cx + s * 26, 26, 20, 18, k[3]); },
    sleeve(c, k) { fill(c, k[0], 64, 64); blobs(c, 64, 64, [k[1], k[2], k[3]], 10, 5, 9); } },
  { id: 'policier', name: 'Policier (veste)', cols: ['#1e2f5e', '#e8c04a', '#e9edf5'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = shade(k[0], 0.75); c.fillRect(cx - 2, 0, 4, TH);
    buttons(c, cx + 6, 16, TH - 20, 20, 3, '#d9dde6');
    for (const s of [-1, 1]) pocket(c, cx + s * 26, 26, 20, 18, shade(k[0], 0.5), shade(k[0], 0.5));
    star(c, cx - 26, 18, 9, 4, k[1]);
    c.fillStyle = '#111'; c.fillRect(0, TH - 22, TW, 14); c.fillStyle = '#c0c4cc'; c.fillRect(cx - 7, TH - 24, 14, 18);
    text(c, 'POLICE', 0, 56, 15, k[2]); } },
  { id: 'chevalier', name: 'Chevalier (mailles + tabard)', cols: ['#2c63c9', '#f5d73a', '#8d939b'], draw(c, k) {
    chain(c, TW, TH, k[2]);
    c.fillStyle = k[0]; c.fillRect(cx - 34, 8, 68, TH); c.fillRect(0, 8, 34, TH); c.fillRect(TW - 34, 8, 34, TH);
    c.fillStyle = k[1]; c.fillRect(cx - 4, 22, 8, 70); c.fillRect(cx - 20, 42, 40, 8);
    c.fillStyle = '#6b3c22'; c.fillRect(0, TH - 20, TW, 9); c.fillStyle = '#e8c04a'; c.fillRect(cx - 6, TH - 22, 12, 13); },
    sleeve(c, k) { chain(c, 64, 64, k[2]); } },
  { id: 'foot', name: 'Maillot de foot', cols: ['#e0302a', '#ffffff'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(56, 0, 10, TH); c.fillRect(TW - 66, 0, 10, TH); vcollar(c, cx, 16, k[1]);
    text(c, '10', 0, 70, 46, k[1]); text(c, '10', cx + 26, 34, 18, k[1]); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 22, 64, 4); } },
  { id: 'kimono', name: 'Kimono', cols: ['#f6f4ee', '#1c1c1c'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.04);
    c.fillStyle = shade(k[0], 0.92); c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx + 14, 96); c.lineTo(cx + 26, 96); c.lineTo(cx - 14, 0); c.fill();
    c.strokeStyle = shade(k[0], 0.8); c.lineWidth = 2; c.beginPath(); c.moveTo(cx + 30, 0); c.lineTo(cx - 6, 80); c.stroke();
    c.fillStyle = k[1]; c.fillRect(0, TH - 30, TW, 14); c.fillRect(cx - 18, TH - 18, 7, 18); c.fillRect(cx - 8, TH - 18, 7, 16); },
    shape: { arm: 112 } },
  { id: 'cuisinier', name: 'Cuisinier', cols: ['#fbfbf8', '#d8302b'], draw(c, k) {
    fill(c, k[0], TW, TH); c.strokeStyle = shade(k[0], 0.86); c.lineWidth = 2; c.beginPath(); c.moveTo(cx - 26, 0); c.lineTo(cx + 14, TH); c.stroke();
    for (const x of [cx - 16, cx + 16]) buttons(c, x, 20, TH - 10, 24, 3.5, '#9aa3ad');
    vcollar(c, cx, 20, k[1]); } },
  { id: 'gilet', name: 'Gilet de sécurité', cols: ['#ff7a1a', '#e6e9ee', '#2c63c9'], draw(c, k) {
    fill(c, k[2], TW, TH); c.fillStyle = k[0]; c.fillRect(cx - 60, 0, 120, TH); c.fillRect(0, 0, 60, TH); c.fillRect(TW - 60, 0, 60, TH); noise(c, TW, TH, 0.04);
    c.fillStyle = k[1]; c.fillRect(0, 62, TW, 9); c.fillRect(0, 92, TW, 9); for (const s of [-1, 1]) c.fillRect(cx + s * 22 - 4, 0, 9, 62);
    c.fillStyle = shade(k[0], 0.8); c.fillRect(cx - 1, 0, 2, TH); } },
  { id: 'jacquard', name: 'Pull jacquard', cols: ['#b3261e', '#f4f1ea', '#1f5e2e'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1];
    for (const y of [22, 92]) for (let x = 0; x < TW; x += 12) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 6, y - 7); c.lineTo(x + 12, y); c.lineTo(x + 6, y + 7); c.fill(); }
    c.fillStyle = k[2]; c.fillRect(0, 38, TW, 6); c.fillRect(0, 70, TW, 6);
    c.fillStyle = k[1]; for (let x = 10; x < TW; x += 32) { const y = 57; c.fillRect(x - 5, y - 1, 10, 2); c.fillRect(x - 1, y - 5, 2, 10); c.fillRect(x - 3, y - 3, 6, 6); }
    c.fillStyle = shade(k[0], 0.8); c.fillRect(0, TH - 10, TW, 10); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[2]; c.fillRect(0, 20, 64, 4); c.fillStyle = shade(k[0], 0.8); c.fillRect(0, 56, 64, 8); } },

  // ---- metiers (d'apres les tenues de figurines : police, gendarmerie, armee, secours...)
  { id: 'police_tac', name: 'Police (gilet tactique)', cols: ['#8fb3dd', '#1b1f2a', '#ffffff'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(cx - 46, 16, 92, TH); c.fillRect(0, 10, 50, TH); c.fillRect(TW - 50, 10, 50, TH);
    for (const s of [-1, 1]) { c.fillStyle = shade(k[1], 1.5); c.fillRect(cx + s * 22 - 10, 60, 20, 22); c.fillRect(cx + s * 22 - 10, 86, 20, 18); }
    text(c, 'POLICE', cx, 38, 14, k[2]); text(c, 'POLICE', 0, 50, 17, k[2]);
    c.fillStyle = shade(k[1], 1.3); c.fillRect(0, TH - 14, TW, 10); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = '#1e2f5e'; c.fillRect(4, 8, 14, 10); } },
  { id: 'gendarme', name: 'Gendarme', cols: ['#1c2541', '#c0c7d4', '#e8c04a'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = shade(k[0], 0.7); c.fillRect(cx - 2, 0, 4, TH);
    buttons(c, cx + 6, 16, TH - 24, 18, 3, k[1]);
    for (const s of [-1, 1]) { pocket(c, cx + s * 28, 24, 22, 18, shade(k[0], 0.55), shade(k[0], 0.55)); c.fillStyle = k[1]; c.fillRect(cx + s * 40 - 6, 0, 12, 6); }
    star(c, cx + 28, 16, 6, 3, k[1]); c.fillStyle = k[2]; c.fillRect(cx - 33, 14, 10, 6);
    belt(c, TW, TH - 22, '#151515', k[1]); text(c, 'GENDARMERIE', 0, 52, 9, k[1]); } },
  { id: 'militaire', name: 'Militaire (désert)', cols: ['#c8b48a', '#a48e62', '#7c6a46', '#3a3324'], draw(c, k) {
    fill(c, k[0], TW, TH); blobs(c, TW, TH, [k[1], k[2], shade(k[0], 1.08)], 36, 7, 14);
    c.fillStyle = k[3]; c.fillRect(cx - 44, 30, 88, 64); c.fillRect(0, 30, 40, 64); c.fillRect(TW - 40, 30, 40, 64);
    for (const x of [cx - 30, cx - 10, cx + 10, cx + 30]) { c.fillStyle = shade(k[3], 1.35); c.fillRect(x - 8, 56, 16, 20); }
    c.fillStyle = shade(k[3], 1.2); c.fillRect(cx - 60, 0, 10, 34); c.fillRect(cx + 50, 0, 10, 34); belt(c, TW, TH - 22, k[3], '#6b6b6b'); },
    sleeve(c, k) { fill(c, k[0], 64, 64); blobs(c, 64, 64, [k[1], k[2]], 9, 5, 9); } },
  { id: 'pompier', name: 'Pompier', cols: ['#1a2233', '#e8e14a', '#d0d4da'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.04);
    c.fillStyle = k[1]; c.fillRect(0, 66, TW, 6); c.fillRect(0, 98, TW, 6); c.fillStyle = k[2]; c.fillRect(0, 72, TW, 4); c.fillRect(0, 104, TW, 4);
    c.fillStyle = shade(k[0], 0.6); c.fillRect(cx - 2, 0, 4, TH); for (let y = 12; y < TH - 6; y += 14) { c.fillStyle = '#8a8f98'; c.fillRect(cx - 7, y, 5, 3); c.fillRect(cx + 2, y, 5, 3); }
    vcollar(c, cx, 14, shade(k[0], 1.4)); text(c, 'POMPIERS', 0, 40, 14, k[2]); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 40, 64, 5); c.fillStyle = k[2]; c.fillRect(0, 45, 64, 3); } },
  { id: 'medecin', name: 'Médecin (blouse)', cols: ['#f7f9fb', '#7fc4d9', '#3b3f46'], draw(c, k) {
    fill(c, k[1], TW, TH); c.fillStyle = k[0]; c.fillRect(0, 0, cx - 18, TH); c.fillRect(cx + 18, 0, TW, TH);
    c.fillStyle = k[1]; c.beginPath(); c.moveTo(cx - 18, 0); c.lineTo(cx, 30); c.lineTo(cx + 18, 0); c.fill();
    c.strokeStyle = shade(k[0], 0.8); c.lineWidth = 2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 18, 0); c.lineTo(cx + s * 18, TH); c.stroke(); pocket(c, cx + s * 36, 80, 22, 20, shade(k[0], 0.75)); }
    c.strokeStyle = k[2]; c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 24, 2); c.quadraticCurveTo(cx - 30, 40, cx - 12, 54); c.moveTo(cx + 24, 2); c.quadraticCurveTo(cx + 30, 40, cx + 12, 54); c.stroke();
    dot(c, cx, 58, 6, '#aab1bb'); c.fillStyle = '#2c63c9'; c.fillRect(cx + 30, 76, 3, 12); },
    sleeve(c, k) { fill(c, k[0], 64, 64); } },
  { id: 'infirmier', name: 'Infirmier', cols: ['#7fc4d9', '#ffffff', '#d8302b'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH); vcollar(c, cx, 22, shade(k[0], 0.8)); pocket(c, cx - 28, 34, 20, 18, shade(k[0], 0.7));
    c.fillStyle = k[1]; c.fillRect(cx + 22, 28, 20, 14); c.fillStyle = k[2]; c.fillRect(cx + 30, 30, 4, 10); c.fillRect(cx + 27, 33, 10, 4); } },
  { id: 'facteur', name: 'Facteur', cols: ['#f2c230', '#1e3a7a', '#ffffff'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(0, 0, TW, 18); c.fillRect(0, TH - 24, TW, 24);
    c.fillStyle = shade(k[0], 0.8); c.fillRect(cx - 2, 18, 4, TH - 42); c.fillStyle = '#6b3c22'; c.save(); c.translate(cx, 64); c.rotate(-0.7); c.fillRect(-80, -4, 160, 8); c.restore();
    c.fillStyle = k[2]; c.font = 'bold 12px sans-serif'; c.textAlign = 'center'; c.fillText('✉', cx + 28, 36); text(c, 'POSTE', 0, 56, 14, k[1]); } },
  { id: 'chantier', name: 'Ouvrier (salopette)', cols: ['#e7e3d6', '#f0a11c', '#3a3a3a'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.04); c.fillStyle = k[1];
    c.fillRect(cx - 30, 44, 60, TH); c.fillRect(0, 96, TW, TH); c.fillRect(cx - 28, 0, 10, 48); c.fillRect(cx + 18, 0, 10, 48); c.fillRect(0, 0, 10, TH); c.fillRect(TW - 10, 0, 10, TH);
    pocket(c, cx, 56, 30, 20, shade(k[1], 0.7)); for (const s of [-1, 1]) dot(c, cx + s * 23, 48, 4, k[2]);
    c.fillStyle = '#cfd3d8'; c.fillRect(cx - 4, 50, 3, 18); c.fillStyle = '#2c63c9'; c.fillRect(cx + 2, 52, 3, 16); } },
  { id: 'mecanicien', name: 'Mécanicien', cols: ['#5f6b78', '#d8302b', '#2b2b33'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.05); c.fillStyle = shade(k[0], 0.7); c.fillRect(cx - 2, 0, 4, TH); for (let y = 4; y < TH; y += 5) { c.fillStyle = '#c0c4cc'; c.fillRect(cx - 3, y, 6, 2); }
    vcollar(c, cx, 18, shade(k[0], 1.15)); c.fillStyle = k[1]; c.beginPath(); c.ellipse(cx - 28, 30, 13, 8, 0, 0, 7); c.fill(); text(c, 'GARAGE', cx - 28, 30, 7, '#fff');
    for (let i = 0; i < 6; i++) { c.fillStyle = 'rgba(30,30,30,0.35)'; c.beginPath(); c.ellipse(rnd() * TW, 40 + rnd() * 80, 4 + rnd() * 6, 2 + rnd() * 3, rnd() * 3, 0, 7); c.fill(); }
    c.fillStyle = k[2]; c.fillRect(0, TH - 20, TW, 9); } },
  { id: 'costume', name: 'Costume cravate', cols: ['#2b2b33', '#ffffff', '#d8302b'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.beginPath(); c.moveTo(cx - 22, 0); c.lineTo(cx - 4, 70); c.lineTo(cx + 4, 70); c.lineTo(cx + 22, 0); c.fill();
    c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 5, 2); c.lineTo(cx + 5, 2); c.lineTo(cx + 4, 10); c.lineTo(cx + 8, 60); c.lineTo(cx, 68); c.lineTo(cx - 8, 60); c.lineTo(cx - 4, 10); c.fill();
    c.strokeStyle = shade(k[0], 1.6); c.lineWidth = 2; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 22, 0); c.lineTo(cx + s * 10, 44); c.lineTo(cx + s * 4, 70); c.stroke(); }
    buttons(c, cx - 8, 84, 112, 16, 3, shade(k[0], 1.6)); c.fillStyle = k[1]; c.fillRect(cx + 26, 34, 12, 4); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 58, 64, 6); } },
  { id: 'serveur', name: 'Serveur', cols: ['#ffffff', '#1b1b1f', '#7a1d1d'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(0, 20, cx - 20, TH); c.fillRect(cx + 20, 20, TW, TH);
    c.beginPath(); c.moveTo(cx - 34, 20); c.lineTo(cx - 6, 84); c.lineTo(cx - 20, 84); c.fill(); c.beginPath(); c.moveTo(cx + 34, 20); c.lineTo(cx + 6, 84); c.lineTo(cx + 20, 84); c.fill();
    c.fillStyle = k[1]; c.fillRect(cx - 20, 84, 40, TH);
    c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx, 8); c.lineTo(cx - 14, 2); c.lineTo(cx - 14, 14); c.fill(); c.beginPath(); c.moveTo(cx, 8); c.lineTo(cx + 14, 2); c.lineTo(cx + 14, 14); c.fill(); dot(c, cx, 8, 3, shade(k[2], 0.7));
    buttons(c, cx, 30, 80, 14, 2.5, k[0]); } },
  { id: 'prisonnier', name: 'Prisonnier', cols: ['#f08a24', '#1b1b1f'], draw(c, k) {
    fill(c, k[0], TW, TH); vcollar(c, cx, 18, shade(k[0], 0.8)); c.fillStyle = '#fff'; c.fillRect(cx + 18, 28, 36, 14); text(c, '1047', cx + 36, 35, 10, k[1]); text(c, 'PRISON', 0, 50, 15, k[1]); } },
  { id: 'voleur', name: 'Cambrioleur (rayé)', cols: ['#f2f2f2', '#1b1b1f'], draw(c, k) {
    fill(c, k[0], TW, TH); hstripes(c, TW, TH, k[1], 16, 8, 4); c.fillStyle = k[1]; c.beginPath(); c.ellipse(cx, 0, 24, 9, 0, 0, 7); c.fill(); },
    sleeve(c, k) { fill(c, k[0], 64, 64); hstripes(c, 64, 64, k[1], 16, 8, 4); } },
  { id: 'cowboy', name: 'Cowboy (gilet + foulard)', cols: ['#e8dcc0', '#7a4b2a', '#c4302a'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(0, 0, cx - 14, TH); c.fillRect(cx + 14, 0, TW, TH);
    c.fillStyle = k[0]; c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx - 14, 60); c.lineTo(cx - 14, 0); c.fill(); c.beginPath(); c.moveTo(cx + 30, 0); c.lineTo(cx + 14, 60); c.lineTo(cx + 14, 0); c.fill();
    stitch(c, cx - 14, 0, cx - 14, TH, 'rgba(240,220,180,0.9)'); stitch(c, cx + 14, 0, cx + 14, TH, 'rgba(240,220,180,0.9)');
    c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx, 30); c.lineTo(cx + 30, 0); c.fill(); for (let i = 0; i < 8; i++) dot(c, cx - 16 + rnd() * 32, 4 + rnd() * 14, 1.5, '#fff');
    c.fillStyle = shade(k[1], 0.7); c.fillRect(0, 0, 60, 24); c.fillRect(TW - 60, 0, 60, 24); belt(c, TW, TH - 18, '#4a2c16', '#c9ced4'); } },
  { id: 'sherif', name: 'Shérif', cols: ['#c9a86a', '#6b4a2a', '#e8c04a'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = shade(k[0], 0.8); c.fillRect(cx - 2, 0, 4, TH); buttons(c, cx + 6, 16, TH - 20, 20, 3, k[1]);
    for (const s of [-1, 1]) pocket(c, cx + s * 26, 26, 20, 18, k[1], k[1]); star(c, cx - 26, 20, 10, 4.5, k[2], 6); dot(c, cx - 26, 20, 2, shade(k[2], 0.7));
    vcollar(c, cx, 16, k[1]); belt(c, TW, TH - 20, k[1], '#c9ced4'); } },

  // ---- aventure, histoire, fantastique
  { id: 'pirate', name: 'Pirate (rayé + gilet)', cols: ['#f2efe6', '#c4302a', '#2b2b33', '#e8c04a'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH); hstripes(c, TW, TH, k[1], 14, 6, 6);
    c.fillStyle = k[2]; c.fillRect(0, 0, cx - 22, TH); c.fillRect(cx + 22, 0, TW, TH);
    c.fillStyle = k[1]; c.save(); c.translate(cx, TH - 22); c.rotate(-0.12); c.fillRect(-140, -6, 280, 14); c.restore(); c.fillRect(cx + 10, TH - 20, 10, 20);
    for (const s of [-1, 1]) buttons(c, cx + s * 28, 20, 80, 20, 3, k[3]); },
    sleeve(c, k) { fill(c, k[0], 64, 64); hstripes(c, 64, 64, k[1], 14, 6, 4); } },
  { id: 'capitaine', name: 'Capitaine pirate', cols: ['#8e1f22', '#e8c04a', '#f2efe6', '#2b2b33'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 20, 0); c.lineTo(cx - 8, 70); c.lineTo(cx + 8, 70); c.lineTo(cx + 20, 0); c.fill();
    for (let y = 6; y < 60; y += 8) { c.fillStyle = shade(k[2], 0.88); c.fillRect(cx - 10, y, 20, 3); }
    c.strokeStyle = k[1]; c.lineWidth = 3; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * 22, 0); c.lineTo(cx + s * 22, TH); c.stroke(); buttons(c, cx + s * 30, 14, TH - 10, 18, 3.5, k[1]); }
    c.fillStyle = k[3]; c.fillRect(0, 86, TW, 12); c.fillStyle = k[1]; c.fillRect(cx - 8, 84, 16, 16); c.fillStyle = k[3]; c.fillRect(cx - 4, 88, 8, 8);
    c.fillStyle = k[3]; c.save(); c.translate(cx, 50); c.rotate(0.6); c.fillRect(-90, -4, 180, 8); c.restore(); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 50, 64, 10); buttons(c, 20, 54, 60, 10, 2, k[2]); } },
  { id: 'loupgarou', name: 'Loup-garou (chemise déchirée)', cols: ['#6f4a2e', '#3f6fd8', '#4a2f1c'], draw(c, k) {
    fill(c, k[0], TW, TH); fur(c, 0, 0, TW, TH, shade(k[0], 0.7), 500, 6); fur(c, 0, 0, TW, TH, shade(k[0], 1.25), 200, 5);
    c.fillStyle = shade(k[0], 1.3); c.beginPath(); c.ellipse(cx, 50, 26, 30, 0, 0, 7); c.fill(); fur(c, cx - 22, 24, cx + 22, 76, shade(k[0], 1.05), 120, 5);
    c.fillStyle = k[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(cx - 30, 0); for (let y = 0; y < TH; y += 10) c.lineTo(cx - 34 - rnd() * 16, y); c.lineTo(0, TH); c.fill();
    c.beginPath(); c.moveTo(TW, 0); c.lineTo(cx + 30, 0); for (let y = 0; y < TH; y += 10) c.lineTo(cx + 34 + rnd() * 16, y); c.lineTo(TW, TH); c.fill();
    c.fillStyle = k[1]; c.beginPath(); c.moveTo(0, TH); for (let x = 0; x <= TW; x += 10) c.lineTo(x, TH - 8 - rnd() * 12); c.lineTo(TW, TH); c.fill(); },
    sleeve(c, k) { fill(c, k[0], 64, 64); fur(c, 0, 0, 64, 64, shade(k[0], 0.7), 140, 6); c.fillStyle = k[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(64, 0); for (let x = 64; x >= 0; x -= 8) c.lineTo(x, 12 + rnd() * 10); c.fill(); } },
  { id: 'vampire', name: 'Vampire', cols: ['#151519', '#9b1020', '#f2f2f2', '#e8c04a'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.beginPath(); c.moveTo(cx - 26, 0); c.lineTo(cx - 12, TH); c.lineTo(cx + 12, TH); c.lineTo(cx + 26, 0); c.fill();
    c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 12, 0); c.lineTo(cx, 30); c.lineTo(cx + 12, 0); c.fill();
    for (let y = 8; y < 28; y += 6) { c.fillStyle = shade(k[2], 0.85); c.fillRect(cx - 6, y, 12, 2); }
    dot(c, cx, 40, 6, k[3]); dot(c, cx, 40, 3, k[1]); buttons(c, cx, 56, TH - 8, 14, 2.5, k[3]);
    c.fillStyle = k[1]; c.fillRect(0, 0, 70, 30); c.fillRect(TW - 70, 0, 70, 30); c.fillStyle = k[0]; c.fillRect(0, 0, 60, 26); c.fillRect(TW - 60, 0, 60, 26); } },
  { id: 'squelette', name: 'Squelette', cols: ['#151519', '#f2efe2'], sleeves: 'longues', draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(cx - 4, 0, 8, TH - 20);
    for (let i = 0; i < 5; i++) { const y = 18 + i * 14, w = 44 - i * 4; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * (w / 2 + 2), y, w / 2, 4, s * 0.15, 0, 7); c.fill(); } }
    c.beginPath(); c.ellipse(cx, TH - 14, 26, 10, 0, 0, 7); c.fill(); c.fillStyle = k[0]; dot(c, cx - 10, TH - 14, 4, k[0]); dot(c, cx + 10, TH - 14, 4, k[0]);
    c.fillStyle = k[1]; c.fillRect(0, 0, 6, TH - 10); c.fillRect(TW - 6, 0, 6, TH - 10); for (let y = 10; y < TH - 10; y += 9) { c.fillRect(0, y, 10, 5); c.fillRect(TW - 10, y, 10, 5); } },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(28, 0, 8, 64); dot(c, 32, 4, 6, k[1]); dot(c, 32, 30, 5, k[1]); } },
  { id: 'zombie', name: 'Zombie', cols: ['#6a7d5a', '#3c4a6a', '#7a2a1a'], draw(c, k) {
    fill(c, k[1], TW, TH); noise(c, TW, TH, 0.08, 1200);
    for (let i = 0; i < 9; i++) { c.fillStyle = k[0]; c.beginPath(); const x = rnd() * TW, y = 20 + rnd() * 90; for (let j = 0; j < 7; j++) { const a = j / 7 * 6.28, r = 6 + rnd() * 8; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); }
    for (let i = 0; i < 7; i++) { c.fillStyle = 'rgba(120,40,20,0.5)'; c.beginPath(); c.ellipse(rnd() * TW, rnd() * TH, 5, 3, rnd() * 3, 0, 7); c.fill(); }
    c.fillStyle = k[0]; c.beginPath(); c.moveTo(0, TH); for (let x = 0; x <= TW; x += 8) c.lineTo(x, TH - 6 - rnd() * 16); c.lineTo(TW, TH); c.fill(); vcollar(c, cx, 22, k[0]); },
    sleeve(c, k) { fill(c, k[1], 64, 64); c.fillStyle = k[0]; c.beginPath(); c.moveTo(0, 64); for (let x = 0; x <= 64; x += 8) c.lineTo(x, 30 + rnd() * 16); c.lineTo(64, 64); c.fill(); } },
  { id: 'momie', name: 'Momie', cols: ['#e3d6b4', '#50381e'], draw(c, k) { bandages(c, TW, TH, k[0], k[1]); }, sleeve(c, k) { bandages(c, 64, 64, k[0], k[1]); } },
  { id: 'ninja', name: 'Ninja', cols: ['#1b1b22', '#b3261e', '#3a3a46'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.04); c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx + 10, 90); c.lineTo(cx + 22, 90); c.lineTo(cx - 18, 0); c.fill();
    c.fillStyle = k[1]; c.fillRect(0, TH - 28, TW, 12); c.fillRect(cx + 10, TH - 18, 8, 18);
    c.strokeStyle = '#6b4a2a'; c.lineWidth = 4; c.beginPath(); c.moveTo(20, 10); c.lineTo(110, 110); c.stroke(); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[2]; for (let y = 40; y < 64; y += 7) c.fillRect(0, y, 64, 3); } },
  { id: 'romain', name: 'Soldat romain', cols: ['#c9ced4', '#b3261e', '#e8c04a', '#6b3c22'], sleeves: 'sans', draw(c, k) {
    fill(c, k[1], TW, TH); c.fillStyle = k[0]; c.fillRect(0, 26, TW, 84);
    for (let y = 30; y < 110; y += 12) { c.fillStyle = shade(k[0], 0.75); c.fillRect(0, y + 9, TW, 3); for (let x = 6; x < TW; x += 24) dot(c, x, y + 5, 1.5, k[2]); }
    c.fillStyle = k[0]; c.fillRect(cx - 50, 0, 18, 30); c.fillRect(cx + 32, 0, 18, 30); c.fillStyle = k[3]; c.fillRect(0, 110, TW, 8);
    for (let x = cx - 40; x < cx + 40; x += 10) { c.fillStyle = k[3]; c.fillRect(x, 118, 6, 10); dot(c, x + 3, 126, 2, k[2]); } },
    sleeve(c, k) { fill(c, k[1], 64, 64); } },
  { id: 'roi', name: 'Roi (manteau d\'hermine)', cols: ['#7a1d6b', '#f4f1ea', '#e8c04a', '#1b1b1f'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.beginPath(); c.ellipse(cx, 0, 90, 26, 0, 0, 7); c.fill(); c.fillRect(0, 0, 60, 26); c.fillRect(TW - 60, 0, 60, 26);
    for (let x = 0; x < TW; x += 16) { c.fillStyle = k[3]; c.fillRect(x + 6, 6 + (x % 32 ? 6 : 0), 3, 6); }
    c.fillStyle = k[1]; c.fillRect(cx - 12, 20, 24, TH); for (let y = 30; y < TH; y += 18) { c.fillStyle = k[3]; c.fillRect(cx - 2, y, 3, 6); }
    c.fillStyle = k[2]; c.fillRect(cx - 34, 30, 4, TH); c.fillRect(cx + 30, 30, 4, TH); dot(c, cx, 34, 7, k[2]); dot(c, cx, 34, 3, '#d8302b'); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 50, 64, 14); c.fillStyle = k[3]; for (let x = 4; x < 64; x += 14) c.fillRect(x, 54, 3, 5); } },
  { id: 'sorcier', name: 'Sorcier (robe étoilée)', cols: ['#2a2f7a', '#f5d73a', '#c9ced4'], draw(c, k) {
    fill(c, k[0], TW, TH); for (let i = 0; i < 18; i++) star(c, rnd() * TW, rnd() * TH, 6, 2.6, k[1]); for (let i = 0; i < 10; i++) { c.fillStyle = k[1]; c.beginPath(); const x = rnd() * TW, y = rnd() * TH; c.arc(x, y, 6, 0.5, 5.2); c.arc(x + 3, y - 1, 5, 5.0, 0.7, true); c.fill(); }
    c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 10, 0); c.lineTo(cx, TH); c.lineTo(cx + 10, 0); c.fill(); c.fillStyle = shade(k[0], 0.7); c.fillRect(0, TH - 26, TW, 7); },
    sleeve(c, k) { fill(c, k[0], 64, 64); for (let i = 0; i < 4; i++) star(c, rnd() * 64, rnd() * 64, 5, 2, k[1]); }, shape: { arm: 115 } },
  { id: 'princesse', name: 'Princesse (corsage)', cols: ['#e46aa8', '#f4c9de', '#e8c04a'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.beginPath(); c.ellipse(cx, 0, 40, 18, 0, 0, 7); c.fill();
    c.strokeStyle = k[1]; c.lineWidth = 2; for (let y = 34; y < 100; y += 10) { c.beginPath(); c.moveTo(cx - 8, y); c.lineTo(cx + 8, y + 6); c.moveTo(cx + 8, y); c.lineTo(cx - 8, y + 6); c.stroke(); }
    c.fillStyle = k[2]; for (let x = cx - 36; x <= cx + 36; x += 12) dot(c, x, 18, 2.5, k[2]); c.fillStyle = shade(k[0], 0.8); c.fillRect(0, TH - 14, TW, 6); },
    sleeve(c, k) { fill(c, k[1], 64, 64); } },
  { id: 'explorateur', name: 'Explorateur (safari)', cols: ['#d8c79a', '#8a6a3a', '#3fa34d'], sleeves: 'courtes', draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.05); c.fillStyle = shade(k[0], 0.8); c.fillRect(cx - 2, 0, 4, TH); buttons(c, cx + 6, 14, TH, 20, 3, k[1]);
    for (const s of [-1, 1]) { pocket(c, cx + s * 28, 24, 22, 20, k[1], shade(k[0], 0.8)); pocket(c, cx + s * 30, 76, 24, 22, k[1], shade(k[0], 0.8)); }
    vcollar(c, cx, 22, shade(k[0], 0.9)); c.fillStyle = k[2]; c.beginPath(); c.moveTo(cx - 16, 0); c.lineTo(cx, 16); c.lineTo(cx + 16, 0); c.fill(); } },
  { id: 'astronaute', name: 'Astronaute', cols: ['#eef0f3', '#2c63c9', '#d8302b', '#8a919b'], draw(c, k) {
    fill(c, k[0], TW, TH); noise(c, TW, TH, 0.03); c.fillStyle = k[3]; c.fillRect(cx - 26, 40, 52, 34); c.fillStyle = shade(k[3], 0.7);
    for (let i = 0; i < 4; i++) { c.fillRect(cx - 20 + i * 11, 46, 7, 7); } dot(c, cx - 14, 64, 4, k[2]); dot(c, cx, 64, 4, '#3fa34d'); dot(c, cx + 14, 64, 4, k[1]);
    c.fillStyle = k[1]; c.beginPath(); c.arc(cx - 34, 22, 8, 0, 7); c.fill(); star(c, cx - 34, 22, 4, 2, '#fff'); c.fillStyle = k[2]; c.fillRect(cx + 26, 16, 18, 10);
    c.fillStyle = k[3]; c.fillRect(0, 4, 54, TH - 30); c.fillRect(TW - 54, 4, 54, TH - 30); c.fillStyle = shade(k[3], 0.8); c.fillRect(0, 20, 54, 4); c.fillRect(TW - 54, 20, 54, 4);
    c.fillStyle = shade(k[0], 0.85); c.fillRect(0, TH - 16, TW, 8); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 10, 64, 5); c.fillStyle = shade(k[0], 0.8); c.fillRect(0, 54, 64, 10); }, shape: { w: 104, d: 108, arm: 112 } },
  { id: 'plongeur', name: 'Plongeur', cols: ['#1b1b22', '#f0a11c', '#59c3e6'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.beginPath(); c.moveTo(cx - 40, 0); c.lineTo(cx, 50); c.lineTo(cx + 40, 0); c.fill(); c.fillStyle = k[0]; c.beginPath(); c.moveTo(cx - 30, 0); c.lineTo(cx, 38); c.lineTo(cx + 30, 0); c.fill();
    c.fillStyle = k[2]; c.fillRect(0, 70, TW, 5); c.fillStyle = '#8a919b'; c.fillRect(cx - 50, 0, 6, TH); c.fillRect(cx + 44, 0, 6, TH);
    c.fillStyle = '#c9ced4'; c.fillRect(TW - 30, 10, 30, 100); c.fillRect(0, 10, 30, 100); c.fillStyle = k[1]; c.fillRect(TW - 30, 10, 30, 10); c.fillRect(0, 10, 30, 10); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[2]; c.fillRect(0, 26, 64, 4); } },
  { id: 'ski', name: 'Anorak de ski', cols: ['#d8302b', '#f2f2f2', '#1e3a7a'], draw(c, k) {
    fill(c, k[0], TW, TH); for (let y = 16; y < TH; y += 16) { c.fillStyle = shade(k[0], 0.86); c.fillRect(0, y, TW, 2); }
    c.fillStyle = k[1]; c.fillRect(0, 40, TW, 14); c.fillStyle = k[2]; c.fillRect(0, 54, TW, 6);
    c.fillStyle = '#c9ced4'; c.fillRect(cx - 1.5, 0, 3, TH); c.fillStyle = shade(k[0], 0.7); c.fillRect(cx - 30, 0, 60, 10); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; c.fillRect(0, 20, 64, 8); c.fillStyle = k[2]; c.fillRect(0, 28, 64, 3); }, shape: { w: 106, d: 110, arm: 114 } },
  { id: 'fermier', name: 'Fermier (salopette + carreaux)', cols: ['#3f6fd8', '#c4302a', '#f2efe6'], draw(c, k) {
    plaid(c, TW, TH, k[1], shade(k[1], 0.5), k[2], 16); c.fillStyle = k[0];
    c.fillRect(cx - 32, 48, 64, TH); c.fillRect(0, 98, TW, TH); c.fillRect(cx - 30, 0, 10, 52); c.fillRect(cx + 20, 0, 10, 52); c.fillRect(0, 0, 10, TH); c.fillRect(TW - 10, 0, 10, TH);
    stitch(c, cx - 28, 52, cx + 28, 52); pocket(c, cx, 60, 26, 18, shade(k[0], 0.7)); for (const s of [-1, 1]) dot(c, cx + s * 25, 52, 4, '#e8c04a'); },
    sleeve(c, k) { plaid(c, 64, 64, k[1], shade(k[1], 0.5), k[2], 16); } },
  { id: 'sport', name: 'Survêtement (veste)', cols: ['#1e3a7a', '#ffffff', '#d8302b'], draw(c, k) {
    fill(c, k[0], TW, TH); c.fillStyle = k[1]; c.fillRect(cx - 1.5, 0, 3, TH); for (const s of [-1, 1]) for (const d of [8, 14]) c.fillRect(cx + s * d - 1.5, 0, 3, 40);
    c.fillStyle = k[2]; c.fillRect(cx + 20, 24, 14, 10); c.fillStyle = shade(k[0], 0.8); c.fillRect(0, TH - 12, TW, 12); c.fillRect(cx - 22, 0, 44, 8); },
    sleeve(c, k) { fill(c, k[0], 64, 64); c.fillStyle = k[1]; for (const x of [6, 12, 18]) c.fillRect(x, 0, 3, 64); c.fillStyle = shade(k[0], 0.8); c.fillRect(0, 56, 64, 8); } },
];

// ----------------------------------------------------------------------------- BAS
// draw(c, k, L) dessine UNE jambe 128x128 (voir le plan en haut) ; legwear : 'pantalon' | 'bottes' | 'jupe'
// cut : % de la jambe (depuis la hanche) au-dela duquel la jambe est nue (short) ; shape : { leg, skirtLen, skirtFlare }
const L1 = 128, lc = 64;
export const BOTTOMS = [
  { id: 'jean', name: 'Jean', cols: ['#4f73ad', '#f0b44a'], draw(c, k) {
    const g = c.createLinearGradient(0, 0, 0, L1); g.addColorStop(0, shade(k[0], 0.75)); g.addColorStop(0.55, k[0]); g.addColorStop(1, shade(k[0], 0.7)); c.fillStyle = g; c.fillRect(0, 0, L1, L1);
    for (let y = 0; y < L1; y += 2) { c.fillStyle = 'rgba(255,255,255,0.05)'; c.fillRect(0, y, L1, 1); } noise(c, L1, L1, 0.07, 500);
    const st = k[1] + 'e6'; stitch(c, 30, 0, 30, L1, st); stitch(c, 98, 0, 98, L1, st); stitch(c, lc - 14, 12, lc + 10, 26, st); stitch(c, lc + 16, 10, lc + 16, 26, st); } },
  { id: 'short', name: 'Short', cols: ['#c9b48a', '#5a4628'], cut: 42, draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = shade(k[0], 0.84); c.fillRect(0, 47, L1, 5); stitch(c, 0, 44, L1, 44, k[1]); } },
  { id: 'cargo', name: 'Cargo', cols: ['#7a7550', '#6a6645'], draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.06, 500);
    for (const x of [32]) { c.fillStyle = k[1]; c.fillRect(x - 13, 44, 26, 28); c.fillStyle = shade(k[1], 0.85); c.fillRect(x - 14, 42, 28, 8); stitch(c, x - 13, 72, x + 13, 72, 'rgba(40,35,20,0.8)'); }
    stitch(c, 0, 12, L1, 12, 'rgba(40,35,20,0.6)'); } },
  { id: 'jogging', name: 'Jogging', cols: ['#1e3a7a', '#ffffff'], draw(c, k) {
    fill(c, k[0], L1, L1); c.fillStyle = k[1]; for (const d of [-7, 0, 7]) c.fillRect(32 + d - 1.5, 0, 3, L1); c.fillStyle = shade(k[0], 0.76); c.fillRect(0, L1 - 12, L1, 12); } },
  { id: 'ecossais', name: 'Écossais', cols: ['#1f5e2e', '#0e2a5c', '#e0302a'], draw(c, k) { plaid(c, L1, L1, k[0], k[1], k[2], 16); } },
  { id: 'treillis', name: 'Treillis', cols: ['#6b7a3a', '#4a5a2a', '#8a7a4a', '#2f3520'], draw(c, k) {
    fill(c, k[0], L1, L1); blobs(c, L1, L1, [k[1], k[2], k[3], shade(k[0], 1.15)], 26, 6, 13);
    c.strokeStyle = k[3]; c.lineWidth = 2; c.strokeRect(20, 46, 24, 26); } },
  { id: 'chevalier', name: 'Chevalier (mailles + genouillères)', cols: ['#8d939b', '#e4e7eb'], draw(c, k) {
    chain(c, L1, L1, k[0]); const g = c.createRadialGradient(lc, 62, 2, lc, 62, 18); g.addColorStop(0, k[1]); g.addColorStop(1, shade(k[0], 0.9)); c.fillStyle = g; c.beginPath(); c.ellipse(lc, 62, 17, 14, 0, 0, 7); c.fill(); } },
  { id: 'pyjama', name: 'Pyjama rayé', cols: ['#eaf2ff', '#6f9be0'], draw(c, k) { fill(c, k[0], L1, L1); vstripes(c, L1, L1, k[1], 12, 5); c.fillStyle = shade(k[1], 0.9); c.fillRect(0, L1 - 8, L1, 8); } },

  { id: 'police', name: 'Police (bande)', cols: ['#1e2f5e', '#8fb3dd'], draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(30, 0, 5, L1); c.fillStyle = shade(k[0], 0.7); c.fillRect(22, 50, 20, 22); stitch(c, lc - 10, 10, lc + 4, 22, 'rgba(255,255,255,0.3)'); } },
  { id: 'gendarme', name: 'Gendarme', cols: ['#1c2541', '#3f6fd8'], legwear: 'bottes', draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(28, 0, 3, L1); c.fillRect(34, 0, 3, L1); } },
  { id: 'pompier', name: 'Pompier', cols: ['#1a2233', '#e8e14a', '#d0d4da'], draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.04, 400); for (const y of [70, 100]) { c.fillStyle = k[1]; c.fillRect(0, y, L1, 6); c.fillStyle = k[2]; c.fillRect(0, y + 6, L1, 3); } c.fillStyle = shade(k[0], 1.4); c.fillRect(18, 30, 26, 24); } },
  { id: 'militaire', name: 'Militaire (désert)', cols: ['#c8b48a', '#a48e62', '#7c6a46', '#4a3a26'], legwear: 'bottes', draw(c, k) {
    fill(c, k[0], L1, L1); blobs(c, L1, L1, [k[1], k[2], shade(k[0], 1.08)], 22, 6, 12); c.fillStyle = k[3]; c.fillRect(18, 44, 28, 26); c.fillStyle = shade(k[3], 1.3); c.fillRect(18, 44, 28, 6); } },
  { id: 'blanc', name: 'Pantalon blanc (médical)', cols: ['#f7f9fb', '#d6dade'], draw(c, k) { fill(c, k[0], L1, L1); stitch(c, 32, 0, 32, L1, k[1]); } },
  { id: 'medical', name: 'Pantalon de bloc', cols: ['#7fc4d9', '#6ca7b8'], draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(20, 46, 22, 20); c.fillRect(0, L1 - 8, L1, 8); } },
  { id: 'costume', name: 'Pantalon de costume', cols: ['#2b2b33', '#363640'], draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(lc - 1, 6, 2, L1); stitch(c, 32, 0, 32, L1, 'rgba(255,255,255,0.12)'); } },
  { id: 'salopette', name: 'Ouvrier (genouillères)', cols: ['#f0a11c', '#3a3a3a'], draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.05, 400); c.fillStyle = k[1]; c.beginPath(); c.roundRect(lc - 15, 52, 30, 24, 6); c.fill(); c.fillStyle = shade(k[0], 0.8); c.fillRect(22, 30, 20, 30); c.fillStyle = '#c0c4cc'; c.fillRect(26, 26, 4, 10); } },
  { id: 'prisonnier', name: 'Prisonnier', cols: ['#f08a24', '#b4671b'], draw(c, k) { fill(c, k[0], L1, L1); stitch(c, 32, 0, 32, L1, k[1]); } },
  { id: 'voleur', name: 'Cambrioleur (rayé)', cols: ['#f2f2f2', '#1b1b1f'], draw(c, k) { fill(c, k[0], L1, L1); hstripes(c, L1, L1, k[1], 16, 8, 4); } },
  { id: 'cowboy', name: 'Cowboy (jambières de cuir)', cols: ['#4f73ad', '#7a4b2a', '#e8dcc0'], legwear: 'bottes', draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.06, 400); c.fillStyle = k[1]; c.fillRect(4, 0, 84, L1);
    c.fillStyle = k[2]; for (let y = 6; y < L1; y += 8) { c.fillRect(2, y, 6, 2); c.fillRect(84, y, 6, 2); } stitch(c, 10, 0, 10, L1, 'rgba(240,220,180,0.8)'); } },
  { id: 'pirate', name: 'Pirate (déchiré)', cols: ['#7a5a3a', '#5b4430'], draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.06, 500); c.clearRect(0, 70, L1, L1);
    c.fillStyle = k[0]; c.beginPath(); c.moveTo(0, 60); for (let x = 0; x <= L1; x += 10) c.lineTo(x, 66 + rnd() * 18); c.lineTo(L1, 60); c.fill();
    c.fillStyle = k[1]; c.fillRect(44, 22, 16, 14); stitch(c, 44, 22, 60, 36, 'rgba(240,220,180,0.8)'); } },
  { id: 'loupgarou', name: 'Loup-garou (poils + short déchiré)', cols: ['#6f4a2e', '#3f6fd8'], draw(c, k) {
    fill(c, k[0], L1, L1); fur(c, 0, 0, L1, L1, shade(k[0], 0.7), 340, 7); fur(c, 0, 0, L1, L1, shade(k[0], 1.25), 120, 6);
    c.fillStyle = k[1]; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 40); for (let x = 0; x <= L1; x += 8) c.lineTo(x, 40 + rnd() * 18); c.lineTo(L1, 0); c.fill(); } },
  { id: 'squelette', name: 'Squelette', cols: ['#151519', '#f2efe2'], draw(c, k) {
    fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(lc - 5, 6, 10, 50); c.fillRect(lc - 4, 70, 8, 56);
    for (const y of [6, 56, 70, 124]) { dot(c, lc - 5, y, 6, k[1]); dot(c, lc + 5, y, 6, k[1]); } } },
  { id: 'zombie', name: 'Zombie', cols: ['#6a5a3a', '#6a7d5a'], draw(c, k) {
    fill(c, k[0], L1, L1); noise(c, L1, L1, 0.08, 600); c.clearRect(0, 80, L1, L1);
    c.fillStyle = k[0]; c.beginPath(); c.moveTo(0, 70); for (let x = 0; x <= L1; x += 8) c.lineTo(x, 76 + rnd() * 18); c.lineTo(L1, 70); c.fill();
    for (let i = 0; i < 3; i++) { c.fillStyle = k[1]; c.beginPath(); c.ellipse(rnd() * L1, 20 + rnd() * 40, 7, 5, rnd() * 3, 0, 7); c.fill(); } }, skin: '#7f9a6a' },
  { id: 'momie', name: 'Momie', cols: ['#e3d6b4', '#50381e'], draw(c, k) { bandages(c, L1, L1, k[0], k[1]); } },
  { id: 'ninja', name: 'Ninja', cols: ['#1b1b22', '#3a3a46'], draw(c, k) { fill(c, k[0], L1, L1); noise(c, L1, L1, 0.04, 300); c.fillStyle = k[1]; for (let y = 92; y < L1; y += 7) { c.save(); c.translate(0, y); c.rotate(0.08); c.fillRect(-4, 0, L1 + 8, 3); c.restore(); } } },
  { id: 'romain', name: 'Soldat romain (lanières)', cols: ['#b3261e', '#6b3c22', '#e8c04a'], draw(c, k) {
    fill(c, k[0], L1, L1); c.clearRect(0, 40, L1, L1); for (let x = 0; x < L1; x += 12) { c.fillStyle = k[1]; c.fillRect(x, 6, 8, 34); dot(c, x + 4, 36, 2, k[2]); }
    c.strokeStyle = k[1]; c.lineWidth = 2.5; for (let y = 96; y < L1; y += 7) { c.beginPath(); c.moveTo(0, y); c.lineTo(L1, y + 5); c.stroke(); } } },
  { id: 'collants', name: 'Collants royaux', cols: ['#f4f1ea', '#7a1d6b', '#e8c04a'], draw(c, k) {
    fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.beginPath(); c.moveTo(0, 0); for (let x = 0; x <= L1; x += 16) { c.lineTo(x, 34); c.lineTo(x + 8, 26); } c.lineTo(L1, 0); c.fill(); for (let x = 0; x < L1; x += 16) dot(c, x, 34, 2.5, k[2]); } },
  { id: 'robe_sorcier', name: 'Robe de sorcier', cols: ['#2a2f7a', '#f5d73a'], legwear: 'jupe', shape: { skirtLen: 230, skirtFlare: 105 }, draw(c, k) { fill(c, k[0], L1, L1); for (let i = 0; i < 8; i++) star(c, rnd() * L1, rnd() * L1, 5, 2, k[1]); } },
  { id: 'robe', name: 'Jupe longue de princesse', cols: ['#e46aa8', '#f4c9de'], legwear: 'jupe', shape: { skirtLen: 220, skirtFlare: 120 }, draw(c, k) { fill(c, k[0], L1, L1); for (let x = 0; x < L1; x += 16) { c.fillStyle = shade(k[0], 0.9); c.fillRect(x, 0, 4, L1); } c.fillStyle = k[1]; c.fillRect(0, L1 - 10, L1, 10); } },
  { id: 'safari', name: 'Short safari', cols: ['#d8c79a', '#f2efe6'], draw(c, k) {
    fill(c, k[0], L1, L1); c.clearRect(0, 50, L1, 40); pocket(c, 30, 18, 20, 18, shade(k[0], 0.7), shade(k[0], 0.8)); c.fillStyle = k[1]; c.fillRect(0, 90, L1, L1); c.fillStyle = shade(k[1], 0.85); c.fillRect(0, 90, L1, 5); } },
  { id: 'astronaute', name: 'Astronaute', cols: ['#eef0f3', '#2c63c9', '#8a919b'], legwear: 'bottes', shape: { leg: 108 }, draw(c, k) {
    fill(c, k[0], L1, L1); c.fillStyle = k[2]; c.fillRect(0, 54, L1, 6); c.fillStyle = k[1]; c.fillRect(30, 0, 4, 54); c.fillStyle = shade(k[0], 0.85); c.fillRect(20, 20, 22, 22); } },
  { id: 'plongeur', name: 'Plongeur', cols: ['#1b1b22', '#59c3e6'], draw(c, k) { fill(c, k[0], L1, L1); c.fillStyle = k[1]; c.fillRect(30, 0, 4, L1); c.fillRect(0, 54, L1, 3); } },
  { id: 'ski', name: 'Pantalon de ski', cols: ['#1e3a7a', '#d8302b'], shape: { leg: 106 }, draw(c, k) { fill(c, k[0], L1, L1); for (let y = 12; y < L1; y += 16) { c.fillStyle = shade(k[0], 0.86); c.fillRect(0, y, L1, 2); } c.fillStyle = k[1]; c.fillRect(28, 0, 8, L1); } },
];

// ----------------------------------------------------------------------------- creations de l'editeur
// { id, kind: 'haut'|'bas', name, base (id du modele), cols, paint (dataURL), bump (dataURL), relief, auto,
//   sleeves, sleeveColor, cut, legwear, shape: { w, d, arm, leg, skirtLen, skirtFlare } }
export function loadClothes() { return { ...CLOTHES_SAVED, ...JSON.parse(localStorage.getItem(CLOTHES_KEY) || '{}') }; }
let CUSTOM = loadClothes();
export function reloadClothes() { CUSTOM = loadClothes(); refreshOptions(); }
export function saveClothes(all) {
  const mine = {}; for (const [id, v] of Object.entries(all)) if (JSON.stringify(v) !== JSON.stringify(CLOTHES_SAVED[id])) mine[id] = v;
  localStorage.setItem(CLOTHES_KEY, JSON.stringify(mine)); CUSTOM = { ...all }; refreshOptions();
}
export const customClothes = () => CUSTOM;
export const presetOf = (kind, id) => (kind === 'haut' ? TOPS : BOTTOMS).find((p) => p.id === id);
// un vetement complet (modele ou creation), avec ses valeurs par defaut
export function clothing(kind, id) {
  if (!id || id === 'none') return null;
  const own = CUSTOM[id];
  if (own && own.kind === kind) {
    const base = presetOf(kind, own.base);
    return { ...defaults(kind, base), ...own, base: own.base, custom: true, shape: { ...defaults(kind, base).shape, ...own.shape } };
  }
  const p = presetOf(kind, id);
  return p ? { ...defaults(kind, p), id, name: p.name, base: id } : null;
}
function defaults(kind, p) {
  return kind === 'haut'
    ? { cols: [...(p?.cols || ['#f2f2f2'])], relief: 1.2, auto: 100, sleeves: p?.sleeves || 'longues', sleeveColor: '', shape: { w: 100, d: 100, arm: 100, ...p?.shape } }
    : { cols: [...(p?.cols || ['#2b2b33'])], relief: 1.2, auto: 100, cut: p?.cut || 0, legwear: p?.legwear || 'pantalon', shape: { leg: 100, skirtLen: 100, skirtFlare: 100, ...p?.shape } };
}
// couleurs choisies dans le createur de figurine (look.topCols / look.bottomCols) par-dessus celles du vetement
export function wornClothing(kind, id, cols) {
  const it = clothing(kind, id); if (!it) return null;
  if (cols?.length) it.cols = it.cols.map((c, i) => cols[i] || c);
  return it;
}

// listes pour le createur : [id, nom] (tableaux mis a jour sur place quand les creations changent)
export const TOP_OPTS = [], BOTTOM_OPTS = [];
export function refreshOptions() {
  TOP_OPTS.splice(0, TOP_OPTS.length, ['none', 'Motif simple'], ...TOPS.map((p) => [p.id, p.name]), ...Object.values(CUSTOM).filter((c) => c.kind === 'haut').map((c) => [c.id, '★ ' + c.name]));
  BOTTOM_OPTS.splice(0, BOTTOM_OPTS.length, ['none', 'Couleur unie'], ...BOTTOMS.map((p) => [p.id, p.name]), ...Object.values(CUSTOM).filter((c) => c.kind === 'bas').map((c) => [c.id, '★ ' + c.name]));
}

// ----------------------------------------------------------------------------- calques peints (images)
// pendant la peinture dans l'editeur, les calques sont des canvas vivants (LIVE[id] = { paint, bump })
export const LIVE = {};
const IMGS = new Map();
function layer(url, onLoad) {
  if (!url) return null;
  let e = IMGS.get(url);
  if (!e) { e = { img: new Image(), ok: false, wait: [] }; IMGS.set(url, e); e.img.onload = () => { e.ok = true; for (const f of e.wait.splice(0)) f(); }; e.img.src = url; }
  if (e.ok) return e.img;
  if (onLoad) e.wait.push(onLoad);
  return null;
}
const hashSeed = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 2147483646; return h + 1; };

// ----------------------------------------------------------------------------- rendu dans les canvas
// cv = { torso, sleeve, legs } (couleur) et bump = { torso, sleeve, legs } (relief) ; renvoie true si tout est pret
// (sinon onLate() est appele quand les calques peints sont charges)
export function drawTop(item, L, cv, bump, onLate) {
  const p = presetOf('haut', item.base);
  const k = item.cols;
  let ready = true;
  // torse
  const t = cv.torso.getContext('2d'); cv.torso.width = TW; cv.torso.height = TH;
  seed = hashSeed(item.base); if (p) p.draw(t, k, L); else fill(t, k[0], TW, TH);
  const paint = LIVE[item.id]?.paint || layer(item.paint, onLate); if (item.paint && !paint) ready = false;
  if (paint) t.drawImage(paint, 0, 0, TW, TH, 0, 0, TW, TH);
  t.fillStyle = 'rgba(0,0,0,0.10)'; t.fillRect(0, TH - 5, TW, 5);
  // manches : une manche dessinee puis recopiee en miroir ; longueur = peau en dessous de la coupe
  const s = cv.sleeve.getContext('2d'); cv.sleeve.width = SW; cv.sleeve.height = SH;
  const one = document.createElement('canvas'); one.width = 64; one.height = 64; const o = one.getContext('2d');
  seed = hashSeed(item.base + 's');
  if (item.sleeveColor) fill(o, item.sleeveColor, 64, 64); else if (p?.sleeve) p.sleeve(o, k, L); else fill(o, avgColor(t, TW, TH), 64, 64);
  const cut = item.sleeves === 'sans' ? 0 : item.sleeves === 'courtes' ? 26 : 64;
  if (cut < 64) { o.fillStyle = L.skin; o.fillRect(0, cut, 64, 64 - cut); if (cut) { o.fillStyle = 'rgba(0,0,0,0.12)'; o.fillRect(0, cut - 3, 64, 3); } }
  mirrorHalves(s, one, 64, 64);
  if (paint && paint.height > TH) s.drawImage(paint, 0, TH, SW, SH, 0, 0, SW, SH);   // manches peintes : sous le torse dans le calque
  emboss(cv.torso, item, 0, TW, TH, onLate);
  emboss(cv.sleeve, item, TH, SW, SH, onLate);
  reliefOf(bump.torso, cv.torso, item, 0, TH, onLate);
  reliefOf(bump.sleeve, cv.sleeve, item, TH, SH, onLate);
  return ready;
}
export function drawBottom(item, L, cv, bump, onLate) {
  const p = presetOf('bas', item.base);
  const k = item.cols;
  let ready = true;
  const one = document.createElement('canvas'); one.width = 128; one.height = 128; const o = one.getContext('2d');
  seed = hashSeed(item.base); if (p) p.draw(o, k, L); else fill(o, k[0], 128, 128);
  // jambe nue sous la coupe (short) : la peau passe dessous ce qui est transparent
  const skin = p?.skin || L.skin;
  o.globalCompositeOperation = 'destination-over'; o.fillStyle = skin; o.fillRect(0, 0, 128, 128); o.globalCompositeOperation = 'source-over';
  if (item.cut) { const y = Math.round(item.cut / 100 * 128); o.fillStyle = skin; o.fillRect(0, y, 128, 128 - y); o.fillStyle = 'rgba(0,0,0,0.12)'; o.fillRect(0, y - 3, 128, 3); }
  const c = cv.legs.getContext('2d'); cv.legs.width = LW; cv.legs.height = LH;
  mirrorHalves(c, one, 128, 128);
  const paint = LIVE[item.id]?.paint || layer(item.paint, onLate); if (item.paint && !paint) ready = false;
  if (paint) c.drawImage(paint, 0, 0, LW, LH, 0, 0, LW, LH);
  emboss(cv.legs, item, 0, LW, LH, onLate);
  reliefOf(bump.legs, cv.legs, item, 0, LH, onLate);
  return ready;
}
function mirrorHalves(c, one, w, h) {
  c.drawImage(one, 0, 0, w, h);
  c.save(); c.translate(2 * w, 0); c.scale(-1, 1); c.drawImage(one, 0, 0, w, h); c.restore();
}
// relief : le motif en niveaux de gris (part « auto ») + le calque de relief peint (blanc = bosse, noir = creux)
function reliefOf(out, src, item, y0, h, onLate) {
  out.width = src.width; out.height = src.height; const c = out.getContext('2d');
  c.fillStyle = '#808080'; c.fillRect(0, 0, out.width, out.height);
  c.globalAlpha = (item.auto ?? 100) / 100; c.filter = 'grayscale(1)'; c.drawImage(src, 0, 0); c.filter = 'none'; c.globalAlpha = 1;
  const b = LIVE[item.id]?.bump || layer(item.bump, onLate);
  if (b && b.height >= y0 + h) c.drawImage(b, 0, y0, out.width, h, 0, 0, out.width, out.height);
}
// relief peint, visible malgre l'ombrage en 3 tons : lumiere venant d'en haut a gauche, peinte dans la couleur
// (blanc du calque = bosse : bord haut eclaire, bord bas dans l'ombre ; noir = creux, l'inverse)
function emboss(canvas, item, y0, w0, h0, onLate) {
  const b = LIVE[item.id]?.bump || layer(item.bump, onLate);
  const k = (item.relief ?? 1.2) / 1.2;
  if (!b || !k || b.height < y0 + h0) return;
  const w = canvas.width, h = canvas.height;
  const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h; const t = tmp.getContext('2d');
  t.fillStyle = '#808080'; t.fillRect(0, 0, w, h); t.drawImage(b, 0, y0, w0, h0, 0, 0, w, h);
  const H = t.getImageData(0, 0, w, h).data, c = canvas.getContext('2d'), img = c.getImageData(0, 0, w, h), d = img.data;
  const at = (x, y) => H[((Math.min(h - 1, Math.max(0, y))) * w + ((x + w) % w)) * 4];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, v = H[i];
    const slope = (at(x - 1, y - 1) + at(x, y - 1) - at(x + 1, y + 1) - at(x, y + 1)) * 0.9 * k;
    if (!slope && v === 128) continue;
    const add = slope + (v - 128) * 0.12 * k;
    for (let q = 0; q < 3; q++) d[i + q] = Math.max(0, Math.min(255, d[i + q] + add));
  }
  c.putImageData(img, 0, 0);
}
// sculpture de la creation (calques vivants de l'editeur, sinon la liste enregistree)
export function sculptData(item) {
  const L = LIVE[item.id]?.sculpt;
  if (L && Object.keys(L).length) return L;
  return item.sculpt && Object.keys(item.sculpt).length ? item.sculpt : null;
}
function avgColor(c, w, h) {
  const d = c.getImageData(0, 0, w, h).data; let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4 * 37) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  const hx = (v) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hx(r)}${hx(g)}${hx(b)}`;
}
// le calque peint d'un haut fait TW x (TH + SH) : torse en haut, manches dessous ; celui d'un bas LW x LH
export const layerSize = (kind) => (kind === 'haut' ? [TW, TH + SH] : [LW, LH]);
refreshOptions();
