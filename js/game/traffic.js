// Circulation : voitures sur voies, feux, virages, carambolages légers. Tableaux préalloués, aucune allocation en jeu.
import { AV_HW, ST_HW, LANES_AV, LANE_ST } from '../core/config.js';
import { clamp, wrap, lerpAngle } from '../core/util.js';
import { lightPhase } from './lights.js';

const DIM = [[2.35, 0.95, 1.5], [2.35, 0.95, 1.5], [2.65, 1.02, 2.2], [4.05, 1.22, 3.4], [5.6, 1.28, 3.0], [2.35, 0.95, 1.55]];
export const POLICE_TYPE = 5;
const COLORS = ['#e9e4ee', '#3d4a6a', '#b8343c', '#5a6472', '#2f7a72', '#d8c8a8', '#7a4a8a', '#30303c', '#c86a3a'];
const OFF = 0, DRIVE = 1, TURN = 2, KNOCK = 3, PARK = 4;

export class Traffic {
  constructor(city, rng, count = 72, blockers = 5) {
    this.city = city; this.w = city.w; this.rng = rng; this.cars = []; this.nMoving = count; this.limite = count; this.vide = false; this.tick = 0; this.time = 0;
    this.nx = 0; this.nz = 0;
    for (let i = 0; i < count + blockers; i++) {
      const u = i / count, type = i >= count ? POLICE_TYPE : u < 0.42 ? 0 : u < 0.74 ? 1 : u < 0.86 ? 2 : u < 0.94 ? 3 : 4, d = DIM[type];
      this.cars.push({ i, type, hl: d[0], hw: d[1], h: d[2], color: type === 0 ? '#ffc21a' : type === 1 ? COLORS[i % 9] : type === 4 ? '#e8ecf6' : type === 5 ? '#ffffff' : COLORS[(i * 3) % 9],
        st: OFF, road: null, dir: 1, lane: 0, o: 0, s: 0, v: 0, vmax: 14, x: 0, y: 0, z: 0, yaw: 0, px: 0, py: 0, pz: 0, pyaw: 0, vx: 0, vz: 0, vy: 0, spin: 0, roll: 0, t: 0, wait: 0, ghost: 0, near: 0, honk: 0,
        x0: 0, z0: 0, x1: 0, z1: 0, x2: 0, z2: 0, y0: 0, y2: 0, len: 1, nr: null, nd: 1, nl: 0 });
    }
  }
  reset(fx, fz, yaw) {
    this.time = 3; this.tick = 0;
    for (const c of this.cars) { c.st = OFF; c.near = 0; c.honk = 0; c.gap = 99; c.wait = c.ghost = c.t = c.v = c.vx = c.vz = c.vy = c.spin = c.roll = 0; c.x = c.z = -9999; this._save(c); }
    for (let i = 0; i < this.nMoving; i++) this.spawn(this.cars[i], fx, fz, 26, 380, null, yaw);
  }
  laneOffset(road, lane) { return road.av ? LANES_AV[lane] : LANE_ST; }
  _save(c) { c.px = c.x; c.py = c.y; c.pz = c.z; c.pyaw = c.yaw; }

  // Fait apparaître une voiture sur une voie, entre dmin et dmax du joueur et jamais sous ses yeux.
  spawn(c, fx, fz, dmin, dmax, hidden, yaw) {
    if (this.vide || (this.limite < this.nMoving && (c.i * 7) % this.nMoving >= this.limite)) { c.st = OFF; c.x = c.z = -9999; this._save(c); return false; } // trafic réduit (TV)
    const R = this.city.roads, rng = this.rng;
    for (let k = 0; k < 40; k++) {
      const r = R[Math.floor(rng() * R.length)], s = rng.range(18, r.len - 18), dir = rng() < 0.5 ? 1 : -1, lane = r.av ? (rng() < 0.5 ? 0 : 1) : 0;
      if ((c.type >= 3) && r.bridge) continue;
      const t = dir > 0 ? s : r.len - s, o = this.laneOffset(r, lane), x = r.a.x + r.dx * t - r.dz * dir * o, z = r.a.z + r.dz * t + r.dx * dir * o;
      const dx = x - fx, dz = z - fz, d = Math.sqrt(dx * dx + dz * dz);
      if (d < dmin || d > dmax) continue;
      if (yaw !== undefined && d < 75 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d > 0.9) continue;
      if (hidden && !hidden(x, z)) continue;
      let ok = true;
      for (let q = 0; q < this.cars.length; q++) { const e = this.cars[q]; if (e.st && e !== c && (e.x - x) ** 2 + (e.z - z) ** 2 < 210) { ok = false; break; } }
      if (!ok) continue;
      c.st = DRIVE; c.road = r; c.dir = dir; c.lane = lane; c.o = o; c.s = s; c.vmax = rng.range(11, 17) * (c.type >= 3 ? 0.85 : 1); c.v = c.vmax; c.wait = 0; c.ghost = 0; c.roll = 0; c.near = 0; c.t = 0; c.gap = 99;
      this._place(c); this._save(c); return true;
    }
    c.st = OFF; c.x = c.z = -9999; this._save(c); return false;
  }
  _place(c) {
    const r = c.road, t = c.dir > 0 ? c.s : r.len - c.s;
    c.x = r.a.x + r.dx * t - r.dz * c.dir * c.o; c.z = r.a.z + r.dz * t + r.dx * c.dir * c.o;
    c.yaw = r.av ? (c.dir > 0 ? 0 : Math.PI) : c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    c.y = r.bridge ? this.w.ground(c.x, c.z, 30, 0) : 0;
    c.vx = Math.sin(c.yaw) * c.v; c.vz = Math.cos(c.yaw) * c.v;
  }

  step(dt, focus, others, nOthers, hidden) {
    this.time += dt; this.tick++;
    const cars = this.cars, N = cars.length, lz = lightPhase(this.time, true), lx = lightPhase(this.time, false);
    for (let i = 0; i < N; i++) {
      const c = cars[i]; if (c.st === OFF) continue; this._save(c);
      if (c.near > 0) c.near -= dt; if (c.honk > 0) c.honk -= dt;
      if (c.st === PARK) continue;
      if (c.st === KNOCK) { this._knocked(c, dt); continue; }
      // obstacle devant (une voiture sur deux par pas)
      if ((i + this.tick) % 2 === 0) c.gap = this._gap(c, others, nOthers);
      let want = c.vmax;
      if (c.gap < 40) want = Math.min(want, Math.max(0, (c.gap - 2.5) * 1.1));
      if (c.st === DRIVE) {
        const r = c.road, cross = r.av ? ST_HW : AV_HW, rem = r.len - c.s - cross, ph = r.av ? lz : lx;
        if (!r.bridge && ph !== 0 && rem - 5.6 - c.hl > -1) { const d = rem - 5.6 - c.hl; if (ph === 2 || d > c.v * 0.9) want = Math.min(want, Math.max(0, d * 1.1)); }
        if (rem < 26) want = Math.min(want, 11.5);
      } else want = Math.min(want, 9.5);
      const a = want > c.v ? 5 : -15; c.v = a > 0 ? Math.min(want, c.v + a * dt) : Math.max(want, c.v + a * dt);
      if (c.v < 0.4 && c.gap < 6) { c.wait += dt; if (c.wait > 5) { c.ghost = 2.5; c.wait = 0; } } else if (c.v > 2) c.wait = 0;
      if (c.ghost > 0) { c.ghost -= dt; c.gap = 99; }
      if (c.st === DRIVE) {
        c.s += c.v * dt; const cross = c.road.av ? ST_HW : AV_HW;
        if (c.s >= c.road.len - cross) this._startTurn(c); else this._place(c);
      } else {
        c.t += (c.v * dt) / c.len;
        if (c.t >= 1) { c.st = DRIVE; c.road = c.nr; c.dir = c.nd; c.lane = c.nl; c.o = this.laneOffset(c.road, c.lane); c.s = c.road.av ? ST_HW : AV_HW; this._place(c); }
        else {
          const t = c.t, u = 1 - t; c.x = u * u * c.x0 + 2 * u * t * c.x1 + t * t * c.x2; c.z = u * u * c.z0 + 2 * u * t * c.z1 + t * t * c.z2;
          c.yaw = lerpAngle(c.y0, c.y2, t * t * (3 - 2 * t)); c.y = 0; c.vx = Math.sin(c.yaw) * c.v; c.vz = Math.cos(c.yaw) * c.v;
        }
      }
    }
    // recyclage loin du joueur
    for (let k = 0; k < 2; k++) {
      const c = cars[(this.tick * 2 + k) % this.nMoving], dx = c.x - focus.x, dz = c.z - focus.z, d2 = dx * dx + dz * dz;
      if (c.st === OFF || d2 > 400 * 400 || (c.st === KNOCK && c.t > 9 && d2 > 1600 && hidden(c.x, c.z))) this.spawn(c, focus.x, focus.z, 130, 370, hidden);
    }
  }

  _gap(c, others, nO) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), cars = this.cars; let best = 99;
    const reach = 8 + c.v * 1.5 + c.hl;
    for (let j = 0; j < cars.length; j++) {
      const e = cars[j]; if (e === c || e.st === OFF) continue;
      const dx = e.x - c.x, dz = e.z - c.z, f = dx * fx + dz * fz; if (f < 0 || f > reach + e.hl) continue;
      const l = Math.abs(-dx * fz + dz * fx), al = Math.abs(Math.cos(e.yaw - c.yaw)); const ew = e.hw * al + e.hl * (1 - al), eh = e.hl * al + e.hw * (1 - al);
      if (l > c.hw + ew + 0.25) continue;
      if (c.st === TURN && al < 0.6 && e.st === TURN) continue;
      const g = f - c.hl - eh; if (g < best) best = g;
    }
    for (let j = 0; j < nO; j++) {
      const e = others[j], dx = e.x - c.x, dz = e.z - c.z, f = dx * fx + dz * fz; if (f < 0 || f > reach || e.y > c.y + 2) continue;
      if (Math.abs(-dx * fz + dz * fx) > c.hw + 0.9) continue;
      const g = f - c.hl - 1.2; if (g < best) { best = g; if (g < 5 && e.isPlayer && c.honk <= 0 && c.v < 4) { c.honk = 3; this.onHonk && this.onHonk(c); } }
    }
    return best;
  }

  _startTurn(c) {
    const r = c.road, node = c.dir > 0 ? r.b : r.a, L = node.roads; let nr = null, straight = null;
    for (let k = 0; k < L.length; k++) if (L[k] !== r && L[k].av === r.av) straight = L[k];
    const roll = this.rng();
    if (straight && roll < 0.62) nr = straight;
    else { let n = 0; for (let k = 0; k < L.length; k++) if (L[k] !== r && L[k].av !== r.av && this.rng() < 1 / ++n) nr = L[k]; }
    if (!nr) nr = straight || r;
    if (nr.bridge && c.type >= 3) nr = straight && !straight.bridge ? straight : L.find((q) => q !== r && !q.bridge) || r;
    const nd = nr.a === node ? 1 : -1;
    c.nr = nr; c.nd = nd; c.x0 = c.x; c.z0 = c.z; c.y0 = c.yaw;
    // voie d'arrivée : extérieure à droite, intérieure à gauche
    const dx = r.dx * c.dir, dz = r.dz * c.dir, ex = nr.dx * nd, ez = nr.dz * nd, right = -dz * ex + dx * ez;
    c.nl = nr.av ? (nr === straight ? c.lane : right > 0 ? 1 : 0) : 0;
    const o = this.laneOffset(nr, c.nl), cr = nr.av ? ST_HW : AV_HW;
    c.x2 = node.x + ex * cr - ez * o; c.z2 = node.z + ez * cr + ex * o;
    c.y2 = Math.atan2(ex, ez);
    if (nr.av === r.av) { c.x1 = (c.x0 + c.x2) / 2; c.z1 = (c.z0 + c.z2) / 2; } else if (r.av) { c.x1 = c.x0; c.z1 = c.z2; } else { c.x1 = c.x2; c.z1 = c.z0; }
    c.len = Math.max(4, (Math.hypot(c.x1 - c.x0, c.z1 - c.z0) + Math.hypot(c.x2 - c.x1, c.z2 - c.z1)) * (nr.av === r.av ? 1 : 0.85)); c.t = 0; c.st = TURN;
  }

  // Voiture percutée : glisse et tourne librement, puis reste en travers.
  knock(c, vx, vz, spin, hop = 0) {
    if (c.st !== KNOCK) { c.st = KNOCK; c.t = 0; c.spin = 0; c.vy = 0; }
    c.vx = c.vx * 0.5 + vx; c.vz = c.vz * 0.5 + vz; c.spin = clamp(c.spin + spin, -5, 5); c.vy = Math.max(c.vy, hop);
  }
  _knocked(c, dt) {
    c.t += dt; const sp = Math.sqrt(c.vx * c.vx + c.vz * c.vz);
    if (sp > 0.05) { const f = Math.max(0, 1 - (11 * dt) / sp); c.vx *= f; c.vz *= f; } c.spin *= Math.exp(-1.8 * dt); if (sp < 0.5) c.spin *= 0.8;
    c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.spin * dt;
    const g = this.w.ground(c.x, c.z, c.y + 0.4, 0.6); c.vy -= 24 * dt; c.y += c.vy * dt; if (c.y < g) { c.y = g; c.vy = 0; }
    c.roll = clamp(c.spin * 0.05, -0.2, 0.2);
    const pen = this.w.push(c.x, c.z, c.y, 1.4, 1.4, 0.5);
    if (pen > 0) { const n = c.vx * this.w.nx + c.vz * this.w.nz; c.x += this.w.nx * pen; c.z += this.w.nz * pen; if (n < 0) { c.vx -= 1.4 * n * this.w.nx; c.vz -= 1.4 * n * this.w.nz; } }
    if (c.y < -4) { c.st = OFF; c.x = c.z = -9999; }
  }

  // Pénétration cercle / voiture orientée ; normale (vers le cercle) dans nx, nz.
  overlap(c, x, z, r) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z, f = dx * fx + dz * fz, l = -dx * fz + dz * fx;
    const cf = clamp(f, -c.hl, c.hl), cl = clamp(l, -c.hw, c.hw), ef = f - cf, el = l - cl, d2 = ef * ef + el * el;
    let nf, nl, pen;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); if (d >= r) return 0; nf = ef / d; nl = el / d; pen = r - d; }
    else { const a = c.hl - Math.abs(f), b = c.hw - Math.abs(l); if (a < b) { nf = f < 0 ? -1 : 1; nl = 0; pen = a + r; } else { nf = 0; nl = l < 0 ? -1 : 1; pen = b + r; } }
    this.nx = nf * fx - nl * fz; this.nz = nf * fz + nl * fx; return pen;
  }
  // Distance latérale au flanc (frôlement) : -1 si hors zone.
  side(c, x, z) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z, f = Math.abs(dx * fx + dz * fz) - c.hl, l = Math.abs(-dx * fz + dz * fx) - c.hw;
    if (f > 0.6) return -1; return l > 0 ? l : -1;
  }
  // Évitement pour l'IA : décalage latéral conseillé (positif = à droite), 0 si voie libre.
  scan = (v, fx, fz, dist) => {
    let best = dist, out = 0; const cars = this.cars;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]; if (c.st === OFF) continue;
      const dx = c.x - v.x, dz = c.z - v.z, f = dx * fx + dz * fz; if (f < 1 || f > best) continue;
      const al = Math.abs(Math.sin(c.yaw) * fx + Math.cos(c.yaw) * fz), wid = c.hw * al + c.hl * (1 - al), tt = f / Math.max(12, v.speed), l = -(dx + c.vx * tt * (1 - al)) * fz + (dz + c.vz * tt * (1 - al)) * fx;
      const need = wid + 1.5; if (Math.abs(l) > need) continue;
      best = f; out = l > 0 ? l - need - 0.6 : l + need + 0.6;
    }
    return out;
  };
  freeNear(x, z, r) { for (const c of this.cars) if (c.st !== OFF && c.st !== PARK && (c.x - x) ** 2 + (c.z - z) ** 2 < r * r) { c.st = OFF; c.x = c.z = -9999; this._save(c); } }
}
export const CAR_STATE = { OFF, DRIVE, TURN, KNOCK, PARK };
