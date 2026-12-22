// Modèles procéduraux des véhicules (tous orientés vers +Z).
import * as THREE from 'three';
import { GB } from './geo.js';
import { shinyMat, propMat, shadowTex } from './materials.js';

const torus = new THREE.TorusGeometry(0.27, 0.085, 8, 18).toNonIndexed();
function wheelGeo(rim) {
  const b = new GB();
  b.add(torus, [0, 0, 0], [0, Math.PI / 2, 0], [1, 1, 1.15], '#15151a');
  b.cyl(0, 0, 0, 0.2, 0.05, '#2a2a33', 0, [0, 0, Math.PI / 2], 14);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.box(0, Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.075, 0.05, 0.22, rim, 0.25, [-a, 0, 0]); }
  b.cyl(0, 0, 0, 0.06, 0.16, '#888', 0, [0, 0, Math.PI / 2], 8);
  return b.build();
}

export const LIVERIES = {
  joueur: { a: '#ff2d6f', b: '#ffb52e', rim: '#ffb52e', suit: '#3a3a52', suit2: '#ff2d6f', helmet: '#f4f2ff', glow: '#ff2d8a' },
  police: { a: '#f2f5ff', b: '#1c3fa8', rim: '#7aa2ff', suit: '#1a2550', suit2: '#dfe6ff', helmet: '#f2f5ff', glow: '#3a7bff', police: true },
  fugitif: { a: '#c9141d', b: '#141418', rim: '#ff4a3a', suit: '#101014', suit2: '#c9141d', helmet: '#c9141d', glow: '#ff3a20' },
  r0: { a: '#19c8ff', b: '#0c3a70', rim: '#19c8ff', suit: '#12304a', suit2: '#19c8ff', helmet: '#19c8ff', glow: '#19c8ff' },
  r1: { a: '#8bff3a', b: '#143a12', rim: '#8bff3a', suit: '#17301a', suit2: '#8bff3a', helmet: '#8bff3a', glow: '#8bff3a' },
  r2: { a: '#ffd21a', b: '#3a2c05', rim: '#ffd21a', suit: '#33290f', suit2: '#ffd21a', helmet: '#ffd21a', glow: '#ffd21a' },
  r3: { a: '#b45cff', b: '#2a0f4a', rim: '#b45cff', suit: '#291640', suit2: '#b45cff', helmet: '#b45cff', glow: '#b45cff' },
  r4: { a: '#ff7a1a', b: '#401a05', rim: '#ff7a1a', suit: '#33190c', suit2: '#ff7a1a', helmet: '#ff7a1a', glow: '#ff7a1a' },
};

function bikeBody(L) {
  const b = new GB(), dark = '#1c1c24', metal = '#8d8f9c';
  // châssis, moteur, bras oscillant
  b.slab([[-0.3, 0.34], [0.32, 0.3], [0.42, 0.62], [-0.1, 0.72], [-0.34, 0.6]], 0.3, dark, 0, 0.04);
  b.box(0, 0.42, 0.06, 0.4, 0.26, 0.34, '#4a4c58'); b.box(0, 0.5, 0.0, 0.44, 0.05, 0.3, metal); b.box(0, 0.38, 0.0, 0.44, 0.05, 0.3, metal);
  for (const s of [-1, 1]) b.limb([s * 0.12, 0.42, -0.1], [s * 0.12, 0.34, -0.72], 0.035, metal);
  // carénage avant, flancs, réservoir, selle, coque arrière
  b.slab([[0.26, 0.62], [0.62, 0.72], [0.88, 0.84], [0.8, 0.98], [0.5, 1.06], [0.3, 0.98]], 0.34, L.a, 0, 0.06);
  b.slab([[0.0, 0.38], [0.44, 0.4], [0.62, 0.7], [0.36, 0.9], [0.1, 0.74]], 0.46, L.a, 0, 0.05);
  b.slab([[0.06, 0.45], [0.4, 0.46], [0.5, 0.6], [0.12, 0.62]], 0.49, L.b, 0, 0.02);
  b.slab([[-0.16, 0.76], [0.34, 0.8], [0.3, 1.02], [0.08, 1.06], [-0.14, 0.9]], 0.32, L.b, 0, 0.07);
  b.slab([[-0.5, 0.82], [-0.14, 0.76], [-0.14, 0.86], [-0.48, 0.92]], 0.26, '#101016', 0, 0.03);
  b.slab([[-0.36, 0.72], [-0.52, 0.78], [-0.98, 1.0], [-0.96, 1.07], [-0.5, 0.95], [-0.36, 0.84]], 0.24, L.a, 0, 0.04);
  // bulle, phares, feu arrière
  b.slab([[0.44, 1.05], [0.7, 0.98], [0.62, 1.12], [0.42, 1.22]], 0.24, '#3a4a66', 0.15, 0.03);
  b.box(0.1, 0.86, 0.9, 0.12, 0.07, 0.05, '#fff3d0', 5); b.box(-0.1, 0.86, 0.9, 0.12, 0.07, 0.05, '#fff3d0', 5);
  b.box(0, 1.02, -0.99, 0.22, 0.05, 0.04, '#ff1a2a', 4.5);
  // fourche, guidon, garde-boue
  for (const s of [-1, 1]) { b.limb([s * 0.13, 0.34, 0.75], [s * 0.13, 1.0, 0.46], 0.032, metal); b.limb([s * 0.1, 1.0, 0.44], [s * 0.36, 1.0, 0.34], 0.022, dark); b.box(s * 0.36, 1.0, 0.33, 0.12, 0.05, 0.05, '#0c0c10'); }
  b.slab([[0.5, 0.66], [0.75, 0.72], [1.0, 0.62], [0.98, 0.66], [0.75, 0.77], [0.5, 0.7]], 0.17, L.a, 0, 0.02);
  // échappements et néon de soubassement
  for (const s of [-1, 1]) { b.limb([s * 0.17, 0.44, -0.2], [s * 0.2, 0.62, -0.86], 0.06, '#5a5c68', 0, 8); b.cyl(s * 0.2, 0.625, -0.875, 0.045, 0.03, '#ff8a3a', 1.2, [Math.PI / 2, 0, 0], 8); }
  for (const s of [-1, 1]) b.box(s * 0.235, 0.36, 0.05, 0.02, 0.03, 0.62, L.glow, 3.2);
  if (L.police) { b.box(0.08, 1.14, -0.86, 0.1, 0.08, 0.1, '#ff2030', 4); b.box(-0.08, 1.14, -0.86, 0.1, 0.08, 0.1, '#2a5cff', 4); b.box(0, 0.86, -0.72, 0.5, 0.24, 0.32, L.a); }
  return b.build();
}
function riderGeo(L) {
  const b = new GB();
  // bassin en (0, .95, -.3) ; le pilote est couché sur le réservoir
  b.slab([[-0.46, 0.92], [-0.2, 0.9], [0.12, 1.16], [0.16, 1.36], [-0.02, 1.42], [-0.32, 1.24]], 0.36, L.suit, 0, 0.07);
  b.slab([[-0.36, 1.1], [-0.02, 1.32], [0.0, 1.42], [-0.3, 1.26]], 0.4, L.suit2, 0, 0.03);
  b.sph(0, 1.52, 0.2, 0.155, 0.17, 0.19, L.helmet); b.sph(0, 1.51, 0.265, 0.125, 0.075, 0.14, '#1a2238', 0.35);
  b.box(0, 1.66, 0.12, 0.04, 0.05, 0.24, L.suit2, 0.3, [0.25, 0, 0]);
  for (const s of [-1, 1]) {
    b.limb([s * 0.19, 1.34, 0.02], [s * 0.34, 1.1, 0.12], 0.065, L.suit); b.limb([s * 0.34, 1.1, 0.12], [s * 0.33, 1.02, 0.33], 0.05, L.suit2); b.sph(s * 0.34, 1.02, 0.34, 0.06, 0.055, 0.07, '#0d0d12', 0, [0, 0, 0], 6);
    b.limb([s * 0.12, 0.95, -0.3], [s * 0.27, 0.8, 0.08], 0.09, L.suit); b.limb([s * 0.27, 0.8, 0.08], [s * 0.23, 0.45, -0.22], 0.065, L.suit); b.box(s * 0.23, 0.42, -0.16, 0.1, 0.09, 0.26, '#0d0d12');
    b.sph(s * 0.27, 0.8, 0.1, 0.085, 0.085, 0.085, L.suit2, 0, [0, 0, 0], 6);
  }
  return b.build();
}

const flameMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uT: { value: 0 } },
  vertexShader: 'varying float vK; uniform float uT; void main(){ vK = uv.y; vec3 p = position; float f = 1.0 + 0.25*sin(uT*61.0 + p.z*9.0) + .15*sin(uT*97.0); p.z *= f; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.0); }',
  fragmentShader: 'varying float vK; void main(){ float k = 1.0 - vK; vec3 c = mix(vec3(.25,.55,3.2), vec3(3.4,1.5,2.6), vK); c = mix(c, vec3(3.2), smoothstep(.75,1.,k)); gl_FragColor = vec4(c*k, k); }',
});
export const flameTime = flameMat.uniforms.uT;
const flameGeo = (() => { const g = new THREE.ConeGeometry(0.085, 1.5, 10, 4, true); g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.75); return g; })();

export class BikeModel {
  constructor(name) {
    const L = LIVERIES[name];
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.tilt = new THREE.Group(); this.tilt.rotation.order = 'YXZ'; this.root.add(this.tilt);
    this.pivot = new THREE.Group(); this.tilt.add(this.pivot);     // centre de rotation (sol ou centre de gravité)
    this.inner = new THREE.Group(); this.pivot.add(this.inner);
    this.body = new THREE.Mesh(bikeBody(L), shinyMat);
    this.rider = new THREE.Mesh(riderGeo(L), shinyMat);
    const wg = wheelGeo(L.rim);
    this.wf = new THREE.Mesh(wg, shinyMat); this.wf.position.set(0, 0.35, 0.75); this.wf.rotation.order = 'YXZ';
    this.wr = new THREE.Mesh(wg, shinyMat); this.wr.position.set(0, 0.35, -0.72);
    this.inner.add(this.body, this.rider, this.wf, this.wr);
    this.flames = [];
    for (const s of [-1, 1]) { const f = new THREE.Mesh(flameGeo, flameMat); f.position.set(s * 0.2, 0.63, -0.88); f.rotation.x = 0.12; f.visible = false; this.inner.add(f); this.flames.push(f); }
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3), new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    this.shadow.rotation.order = 'YXZ'; this.shadow.renderOrder = 2;
    this.root.traverse((o) => { o.frustumCulled = false; });
  }
  addTo(scene) { scene.add(this.root, this.shadow); }
  removeFrom(scene) { scene.remove(this.root, this.shadow); }
  setVisible(v) { this.root.visible = v; this.shadow.visible = v; }

  // Applique l'état interpolé du véhicule (a = fraction entre deux pas).
  sync(v, a, world, blink) {
    const x = v.px + (v.x - v.px) * a, y = v.py + (v.y - v.py) * a, z = v.pz + (v.z - v.pz) * a;
    let dy = v.yaw - v.pyaw; if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    const yaw = v.pyaw + dy * a, pitch = v.ppitch + (v.pitch + v.wheelie - v.ppitch) * a;
    const lean = v.plean + (v.lean - v.plean) * a, spin = v.pspin + (v.spin - v.pspin) * a;
    this.x = x; this.y = y; this.z = z; this.yaw = yaw;
    this.root.position.set(x, y, z); this.root.rotation.set(0, yaw + spin, 0);
    const air = !v.grounded;
    // Au sol, la moto pivote sur la roue arrière (cabrage) ou avant (plongée) ; en l'air, sur son centre.
    const py = air ? 0.75 : 0, pz = air ? 0 : pitch > v.slopePitch ? -0.72 : 0.75;
    const base = air ? 0 : v.slopePitch;
    this.tilt.position.set(0, 0, 0); this.tilt.rotation.set(-base, 0, lean);
    this.pivot.position.set(0, py, pz); this.pivot.rotation.set(-(pitch - base), 0, 0);
    this.inner.position.set(0, -py + v.susp * 0.45, -pz);
    this.wf.rotation.set(v.wheel, -v.steerS * 0.32, 0); this.wr.rotation.x = v.wheel;
    this.rider.position.set(v.steerS * -0.1 * Math.min(1, Math.abs(v.speed) / 20), v.susp * -0.15, 0);
    this.rider.rotation.set(0, 0, v.steerS * 0.12);
    if (v.crashT > 0) {
      const t = v.ptumble + (v.tumble - v.ptumble) * a;
      if (v.wet) { this.pivot.rotation.set(-0.5, 0, 0.6); }
      else {
        // Chute : la moto part en vrille, le pilote est éjecté et roule.
        this.tilt.rotation.set(0, t * 0.6, Math.min(1.45, t * 1.1)); this.tilt.position.y = 0.18;
        const k = Math.min(1, (1.25 - v.crashT) * 1.6);
        this.rider.position.set(-0.9 * k, Math.sin(k * Math.PI) * 0.9 + 0.1, 1.6 * k); this.rider.rotation.set(t * 1.2, 0, t * 0.5);
      }
    }
    const f = v.boosting || v.driftBoost > 0 || v.padT > 0;
    for (const m of this.flames) m.visible = f && !v.crashed;
    const vis = !(blink && v.invuln > 0 && Math.floor(v.invuln * 12) % 2);
    this.root.visible = vis;
    // Ombre portée au sol
    const g = world.ground(x, z, y + 0.3, 0.4), h = Math.max(0, y - g);
    this.shadow.visible = g > -1 && h < 22;
    this.shadow.position.set(x, g + 0.03, z);
    this.shadow.rotation.set(-Math.PI / 2 - Math.atan(world.sx * Math.sin(yaw) + world.sz * Math.cos(yaw)), yaw, 0);
    const s = 1 + h * 0.06; this.shadow.scale.set(s, s, 1); this.shadow.material.opacity = 0.75 / (1 + h * 0.12);
  }
}

// ---------- voitures (instanciées) ----------
function carWheels(b, hw, zf, zr, r) {
  for (const s of [-1, 1]) for (const z of [zf, zr]) { b.cyl(s * (hw - 0.09), r, z, r, 0.24, '#101014', 0, [0, 0, Math.PI / 2], 10); b.cyl(s * (hw - 0.0), r, z, r * 0.55, 0.08, '#8c8e98', 0, [0, 0, Math.PI / 2], 8); }
}
function carLights(b, hw, zf, zr, y, w = 0.34) {
  for (const s of [-1, 1]) { b.box(s * (hw - w * 0.65), y, zf, w, 0.14, 0.06, '#fff2cc', 4.5); b.box(s * (hw - w * 0.65), y + 0.06, zr, w, 0.13, 0.06, '#ff1522', 3.6); }
}
function sedan(taxi, police) {
  const b = new GB(), W = '#ffffff', glass = '#1b2436';
  const body = police ? '#f0f3ff' : W;
  b.slab([[-2.3, 0.35], [2.25, 0.35], [2.35, 0.62], [2.2, 0.82], [1.0, 0.95], [-1.5, 0.98], [-2.3, 0.88]], 1.86, body, 0, 0.06);
  b.slab([[-1.6, 0.94], [0.95, 0.92], [0.3, 1.42], [-1.05, 1.44]], 1.6, glass, 0.05, 0.08);
  b.slab([[-1.12, 1.4], [0.32, 1.38], [0.2, 1.48], [-1.0, 1.5]], 1.5, body, 0, 0.04);
  for (const s of [-1, 1]) b.box(s * 0.795, 1.18, -0.42, 0.04, 0.46, 0.1, body);
  b.box(0, 0.42, 2.32, 1.7, 0.2, 0.1, '#23232b'); b.box(0, 0.42, -2.34, 1.7, 0.2, 0.1, '#23232b');
  carWheels(b, 0.93, 1.42, -1.45, 0.34); carLights(b, 0.93, 2.33, -2.36, 0.68);
  if (taxi) { b.box(0, 1.6, -0.35, 0.7, 0.2, 0.26, '#fff4b8', 3); for (let i = 0; i < 12; i++) for (const s of [-1, 1]) b.box(s * 0.945, 0.74 + (i % 2) * 0.09, -1.3 + i * 0.22, 0.02, 0.09, 0.22, '#0f0f12'); }
  if (police) {
    for (const s of [-1, 1]) { b.box(s * 0.94, 0.68, -0.1, 0.03, 0.42, 2.1, '#15265e'); b.box(s * 0.955, 0.7, -0.1, 0.03, 0.1, 1.9, '#ffd84a', 0.4); }
    b.box(0, 0.9, 1.5, 1.4, 0.06, 1.2, '#15265e', 0, [0.09, 0, 0]); b.box(0, 1.53, -0.35, 1.3, 0.05, 0.3, '#22222a'); b.box(0, 0.55, 2.42, 1.0, 0.36, 0.1, '#1a1a20');
  }
  return b.build();
}
function van() {
  const b = new GB();
  b.slab([[-2.6, 0.4], [2.5, 0.4], [2.6, 0.95], [1.95, 1.25], [1.45, 2.15], [-2.55, 2.2]], 2.0, '#ffffff', 0, 0.06);
  b.slab([[1.9, 1.3], [2.0, 1.28], [1.53, 2.05], [1.42, 2.05]], 1.75, '#1b2436', 0.05, 0.02);
  for (const s of [-1, 1]) b.box(s * 1.0, 1.65, 1.0, 0.03, 0.55, 0.75, '#1b2436', 0.05);
  carWheels(b, 1.0, 1.6, -1.65, 0.38); carLights(b, 1.0, 2.6, -2.63, 0.8); return b.build();
}
function truck() {
  const b = new GB();
  b.box(0, 2.0, -1.0, 2.4, 2.7, 6.0, '#ffffff'); b.box(0, 2.0, -1.0, 2.43, 0.5, 5.6, '#ff6a2a', 0.15);
  b.slab([[2.15, 0.5], [4.0, 0.5], [4.05, 1.3], [3.6, 2.45], [2.15, 2.5]], 2.2, '#dfe2ec', 0, 0.06); b.slab([[3.98, 1.35], [4.08, 1.34], [3.72, 2.3], [3.6, 2.3]], 1.95, '#1b2436', 0.05, 0.02);
  b.box(0, 0.55, -0.6, 2.0, 0.2, 7.2, '#24242c'); carWheels(b, 1.2, 2.9, -2.9, 0.46); carLights(b, 1.18, 4.05, -4.02, 0.85); return b.build();
}
function bus() {
  const b = new GB();
  b.slab([[-5.5, 0.42], [5.4, 0.42], [5.55, 1.2], [5.4, 2.95], [-5.45, 3.0], [-5.5, 2.8]], 2.5, '#ffffff', 0, 0.07);
  for (const s of [-1, 1]) { b.box(s * 1.26, 1.95, -0.1, 0.03, 0.95, 10.0, '#ffe9b8', 0.75); for (let i = 0; i < 8; i++) b.box(s * 1.275, 1.95, -4.9 + i * 1.37, 0.03, 1.0, 0.12, '#30303a'); b.box(s * 1.27, 1.05, 0, 0.03, 0.2, 10.6, '#19c8ff', 0.6); }
  b.box(0, 1.9, 5.52, 2.1, 1.2, 0.05, '#1b2436', 0.1); b.box(0, 2.75, 5.5, 1.6, 0.26, 0.08, '#ff9a2a', 3);
  carWheels(b, 1.26, 3.4, -3.3, 0.48); carLights(b, 1.24, 5.6, -5.56, 0.85); return b.build();
}
// Types de trafic : demi-longueur, demi-largeur, hauteur.
export const CAR_TYPES = [
  { name: 'taxi', hl: 2.35, hw: 0.95, h: 1.5, geo: () => sedan(true, false) },
  { name: 'berline', hl: 2.35, hw: 0.95, h: 1.5, geo: () => sedan(false, false) },
  { name: 'fourgon', hl: 2.65, hw: 1.02, h: 2.2, geo: van },
  { name: 'camion', hl: 4.05, hw: 1.22, h: 3.4, geo: truck },
  { name: 'bus', hl: 5.6, hw: 1.28, h: 3.0, geo: bus },
];
export const policeGeo = () => sedan(false, true);
export const policeBarGeo = (side) => { const b = new GB(); b.box(side * 0.34, 1.62, -0.35, 0.6, 0.16, 0.26, '#ffffff', 1); return b.build(); };
export { propMat, shinyMat };
