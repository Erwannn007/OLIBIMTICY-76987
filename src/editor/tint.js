// Couleurs d'aide de l'editeur, posees par-dessus les materiaux de la figurine (copies, jamais les originaux) :
//   selection = bleu, survol = cyan clair, rayons X = tout le reste devient transparent.
let state = { root: null, sel: new Set(), hover: new Set(), xray: false };
const SWAPPED = new Set();

function restore() {
  for (const m of SWAPPED) { if (m.userData.origMat) { m.material.dispose(); m.material = m.userData.origMat; delete m.userData.origMat; } }
  SWAPPED.clear();
}
function apply() {
  restore();
  if (!state.root) return;
  state.root.traverse((m) => {
    if (!m.isMesh || m.isPoints || m.userData.editorHelper) return;
    const isSel = state.sel.has(m), isHover = state.hover.has(m) && !isSel, ghost = state.xray && !isSel && !isHover;
    if (!isSel && !isHover && !ghost) return;
    m.userData.origMat = m.material;
    const t = m.material.clone();
    if (isSel) { t.color?.lerp?.(t.color.clone().set('#2a64ff'), 0.72); if (t.emissive) { t.emissive.set('#1238c8'); t.emissiveIntensity = 0.45; } }
    if (isHover) { t.color?.lerp?.(t.color.clone().set('#7de3ff'), 0.55); if (t.emissive) { t.emissive.set('#1a6a80'); t.emissiveIntensity = 0.35; } }
    if (ghost) { t.transparent = true; t.opacity = 0.22; t.depthWrite = false; }
    m.material = t;
    SWAPPED.add(m);
  });
}

export function setTint(meshes, { root, hover, xray } = {}) {
  if (root) state.root = root;
  state.sel = new Set(meshes);
  if (hover !== undefined) state.hover = new Set(hover);
  if (xray !== undefined) state.xray = xray;
  apply();
}
export function setHover(meshes) {
  const h = new Set(meshes);
  if (h.size === state.hover.size && [...h].every((m) => state.hover.has(m))) return;
  state.hover = h; apply();
}
export function setXray(on) { state.xray = on; apply(); }
export const xrayOn = () => state.xray;
export function clearTint() { state.sel = new Set(); state.hover = new Set(); apply(); }

// pieces rattachees directement a un os (sans descendre dans les os enfants)
export function boneMeshes(bone) {
  const out = [];
  const walk = (o) => { for (const c of o.children) { if (c.isBone) continue; if (c.isMesh) out.push(c); walk(c); } };
  if (bone) walk(bone);
  return out;
}
