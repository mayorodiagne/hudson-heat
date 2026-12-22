// Synchronise le rendu des objets mobiles avec la simulation (interpolation, aucune allocation par image).
import * as THREE from 'three';
import { GB } from './geo.js';
import { propMat, shinyMat, haloTex, shadowTex } from './materials.js';
import { BikeModel, CAR_TYPES, policeGeo, policeBarGeo } from './models.js';
import { POLICE_TYPE } from '../game/traffic.js';
import { MAX_COPS } from '../game/police.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Color(), HIDE = new THREE.Matrix4().makeTranslation(0, -500, 0);
const lerpA = (a, b, t) => { let d = b - a; if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

function propGeos() {
  const o = {}, B = () => new GB();
  { const b = B(); b.box(0, 0.03, 0, 0.6, 0.06, 0.6, '#ff6a1a'); b.cyl(0, 0.42, 0, 0.22, 0.75, '#ff6a1a', 0.25, [0, 0, 0], 8, 0.22); b.cyl(0, 0.45, 0, 0.165, 0.16, '#fff6ea', 0.6, [0, 0, 0], 8, 0.72); o.cone = b.build(); }
  { const b = B(); b.cyl(0, 0.5, 0, 0.36, 0.95, '#5f6a72', 0, [0, 0, 0], 10, 1.08); b.cyl(0, 1.0, 0, 0.42, 0.1, '#8a96a0', 0, [0, 0, 0], 10); for (const y of [0.25, 0.55, 0.8]) b.cyl(0, y, 0, 0.395, 0.05, '#46505a', 0, [0, 0, 0], 10); o.poubelle = b.build(); }
  { const b = B(); b.box(0, 0.4, 0, 0.85, 0.8, 0.75, '#c89a62'); b.box(0, 0.41, 0, 0.16, 0.81, 0.77, '#e6cf9a'); o.carton = b.build(); }
  { const b = B(); b.sph(0, 0.34, 0, 0.48, 0.38, 0.44, '#2c2a3c', 0, [0, 0, 0], 8); b.cyl(0, 0.75, 0, 0.1, 0.2, '#3a384c', 0, [0, 0, 0], 6, 1.8); o.sac = b.build(); }
  { const b = B(); b.cyl(0, 0.38, 0, 0.17, 0.75, '#e0242e', 0.12, [0, 0, 0], 9); b.sph(0, 0.76, 0, 0.18, 0.15, 0.18, '#e0242e', 0.12, [0, 0, 0], 8); b.cyl(0, 0.05, 0, 0.25, 0.1, '#a01a22', 0, [0, 0, 0], 9); for (const r of [0, Math.PI / 2]) b.cyl(0, 0.52, 0, 0.09, 0.56, '#f0c43a', 0, [r, 0, Math.PI / 2], 7); o.bouche = b.build(); }
  { const b = B(); b.box(0, 0.6, 0, 0.55, 1.15, 0.5, '#2b6fd8'); b.box(0, 0.78, 0.26, 0.42, 0.5, 0.03, '#ffe6b0', 0.9); b.box(0, 0.05, 0, 0.6, 0.1, 0.55, '#1c2a44'); o.distributeur = b.build(); }
  return o;
}

export class Dynamic {
  constructor(scene, game, cam) {
    this.scene = scene; this.cam = cam; this.g = game; this.portee = 1; this.city = game.city; this.root = new THREE.Group(); scene.add(this.root);
    const I = (geo, mat, n, o = {}) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) m.setMatrixAt(i, HIDE); Object.assign(m, o); this.root.add(m); return m; };
    const cars = game.traffic.cars, cnt = [0, 0, 0, 0, 0, 0]; for (const c of cars) cnt[c.type]++; this.colors = cars.map((c) => new THREE.Color(c.color));
    // Seuls les véhicules devant la caméra sont écrits, à la suite, puis mesh.count est ajusté.
    this.carMesh = CAR_TYPES.map((t, k) => { const m = I(t.geo(), shinyMat, cnt[k]); for (let i = 0; i < cnt[k]; i++) m.setColorAt(i, _c.set('#fff')); m.instanceColor.setUsage(THREE.DynamicDrawUsage); return m; });
    const np = cnt[POLICE_TYPE] + MAX_COPS; this.carMesh.push(I(policeGeo(), shinyMat, np)); this.cn = new Int32Array(this.carMesh.length);
    this.barR = I(policeBarGeo(1), (this.mR = new THREE.MeshBasicMaterial()), np); this.barB = I(policeBarGeo(-1), (this.mB = new THREE.MeshBasicMaterial()), np);
    const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2); const N = cars.length + MAX_COPS;
    const dec = (tex, add, op) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: op, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5 });
    this.shadow = I(flat, dec(shadowTex(), false, 0.8), N, { renderOrder: 2 });
    this.beam = I(flat, dec(haloTex(), true, 0.3), N, { renderOrder: 3 }); this.beam.material.color.set('#ffe2b0');
    this.glowR = I(flat, (this.gR = dec(haloTex(), true, 0.6)), np, { renderOrder: 3 }); this.gR.color.set('#ff2038'); this.glowB = I(flat, (this.gB = dec(haloTex(), true, 0.6)), np, { renderOrder: 3 }); this.gB.color.set('#2a58ff');
    // petits objets
    const pg = propGeos(), P = game.props; this.propMesh = {}; for (const t in P.counts) this.propMesh[t] = I(pg[t], propMat, P.counts[t]); this.propM = new Float32Array(P.list.length * 16); this.propN = {};
    // motos
    this.models = {}; this.playerModel = null; this.setPlayerSkin('joueur'); this.bikeModels = game.bikes.map(() => null);
    this.headGlow = new THREE.Mesh(flat, dec(haloTex(), true, 0.42)); this.headGlow.renderOrder = 3; this.headGlow.scale.set(6, 1, 13); this.root.add(this.headGlow);
    this.under = new THREE.Mesh(flat, dec(haloTex(), true, 0.55)); this.under.renderOrder = 3; this.under.scale.set(2.6, 1, 3.6); this.root.add(this.under);
    this._beacons();
  }
  _model(name) { if (!this.models[name]) { this.models[name] = new BikeModel(name); this.models[name].addTo(this.scene); this.models[name].setVisible(false); } return this.models[name]; }
  // Tout est créé au chargement pour éviter les à-coups en jeu.
  preload() { for (const n of ['joueur', 'police', 'fugitif', 'r0', 'r1', 'r2', 'r3', 'r4']) this._model(n); }
  setPlayerSkin(n) { if (this.playerModel) this.playerModel.setVisible(false); this.playerModel = this._model(n); this.playerModel.setVisible(true); this.skin = n; }

  _beacons() {
    const beamG = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true); beamG.translate(0, 0.5, 0); const ringG = new THREE.RingGeometry(0.86, 1, 40); ringG.rotateX(-Math.PI / 2);
    this.beaconV = this.g.beacons.map(() => {
      const u = { uC: { value: new THREE.Color() }, uA: { value: 1 }, uT: { value: 0 } }, mk = (depth) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: depth, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: u.uC, uT: u.uT, uA: u.uA, uD: { value: depth ? 1 : 0.22 } }, vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 vU; uniform vec3 uC; uniform float uA, uD, uT; void main(){ float h = vU.y; float a = (pow(1.-h,1.6)*.55 + .9*smoothstep(.035,0.,h)); a *= .75+.25*sin(vU.x*50.+uT*2.) ; a += .35*smoothstep(.04,0.,abs(fract(h*3.-uT*.5)-.5))*(1.-h); gl_FragColor = vec4(uC*a*uA*uD, a*uA*uD); }' });
      const g = new THREE.Group(), a = new THREE.Mesh(beamG, mk(true)), b = new THREE.Mesh(beamG, mk(false)), r = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: '#fff', polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -8 }));
      a.renderOrder = b.renderOrder = 8; r.renderOrder = 4; r.position.y = 0.1; for (const m of [a, b, r]) m.frustumCulled = false; g.add(b, a, r); this.scene.add(g); return { g, a, b, r, u };
    });
  }

  sync(a, time, dt, demo) {
    const g = this.g, cars = g.traffic.cars, w = g.w, cam = this.cam, e = cam.matrixWorld.elements; let fx = -e[8], fz = -e[10]; const fl = Math.sqrt(fx * fx + fz * fz) || 1; fx /= fl; fz /= fl;
    this.cx = cam.position.x; this.cz = cam.position.z; this.fx = fx; this.fz = fz; this.tan = Math.abs(e[9]) > 0.6 ? 9 : Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * 1.12; this.cn.fill(0); this.dn = 0; this.bn = 0;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]; if (c.st === 0) continue; const x = c.px + (c.x - c.px) * a, z = c.pz + (c.z - c.pz) * a; if (!this._vis(x, z, 460 * this.portee, 16)) continue;
      const m = this.carMesh[c.type], k = this.cn[c.type]++, y = c.py + (c.y - c.py) * a, yaw = lerpA(c.pyaw, c.yaw, a); let pitch = 0;
      if (c.road && c.road.bridge && c.st === 1) { w.ground(x, z, y + 1, 1); pitch = -Math.atan(w.sx * Math.sin(yaw) + w.sz * Math.cos(yaw)); }
      this._put(m, k, x, y, z, yaw, pitch, c.roll); if (c.type === POLICE_TYPE) this._bars(x, y, z); else m.setColorAt(k, this.colors[i]); this._decal(x, y, z, yaw, c.hl, c.hw, pitch, c.st !== 3 && c.st !== 4);
    }
    let near = null, nd = 1e9;
    for (let i = 0; i < g.police.cops.length; i++) {
      const c = g.police.cops[i], v = c.v; if (!c.on) continue; if (c.dist < nd) { nd = c.dist; near = v; }
      const x = v.px + (v.x - v.px) * a, z = v.pz + (v.z - v.pz) * a; if (!this._vis(x, z, 460 * this.portee, 22)) continue; const y = v.py + (v.y - v.py) * a, yaw = lerpA(v.pyaw, v.yaw, a), pitch = -(v.ppitch + (v.pitch + v.wheelie * 0.35 - v.ppitch) * a);
      this._put(this.carMesh[POLICE_TYPE], this.cn[POLICE_TYPE]++, x, y, z, yaw, pitch, -v.steerS * 0.06 * Math.min(1, v.speed / 20)); this._bars(x, y, z); this._decal(x, y, z, yaw, 2.35, 0.95, pitch, true);
    }
    for (let k = 0; k < this.carMesh.length; k++) { const m = this.carMesh[k]; this._count(m, this.cn[k]); if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this._count(this.shadow, this.dn); this._count(this.beam, this.dn); for (const m of this.bars4 || (this.bars4 = [this.barR, this.barB, this.glowR, this.glowB])) this._count(m, this.bn);
    const f = (time * 3.2) % 1 < 0.5; this.mR.color.setRGB(f ? 7 : 0.35, 0.1, 0.15); this.mB.color.setRGB(0.1, f ? 0.12 : 0.9, f ? 0.4 : 9); this.gR.opacity = f ? 0.75 : 0.06; this.gB.opacity = f ? 0.06 : 0.8;
    this.nearCop = near; this.nearDist = nd;
    // petits objets : matrice en cache, recalculée seulement s'ils ont bougé
    const L = g.props.list, M = this.propM, Q = this.propN; for (const t in this.propMesh) Q[t] = 0;
    for (let i = 0; i < L.length; i++) { const o = L[i]; if (o.dirty) { o.dirty = false; _e.set(o.rx, o.ry, o.rz); _m.compose(_p.set(o.x, o.y, o.z), _q.setFromEuler(_e), _s.set(1, 1, 1)); _m.toArray(M, i * 16); } if (o.y < -20 || !this._vis(o.x, o.z, 190 * this.portee, 4)) continue; const d = this.propMesh[o.t].instanceMatrix.array, k = Q[o.t]++ * 16, q = i * 16; for (let j = 0; j < 16; j++) d[k + j] = M[q + j]; }
    for (const t in this.propMesh) this._count(this.propMesh[t], Q[t]);
    // motos
    const p = g.player, pm = this.playerModel; pm.sync(p, a, w, true);
    for (let i = 0; i < g.bikes.length; i++) { const b = g.bikes[i]; let m = this.bikeModels[i]; if (!b.on) { if (m) { m.setVisible(false); this.bikeModels[i] = null; } continue; } const want = this._model(b.skin); if (m !== want) { if (m) m.setVisible(false); m = this.bikeModels[i] = want; } m.sync(b.v, a, w, true); }
    // phare et néon de soubassement du joueur
    const gy = w.ground(pm.x, pm.z, pm.y + 0.3, 0.4), hh = pm.y - gy, sn = Math.sin(pm.yaw), cs = Math.cos(pm.yaw), vis = !p.crashed && hh < 6; const pt = -Math.atan(w.sx * sn + w.sz * cs);
    this.headGlow.visible = this.under.visible = vis; if (vis) { this.headGlow.rotation.set(pt, pm.yaw, 0, 'YXZ'); this.headGlow.position.set(pm.x + sn * 8, gy + 0.1 - Math.sin(pt) * 8, pm.z + cs * 8); this.under.rotation.set(pt, pm.yaw, 0, 'YXZ'); this.under.position.set(pm.x, gy + 0.08, pm.z); this.under.material.color.set(this.skin === 'police' ? '#3a7bff' : '#ff2d8a'); this.under.material.opacity = 0.55 / (1 + hh); }
    // balises
    for (let i = 0; i < g.beacons.length; i++) { const b = g.beacons[i], v = this.beaconV[i]; v.g.visible = b.on && !demo; if (!v.g.visible) continue; v.g.position.set(b.x, b.kind === 'fugitif' ? b.y : 0, b.z); v.u.uT.value = time; const K = { cp: ['#19e0ff', 1, 1], next: ['#b9a0ff', 0.3, 0.6], arrivee: ['#ffd21a', 1.2, 1], fugitif: ['#ff2a3a', 0.9, 1] }[b.kind]; v.u.uC.value.set(K[0]); v.u.uA.value = K[1]; const r = b.kind === 'fugitif' ? 1.7 : b.r * 0.8; v.a.scale.set(r, 170, r); v.b.scale.set(r, 170, r); const rr = b.kind === 'fugitif' ? 2.6 : b.r * (1 + 0.05 * Math.sin(time * 5)); v.r.scale.set(rr, 1, rr); v.r.material.color.set(K[0]).multiplyScalar(K[1] * 1.8); }
  }
  // Visible : devant la caméra, dans le champ (marge r) et à moins de far mètres.
  _vis(x, z, far, r) { const dx = x - this.cx, dz = z - this.cz, f = dx * this.fx + dz * this.fz; if (f < -r || f > far) return false; const l = Math.abs(dx * this.fz - dz * this.fx); return l < (f > 0 ? f : 0) * this.tan + r + 6; }
  _count(m, n) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  _put(m, k, x, y, z, yaw, pitch, roll) { _e.set(pitch, yaw, roll); _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(1, 1, 1)); m.setMatrixAt(k, _m); }
  // Utilise la matrice laissée par _put.
  _bars(x, y, z) { const k = this.bn++; this.barR.setMatrixAt(k, _m); this.barB.setMatrixAt(k, _m); _m.makeScale(17, 1, 17).setPosition(x + 1, y + 0.14, z); this.glowR.setMatrixAt(k, _m); _m.setPosition(x - 1, y + 0.16, z); this.glowB.setMatrixAt(k, _m); }
  _decal(x, y, z, yaw, hl, hw, pitch, on) {
    const i = this.dn++; _e.set(pitch, yaw, 0); _q.setFromEuler(_e); _m.compose(_p.set(x, y + 0.05, z), _q, _s.set(hw * 3.1, 1, hl * 2.7)); this.shadow.setMatrixAt(i, _m); if (!on) { this.beam.setMatrixAt(i, HIDE); return; }
    const d = hl + 4.5; _m.compose(_p.set(x + Math.sin(yaw) * d, y + 0.09 - Math.sin(pitch) * d, z + Math.cos(yaw) * d), _q, _s.set(5, 1, 11)); this.beam.setMatrixAt(i, _m);
  }
}
