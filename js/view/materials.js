// Matériaux partagés. Tous les objets procéduraux utilisent couleur par sommet + lueur (aGlow).
import * as THREE from 'three';

export const shared = { time: { value: 0 }, lights: { value: 0 } };

export function glowPatch(mat, extra) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying vec3 vRaw;')
      .replace('#include <color_vertex>', '#include <color_vertex>\nvGlow = aGlow;\nvRaw = color;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying vec3 vRaw;\nuniform float uTime;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vRaw * vGlow;');
    if (extra) extra(sh);
  };
  return mat;
}
export const propMat = glowPatch(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const shinyMat = glowPatch(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: 0x8a7a88 }));
export const shinyDouble = glowPatch(new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 40, specular: 0x555060, side: THREE.DoubleSide }));

// Dégradé radial (halos, ombres).
export function radialTexture(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) r.addColorStop(t, col);
  g.fillStyle = r; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
let _halo, _shadow;
export const haloTex = () => _halo || (_halo = radialTexture(128, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.55)'], [0.6, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]));
export const shadowTex = () => _shadow || (_shadow = radialTexture(128, [[0, 'rgba(0,0,0,.85)'], [0.45, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]));
