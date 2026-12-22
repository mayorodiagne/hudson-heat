// Rendu de la ville : tout est fusionné ou instancié pour limiter les appels de dessin.
import * as THREE from 'three';
import { GB } from './geo.js';
import { propMat, glowPatch, shared, haloTex } from './materials.js';
import * as TX from './textures.js';
import { AVX, STZ, BRIDGE, MEGA, CITY, EAST, PARK } from '../world/city.js';
import { AV_HW, AV_SW, ST_HW, ST_SW } from '../core/config.js';
import { makeRng, TAU } from '../core/util.js';

export const FOG = '#a0688f';
const SUN = new THREE.Vector3(-0.86, 0.2, 0.47).normalize();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, 0, 'YXZ')), _s.set(sx, sy, sz));

export function buildCityMesh(scene, city) {
  const root = new THREE.Group(); scene.add(root);
  const rng = makeRng(99), W = city.w, view = { root, update: null, portee: 1 };
  const add = (geo, mat, o = {}) => { const m = new THREE.Mesh(geo, mat); m.matrixAutoUpdate = false; Object.assign(m, o); root.add(m); return m; };
  const inst = (geo, mat, list, f, o = {}) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); m.count = list.length; list.forEach((d, i) => m.setMatrixAt(i, f(d, i, m))); m.frustumCulled = false; m.matrixAutoUpdate = false; Object.assign(m, o); root.add(m); return m; };

  // Petits objets : instances regroupées par secteurs de 200 m, masquées hors champ et au loin.
  const sectors = view.sectors = [];
  const instS = (geo, mat, list, f, far, posOf, attr) => {
    const cells = new Map(); for (const d of list) { const [x, z] = posOf(d), k = Math.floor(x / 200) + ',' + Math.floor(z / 200); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(d); }
    for (const [k, l] of cells) { const g = attr ? geo.clone() : geo; if (attr) g.setAttribute('aAv', new THREE.InstancedBufferAttribute(new Float32Array(l.map(attr)), 1));
      const m = inst(g, mat, l, f); m.computeBoundingSphere(); m.frustumCulled = true; const [i, j] = k.split(',').map(Number); sectors.push({ m, x: i * 200 + 100, z: j * 200 + 100, far: far + 140 }); }
  };

  sky(scene, view); ground(); buildings(); facades(); jumps(); bridge(); mega(); shore(); props(); steam();
  view.update = (t, camPos, lz, lx) => { view.sky.position.set(camPos.x, 0, camPos.z); shared.time.value = t; lampU.uLz.value = lz; lampU.uLx.value = lx; if (view.wheel) view.wheel.rotation.z = t * 0.12;
    for (let i = 0; i < sectors.length; i++) { const q = sectors[i], dx = q.x - camPos.x, dz = q.z - camPos.z, f = q.far * view.portee; q.m.visible = dx * dx + dz * dz < f * f; } };
  return view;

  // ---------- sols ----------
  function ground() {
    const uvm = (gb, x0, x1, z0, z1, y, s, c = '#ffffff') => gb.flat(x0, x1, z0, z1, y, c, 0, [x0 / s, -z1 / s, x1 / s, -z0 / s]);
    const lam = (map, po) => new THREE.MeshLambertMaterial({ map, vertexColors: true, polygonOffset: true, polygonOffsetFactor: po, polygonOffsetUnits: po * 2 });
    const a = new GB(); uvm(a, CITY.x0, CITY.x1, CITY.z0, CITY.z1, 0, 18); uvm(a, EAST.x0, EAST.x1, EAST.z0, EAST.z1, 0, 18);
    add(a.build(true), lam(TX.asphalt(), 4));
    const side = new GB(), wood = new GB(), plaza = new GB(), dirt = new GB(), grass = new GB(), court = new GB(), curb = new GB();
    for (const b of city.blocks) {
      if (b.type === 'park') continue;
      const g = b.type.startsWith('plaza') ? plaza : b.type.startsWith('chantier') ? dirt : b.type === 'parvis' ? court : side;
      uvm(g, b.kx0, b.kx1, b.kz0, b.kz1, 0.02, 6);
      frame(b.kx0, b.kx1, b.kz0, b.kz1);
    }
    function frame(x0, x1, z0, z1) { const t = 0.35, y = 0.05, c = '#cfc3cc'; curb.box((x0 + x1) / 2, y, z0 + t / 2, x1 - x0, 0.1, t, c); curb.box((x0 + x1) / 2, y, z1 - t / 2, x1 - x0, 0.1, t, c); curb.box(x0 + t / 2, y, (z0 + z1) / 2, t, 0.1, z1 - z0, c); curb.box(x1 - t / 2, y, (z0 + z1) / 2, t, 0.1, z1 - z0, c); }
    // parc : trottoir, pelouse, allées, étang
    const P = { x0: AVX[4] + AV_HW, x1: AVX[6] - AV_HW, z0: STZ[6] + ST_HW, z1: STZ[9] - ST_HW };
    uvm(side, P.x0, P.x1, P.z0, P.z1, 0.02, 6); frame(P.x0, P.x1, P.z0, P.z1);
    uvm(grass, P.x0 + 5, P.x1 - 5, P.z0 + 4, P.z1 - 4, 0.035, 9);
    uvm(plaza, 111, 129, P.z0, P.z1, 0.05, 6); uvm(plaza, 129, P.x1, 194, 206, 0.05, 6);
    { const x0 = P.x0, z0 = P.z0, x1 = P.x1, z1 = P.z1, w = 6; plaza.quad([x0, 0.045, z0 + w], [x1 - w, 0.045, z1], [x1, 0.045, z1 - w], [x0 + w, 0.045, z0], '#ffffff', 0, [0, 0, 40, 1]); }
    // promenades
    uvm(wood, CITY.x0, AVX[0] - AV_HW, CITY.z0, CITY.z1, 0.02, 5); uvm(wood, AVX[0] - AV_HW, CITY.x1, CITY.z0, STZ[0] - ST_HW, 0.02, 5); uvm(wood, AVX[0] - AV_HW, CITY.x1, STZ[10] + ST_HW, CITY.z1, 0.02, 5);
    uvm(side, AVX[8] + AV_HW, CITY.x1, CITY.z0, BRIDGE.z - 10, 0.022, 6); uvm(side, AVX[8] + AV_HW, CITY.x1, BRIDGE.z + 10, MEGA.z - 8, 0.022, 6); uvm(side, AVX[8] + AV_HW, CITY.x1, MEGA.z + 8, CITY.z1, 0.022, 6);
    uvm(side, EAST.x0, AVX[9] - AV_HW, EAST.z0, BRIDGE.z - 10, 0.022, 6); uvm(side, EAST.x0, AVX[9] - AV_HW, BRIDGE.z + 10, MEGA.z - 9, 0.022, 6); uvm(side, EAST.x0, AVX[9] - AV_HW, MEGA.z + 9, EAST.z1, 0.022, 6);
    uvm(wood, AVX[10] + AV_HW, EAST.x1, EAST.z0, MEGA.z - 9, 0.022, 5); uvm(wood, AVX[10] + AV_HW, EAST.x1, MEGA.z + 9, EAST.z1, 0.022, 5);
    uvm(wood, AVX[9] - AV_HW, AVX[10] + AV_HW, EAST.z0, STZ[2] - ST_HW, 0.021, 5); uvm(wood, AVX[9] - AV_HW, AVX[10] + AV_HW, STZ[8] + ST_HW, EAST.z1, 0.021, 5);
    for (const p of city.piers) uvm(wood, p.x0, p.x1, p.z0, p.z1, 0.01, 5);
    for (const [g, k] of [[side, 'trottoir'], [wood, 'bois'], [plaza, 'place'], [dirt, 'terre'], [grass, 'herbe'], [court, 'terrain']]) add(g.build(true), lam(TX.pavement(k), 2));
    add(curb.build(), propMat);

    // marquage au sol
    const mk = new GB(), Wt = '#efe9e2', Y = '#ffc53a', y = 0.03, gl = 0.16;
    const line = (x0, x1, z0, z1, c = Wt) => mk.flat(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), y, c, gl);
    for (const r of city.roads) {
      if (r.bridge) continue;
      const cross = r.av ? ST_HW : AV_HW, a0 = (r.av ? r.a.z : r.a.x) + cross, a1 = (r.av ? r.b.z : r.b.x) - cross, c = r.av ? r.a.x : r.a.z;
      const L = (o, w, s0, s1, col) => (r.av ? line(c + o - w / 2, c + o + w / 2, s0, s1, col) : line(s0, s1, c + o - w / 2, c + o + w / 2, col));
      if (r.av) {
        for (const q of [-1, 1]) { L(q * 4.1, 0.16, a0 + 5, a1 - 5, Y); L(q * 4.45, 0.16, a0 + 5, a1 - 5, Y); for (let s = a0 + 7; s < a1 - 7; s += 9) L(q * 8.9, 0.16, s, s + 3.6); L(q * 13.4, 0.14, a0 + 5, a1 - 5); }
        for (let s = a0 + 8; s < a1 - 8; s += 12) for (const q of [-1, 1]) { const x = c + q * 1.9; mk.quad([x - 1.7, y, s + (q > 0 ? 3.4 : 0) + 0.5], [x + 1.7, y, s + (q > 0 ? 0 : 3.4) + 0.5], [x + 1.7, y, s + (q > 0 ? 0 : 3.4)], [x - 1.7, y, s + (q > 0 ? 3.4 : 0)], Y, 0.06); }
      } else { for (let s = a0 + 7; s < a1 - 7; s += 7) L(0, 0.18, s, s + 3.4, Y); for (const q of [-1, 1]) L(q * 8.4, 0.14, a0 + 5, a1 - 5); }
      // passages piétons et lignes d'arrêt
      for (const [s, d] of [[a0, 1], [a1, -1]]) {
        const hw = r.hw - 0.6; for (let o = -hw + 0.3; o < hw; o += 1.5) L(o + 0.4, 0.75, s + d * 0.7, s + d * 3.7);
        const q = r.av ? (d > 0 ? 1 : -1) : (d > 0 ? -1 : 1);   // demi-chaussée des véhicules qui arrivent
        const i0 = r.av ? 4.6 : 0.4; L(q * (i0 + (r.hw - i0) / 2), r.hw - i0 - 0.5, s + d * 4.5, s + d * 5.1);
      }
    }
    // terrain de sport des parvis, plaques d'égout
    for (const b of city.blocks) if (b.type === 'parvis') { for (const o of [-26, 26]) { line(b.cx + o - 12, b.cx + o + 12, b.cz - 24, b.cz - 23.8); line(b.cx + o - 12, b.cx + o + 12, b.cz + 23.8, b.cz + 24); line(b.cx + o - 12, b.cx + o - 11.8, b.cz - 24, b.cz + 24); line(b.cx + o + 11.8, b.cx + o + 12, b.cz - 24, b.cz + 24); line(b.cx + o - 12, b.cx + o + 12, b.cz - 0.1, b.cz + 0.1); } }
    add(mk.build(), glowPatch(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: 0 })));
    const holes = city.manholes = [];
    for (const r of city.roads) if (!r.bridge && rng() < 0.42) { const t = r.len * rng.range(0.3, 0.7), o = r.av ? rng.pick([-8.9, 8.9]) : rng.pick([-2, 2]); holes.push([r.a.x + r.dx * t + (r.av ? o : 0), r.a.z + r.dz * t + (r.av ? 0 : o)]); }
    const mh = new GB(); mh.cyl(0, 0.03, 0, 0.5, 0.02, '#3a3642', 0, [0, 0, 0], 14); mh.cyl(0, 0.035, 0, 0.38, 0.02, '#544e5c', 0, [0, 0, 0], 10); inst(mh.build(), propMat, holes, (h) => mat4(h[0], 0, h[1]));

    // étang, eau du fleuve
    const waterMat = view.water = new THREE.ShaderMaterial({ uniforms: { uTime: shared.time, uSun: { value: SUN }, uFog: { value: new THREE.Color(FOG) } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `varying vec3 vW; uniform float uTime; uniform vec3 uSun, uFog;
        void main(){ vec2 p = vW.xz; float t = uTime;
          vec2 g = vec2(cos(p.x*.21+t*1.1)+.6*cos(p.x*.53-p.y*.31+t*1.7)+.35*cos(p.x*1.3+p.y*.9-t*2.3), cos(p.y*.24-t*.9)+.6*cos(p.y*.47+p.x*.27-t*1.5)+.35*cos(p.y*1.2-p.x*.8+t*2.));
          vec3 v = cameraPosition - vW; float d = length(v); v /= d;
          vec3 n = normalize(vec3(-g.x*.075, 1., -g.y*.075)); float f = pow(1.-max(dot(n,v),0.), 3.);
          vec3 r = reflect(-v,n); float s = pow(max(dot(r, normalize(uSun+vec3(0.,.04,0.))),0.), 42.);
          vec3 c = mix(vec3(.05,.075,.17), vec3(.78,.36,.42), f*.85) + vec3(2.6,1.15,.45)*s;
          c = mix(c, uFog, smoothstep(200., 1100., d)*.75);
          gl_FragColor = vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const wp = new THREE.PlaneGeometry(3600, 3600, 1, 1); wp.rotateX(-Math.PI / 2); wp.translate(150, -3.2, 0); add(wp, waterMat);
    const pd = new THREE.CircleGeometry(1, 40); pd.rotateX(-Math.PI / 2); pd.scale(city.pond.rx, 1, city.pond.rz); pd.translate(city.pond.x, 0.07, city.pond.z); add(pd, waterMat);
    const rim = new THREE.RingGeometry(1, 1.05, 48); rim.rotateX(-Math.PI / 2); rim.scale(city.pond.rx, 1, city.pond.rz * 1.03); rim.translate(city.pond.x, 0.09, city.pond.z); add(rim, new THREE.MeshLambertMaterial({ color: '#b9a99c' }));
  }

  // ---------- immeubles ----------
  function facadeMat(tx, glow, cw, ch, n, roof) {
    const m = new THREE.MeshLambertMaterial({ map: tx.map, emissiveMap: tx.glow, emissive: '#ffffff', emissiveIntensity: glow });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSeed; varying float vTop; varying float vH;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          { vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
            float wd = abs(normal.x) > .5 ? sc.z : sc.x;
            vec2 k = vec2(max(1., floor(wd/${cw.toFixed(2)}+.5))*uv.x/${n[0].toFixed(1)}, max(1., floor(sc.y/${ch.toFixed(2)}+.5))*uv.y/${n[1].toFixed(1)}) + aSeed;
            vMapUv = k; vEmissiveMapUv = k; vTop = normal.y; vH = (instanceMatrix*vec4(position,1.)).y; }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop; varying float vH;')
        .replace('#include <map_fragment>', `#include <map_fragment>\nif (vTop > .5) diffuseColor.rgb = ${roof};`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (vTop > .5) totalEmissiveRadiance = vec3(0.); else totalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.62,.5)*(.55*exp(-vH/9.)+.05);`);
    };
    return m;
  }
  function buildings() {
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const by = [[], [], [], [], []]; for (const b of city.buildings) by[b.style].push(b);
    const seed = (g, l, n) => { const a = new Float32Array(l.length * 2); l.forEach((b, i) => { a[i * 2] = (b.seed % n) / n; a[i * 2 + 1] = 0; }); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(a, 2)); };
    by.forEach((l, s) => {
      const g = box.clone(); seed(g, l, 16);
      inst(g, facadeMat(TX.facade(s), [1.25, 1.15, 1.2, 1.2, 1.7][s], [2.8, 3.2, 3.0, 3.2, 3.0][s], 3.6, [16, 16], 'vec3(.30,.25,.33)'), l, (b, i, m) => { const t = 0.82 + b.tint * 0.36; m.setColorAt(i, _c.setRGB(t, t * (0.96 + b.tint * 0.06), t)); return mat4(b.x, b.y0, b.z, 0, b.w, b.h, b.d); });
    });
    // rez-de-chaussée commerçants, corniches
    const base = city.buildings.filter((b) => b.base && !b.low), g = box.clone(); seed(g, base, 8);
    inst(g, facadeMat(TX.storefront(), 1.35, 5.2, 4.6, [8, 1], 'vec3(.42,.36,.42)'), base, (b) => mat4(b.x, 0, b.z, 0, b.w + 0.25, 4.6, b.d + 0.25));
    const corn = new THREE.BoxGeometry(1, 1, 1); const cl = city.buildings.filter((b) => (b.style === 2 || b.style === 3) && !b.low);
    inst(corn, new THREE.MeshLambertMaterial({ color: '#c0a090' }), cl, (b) => mat4(b.x, b.y0 + b.h, b.z, 0, b.w + 0.7, 0.8, b.d + 0.7));
    // châteaux d'eau et édicules
    const wt = new GB(); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) wt.limb([x * 1.3, 0, z * 1.3], [x * 1.1, 3.2, z * 1.1], 0.12, '#4a3a40'); wt.cyl(0, 5, 0, 1.8, 3.6, '#8a5a42', 0, [0, 0, 0], 12); wt.cyl(0, 7.5, 0, 2.0, 1.5, '#5a3e3c', 0, [0, 0, 0], 12, 0.05); wt.cyl(0, 3.9, 0, 1.86, 0.14, '#3c2c2c', 0, [0, 0, 0], 12); wt.cyl(0, 6, 0, 1.86, 0.14, '#3c2c2c', 0, [0, 0, 0], 12);
    instS(wt.build(), propMat, city.waterTowers, (t) => mat4(t.x, t.y, t.z, t.x), 420, (t) => [t.x, t.z]);
    const ac = new GB(); ac.box(0, 0.5, 0, 1, 1, 1, '#8c8494'); ac.box(0, 1.01, 0, 0.7, 0.04, 0.7, '#3c3846'); inst(ac.build(), propMat, city.roofBoxes, (t) => mat4(t.x, t.y, t.z, 0, t.w, t.h, t.d));
    const an = new GB(); an.cyl(0, 6, 0, 0.18, 12, '#c8b8c8', 0, [0, 0, 0], 6, 0.3); an.sph(0, 12, 0, 0.5, 0.5, 0.5, '#ff2030', 4, [0, 0, 0], 8); inst(an.build(), propMat, city.roofBoxes.filter((t) => t.ant), (t) => mat4(t.x, t.y + t.h, t.z));
  }

  // ---------- façades : néons, écrans géants, escaliers de secours, échafaudages ----------
  function panel(gb, cx, cy, cz, nx, nz, w, h, uv, color = '#ffffff', glow = 1) {
    const rx = nz * w / 2, rz = -nx * w / 2, a = h / 2;
    gb.quad([cx - rx, cy - a, cz - rz], [cx + rx, cy - a, cz + rz], [cx + rx, cy + a, cz + rz], [cx - rx, cy + a, cz - rz], color, glow, uv);
  }
  function facades() {
    const neon = new GB(), frame = new GB(), scr = new GB(), cells = [], esc = [], sca = [], pools = [];
    const cols = ['#ff3d9a', '#31e0ff', '#ffb02e', '#8dff5a', '#c07bff'];
    for (const f of city.signs) {
      const tx = f.nz, tz = -f.nx, at = (o, d) => [f.x + tx * o + f.nx * d, f.z + tz * o + f.nz * d];
      const ry = Math.atan2(f.nx, f.nz);
      if (f.ts) {
        // écrans superposés
        let y = 7; const w = f.len * 0.86; const top = f.h * 0.92;
        while (y < Math.min(top - 8, 60)) { const h = Math.min(rng.range(9, 17), top - y); const [x, z] = at(0, 0.7); panel(scr, x, y + h / 2, z, f.nx, f.nz, w, h, [0, 0, 1, 1]); const c = rng() * 7.99; for (let k = 0; k < 6; k++) cells.push(c, w / h);
          frame.add(new THREE.BoxGeometry(1, 1, 1), [f.x + f.nx * 0.35, y + h / 2, f.z + f.nz * 0.35], [0, ry, 0], [w + 0.5, h + 0.5, 0.6], '#1c1826'); y += h + rng.range(1, 2.5); }
        const p = at(0, 7); pools.push([p[0], p[1], rng.pick(cols), 26]);
        for (const o of [-0.3, 0.3]) { const [x, z] = at(o * f.len, 0.32); panel(neon, x, 5.4, z, f.nx, f.nz, 7, 1.75, TX.neonUV.h(rng.int(0, 15)), '#ffffff', 2.4); }
        continue;
      }
      const r = rng();
      // enseigne verticale en drapeau, lisible des deux côtés
      if (f.h > 13 && rng() < 0.5) {
        const o = rng.range(-0.38, 0.38) * f.len, [x, z] = at(o, 1.35), uv = TX.neonUV.v(rng.int(0, 15)), h = Math.min(7.2, f.h - 7), y = 6 + h / 2;
        for (const s of [-1, 1]) panel(neon, x + tx * s * 0.13, y, z + tz * s * 0.13, tx * s, tz * s, 1.8, h, uv, '#ffffff', 2.6);
        frame.add(new THREE.BoxGeometry(1, 1, 1), [x, y, z], [0, ry, 0], [0.2, h + 0.15, 1.95], '#241c30');
        const p = at(o, 4); pools.push([p[0], p[1], rng.pick(cols), 11]);
      }
      if (rng() < 0.42) { const [x, z] = at(rng.range(-0.2, 0.2) * f.len, 0.3); panel(neon, x, 5.6, z, f.nx, f.nz, 6.4, 1.6, TX.neonUV.h(rng.int(0, 15)), '#ffffff', 2.3); }
      if ((f.style === 2 || f.style === 3) && r < 0.75) { const o = rng.range(-0.25, 0.25) * f.len, n = Math.min(6, Math.floor((f.h - 6) / 3.6)); for (let k = 0; k < n; k++) { const [x, z] = at(o, 0); esc.push([x, 5.4 + k * 3.6, z, ry, k % 2 ? -1 : 1]); } }
      else if (r > 0.86) { for (let o = -f.len / 2 + 3; o < f.len / 2 - 2; o += 6) { const [x, z] = at(o, 0); sca.push([x, 0, z, ry]); } }
      if (f.h > 60 && rng() < 0.5) { const [x, z] = at(0, 0.3); for (const o of [-0.49, 0.49]) { const q = at(o * f.len, 0.12); neon.box(q[0], f.h * 0.17 + 5, q[1], 0.18, f.h * 0.3, 0.18, rng.pick(cols), 0); } }
    }
    // néons (atlas)
    const nm = new THREE.MeshBasicMaterial({ map: TX.neonAtlas() }); nm.color.setRGB(2.3, 2.3, 2.3); add(neon.build(true), nm);
    add(frame.build(), propMat);
    // écrans animés entièrement dans le shader (aucun envoi de texture par image)
    const sg = scr.build(true); const ca = new Float32Array(cells.length / 2), asp = new Float32Array(cells.length / 2); for (let i = 0; i < ca.length; i++) { ca[i] = cells[i * 2]; asp[i] = cells[i * 2 + 1]; }
    sg.setAttribute('aCell', new THREE.BufferAttribute(ca, 1)); sg.setAttribute('aAsp', new THREE.BufferAttribute(asp, 1));
    const sm = new THREE.MeshBasicMaterial({ map: TX.screenAtlas() });
    sm.onBeforeCompile = (sh) => { sh.uniforms.uTime = shared.time;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCell, aAsp; varying float vCell, vAsp;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvCell = aCell; vAsp = aAsp;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCell, vAsp; uniform float uTime;')
        .replace('#include <map_fragment>', `
          float T = uTime*.22 + vCell*1.37; float k = floor(T), f = fract(T); vec2 u = vMapUv;
          float wipe = smoothstep(0., .09, f); float kk = u.x < wipe ? k : k - 1.;
          float rep = max(1., floor(vAsp/1.7+.4)); u.x = fract(u.x*rep); if (vAsp < 1.15) { u.y = fract(u.y*2.); }
          float cell = mod(floor(vCell) + kk*3., 8.);
          vec2 a = (vec2(mod(cell,2.), 3.-floor(cell/2.)) + clamp(u, .012, .988)) / vec2(2.,4.);
          vec3 c = texture2D(map, a).rgb; c *= .9 + .1*sin(vMapUv.y*220. - uTime*7.); c += .25*smoothstep(.04,0.,abs(u.x-wipe))*step(f,.09);
          diffuseColor.rgb = c*1.55;`); };
    add(sg, sm);
    // escaliers de secours
    const eg = new GB(), ec = '#3a2f3c'; eg.box(0, 0, 0.75, 5, 0.09, 1.3, ec); eg.box(0, 1.0, 1.4, 5, 0.06, 0.06, ec); eg.box(0, 0.5, 1.4, 5, 0.05, 0.05, ec); for (const x of [-2.5, -1.25, 0, 1.25, 2.5]) eg.box(x, 0.5, 1.4, 0.06, 1, 0.06, ec); for (const x of [-2.5, 2.5]) eg.box(x, 1.0, 0.75, 0.06, 0.06, 1.3, ec);
    for (const z of [0.5, 1.0]) eg.limb([-1.9, 0, z], [1.7, 3.6, z], 0.06, ec, 0, 4); for (let k = 1; k < 7; k++) eg.box(-1.9 + k * 0.52, k * 0.52, 0.75, 0.32, 0.05, 0.5, ec);
    instS(eg.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), esc, (e) => mat4(e[0], e[1], e[2], e[3], e[4], 1, 1), 230, (e) => [e[0], e[2]]);
    // échafaudages de trottoir
    const sc = new GB(), pc = '#8a90a0'; for (const x of [-2.9, 0, 2.9]) for (const z of [0.4, 2.9]) sc.box(x, 4.4, z, 0.11, 8.8, 0.11, pc); for (const y of [3.6, 6.2, 8.8]) { sc.box(0, y, 1.65, 6, 0.14, 2.7, '#b98a56'); sc.box(0, y + 0.95, 2.9, 6, 0.07, 0.07, pc); } sc.box(0, 4.0, 3.02, 6, 0.8, 0.08, '#2c8a62'); sc.limb([-2.9, 3.7, 2.9], [2.9, 6.2, 2.9], 0.05, pc, 0, 4); sc.limb([2.9, 6.2, 2.9], [-2.9, 8.8, 2.9], 0.05, pc, 0, 4); sc.box(0, 3.45, 1.6, 1.6, 0.06, 0.12, '#fff0c0', 3);
    instS(sc.build(), propMat, sca, (e) => mat4(e[0], 0, e[2], e[3]), 260, (e) => [e[0], e[2]]);
    view.pools = pools;
  }

  // ---------- tremplins ----------
  function jumps() {
    const surf = new GB(), st = new GB(), arrows = [];
    const K = { chantier: '#ff9a1a', camion: '#ffd21a', marches: '#ff2a3a', chantierXL: '#ff9a1a', kicker: '#19e0ff', jetee: '#19e0ff', etang: '#8dff5a', mega: '#ff2d8a' };
    const strip = (s, u0, u1, sgn, col, lift = 0.03) => { // surface à chevrons, défilant vers le sommet
      const n = Math.max(1, Math.round(Math.abs(u1 - u0) / 1.6)), P = (u, side) => { const h = W.profile(s, u) + lift, c = s.start + s.dir * u; return s.axis === 'z' ? [s.c + side * s.w / 2, h, c] : [c, h, s.c + side * s.w / 2]; };
      for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n; const q = (s.axis === 'z' ? 1 : -1) * s.dir;
        const A = P(a, -1), B = P(a, 1), C = P(b, 1), D = P(b, -1); const va = sgn > 0 ? a : s.L - a, vb = sgn > 0 ? b : s.L - b;
        const ul = 0.5 - s.w / 14, ur = 0.5 + s.w / 14; if (q > 0) surf.quad(B, A, D, C, col, 1, [ur, va, ul, vb]); else surf.quad(A, B, C, D, col, 1, [ul, va, ur, vb]); }
    };
    for (const j of city.jumps) { const s = j.solids[0], col = K[s.tag];
      const cx = (s.x0 + s.x1) / 2, cz = (s.z0 + s.z1) / 2, pos = (u, side, y) => { const c = s.start + s.dir * u; return s.axis === 'z' ? [s.c + side, y, c] : [c, y, s.c + side]; };
      strip(s, 0, s.L1, 1, col); if (s.flat) strip(s, s.L1, s.L1 + s.flat, 1, col); if (s.L2) strip(s, s.L1 + s.flat, s.L, -1, col);
      // flancs pleins, liserés lumineux, montants
      const N = 14; for (let i = 0; i < N; i++) { const a = (s.L * i) / N, b = (s.L * (i + 1)) / N, ha = W.profile(s, a), hb = W.profile(s, b), bs = s.base;
        for (const q of [-1, 1]) {
          const o = q * s.w / 2; const stripe = s.tag === 'marches' ? '#a01526' : i % 2 ? '#2a2632' : ({ chantier: '#e8791a', chantierXL: '#d8781e', camion: '#d9b21a', kicker: '#a06a3c', jetee: '#a06a3c', etang: '#a5703e', mega: '#6a5a78' })[s.tag];
          const A = pos(a, o, bs), B = pos(b, o, bs), C = pos(b, o, hb), D = pos(a, o, ha); st.quad(A, B, C, D, stripe); st.quad(B, A, D, C, stripe);
          st.limb(pos(a, o, ha + 0.06), pos(b, o, hb + 0.06), 0.09, col, 2.6, 4);
        } }
      if (!s.L2) { const h = s.top, o = s.w / 2; const A = pos(s.L, -o, s.base), B = pos(s.L, o, s.base), C = pos(s.L, o, h), D = pos(s.L, -o, h); st.quad(A, B, C, D, '#4a3f52'); st.quad(B, A, D, C, '#4a3f52'); for (let y = s.base + 0.6; y < h; y += 1.1) st.limb(pos(s.L + 0.05, -o, y), pos(s.L + 0.05, o, y), 0.07, '#ff3040', 1.6, 4); }
      const top = pos(s.L1 + s.flat / 2, 0, 0); arrows.push([top[0], s.top + (s.mega ? 10 : 7.5), top[2], s.axis === 'x' ? Math.PI / 2 : 0, s.mega ? 2.2 : 1.2, col]);
      if (s.tag === 'chantier') { for (const q of [-1, 1]) for (const u of [0.6, s.L - 0.6]) { const p = pos(u, q * (s.w / 2 + 0.35), 0); st.cyl(p[0], 3, p[2], 0.09, 6, '#e8e0e0', 0, [0, 0, 0], 6); st.box(p[0], 6.1, p[2], 0.5, 0.5, 0.5, '#ffb01a', 4); st.box(p[0], 1.0, p[2], 0.7, 0.7, 0.7, '#e8791a'); } }
      if (s.tag === 'camion') { // plateau de porte-voitures
        for (const q of [-1, 1]) for (const u of [15, 16.6, 21.5, 23]) { const p = pos(u, q * 2.75, 0.55); st.cyl(p[0], 0.55, p[2], 0.55, 0.5, '#14141a', 0, [0, 0, Math.PI / 2], 12); st.cyl(p[0] + q * 0.2, 0.55, p[2], 0.28, 0.2, '#9a9aa8', 0, [0, 0, Math.PI / 2], 8); }
        for (const q of [-1, 1]) for (const u of [13, 19, 25]) { const p = pos(u, q * 2.85, 2.8); st.box(p[0], p[1], p[2], 0.14, 0.3, 0.5, '#ff9a1a', 4); }
      }
      if (s.tag === 'chantierXL') { for (let u = 8; u < s.L; u += 7) for (const q of [-1, 1]) { const h = W.profile(s, u), p = pos(u, q * (s.w / 2 + 0.25), 0); st.cyl(p[0], (h + 3) / 2, p[2], 0.11, h + 3, '#c8ccd8', 0, [0, 0, 0], 6); st.box(p[0], h + 3, p[2], 0.35, 0.35, 0.35, '#ffb01a', 3.5); } crane(cx + 27, cz - s.dir * 6, 46, s.dir); }
      if (s.tag === 'marches') for (let u = 1; u < s.L; u += 1.6) { const h = W.profile(s, u); st.limb(pos(u, -s.w / 2, h + 0.05), pos(u, s.w / 2, h + 0.05), 0.045, '#ffb0b8', 1.2, 4); }
    }
    // bandes d'accélération
    for (const p of W.pads) { const len = 1.5; for (let x = p.x0; x < p.x1 - 0.1; x += len) { const xa = x, xb = x + len, h = (q) => W.ground(q, (p.z0 + p.z1) / 2, 30, 0) + 0.06; const va = p.dx > 0 ? xa - p.x0 : p.x1 - xa, vb = p.dx > 0 ? xb - p.x0 : p.x1 - xb; surf.quad([xa, h(xa), p.z0], [xa, h(xa), p.z1], [xb, h(xb), p.z1], [xb, h(xb), p.z0], '#19e0ff', 1, [0, va, 1, vb]); } }
    const cm = new THREE.ShaderMaterial({ uniforms: { uTime: shared.time }, vertexShader: 'attribute float aGlow; varying vec2 vU; varying vec3 vC; varying float vD; void main(){ vU = uv; vC = color; vec4 m = modelViewMatrix*vec4(position,1.); vD = -m.z; gl_Position = projectionMatrix*m; }', vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      fragmentShader: `varying vec2 vU; varying vec3 vC; varying float vD; uniform float uTime; void main(){ float v = vU.y*.28 - uTime*1.1 + abs(vU.x-.5)*1.1; float w = fwidth(v); float f = abs(fract(v)-.5); float s = smoothstep(.25-w,.25+w,f); s = mix(s,.5,smoothstep(.3,.9,w)); vec3 c = mix(vec3(.10,.08,.13), vC*mix(.95,1.6,smoothstep(14.,80.,vD)), s); gl_FragColor = vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    add(surf.build(true), cm); add(st.build(), propMat);
    // toits praticables : liserés néon, marquage de piste, édicules sur les côtés
    for (const b of city.blocks) if (b.roof) { const y = b.roof, c = '#19e0ff';
      for (const x of [b.x0, b.x1]) st.box(x, y + 0.1, b.cz, 0.35, 0.3, b.z1 - b.z0, c, 1.6); for (const z of [b.z0, b.z1]) st.box(b.cx, y + 0.02, z, b.x1 - b.x0, 0.2, 0.35, c, 1.6);
      for (const q of [-1, 1]) st.box(b.cx + q * 8, y + 0.02, b.cz, 0.3, 0.04, b.z1 - b.z0, '#ffc53a', 0.5);
      for (let z = b.z0 + 6; z < b.z1 - 16; z += 8) for (const q of [-1, 1]) st.box(b.cx + q * 13, y + 0.15, z, 0.3, 0.3, 0.3, '#ff2d8a', 4); }
    // grande flèche lumineuse au-dessus de chaque tremplin
    const ag = new GB(); for (const y of [0, 1.5]) for (const q of [-1, 1]) ag.box(q * 0.85, y, 0, 2.1, 0.42, 0.22, '#ffffff', 1, [0, 0, 0]); const agm = new THREE.BufferGeometry(); { const b = new GB(); for (const y of [0, 1.4]) for (const q of [-1, 1]) b.limb([0, y + 1.3, 0], [q * 1.5, y, 0], 0.22, '#ffffff', 1, 4); agm.copy(b.build()); }
    const am = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.92, fog: false }); am.onBeforeCompile = (sh) => { sh.uniforms.uTime = shared.time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', 'vec3 transformed = position; transformed.y += .7*sin(uTime*3.2 + instanceMatrix[3].z);'); };
    inst(agm, am, arrows, (a, i, m) => { m.setColorAt(i, _c.set(a[5]).multiplyScalar(2)); return mat4(a[0], a[1], a[2], a[3], a[4], a[4], a[4]); });
    function crane(x, z, h, dir) { const c = '#e8a01a'; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) st.box(x + a, h / 2, z + b, 0.22, h, 0.22, c); for (let y = 2; y < h; y += 4) { st.limb([x - 1, y, z - 1], [x + 1, y + 3, z - 1], 0.08, c, 0, 4); st.limb([x + 1, y, z + 1], [x - 1, y + 3, z + 1], 0.08, c, 0, 4); } st.box(x, h + 1, z + dir * 14, 1.4, 1.4, 46, c); st.box(x, h + 2.2, z, 2.4, 3, 2.4, '#e8e0e0'); st.box(x, h, z - dir * 8, 2, 2.6, 4, '#6a6070'); st.box(x, h - 12, z + dir * 26, 0.12, 24, 0.12, '#222'); st.box(x, h - 25, z + dir * 26, 2.4, 2, 2.4, '#d85a2a'); st.sph(x, h + 4.2, z, 0.5, 0.5, 0.5, '#ff2030', 4, [0, 0, 0], 8); st.sph(x, h + 2.1, z + dir * 36, 0.4, 0.4, 0.4, '#ff2030', 4, [0, 0, 0], 8); }
  }

  // ---------- grand pont suspendu ----------
  function bridge() {
    const B = BRIDGE, g = new GB(), c1 = '#7a6f94', c2 = '#5b5278', N = 64, h = (x) => { const u = x - B.x0; return 0.5 * B.H * (1 - Math.cos((TAU * u) / B.L)); };
    const x1 = B.x0 + B.L, hw = B.w / 2, asphaltC = '#6c6a7c';
    for (let i = 0; i < N; i++) { const a = B.x0 + (B.L * i) / N, b = B.x0 + (B.L * (i + 1)) / N, ya = h(a) + 0.02, yb = h(b) + 0.02;
      g.quad([a, ya, B.z + hw], [b, yb, B.z + hw], [b, yb, B.z - hw], [a, ya, B.z - hw], asphaltC);
      g.quad([a, ya - 1.6, B.z - hw], [b, yb - 1.6, B.z - hw], [b, yb - 1.6, B.z + hw], [a, ya - 1.6, B.z + hw], c2);
      for (const q of [-1, 1]) { const z = B.z + q * hw; const A = [a, ya - 1.6, z], C = [b, yb - 1.6, z], D = [b, yb + 0.35, z], E = [a, ya + 0.35, z]; g.quad(A, C, D, E, c1); g.quad(C, A, E, D, c1); g.limb([a, ya + 1.1, z], [b, yb + 1.1, z], 0.08, '#ffb0d0', 1.1, 4); g.limb([a, ya, z], [a, ya + 1.1, z], 0.06, c1, 0, 4); }
      if (i % 2) { g.quad([a, ya + 0.02, B.z + 0.09], [b, yb + 0.02, B.z + 0.09], [b, yb + 0.02, B.z - 0.09], [a, ya + 0.02, B.z - 0.09], '#ffc53a', 0.2); } for (const q of [-1, 1]) g.quad([a, ya + 0.02, B.z + q * 8.6 + 0.08], [b, yb + 0.02, B.z + q * 8.6 + 0.08], [b, yb + 0.02, B.z + q * 8.6 - 0.08], [a, ya + 0.02, B.z + q * 8.6 - 0.08], '#efe9e2', 0.2);
    }
    const tx = [B.x0 + 66, x1 - 66], top = 58, bulbs = [];
    for (const x of tx) { for (const q of [-1, 1]) { const z = B.z + q * 11.8; g.box(x, top / 2 - 5, z, 4, top + 10, 3, c1); g.box(x, top + 0.8, z, 5, 1.6, 4, c2); g.sph(x, top + 3, z, 0.7, 0.7, 0.7, '#ff2030', 4, [0, 0, 0], 8); } g.box(x, top - 3, B.z, 3, 6, 21, c1); g.box(x, 32, B.z, 2.6, 4, 21, c1); g.limb([x, 34, B.z - 10], [x, top - 6, B.z + 10], 0.7, c2, 0, 4); g.limb([x, 34, B.z + 10], [x, top - 6, B.z - 10], 0.7, c2, 0, 4); g.box(x, 28.6, B.z, 0.4, 2.2, 14, '#ff4fa0', 1.5); }
    const cable = (x) => { if (x < tx[0]) return THREE.MathUtils.lerp(4, top, Math.pow((x - B.x0) / (tx[0] - B.x0), 1.15)); if (x > tx[1]) return THREE.MathUtils.lerp(4, top, Math.pow((x1 - x) / (x1 - tx[1]), 1.15)); const m = (x - (tx[0] + tx[1]) / 2) / ((tx[1] - tx[0]) / 2); return 21 + (top - 21) * m * m; };
    for (const q of [-1, 1]) { const z = B.z + q * 11; for (let i = 0; i < 60; i++) { const a = B.x0 + (B.L * i) / 60, b = B.x0 + (B.L * (i + 1)) / 60; g.limb([a, cable(a), z], [b, cable(b), z], 0.28, c2, 0, 5); bulbs.push([a, cable(a) + 0.4, z]); if (cable(a) > h(a) + 2) g.limb([a, h(a), z], [a, cable(a), z], 0.05, '#a89cc0', 0, 3); } }
    add(g.build(), propMat);
    const bg = new GB(); bg.sph(0, 0, 0, 0.32, 0.32, 0.32, '#ffe2b0', 4, [0, 0, 0], 6); inst(bg.build(), propMat, bulbs, (b) => mat4(b[0], b[1], b[2]));
  }

  // ---------- vieux pont coupé ----------
  function mega() {
    const M = MEGA, g = new GB(), rust = '#8a5a58', r2 = '#5d4452';
    for (const j of city.jumps) { const s = j.solids[0]; if (!s.mega) continue;
      for (let u = 6; u < s.L; u += 9) { const x = s.start + s.dir * u, h = W.profile(s, u); for (const q of [-1, 1]) { const z = M.z + q * 8; g.box(x, (h - 6) / 2, z, 1.0, h + 6, 1.0, r2); if (u > 14) { g.limb([x, h + 0.4, z], [x, h + 7, z], 0.2, rust, 0, 5); if (u + 9 < s.L) { const xn = x + s.dir * 9, hn = W.profile(s, u + 9); g.limb([x, h + 7, z], [xn, hn + 7, z], 0.24, rust, 0, 5); g.limb([x, h + 0.4, z], [xn, hn + 7, z], 0.14, rust, 0, 4); g.limb([x, h + 1.1, z], [xn, hn + 1.1, z], 0.1, '#ff2d8a', 2.4, 4); } } } }
      const xe = s.start + s.dir * s.L; for (const q of [-1, 1]) { g.limb([xe, s.top, M.z + q * 6], [xe + s.dir * 3, s.top - 1.6, M.z + q * 6.4], 0.16, rust, 0, 4); g.limb([xe, s.top - 0.5, M.z + q * 3], [xe + s.dir * 2.2, s.top - 2.4, M.z + q * 2.7], 0.14, rust, 0, 4); g.cyl(xe, s.top + 5, M.z + q * 8.6, 0.25, 10, '#f0e0e8', 0, [0, 0, 0], 6); g.sph(xe, s.top + 10.4, M.z + q * 8.6, 0.8, 0.8, 0.8, '#ff2d8a', 5, [0, 0, 0], 8); } }
    add(g.build(), propMat);
  }

  // ---------- littoral ----------
  function shore() {
    const g = new GB(), wall = '#7a6a78';
    const quay = (x0, x1, z0, z1) => { const y = -4, T = (a, b) => { g.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], 0, b[1]], [a[0], 0, a[1]], wall); }; T([x0, z1], [x1, z1]); T([x1, z1], [x1, z0]); T([x1, z0], [x0, z0]); T([x0, z0], [x0, z1]); };
    quay(CITY.x0, CITY.x1, CITY.z0, CITY.z1); quay(EAST.x0, EAST.x1, EAST.z0, EAST.z1);
    for (const p of city.piers) { quay(p.x0, p.x1, p.z0, p.z1); for (let z = p.z0 + 4; z < p.z1; z += 12) for (const x of [p.x0, p.x1 - 3]) g.cyl(x - 0.4, -1, z, 0.45, 5, '#5a4238', 0, [0, 0, 0], 7); }
    for (const [x0, x1, z0, z1] of city.rails) { const lx = x1 - x0, lz = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, al = lx > lz, L = al ? lx : lz; g.box(cx, 0.25, cz, lx, 0.5, lz, '#8f7f90'); g.box(cx, 1.05, cz, al ? lx : 0.14, 0.1, al ? 0.14 : lz, '#ffb38a', 0.9); for (let o = 1; o < L; o += 4) g.box(al ? x0 + o : cx, 0.75, al ? cz : z0 + o, 0.12, 0.6, 0.12, '#5a5068'); }
    // grande roue lumineuse au bout d'une jetée décorative
    g.box(-590, -1, 260, 60, 2, 50, '#6b4c3c'); for (const q of [-1, 1]) { g.limb([-604, 0, 260 + q * 5], [-590, 34, 260 + q * 3], 0.6, '#e8d8f0', 0, 6); g.limb([-576, 0, 260 + q * 5], [-590, 34, 260 + q * 3], 0.6, '#e8d8f0', 0, 6); }
    // statue au flambeau sur son îlot (silhouette stylisée)
    { const x = -760, z = 520, c = '#6fae9a'; g.cyl(x, -1, z, 60, 6, '#7a6a68', 0, [0, 0, 0], 8, 0.9); g.box(x, 12, z, 26, 22, 26, '#a08a88'); g.box(x, 30, z, 16, 16, 16, '#b09a94'); g.cyl(x, 58, z, 9, 42, c, 0, [0, 0, 0], 9, 0.55); g.sph(x, 84, z, 4.6, 5.6, 4.6, c); for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.6; g.limb([x, 88, z], [x + 2, 88 + Math.cos(a) * 9, z + Math.sin(a) * 9], 0.5, c, 0.2, 4); } g.limb([x, 76, z - 5], [x + 2, 104, z - 13], 1.8, c, 0, 6); g.limb([x, 74, z + 5], [x + 7, 64, z + 8], 1.8, c, 0, 6); g.cyl(x + 2, 106, z - 13.4, 2.4, 3, '#c0a060', 0, [0, 0, 0], 8, 1.3); g.sph(x + 2, 110, z - 13.4, 2.4, 4, 2.4, '#ffb347', 5); }
    // bateaux
    for (const [x, z, r, s] of [[-700, 30, 0.2, 1], [-660, -420, 1.8, 1], [635, 40, 1.5, 0.8], [640, 420, 0.1, 1], [630, -430, 0.3, 1.2]]) { const c = Math.cos(r), n = Math.sin(r), b = (dx, y, dz, sx, sy, sz, col, gl = 0) => g.box(x + dx * c + dz * n, y, z - dx * n + dz * c, sx, sy, sz, col, gl, [0, r, 0]); b(0, -1.6, 0, 9 * s, 3.4, 34 * s, '#d8682a'); b(0, 1.6, 0, 8 * s, 3, 26 * s, '#f0e6e0'); b(0, 1.8, 0, 8.1 * s, 1, 24 * s, '#ffe0a0', 1.6); b(0, 4.4, -2, 6 * s, 2.6, 14 * s, '#f0e6e0'); b(0, 4.6, -2, 6.1 * s, 0.9, 13 * s, '#ffe0a0', 1.6); b(0, 7, 2, 2 * s, 4, 2 * s, '#2a4a8a'); }
    add(g.build(), propMat);
    const w = new GB(), R = 28; for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU, b = ((i + 1) / 24) * TAU; for (const q of [-1.6, 1.6]) w.limb([Math.cos(a) * R, Math.sin(a) * R, q], [Math.cos(b) * R, Math.sin(b) * R, q], 0.22, ['#ff3d9a', '#31e0ff', '#ffe14a'][i % 3], 3, 4); if (i % 2 === 0) { w.limb([0, 0, 0], [Math.cos(a) * R, Math.sin(a) * R, 0], 0.12, '#c07bff', 1.8, 4); w.box(Math.cos(a) * R, Math.sin(a) * R - 1.6, 0, 2, 2.2, 2.4, ['#ff5a7a', '#5ac8ff', '#ffd24a'][(i / 2) % 3], 0.35); } }
    const wm = new THREE.Mesh(w.build(), propMat); wm.position.set(-590, 34, 260); wm.rotation.y = 0.5; root.add(wm); view.wheel = wm;
  }

  // ---------- mobilier : lampadaires, feux, arbres ----------
  function props() {
    const lamps = [], pools = [], sig = [];
    for (const r of city.roads) { if (r.bridge) continue; const n = r.av ? 2 : 2;
      for (let k = 0; k < n; k++) for (const q of [-1, 1]) { const t = r.len * (0.3 + 0.4 * k) + (q > 0 ? 6 : -6), o = q * (r.hw + 0.8), x = r.a.x + r.dx * t + (r.av ? o : 0), z = r.a.z + r.dz * t + (r.av ? 0 : o); if (W.base(x, z) < 0 || W.push(x, z, 0, 0.3, 1, 0.3) > 0) continue; const ry = r.av ? (q > 0 ? -Math.PI / 2 : Math.PI / 2) : q > 0 ? Math.PI : 0; lamps.push([x, z, ry]); const reach = 2.6; pools.push([x - (r.av ? q * reach : 0), z - (r.av ? 0 : q * reach), '#ffb46a', 17]); } }
    for (let z = 125; z < 385; z += 26) for (const q of [-1, 1]) if (Math.abs(z - 250) > 45) { lamps.push([120 + q * 10.5, z, q > 0 ? -Math.PI / 2 : Math.PI / 2]); pools.push([120 + q * 8, z, '#ffd08a', 14]); }
    const l = new GB(); l.cyl(0, 3.6, 0, 0.09, 7.2, '#3c3548', 0, [0, 0, 0], 6, 0.7); l.cyl(0, 0.35, 0, 0.2, 0.7, '#3c3548', 0, [0, 0, 0], 6); l.limb([0, 7.1, 0], [0, 7.7, 2.5], 0.06, '#3c3548', 0, 5); l.box(0, 7.66, 2.7, 0.34, 0.14, 0.9, '#3c3548'); l.box(0, 7.56, 2.7, 0.26, 0.08, 0.76, '#ffd7a0', 5);
    instS(l.build(), propMat, lamps, (p) => mat4(p[0], 0, p[1], p[2]), 300, (p) => p);
    // halos au sol (lampadaires et reflets des néons sur la chaussée)
    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    const pm = new THREE.MeshBasicMaterial({ map: haloTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.34, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    inst(pg, pm, pools.concat(view.pools), (p, i, m) => { m.setColorAt(i, _c.set(p[2])); return mat4(p[0], 0.06, p[1], 0, p[3], 1, p[3]); }, { renderOrder: 1 });
    // feux tricolores : potence au-dessus de la chaussée, face aux véhicules qui arrivent
    for (const n of city.nodes) for (const r of n.roads) { if (r.bridge) continue; const other = r.a === n ? r.b : r.a; const dx = Math.sign(n.x - other.x), dz = Math.sign(n.z - other.z); const fh = (r.av ? ST_HW : AV_HW) + 1.6, sh = r.hw + 1.4, x = n.x + dx * fh - dz * sh, z = n.z + dz * fh + dx * sh; if (W.base(x, z) < 0) continue; sig.push([x, z, Math.atan2(-dx, -dz), r.av ? 1 : 0]); }
    const s = new GB(); s.cyl(0, 3.2, 0, 0.12, 6.4, '#caa23a', 0, [0, 0, 0], 6, 0.8); s.limb([0, 6.2, 0], [-6.4, 6.6, 0], 0.08, '#caa23a', 0, 5); for (const x of [-6.2, -3.4]) { s.box(x, 6.0, 0, 0.5, 1.45, 0.4, '#e0b43a'); } s.box(0.0, 3, 0.15, 0.4, 1.2, 0.35, '#e0b43a');
    instS(s.build(), propMat, sig, (p) => mat4(p[0], 0, p[1], p[2]), 300, (p) => p);
    const lg = new GB(); [0, 1, 2].forEach((k) => { for (const x of [-6.2, -3.4]) lg.cyl(x, 6.46 - k * 0.46, 0.22, 0.17, 0.06, k === 0 ? '#ff2430' : k === 1 ? '#ffb020' : '#2dff7a', 0, [Math.PI / 2, 0, 0], 10); lg.cyl(0, 3.36 - k * 0.36, 0.34, 0.12, 0.05, k === 0 ? '#ff2430' : k === 1 ? '#ffb020' : '#2dff7a', 0, [Math.PI / 2, 0, 0], 8); });
    // aGlow sert ici à coder la lampe : 0 rouge, 1 orange, 2 vert
    const per = lg.count / 3; for (let i = 0; i < lg.g.length; i++) lg.g[i] = Math.floor(i / per);
    const geo = lg.build();
    const lm = new THREE.MeshBasicMaterial({ vertexColors: true }); lm.onBeforeCompile = (sh) => { sh.uniforms.uLz = lampU.uLz; sh.uniforms.uLx = lampU.uLx; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow, aAv; uniform float uLz, uLx;').replace('#include <color_vertex>', '#include <color_vertex>\n{ float p = 2. - (aAv > .5 ? uLz : uLx); vColor.rgb *= abs(aGlow - p) < .3 ? 2.6 : .09; }'); };
    instS(geo, lm, sig, (p) => mat4(p[0], 0, p[1], p[2]), 300, (p) => p, (p) => p[3]);
    // arbres
    const t = new GB(); t.cyl(0, 1.7, 0, 0.26, 3.4, '#6a4a3a', 0, [0, 0, 0], 6, 0.6); t.sph(0, 4.6, 0, 2.1, 1.9, 2.1, '#5c9a55', 0.06, [0, 0, 0], 7); t.sph(0.9, 5.6, 0.5, 1.4, 1.2, 1.4, '#74ad5c', 0.06, [0, 0, 0], 6); t.sph(-0.9, 5.3, -0.6, 1.4, 1.3, 1.4, '#4d8a50', 0.06, [0, 0, 0], 6);
    instS(t.build(), propMat, city.trees, (p, i, m) => { m.setColorAt(i, p.r < 0.18 ? _c.setRGB(1.7, 0.95, 0.75) : _c.setRGB(0.9 + p.r * 0.2, 1, 0.9)); return mat4(p.x, 0, p.z, p.r * 6, p.s, p.s, p.s); }, 330, (p) => [p.x, p.z]);
  }

  // ---------- vapeur des plaques d'égout (animée dans le vertex shader) ----------
  function steam() {
    const H = city.manholes.filter((_, i) => i % 2 === 0), n = 9, pos = new Float32Array(H.length * n * 3), ph = new Float32Array(H.length * n);
    H.forEach((h, i) => { for (let k = 0; k < n; k++) { const q = i * n + k; pos[q * 3] = h[0]; pos[q * 3 + 1] = 0; pos[q * 3 + 2] = h[1]; ph[q] = k / n + i * 0.137; } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: shared.time, uMap: { value: haloTex() }, uH: view.uH = { value: 700 } },
      vertexShader: 'attribute float aPh; uniform float uTime, uH; varying float vA; void main(){ float f = fract(aPh + uTime*.16); vec3 p = position; p.y += f*6.5; p.x += sin(aPh*40.+uTime)*.5*f + f*1.6; p.z += cos(aPh*31.+uTime*.8)*.6*f; vec4 m = modelViewMatrix*vec4(p,1.); vA = smoothstep(0.,.12,f)*(1.-f)*.42*smoothstep(230.,90.,-m.z)*smoothstep(1.5,7.,-m.z); gl_Position = projectionMatrix*m; gl_PointSize = min(260., (1.1+f*3.6)*uH/-m.z); }',
      fragmentShader: 'uniform sampler2D uMap; varying float vA; void main(){ float a = texture2D(uMap, gl_PointCoord).a*vA; if (a < .004) discard; gl_FragColor = vec4(vec3(.92,.78,.86), a); }' });
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; root.add(p);
  }
}
const lampU = { uLz: { value: 0 }, uLx: { value: 2 } };

// ---------- ciel crépusculaire ----------
function sky(scene, view) {
  const g = new THREE.Group();
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: SUN }, uTime: shared.time },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun; uniform float uTime;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d = normalize(vD); float y = max(d.y,0.); float s = max(dot(d,uSun),0.); float az = dot(normalize(d.xz+1e-4), normalize(uSun.xz))*.5+.5;
        vec3 hor = mix(vec3(.50,.20,.38), vec3(1.25,.46,.20), az*az), mid = mix(vec3(.26,.11,.36), vec3(.62,.19,.38), az), top = vec3(.045,.03,.15);
        vec3 c = mix(hor, mid, smoothstep(0.,.22,y)); c = mix(c, top, smoothstep(.14,.78,y));
        vec2 q = d.xz/(d.y+.16); float cl = n(q*1.6+uTime*.006)*.55+n(q*3.7)*.3+n(q*8.)*.15; cl = smoothstep(.5,.82,cl)*smoothstep(.02,.16,y)*(1.-smoothstep(.45,.9,y)); c = mix(c, mix(vec3(.72,.26,.42), vec3(1.5,.62,.36), az), cl*.55);
        c += vec3(2.4,1.0,.34)*pow(s,240.)*2.2 + vec3(1.2,.4,.2)*pow(s,9.)*.42;
        vec2 st = floor(d.xz/(d.y+.3)*130.); c += step(.9972,h(st))*smoothstep(.3,.7,y)*(.5+.5*sin(uTime*2.+h(st+3.)*40.));
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1650, 32, 20), m); dome.renderOrder = -10; dome.frustumCulled = false; g.add(dome);
  const t = TX.skyline(); t.repeat.set(2, 1);
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(1400, 1400, 190, 48, 1, true), new THREE.MeshBasicMaterial({ map: t, side: THREE.BackSide, transparent: true, fog: false, depthWrite: false })); sk.position.y = 84; sk.renderOrder = -9; g.add(sk);
  scene.add(g); view.sky = g;
  scene.fog = new THREE.Fog(FOG, 70, 560);
  scene.add(new THREE.HemisphereLight('#cbb8f6', '#b98088', 1.75));
  const sun = new THREE.DirectionalLight('#ffa869', 2.6); sun.position.copy(SUN).multiplyScalar(100); sun.position.y = 45; scene.add(sun);
}
