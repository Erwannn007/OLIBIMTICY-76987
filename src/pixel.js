// Filtre pixel art maison :
// 1. la scene est rendue dans une petite cible (ex. 270 px de haut), sans lissage ;
// 2. une passe plein ecran ajoute un contour sombre (ruptures de profondeur), une quantification
//    des couleurs et un leger tramage Bayer 4x4 ;
// 3. le canvas basse resolution est agrandi par le CSS en "pixelated" => vrais gros pixels.
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const FRAG = /* glsl */`
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 res;
uniform float near, far;
uniform float outline;   // 0..1
uniform float levels;    // niveaux par canal
uniform float dither;    // force du tramage
varying vec2 vUv;

float depthAt(vec2 uv) { return near + texture2D(tDepth, uv).x * (far - near); } // camera ortho : lineaire

float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  for (int k = 0; k < 16; k++) if (k == i) return m[k] / 16.0 - 0.47;
  return 0.0;
}

vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

void main() {
  vec2 px = 1.0 / res;
  vec3 col = toSRGB(texture2D(tColor, vUv).rgb);
  float d = depthAt(vUv);
  // contour : un voisin nettement plus loin => ce pixel est le bord d'un objet au premier plan
  float edge = 0.0;
  edge += clamp(depthAt(vUv + vec2(px.x, 0.0)) - d, 0.0, 1.0);
  edge += clamp(depthAt(vUv - vec2(px.x, 0.0)) - d, 0.0, 1.0);
  edge += clamp(depthAt(vUv + vec2(0.0, px.y)) - d, 0.0, 1.0);
  edge += clamp(depthAt(vUv - vec2(0.0, px.y)) - d, 0.0, 1.0);
  float e = step(0.35, edge) * outline;
  col = mix(col, col * vec3(0.38, 0.36, 0.45), e);
  // quantification + tramage
  vec3 q = floor(col * levels + 0.5 + bayer(gl_FragCoord.xy) * dither) / levels;
  gl_FragColor = vec4(clamp(q, 0.0, 1.0), 1.0);
}`;

export class PixelPass {
  constructor(renderer) {
    this.renderer = renderer;
    this.enabled = true;
    this.rt = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.UnsignedByteType,
      depthTexture: new THREE.DepthTexture(2, 2),
    });
    this.rt.depthTexture.type = THREE.UnsignedIntType;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture },
        res: { value: new THREE.Vector2(2, 2) }, near: { value: 0.1 }, far: { value: 200 },
        outline: { value: 1 }, levels: { value: 14 }, dither: { value: 0.35 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.qscene = new THREE.Scene(); this.qscene.add(this.quad);
    this.qcam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.w = 2; this.h = 2;
  }

  // targetH : hauteur de l'image basse resolution ; 0 = filtre coupe (resolution native)
  resize(targetH) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = innerWidth, H = innerHeight;
    if (!targetH) {
      this.enabled = false;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(W, H, false);
      this.w = Math.round(W * dpr); this.h = Math.round(H * dpr);
      return;
    }
    this.enabled = true;
    const scale = Math.max(1, Math.round((H * dpr) / targetH)); // taille d'un pixel art en pixels physiques
    this.w = Math.ceil((W * dpr) / scale); this.h = Math.ceil((H * dpr) / scale);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.w, this.h, false);
    this.rt.setSize(this.w, this.h);
    this.mat.uniforms.res.value.set(this.w, this.h);
  }

  render(scene, camera) {
    const r = this.renderer;
    if (!this.enabled) { r.setRenderTarget(null); r.render(scene, camera); return; }
    this.mat.uniforms.near.value = camera.near; this.mat.uniforms.far.value = camera.far;
    r.setRenderTarget(this.rt); r.render(scene, camera);
    r.setRenderTarget(null); r.render(this.qscene, this.qcam);
  }
}
