// Reflet bleu sur ce qui est selectionne dans l'editeur (copie du materiau avec une lueur bleue).
const TINTED = new Set();

export function setTint(meshes) {
  for (const m of TINTED) { if (m.userData.origMat) { m.material.dispose(); m.material = m.userData.origMat; delete m.userData.origMat; } }
  TINTED.clear();
  for (const m of meshes) {
    if (!m.isMesh || m.userData.origMat) continue;
    m.userData.origMat = m.material;
    const t = m.material.clone();
    // teinte bleue franche (meme sur du blanc) + legere lueur ; la texture (visage, motif) reste visible dessous
    t.color?.lerp?.(t.color.clone().set('#2a64ff'), 0.72);
    if (t.emissive) { t.emissive.set('#1238c8'); t.emissiveIntensity = 0.45; }
    m.material = t;
    TINTED.add(m);
  }
}

// pieces rattachees directement a un os (sans descendre dans les os enfants)
export function boneMeshes(bone) {
  const out = [];
  const walk = (o) => { for (const c of o.children) { if (c.isBone) continue; if (c.isMesh) out.push(c); walk(c); } };
  if (bone) walk(bone);
  return out;
}
