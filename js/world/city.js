// Plan de la ville : rues, îlots, solides, tremplins et graphe de navigation. Aucune dépendance au rendu.
import { PhysWorld } from './physworld.js';
import { AV_HW, AV_SW, ST_HW, ST_SW } from '../core/config.js';
import { makeRng, clamp } from '../core/util.js';

export const AVX = [-480, -360, -240, -120, 0, 120, 240, 360, 480, 800, 920];
export const STZ = [-500, -400, -300, -200, -100, 0, 100, 200, 300, 400, 500];
const AB = AV_HW + AV_SW, SB = ST_HW + ST_SW;      // axe -> façade
export const BRIDGE = { z: -200, x0: 498, L: 284, H: 15, w: 20 };
export const MEGA = { z: 200, w: 16, x0: 505, L: 80, gap: 100, H: 12 };
export const CITY = { x0: -530, x1: 505, z0: -545, z1: 545 }, EAST = { x0: 765, x1: 975, z0: -345, z1: 345 };
export const PARK = { x0: 14, x1: 226, z0: 109, z1: 391 };

// Îlots spéciaux (colonne, rangée). Tout le reste est bâti normalement.
const SPECIAL = {
  '3,4': 'plaza', '3,5': 'plazaS', '3,6': 'plazaS',
  '6,0': 'chantierN', '6,1': 'toit', '6,2': 'toit2', '6,3': 'parvis', '6,4': 'alleyZ', '6,5': 'alleyZ',
  '1,9': 'chantierS', '1,8': 'toit', '1,7': 'toit2', '1,6': 'parvis', '1,5': 'alleyZ', '1,4': 'alleyZ',
  '4,6': 'park', '5,6': 'park', '4,7': 'park', '5,7': 'park', '4,8': 'park', '5,8': 'park',
  '2,8': 'alleyX', '4,1': 'alleyX', '0,2': 'alleyX', '7,5': 'alleyX', '3,8': 'alleyX', '5,3': 'alleyX', '9,5': 'alleyX',
};

function edgeExists(a, b) { // indices {i,j}
  if (a.i === b.i) { // avenue
    const j = Math.min(a.j, b.j);
    if (a.i === 5 && j >= 6 && j <= 8) return false;
    if (a.i >= 9 && (j < 2 || j > 7)) return false;
    return true;
  }
  const i = Math.min(a.i, b.i), j = a.j;
  if (i === 8) return j === 3;                   // pont suspendu
  if (i >= 9) return j >= 2 && j <= 8;
  if ((j === 7 || j === 8) && (i === 4 || i === 5)) return false;
  return true;
}

export function buildCity() {
  const w = new PhysWorld(), rng = makeRng(20260);
  const city = {
    w, blocks: [], buildings: [], roads: [], nodes: [], jumps: [], trees: [], props: [], parked: [], scaff: [], solidsForMap: [],
    nav: [], signs: [], waterTowers: [], roofBoxes: [], piers: [], rails: [],
  };
  w.addLand(CITY.x0, CITY.x1, CITY.z0, CITY.z1);
  w.addLand(EAST.x0, EAST.x1, EAST.z0, EAST.z1);

  // ---------- réseau de rues ----------
  const at = {};
  for (let i = 0; i < AVX.length; i++) for (let j = 0; j < STZ.length; j++) {
    if (i >= 9 && (j < 2 || j > 8)) continue;
    const n = { id: city.nodes.length, i, j, x: AVX[i], z: STZ[j], roads: [], cross: true };
    if (i === 5 && (j === 7 || j === 8)) continue;
    at[i + ',' + j] = n; city.nodes.push(n);
  }
  city.nodeAt = (i, j) => at[i + ',' + j];
  const road = (a, b) => {
    if (!a || !b || !edgeExists(a, b)) return;
    const av = a.i === b.i, br = a.i === 8 && b.i === 9;
    const r = { id: city.roads.length, a, b, av, bridge: br, hw: av ? AV_HW : br ? 9 : ST_HW, len: Math.abs(a.x - b.x) + Math.abs(a.z - b.z), dx: av ? 0 : 1, dz: av ? 1 : 0 };
    city.roads.push(r); a.roads.push(r); b.roads.push(r);
  };
  for (let i = 0; i < AVX.length; i++) for (let j = 0; j < STZ.length; j++) { road(at[i + ',' + j], at[i + ',' + (j + 1)]); road(at[i + ',' + j], at[(i + 1) + ',' + j]); }

  // ---------- îlots et immeubles ----------
  const solid = (x0, x1, z0, z1, top, tag) => { city.solidsForMap.push([x0, x1, z0, z1, tag]); return w.addBox(x0, x1, z0, z1, top, -10, tag); };
  const height = (i, j) => {
    if (i >= 9) return rng.range(11, 30);
    const mid = Math.max(0, 1 - Math.hypot(i - 3.2, j - 4) / 4.2), fin = Math.max(0, 1 - Math.hypot(i - 6.8, j - 8.2) / 3);
    let h = i <= 0 ? rng.range(14, 30) : rng.range(20, 46);
    h += mid * rng.range(25, 130) + fin * rng.range(20, 120);
    return h;
  };
  // Un immeuble = socle + retraits successifs quand il est haut.
  const building = (x0, x1, z0, z1, h, o = {}) => {
    const W = x1 - x0, D = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const style = o.style ?? (h < 34 ? rng.pick([2, 2, 3, 3, 1]) : rng.pick([0, 0, 1, 3, 4]));
    const tint = rng(), seed = rng.int(0, 63);
    const put = (hw, hd, y0, y1) => city.buildings.push({ x: cx, z: cz, w: hw, d: hd, y0, h: y1 - y0, style, tint, seed, base: y0 === 0 });
    let topY = h, tw = W, td = D;
    if (h > 58) {
      const b = rng.range(0.28, 0.45) * h, m = rng.range(0.7, 0.88) * h;
      put(W, D, 0, b); put(W * 0.78, D * 0.78, b, m); put(W * 0.52, D * 0.52, m, h); tw = W * 0.52; td = D * 0.52;
      city.roofBoxes.push({ x: cx, z: cz, y: h, w: 4, d: 4, h: rng.range(5, 16), ant: true });
    } else {
      put(W, D, 0, h);
      if (h < 48 && rng() < 0.6) city.waterTowers.push({ x: cx + rng.range(-0.28, 0.28) * tw, z: cz + rng.range(-0.28, 0.28) * td, y: topY });
      for (let k = 0; k < 2; k++) city.roofBoxes.push({ x: cx + rng.range(-0.36, 0.36) * tw, z: cz + rng.range(-0.36, 0.36) * td, y: topY, w: rng.range(2, 5), d: rng.range(2, 5), h: rng.range(1.5, 3) });
    }
    return { x0, x1, z0, z1, h, style };
  };
  // Découpe un rectangle plein en immeubles mitoyens ; un seul solide lisse pour toute la masse.
  const mass = (b, x0, x1, z0, z1, nx, nz, o = {}) => {
    solid(x0, x1, z0, z1, 60, 'mur');
    const xs = [x0], zs = [z0];
    for (let k = 1; k < nx; k++) xs.push(x0 + ((x1 - x0) * (k + rng.range(-0.16, 0.16))) / nx); xs.push(x1);
    for (let k = 1; k < nz; k++) zs.push(z0 + ((z1 - z0) * (k + rng.range(-0.12, 0.12))) / nz); zs.push(z1);
    for (let a = 0; a < nx; a++) for (let c = 0; c < nz; c++) {
      const h = o.h ? o.h() : height(b.i, b.j);
      const f = building(xs[a], xs[a + 1], zs[c], zs[c + 1], h, o);
      // façades donnant sur la rue : enseignes, escaliers de secours, échafaudages
      const sides = [];
      if (a === 0) sides.push([xs[a], (zs[c] + zs[c + 1]) / 2, -1, 0, zs[c + 1] - zs[c]]);
      if (a === nx - 1) sides.push([xs[a + 1], (zs[c] + zs[c + 1]) / 2, 1, 0, zs[c + 1] - zs[c]]);
      if (c === 0) sides.push([(xs[a] + xs[a + 1]) / 2, zs[c], 0, -1, xs[a + 1] - xs[a]]);
      if (c === nz - 1) sides.push([(xs[a] + xs[a + 1]) / 2, zs[c + 1], 0, 1, xs[a + 1] - xs[a]]);
      for (const s of sides) city.signs.push({ x: s[0], z: s[1], nx: s[2], nz: s[3], len: s[4], h, style: f.style, i: b.i, j: b.j, ts: b.ts });
    }
  };

  const cols = []; for (let i = 0; i < 8; i++) cols.push(i); cols.push(9);
  for (const i of cols) for (let j = 0; j < 10; j++) {
    if (i === 9 && (j < 2 || j > 7)) continue;
    const type = SPECIAL[i + ',' + j] || 'normal';
    const b = { i, j, type, x0: AVX[i] + AB, x1: AVX[i + 1] - AB, z0: STZ[j] + SB, z1: STZ[j + 1] - SB, kx0: AVX[i] + AV_HW, kx1: AVX[i + 1] - AV_HW, kz0: STZ[j] + ST_HW, kz1: STZ[j + 1] - ST_HW };
    b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2;
    b.ts = (i === 2 || i === 3) && j >= 3 && j <= 5;
    city.blocks.push(b);
    const { x0, x1, z0, z1 } = b;
    const tsH = b.ts ? { h: () => rng.range(46, 95), style: 4 } : {};
    if (type === 'normal') mass(b, x0, x1, z0, z1, rng() < 0.45 ? 3 : 2, 2, tsH);
    else if (type === 'alleyX') { mass(b, x0, x1, z0, b.cz - 6, 2, 1); mass(b, x0, x1, b.cz + 6, z1, 3, 1); }
    else if (type === 'alleyZ') { mass(b, x0, b.cx - 6.5, z0, z1, 1, 2); mass(b, b.cx + 6.5, x1, z0, z1, 1, 2); }
    else if (type === 'plaza' || type === 'plazaS') mass(b, x0 + 45, x1, z0, z1, 1, 2, tsH);
    else if (type === 'toit' || type === 'toit2') {
      const top = type === 'toit' ? 6.5 : 6;
      b.roof = top; solid(x0, x1, z0, z1, top, 'toit');
      city.buildings.push({ x: b.cx, z: b.cz, w: x1 - x0, d: z1 - z0, y0: 0, h: top, style: 2, tint: 0.4, seed: 3, base: true, low: true });
      for (const q of [-1, 1]) for (const f of [0.25, 0.7]) { const bx = b.cx + q * 29, bz = z0 + (z1 - z0) * f; w.addBox(bx - 4, bx + 4, bz - 4, bz + 4, top + 3.2, -10, 'edicule'); city.roofBoxes.push({ x: bx, z: bz, y: top, w: 8, d: 8, h: 3.2 }); }
      city.waterTowers.push({ x: b.cx + 22, z: z0 + 10, y: top }, { x: b.cx - 22, z: z1 - 10, y: top });
    }
  }

  // ---------- tremplins ----------
  const jump = (name, kind, run, land, solids) => {
    const j = { id: city.jumps.length, name, kind, run, land, solids };
    for (const s of solids) { s.jump = j; }
    city.jumps.push(j); return j;
  };
  // Sur le terre-plein des avenues : praticables dans les deux sens.
  const median = (i, z, kind) => {
    const x = AVX[i], truck = kind === 'camion';
    const p = truck ? { L1: 13, flat: 12, L2: 13, H: 3.5, w: 5.6 } : { L1: 15, flat: 1.2, L2: 15, H: 3.8, w: 7.4 };
    const L = p.L1 + p.flat + p.L2;
    const s = w.addProfile({ axis: 'z', dir: 1, start: z - L / 2, c: x, ...p, tag: kind });
    jump(`${truck ? 'Camion-rampe' : 'Tremplin de chantier'} avenue ${i + 1} (z=${z})`, kind, { x, z: z - L / 2 - 75, yaw: 0, v: 46, both: true, z2: z + L / 2 + 75 }, { minD: 28 }, [s]);
  };
  median(4, -250, 'chantier'); median(4, 50, 'camion');
  median(3, -350, 'camion'); median(3, 250, 'chantier');
  median(2, -250, 'chantier'); median(2, 250, 'camion'); median(2, 50, 'chantier');
  median(1, -350, 'camion');
  median(5, -250, 'camion'); median(5, 50, 'chantier');
  median(6, -50, 'chantier'); median(6, 350, 'chantier');
  median(7, -350, 'camion'); median(7, 150, 'chantier');
  median(0, 350, 'chantier'); median(8, 350, 'camion'); median(9, 150, 'chantier');

  // Escalier rouge de la place centrale (Times Square)
  const pl = city.blocks.find((b) => b.type === 'plaza');
  { const s = w.addProfile({ axis: 'z', dir: 1, start: pl.z0 + 6, c: pl.x0 + 20, w: 15, L1: 32, H: 5.5, blend: 0.3, tag: 'marches' });
    jump('Marches rouges de la place', 'marches', { x: pl.x0 + 20, z: pl.z0 - 22, yaw: 0, v: 34 }, { minD: 25 }, [s]); }

  // Parcours des toits : grande rampe de chantier, deux toits, retour au sol.
  const roofs = (col, rows, dir, label) => {
    const bs = rows.map((j) => city.blocks.find((b) => b.i === col && b.j === j)), cx = bs[0].cx;
    const near = (b) => (dir > 0 ? b.z0 : b.z1), far = (b) => (dir > 0 ? b.z1 : b.z0);
    const s0 = w.addProfile({ axis: 'z', dir, start: near(bs[0]) + dir * 7, c: cx, w: 12, L1: 65, H: 9, blend: 0.3, tag: 'chantierXL' });
    jump(`${label} : rampe vers le toit 1`, 'toit', { x: cx, z: near(bs[0]) - dir * 14, yaw: dir > 0 ? 0 : Math.PI, v: 30 }, { minD: 26, y: 6.5 }, [s0]);
    [1, 2].forEach((k) => {
      const b = bs[k], s = w.addProfile({ axis: 'z', dir, start: far(b) - dir * 15, c: cx, w: 11, L1: 14.5, H: 2.3, base: b.roof, bottom: b.roof - 1, tag: 'kicker' });
      jump(`${label} : toit ${k} vers ${k === 1 ? 'toit 2' : 'le parvis'}`, 'toit', { x: cx, z: near(b) + dir * 6, yaw: dir > 0 ? 0 : Math.PI, v: 38, y: b.roof }, { minD: 26, y: k === 1 ? 6 : 0 }, [s]);
    });
    return { cx, near: near(bs[0]), bs };
  };
  const runA = roofs(6, [0, 1, 2, 3], 1, 'Toits Est'), runB = roofs(1, [9, 8, 7, 6], -1, 'Toits Ouest');

  // Vieux pont coupé : saut géant au-dessus du fleuve, dans les deux sens.
  { const M = MEGA, xa = M.x0, xb = M.x0 + 2 * M.L + M.gap;
    const mk = (start, dir) => {
      const s = w.addProfile({ axis: 'x', dir, start, c: M.z, w: M.w, L1: M.L, H: M.H, blend: 1, tag: 'mega' }); s.lowG = 0.9; s.mega = true; s.pop = 1.1;
      for (const q of [-1, 1]) w.addProfile({ axis: 'x', dir, start, c: M.z + q * (M.w / 2 + 0.3), w: 0.6, L1: M.L, H: M.H, blend: 1, base: 1.1, tag: 'garde' });
      return s;
    };
    const sW = mk(xa, 1), sE = mk(xb, -1);
    w.addPad(400, 470, 194, 206, 1, 0, 66); w.addPad(520, 565, 194, 206, 1, 0, 68);
    w.addPad(840, 890, 194, 206, -1, 0, 66); w.addPad(xb - 60, xb - 15, 194, 206, -1, 0, 68);
    jump('SAUT GÉANT du vieux pont (vers l’est)', 'mega', { x: 330, z: 200, yaw: Math.PI / 2, v: 40 }, { minD: 90 }, [sW]);
    jump('SAUT GÉANT du vieux pont (vers l’ouest)', 'mega', { x: 962, z: 200, yaw: -Math.PI / 2, v: 25 }, { minD: 90 }, [sE]);
    city.megaEast = { xa, xb };
  }

  // Jetées du front de mer : trois plateformes reliées par des sauts, dans les deux sens.
  { const X = -568, x0 = -606, x1 = -530, seg = [[-340, -190], [-156, -44], [-10, 140]];
    for (const [a, b] of seg) { w.addLand(x0, x1, a, b); city.piers.push({ x0, x1, z0: a, z1: b }); }
    const P = { axis: 'z', c: X, w: 12, L1: 18, H: 3.4, blend: 0.35, tag: 'jetee' };
    const r1 = w.addProfile({ ...P, dir: 1, start: -208 }), r2 = w.addProfile({ ...P, dir: -1, start: -138 });
    const r3 = w.addProfile({ ...P, dir: 1, start: -62 }), r4 = w.addProfile({ ...P, dir: -1, start: 8 });
    jump('Jetée nord vers jetée centrale', 'jetee', { x: X, z: -325, yaw: 0, v: 36 }, { minD: 34 }, [r1]);
    jump('Jetée centrale vers jetée sud', 'jetee', { x: X, z: -125, yaw: 0, v: 46 }, { minD: 34 }, [r3]);
    jump('Jetée sud vers jetée centrale', 'jetee', { x: X, z: 125, yaw: Math.PI, v: 36 }, { minD: 34 }, [r4]);
    jump('Jetée centrale vers jetée nord', 'jetee', { x: X, z: -75, yaw: Math.PI, v: 46 }, { minD: 34 }, [r2]);
    // garde-corps des jetées (ouverts face aux tremplins)
    for (const [a, b] of seg) {
      rail(x0, x0 + 0.6, a, b);
      for (const z of [a, b]) {
        const open = (z === -190 || z === -156 || z === -44 || z === -10), zz = z === a ? [z, z + 0.6] : [z - 0.6, z];
        if (open) { rail(x0, X - 6, ...zz); rail(X + 6, x1, ...zz); } else rail(x0, x1, ...zz);
      }
    }
  }
  function rail(a, b, c, d) { w.addBox(a, b, c, d, 1.1, -10, 'garde'); city.rails.push([a, b, c, d]); }

  // Étang du parc : tremplins en bois face à face.
  { const cx = 120, cz = 250; city.pond = { x: cx, z: cz, rx: 36, rz: 16 }; w.addPond(cx, cz, 36, 16);
    const P = { axis: 'z', c: cx, w: 9, L1: 19, H: 3.4, blend: 0.35, tag: 'etang' };
    const a = w.addProfile({ ...P, dir: 1, start: cz - 17 - 19 }), b = w.addProfile({ ...P, dir: -1, start: cz + 17 + 19 });
    jump('Étang du parc (vers le sud)', 'etang', { x: cx, z: 118, yaw: 0, v: 40 }, { minD: 34 }, [a]);
    jump('Étang du parc (vers le nord)', 'etang', { x: cx, z: 382, yaw: Math.PI, v: 40 }, { minD: 34 }, [b]);
  }

  // ---------- pont suspendu ----------
  { const B = BRIDGE; const d = w.addProfile({ kind: 'arch', axis: 'x', dir: 1, start: B.x0, c: B.z, w: B.w, L1: B.L, H: B.H, tag: 'pont' }); d.bridge = true;
    for (const q of [-1, 1]) w.addProfile({ kind: 'arch', axis: 'x', dir: 1, start: B.x0 + 6, c: B.z + q * (B.w / 2 + 0.3), w: 0.6, L1: B.L - 12, H: B.H, base: 1.1, tag: 'garde' });
    for (const x of [B.x0 + 66, B.x0 + B.L - 66]) for (const q of [-1, 1]) w.addBox(x - 2, x + 2, B.z + q * 11.8 - 1.5, B.z + q * 11.8 + 1.5, 60, -10, 'pylone'); }

  // ---------- garde-corps du littoral ----------
  { const C = CITY, E = EAST, T = 0.6;
    rail(C.x0, C.x1, C.z0, C.z0 + T); rail(C.x0, C.x1, C.z1 - T, C.z1);
    let z = C.z0; for (const [a, b] of [[-340, -190], [-156, -44], [-10, 140]]) { rail(C.x0, C.x0 + T, z, a); z = b; } rail(C.x0, C.x0 + T, z, C.z1);
    rail(C.x1 - T, C.x1, C.z0, BRIDGE.z - 10); rail(C.x1 - T, C.x1, BRIDGE.z + 10, MEGA.z - 8); rail(C.x1 - T, C.x1, MEGA.z + 8, C.z1);
    rail(E.x0, E.x0 + T, E.z0, BRIDGE.z - 10); rail(E.x0, E.x0 + T, BRIDGE.z + 10, MEGA.z - 8); rail(E.x0, E.x0 + T, MEGA.z + 8, E.z1);
    rail(E.x1 - T, E.x1, E.z0, E.z1); rail(E.x0, E.x1, E.z0, E.z0 + T); rail(E.x0, E.x1, E.z1 - T, E.z1); }

  // ---------- arbres ----------
  const tree = (x, z, s = 1) => { city.trees.push({ x, z, s: s * rng.range(0.85, 1.25), r: rng() }); w.addCyl(x, z, 0.38, 5); };
  for (let k = 0, n = 0; k < 4000 && n < 190; k++) {
    const x = rng.range(PARK.x0 + 9, PARK.x1 - 9), z = rng.range(PARK.z0 + 8, PARK.z1 - 8);
    if (Math.abs(x - 120) < 12) continue;                                    // allée centrale
    if (Math.abs(z - 200) < 7 && x > 120) continue;                          // allée vers le vieux pont
    if (Math.abs((x - 14) / 212 - (z - 109) / 282) < 0.035) continue;         // diagonale
    const px = (x - 120) / 44, pz = (z - 250) / 25; if (px * px + pz * pz < 1) continue;
    if (city.trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 64)) continue;
    tree(x, z); n++;
  }
  for (let z = -525; z < 540; z += 24) if (Math.abs(z % 100) > 16 && !(z > -345 && z < 145)) tree(-512, z, 0.8);
  for (let x = -460; x < 480; x += 26) { const m = ((x % 120) + 120) % 120; if (m > 22 && m < 98) { tree(x, -530, 0.8); tree(x, 530, 0.8); } }
  for (const b of city.blocks) if (b.type === 'normal' && !b.ts && rng() < 0.55) { // arbres d'alignement, au ras du trottoir
    for (const q of [0.25, 0.5, 0.75]) { const x = b.x0 + (b.x1 - b.x0) * q; tree(x, b.kz0 + 0.9, 0.62); }
  }

  // ---------- petits objets qui volent ----------
  const prop = (t, x, z, y = 0) => { if (y === 0 && !w.isFree(x, z, 0, 0.35)) return; city.props.push({ t, x, z, y }); };
  for (const b of city.blocks) {
    if (b.type === 'park') continue;
    for (const [x, z] of [[b.x0 - 1.6, b.z0 - 1.4], [b.x1 + 1.6, b.z1 + 1.4]]) prop('poubelle', x, z);
    prop('bouche', b.kx0 + 1.2, b.cz + rng.range(-20, 20)); if (rng() < 0.6) prop('bouche', b.kx1 - 1.2, b.cz + rng.range(-20, 20));
    if (rng() < 0.7) { const z = b.cz + rng.range(-25, 25); prop('sac', b.x0 - 1.1, z); prop('sac', b.x0 - 1.7, z + 0.9); prop('carton', b.x0 - 1.2, z + 1.9); }
    if (rng() < 0.6) prop('distributeur', b.x0 + rng.range(10, 60), b.kz1 - 1);
    if (b.type === 'alleyX') for (let k = 0; k < 9; k++) prop(rng.pick(['carton', 'carton', 'sac', 'poubelle']), b.x0 + 6 + k * 8.5, b.cz + (k % 2 ? 1 : -1) * rng.range(2.6, 4.8));
    if (b.type === 'alleyZ') for (let k = 0; k < 9; k++) prop(rng.pick(['carton', 'carton', 'sac', 'poubelle']), b.cx + (k % 2 ? 1 : -1) * rng.range(3, 5.2), b.z0 + 5 + k * 7.5);
  }
  // cônes balisant les tremplins de chantier
  for (const j of city.jumps) if (j.kind === 'chantier' || j.kind === 'camion') {
    const s = j.solids[0]; for (const e of [-1, 1]) for (let k = 0; k < 4; k++) for (const q of [-1, 1]) prop('cone', s.c + q * (3.9 + k * 0.25), (e < 0 ? s.z0 : s.z1) + e * (3 + k * 7));
  }
  for (let k = 0; k < 5; k++) { prop('carton', pl.x0 + 3 + k * 2.2, pl.z1 - 4); }
  for (const bb of [runA.bs[3], runB.bs[3]]) for (let k = 0; k < 10; k++) prop('carton', bb.x0 + 6 + (k % 5) * 1.3, bb.cz - 4 + Math.floor(k / 5) * 1.4);

  // ---------- graphe de navigation (rues + ruelles + sauts) ----------
  const nav = city.nav;
  const nn = (x, z, kind) => { const n = { id: nav.length, x, z, kind, links: [] }; nav.push(n); return n; };
  for (const n of city.nodes) { n.nav = nn(n.x, n.z, 'carrefour'); n.nav.i = n.i; n.nav.j = n.j; }
  const link = (a, b, o) => {
    const len = Math.hypot(a.x - b.x, a.z - b.z);
    const A = { to: b, len, hw: o.hw, kind: o.kind, jump: !!o.jump, cost: len * (o.k || 1) };
    a.links.push(A);
    if (!o.oneWay) b.links.push({ to: a, len, hw: o.hw, kind: o.kind, jump: !!o.jump, cost: len * (o.k || 1) });
  };
  const splits = new Map();
  const split = (x, z) => { // insère un nœud au milieu d'une rue
    for (const r of city.roads) {
      const on = r.av ? Math.abs(r.a.x - x) < 0.1 && z > r.a.z && z < r.b.z : Math.abs(r.a.z - z) < 0.1 && x > r.a.x && x < r.b.x;
      if (!on) continue;
      if (!splits.has(r)) splits.set(r, []);
      const l = splits.get(r); let n = l.find((q) => q.x === x && q.z === z);
      if (!n) { n = nn(x, z, 'milieu'); l.push(n); } return n;
    }
    throw new Error('split hors rue ' + x + ',' + z);
  };
  const special = [];
  for (const b of city.blocks) {
    if (b.type === 'alleyX') special.push([split(AVX[b.i], b.cz), split(AVX[b.i + 1], b.cz), { hw: 5, kind: 'ruelle' }]);
    if (b.type === 'alleyZ') special.push([split(b.cx, STZ[b.j]), split(b.cx, STZ[b.j + 1]), { hw: 5.5, kind: 'ruelle' }]);
  }
  special.push([split(300, -500), split(300, -100), { hw: 5, kind: 'toits', jump: true, oneWay: true, k: 0.8 }]);
  special.push([split(-300, 500), split(-300, 100), { hw: 5, kind: 'toits', jump: true, oneWay: true, k: 0.8 }]);
  special.push([city.nodeAt(5, 6).nav, city.nodeAt(5, 9).nav, { hw: 3, kind: 'etang', jump: true, k: 0.9 }]);
  special.push([city.nodeAt(8, 7).nav, city.nodeAt(9, 7).nav, { hw: 5, kind: 'mega', jump: true, k: 0.8 }]);
  for (const r of city.roads) {
    const l = (splits.get(r) || []).slice().sort((p, q) => (r.av ? p.z - q.z : p.x - q.x)); let prev = r.a.nav;
    for (const n of [...l, r.b.nav]) { link(prev, n, { hw: r.hw, kind: r.bridge ? 'pont' : r.av ? 'avenue' : 'rue' }); prev = n; }
  }
  for (const s of special) link(...s);
  // Contrôle : aucun débouché de ruelle face à un tremplin de terre-plein.
  for (const n of nav) if (n.kind === 'milieu' && !w.isFree(n.x, n.z, 0, 1)) throw new Error(`Débouché bloqué en ${n.x},${n.z}`);
  setupNav(city);
  return city;
}

// ---------- requêtes de navigation ----------
function setupNav(city) {
  const nav = city.nav, N = nav.length, dist = new Float32Array(N), from = new Int16Array(N), done = new Uint8Array(N);
  // Dijkstra simple (graphe ~150 nœuds). Remplit out[] avec les id de nœuds, renvoie la longueur.
  city.route = (a, b, out, allowJump, rnd = 0, avoid = -1) => {
    dist.fill(1e9); done.fill(0); dist[a] = 0; from[a] = -1;
    for (;;) {
      let u = -1, best = 1e9;
      for (let i = 0; i < N; i++) if (!done[i] && dist[i] < best) { best = dist[i]; u = i; }
      if (u < 0 || u === b) break;
      done[u] = 1;
      const L = nav[u].links;
      for (let k = 0; k < L.length; k++) {
        const l = L[k]; if (l.jump && !allowJump) continue; if (l.to.id === avoid) continue;
        const d = best + l.cost * (rnd ? 1 + rnd * (city.rand ? city.rand() : Math.random()) : 1);
        if (d < dist[l.to.id]) { dist[l.to.id] = d; from[l.to.id] = u; }
      }
    }
    if (dist[b] >= 1e9) return 0;
    let n = 0; for (let u = b; u >= 0; u = from[u]) out[n++] = u;
    for (let i = 0, j = n - 1; i < j; i++, j--) { const t = out[i]; out[i] = out[j]; out[j] = t; }
    return n;
  };
  city.routeLen = (b) => dist[b];
  city.linkOf = (a, b) => { const L = nav[a].links; for (let k = 0; k < L.length; k++) if (L[k].to.id === b) return L[k]; return null; };
  // Rue la plus proche : écrit road, t (m depuis a), d (écart) dans res.
  const res = { road: null, x: 0, z: 0, d: 0, t: 0 };
  city.nearestRoad = (x, z, noBridge = false) => {
    let best = 1e9; res.road = null;
    for (let k = 0; k < city.roads.length; k++) {
      const r = city.roads[k]; if (noBridge && r.bridge) continue;
      let t = r.av ? z - r.a.z : x - r.a.x; t = clamp(t, 0, r.len);
      const px = r.a.x + r.dx * t, pz = r.a.z + r.dz * t, d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < best) { best = d; res.road = r; res.x = px; res.z = pz; res.t = t; }
    }
    res.d = Math.sqrt(best); return res;
  };
  city.nearestNav = (x, z, dx = 0, dz = 0) => { // nœud le plus proche, de préférence devant (dx,dz)
    let best = 1e12, id = 0;
    for (let i = 0; i < N; i++) {
      const n = nav[i], ex = n.x - x, ez = n.z - z; let d = Math.sqrt(ex * ex + ez * ez);
      if (dx || dz) { const c = (ex * dx + ez * dz) / (d || 1); d *= 1.7 - c * 0.7; }
      if (Math.min(Math.abs(ex), Math.abs(ez)) > 20) d += 60;
      if (d < best) { best = d; id = i; }
    }
    return id;
  };
}
