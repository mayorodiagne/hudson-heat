// Rendu : renderer, post-traitement (bloom) et qualité adaptative.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { setAniso } from './textures.js';

// Niveaux : 0 = tout ; 1 = bloom sans surdensité ; 2 = sans bloom ; 3 = résolution réduite.
const LV = [{ dpr: 1.5, bloom: true, msaa: 4 }, { dpr: 1, bloom: true, msaa: 2 }, { dpr: 1, bloom: false }, { dpr: 0.72, bloom: false }];
export class Stage {
  constructor(canvas, level, tv = false) {
    this.canvas = canvas; this.level = level; this.tv = tv; this.eco = 0; this.onEco = null; this.chauffe = tv ? 60 : 0; this.lent = 0;
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false })); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; setAniso(r.capabilities.getMaxAnisotropy()); r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(66, 1, 0.35, 1800); this.composers = {}; this.onSize = null; this.acc = 0; this.n = 0; this.slow = 0; this.auto = true;
  }
  _composer(L) {
    const k = L.msaa; if (this.composers[k]) return this.composers[k];
    const c = new EffectComposer(this.r, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: k })); c.addPass(new RenderPass(this.scene, this.cam)); const b = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.32, 0.5, 0.98); c.addPass(b); c.addPass(new OutputPass()); return (this.composers[k] = c);
  }
  setLevel(n) { this.level = n; this.resize(); }
  // Paliers propres à la TV, après le niveau 3 : 1 = ville, trafic et particules réduits ; 2 = encore moins, et image plus petite.
  setEco(n) { this.eco = n; if (this.onEco) this.onEco(n); this.resize(); }
  resize() {
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight), L = LV[this.level], dl = this.eco > 1 ? 0.56 : L.dpr, d = Math.min(window.devicePixelRatio || 1, dl); this.r.setPixelRatio(dl < 1 ? dl : d); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (L.bloom) { const c = this._composer(L); c.setPixelRatio(this.r.getPixelRatio()); c.setSize(w, h); } if (this.onSize) this.onSize(h * this.r.getPixelRatio(), w / h);
  }
  render() { const L = LV[this.level]; this.r.info.reset(); if (L.bloom) this._composer(L).render(); else this.r.render(this.scene, this.cam); }
  // Dessine une fois toute la scène, sans tri de visibilité : géométries, textures et shaders sont prêts avant de jouer.
  warmup() {
    const L = []; this.scene.traverse((o) => { L.push(o, o.visible, o.frustumCulled); o.visible = true; o.frustumCulled = false; }); this.render();
    for (let i = 0; i < L.length; i += 3) { L[i].visible = L[i + 1]; L[i].frustumCulled = L[i + 2]; }
  }
  // Baisse d'un cran si plus de la moitié de 90 images consécutives dépassent 21 ms (un à-coup isolé ne compte pas).
  monitor(dt) { if (this.tv) return this._monitorTV(dt); if (!this.auto || dt > 0.25) return; this.acc += dt; if (dt > 0.021) this.slow++; if (++this.n < 90) return; this.avg = this.acc / 90; const bad = this.slow > 50; this.acc = this.n = this.slow = 0; if (bad && this.level < 3) this.setLevel(this.level + 1); }
  // TV : mêmes seuils pour passer au niveau 3 ; ensuite, un palier éco si 30 images/s ne sont pas tenues. Les 60 premières images (compilation) ne comptent pas.
  _monitorTV(dt) {
    if (!this.auto || dt > 1) return; if (this.chauffe > 0) { this.chauffe--; return; } this.acc += dt; if (dt > 0.021) this.slow++; if (dt > 0.036) this.lent++; if (++this.n < 60) return;
    this.avg = this.acc / 60; const bad = this.slow > 33, tres = this.lent > 20; this.acc = this.n = this.slow = this.lent = 0; if (bad && this.level < 3) this.setLevel(this.level + 1); else if (tres && this.level === 3 && this.eco < 2) this.setEco(this.eco + 1); else return; this.chauffe = 20;
  }
}
