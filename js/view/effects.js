// Effets : particules (étincelles, fumée, eau), traces de pneus, lignes de vitesse, gyrophares.
import * as THREE from 'three';
import { haloTex } from './materials.js';
import { clamp } from '../core/util.js';

class Particles {
  constructor(n, additive) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.life = new Float32Array(n); this.max = new Float32Array(n); this.grow = new Float32Array(n); this.grav = new Float32Array(n); this.drag = new Float32Array(n); this.a = new Float32Array(n); this.alive = 0; this.part = 1;
    const g = this.geo = new THREE.BufferGeometry(); this.ap = new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage); this.ac = new THREE.BufferAttribute(this.c, 4).setUsage(THREE.DynamicDrawUsage); this.as = new THREE.BufferAttribute(this.s, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.ap); g.setAttribute('aC', this.ac); g.setAttribute('aS', this.as);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uMap: { value: haloTex() }, uH: { value: 700 } },
      vertexShader: 'attribute vec4 aC; attribute float aS; uniform float uH; varying vec4 vC; void main(){ vC = aC; vec4 m = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*m; gl_PointSize = aS <= 0. ? 0. : clamp(aS*uH/max(.3,-m.z), 1., 340.); }',
      fragmentShader: 'uniform sampler2D uMap; varying vec4 vC; void main(){ float a = texture2D(uMap, gl_PointCoord).a*vC.a; if (a < .003) discard; gl_FragColor = vec4(vC.rgb, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 7 : 6;
  }
  add(x, y, z, vx, vy, vz, life, size, grow, r, g, b, a, grav, drag) {
    if (this.part < 1 && Math.random() > this.part) return; // éco : une partie des particules seulement
    const i = this.i; this.i = (i + 1) % this.n; const k = i * 3, q = i * 4;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; this.v[k] = vx; this.v[k + 1] = vy; this.v[k + 2] = vz; this.c[q] = r; this.c[q + 1] = g; this.c[q + 2] = b; this.c[q + 3] = a; this.a[i] = a; this.s[i] = size; this.life[i] = this.max[i] = life; this.grow[i] = grow; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; if (this.life[i] <= 0) { this.s[i] = 0; continue; } alive++; const k = i * 3, f = Math.exp(-this.drag[i] * dt);
      this.v[k] *= f; this.v[k + 1] = this.v[k + 1] * f - this.grav[i] * dt; this.v[k + 2] *= f; this.p[k] += this.v[k] * dt; this.p[k + 1] += this.v[k + 1] * dt; this.p[k + 2] += this.v[k + 2] * dt; if (this.grav[i] > 5 && this.p[k + 1] < 0.04 && this.p[k + 1] > -1) { this.p[k + 1] = 0.04; this.v[k + 1] *= -0.4; }
      this.s[i] += this.grow[i] * dt; const t = this.life[i] / this.max[i]; this.c[i * 4 + 3] = this.a[i] * (t < 0.7 ? t / 0.7 : 1); }
    if (alive || this.alive) { this.ap.needsUpdate = this.ac.needsUpdate = this.as.needsUpdate = true; } this.alive = alive; this.mesh.visible = alive > 0;
  }
  clear() { this.life.fill(0); this.s.fill(0); this.alive = 1; }
}

const R = Math.random;
export class Effects {
  constructor(scene, cam) {
    this.cam = cam; this.fire = new Particles(700, true); this.smoke = new Particles(500, false); scene.add(this.fire.mesh, this.smoke.mesh); this.geysers = Array.from({ length: 5 }, () => ({ t: 0, x: 0, z: 0 })); this.gi = 0;
    // traces de pneus : ruban circulaire
    const N = (this.SK = 500), g = (this.skG = new THREE.BufferGeometry()); this.skP = new Float32Array(N * 12); this.skA = new Float32Array(N * 4); this.ski = 0; this.skT = 0; this.skLast = new Float32Array(3); this.skOn = false;
    const ix = new Uint16Array(N * 6); for (let i = 0; i < N; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.skP, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aA', new THREE.BufferAttribute(this.skA, 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(ix, 1));
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4, side: THREE.DoubleSide, vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(.03,.02,.05,vA); }' });
    this.skid = new THREE.Mesh(g, sm); this.skid.frustumCulled = false; this.skid.renderOrder = 1; scene.add(this.skid);
    // lignes de vitesse plein écran
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.lineU = { uT: { value: 0 }, uK: { value: 0 }, uA: { value: 1.7 }, uC: { value: new THREE.Color('#ffe0f0') } };
    this.lines = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.lineU, vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 vP; uniform float uT, uK, uA; uniform vec3 uC; float h(float n){ return fract(sin(n*91.345)*47453.5453); }
        void main(){ vec2 p = vP*vec2(uA,1.) - vec2(0.,.06); float r = length(p), a = atan(p.y,p.x); float s = 0.;
          for (int k=0;k<2;k++){ float n = 74.+float(k)*51., id = floor((a/6.2832+.5)*n), f = abs(fract((a/6.2832+.5)*n)-.5); float q = h(id+float(k)*17.), sp = fract(q*7.3 + uT*(1.6+q*1.9)); float w = smoothstep(.5*(.2+.35*q),0.,f); s += w*step(.62,q)*smoothstep(0.,.25,sp)*smoothstep(1.,.5,sp)*smoothstep(.55+sp*.35, 1.05+sp*.3, r); }
          float e = s*uK*smoothstep(.5,1.5,r); if (e < .004) discard; gl_FragColor = vec4(uC*e, e); }` })); this.lines.frustumCulled = false; this.lines.renderOrder = 50; this.lines.visible = false; scene.add(this.lines);
    // gyrophares : deux lumières réutilisées par la voiture la plus proche
    this.red = new THREE.PointLight('#ff2038', 0, 60, 1.1); this.blue = new THREE.PointLight('#2a58ff', 0, 60, 1.1); this.red.position.y = this.blue.position.y = 3; scene.add(this.red, this.blue);
  }
  setPart(k) { this.fire.part = this.smoke.part = k; }
  setSize(h, aspect, uH) { const v = h * 0.62; this.fire.mat.uniforms.uH.value = this.smoke.mat.uniforms.uH.value = v; if (uH) uH.value = v; this.lineU.uA.value = aspect; }
  clear() { this.fire.clear(); this.smoke.clear(); for (const g of this.geysers) g.t = 0; this.skA.fill(0); this.skG.attributes.aA.needsUpdate = true; this.skOn = false; }

  sparks(x, y, z, n, pow, dirx = 0, dirz = 0) { for (let i = 0; i < n; i++) { const a = R() * 6.28, s = pow * (0.3 + R()); this.fire.add(x, y, z, Math.cos(a) * s * 0.6 + dirx, 1 + R() * s * 0.7, Math.sin(a) * s * 0.6 + dirz, 0.25 + R() * 0.45, 0.13 + R() * 0.12, -0.1, 3, 1.5 + R(), 0.5, 1, 20, 1.2); } }
  puff(x, y, z, vx, vy, vz, size, life, a, c = 0.85) { this.smoke.add(x, y, z, vx, vy, vz, life, size, size * 2.4, c, c * 0.92, c, a, -0.6, 1.6); }
  dust(x, y, z, n, s) { for (let i = 0; i < n; i++) { const a = R() * 6.28; this.puff(x, y + 0.2, z, Math.cos(a) * s, R() * s * 0.35, Math.sin(a) * s, 0.7 + R() * 0.6, 0.5 + R() * 0.4, 0.35, 0.8); } }
  splash(x, z, y = -2.6) { for (let i = 0; i < 90; i++) { const a = R() * 6.28, s = 2 + R() * 7; this.smoke.add(x, y, z, Math.cos(a) * s, 7 + R() * 13, Math.sin(a) * s, 0.9 + R() * 0.7, 0.5 + R() * 0.7, 1.2, 0.8, 0.9, 1.0, 0.75, 22, 0.4); } }
  geyser(x, z) { const g = this.geysers[this.gi++ % this.geysers.length]; g.t = 9; g.x = x; g.z = z; }
  flame(v, m, dt) { const sx = Math.sin(m.yaw), cz = Math.cos(m.yaw); for (let i = 0; i < 4; i++) { const q = 1.4 + R() * 1.1; this.fire.add(m.x - sx * q + (R() - 0.5) * 0.24, m.y + 0.55 + R() * 0.16, m.z - cz * q + (R() - 0.5) * 0.24, v.vx * 0.82 + (R() - 0.5) * 1.4, R() * 0.8, v.vz * 0.82 + (R() - 0.5) * 1.4, 0.1 + R() * 0.17, 0.4, -1.3, 1 + R() * 0.8, 0.5, 2.2, 0.55, 0, 1); } }

  skidMark(x, y, z, yaw, on, a) {
    if (!on) { this.skOn = false; return; } const w = 0.09, rx = -Math.cos(yaw) * w, rz = Math.sin(yaw) * w; const L = this.skLast;
    if (this.skOn) { const d = (x - L[0]) ** 2 + (z - L[2]) ** 2; if (d < 0.12) return; if (d < 25) { const i = this.ski; this.ski = (i + 1) % this.SK; const P = this.skP, k = i * 12; P[k] = L[0] - rx; P[k + 1] = L[1] + 0.045; P[k + 2] = L[2] - rz; P[k + 3] = L[0] + rx; P[k + 4] = L[1] + 0.045; P[k + 5] = L[2] + rz; P[k + 6] = x - rx; P[k + 7] = y + 0.045; P[k + 8] = z - rz; P[k + 9] = x + rx; P[k + 10] = y + 0.045; P[k + 11] = z + rz; this.skA.fill(a, i * 4, i * 4 + 4); const ap = this.skG.attributes.position, aa = this.skG.attributes.aA; ap.needsUpdate = aa.needsUpdate = true; } }
    L[0] = x; L[1] = y; L[2] = z; this.skOn = true;
  }
  update(dt, time, speedK) {
    for (const g of this.geysers) if (g.t > 0) { g.t -= dt; const n = g.t > 1 ? 3 : 1; for (let i = 0; i < n; i++) this.smoke.add(g.x + (R() - 0.5) * 0.3, 0.3, g.z + (R() - 0.5) * 0.3, (R() - 0.5) * 2.6, 10 + R() * 5, (R() - 0.5) * 2.6, 0.95, 0.35, 0.9, 0.82, 0.92, 1, 0.55, 20, 0.2); }
    this.fire.update(dt); this.smoke.update(dt);
    this.lineU.uT.value = time; const k = this.lineU.uK; k.value += (speedK - k.value) * Math.min(1, dt * 6); this.lines.visible = k.value > 0.02;
  }
  police(x, y, z, on, t, yaw, k = 1) {
    if (!on) { this.red.intensity = this.blue.intensity = 0; return; } const f = (t * 3.2) % 1, sx = -Math.cos(yaw), sz = Math.sin(yaw);
    this.red.intensity = (f < 0.5 ? 170 : 5) * k; this.blue.intensity = (f < 0.5 ? 5 : 210) * k; this.red.position.set(x - sx, y + 3, z - sz); this.blue.position.set(x + sx, y + 3, z + sz);
  }
}
