// Voitures de police : poursuite à vue ou par le réseau de rues, remplacement hors champ, barrages.
import { Vehicle, noHooks } from './vehicle.js';
import { Driver } from './driver.js';
import { COP } from '../core/config.js';
import { clamp, wrap } from '../core/util.js';
import { CAR_STATE, POLICE_TYPE } from './traffic.js';

export const MAX_COPS = 8;
// Nombre de voitures, vitesse et agressivité selon les étoiles (0 à 5).
const COUNT = [0, 2, 3, 5, 6, 8], VMAX = [0, 44, 47, 51, 55, 58], CORNER = [0, 20, 21, 22.5, 24, 25];

export class Police {
  constructor(game) {
    this.g = game; this.cops = [];
    for (let i = 0; i < MAX_COPS; i++) {
      const v = new Vehicle(game.w, COP, { ...noHooks, wall: (a, imp) => { if (imp > 9) game.emit('choc', a.x, a.y + 0.6, a.z, imp * 0.5); }, splash: (a) => { game.emit('plouf', a.x, 0, a.z, 1); }, respawn: () => { this.cops[i].on = false; this.cops[i].wait = 2; } });
      this.cops.push({ i, v, d: new Driver(v, game.city), on: false, wait: 0, see: false, far: 0, plan: 0, near: 0, dist: 999, nm: 0, slotSide: i % 2 ? 1 : -1 });
    }
    this.block = { on: false, x: 0, z: 0, dx: 0, dz: 0, t: 0, passed: false };
    this.reset();
  }
  reset() {
    for (const c of this.cops) { c.on = false; c.wait = 0; c.see = false; c.far = 0; c.plan = 0; c.dist = 999; c.nm = 0; c.v.reset(-9999, -9999, 0, 0, 0); c.d.clear(); c.d.lane = 0; c.d.cornerV = 27; }
    this.block.on = false; this.block.t = 14; this.seen = false; this.unseenT = 0; this.nearest = 999; this.count = 0; this.hold = 0;
  }
  // Place une voiture sur la rue, à distance d du joueur (derrière si back).
  place(c, x, z, yaw, speed) { c.v.reset(x, z, yaw, speed); c.on = true; c.far = 0; c.plan = 0; c.see = false; c.d.clear(); c.v.nitro = 100; }

  spawnHidden(c) {
    const g = this.g, p = g.player, rng = g.rng, nav = g.city.nav;
    for (let k = 0; k < 30; k++) {
      const n = nav[Math.floor(rng() * nav.length)], dx = n.x - p.x, dz = n.z - p.z, d = Math.sqrt(dx * dx + dz * dz);
      if (d < 95 || d > 250 || !g.hidden(n.x, n.z)) continue;
      // préfère l'arrière et les côtés, pour débouler dans le rétroviseur
      const f = (dx * p.vx + dz * p.vz) / (d * (Math.abs(p.speed) + 1)); if (k < 15 && f > 0.55) continue;
      if (this.cops.some((o) => o.on && (o.v.x - n.x) ** 2 + (o.v.z - n.z) ** 2 < 100)) continue;
      const l = n.links[Math.floor(rng() * n.links.length)].to; g.traffic.freeNear(n.x, n.z, 12);
      this.place(c, n.x, n.z, Math.atan2(l.x - n.x, l.z - n.z), 24); return true;
    }
    return false;
  }

  step(dt, stars) {
    const g = this.g, p = g.player, want = COUNT[stars] + (g.mode.extraCops || 0); let on = 0, seen = false, near = 999;
    if (this.hold > 0) this.hold -= dt;
    for (let i = 0; i < this.cops.length; i++) {
      const c = this.cops[i], v = c.v;
      if (!c.on) { if (c.wait > 0) c.wait -= dt; else if (i < want && this.hold <= 0) { if (!this.spawnHidden(c)) c.wait = 0.4; } continue; }
      if (i >= want && c.dist > 120 && g.hidden(v.x, v.z)) { c.on = false; continue; }
      on++;
      const dx = p.x - v.x, dz = p.z - v.z, d = Math.sqrt(dx * dx + dz * dz); c.dist = d; if (d < near) near = d;
      if ((g.tick + i * 3) % 12 === 0) c.see = d < 130 && g.w.los(v.x, v.z, p.x, p.z);
      if (c.see) seen = true;
      // vitesse : plus rapide loin (pour revenir), plafonnée de près pour rester semable
      const base = VMAX[stars] + g.diff.cavale.police + (d > 90 ? 9 : d < 22 ? -1.5 : 3); v.power = base / COP.vmax; v.accMul = 0.9 + stars * 0.05; c.d.cornerV = CORNER[stars] + (d > 120 ? 4 : 0);
      const slow = Math.abs(p.speed) < 7;
      if (c.see && d < 75 && Math.abs(v.y - p.y) < 5) {
        // interception : vise devant le joueur, avec un décalage par voiture pour l'encadrer
        const lead = clamp(d / (v.speed + 14), 0, 1) * (0.35 + stars * 0.1), px = Math.sin(p.yaw), pz = Math.cos(p.yaw), side = c.slotSide * (d > 14 ? 3.2 : 1.2) * (stars < 4 ? 1 : 0.5);
        const tx = p.x + p.vx * lead - pz * side, tz = p.z + p.vz * lead + px * side;
        c.d.chase(dt, tx, tz, slow && d < 9 ? 2 : slow && d < 26 ? 15 : 90); c.plan = 0;
        v.in.nitro = stars >= 4 && d > 12 && d < 60 && !slow && Math.abs(v.in.steer) < 0.3 ? 1 : 0; if (v.nitro < 1) v.nitro = 60;
      } else {
        c.plan -= dt;
        if (c.plan <= 0 || c.d.done) {
          c.plan = 0.9 + g.rng() * 0.4;
          const sp = Math.abs(p.speed) + 0.1, a = g.city.nearestNav(v.x, v.z, Math.sin(v.yaw), Math.cos(v.yaw)), b = g.city.nearestNav(p.x + p.vx * 0.6, p.z + p.vz * 0.6, p.vx / sp, p.vz / sp);
          const n = g.city.route(a, b, c.d.ids, false, 0.25); c.d.setRoute(c.d.ids, n); c.d.lane = (i % 3) * 2.2 + 4.4;
        }
        c.d.follow(dt, g.traffic.scan);
      }
      c.far = d > 270 || c.d.totalStuck > 3.2 ? c.far + dt : 0;
      if (c.far > (d > 340 ? 0.5 : 2.5) && (g.hidden(v.x, v.z) || d > 330)) { c.on = false; c.wait = 0.2; continue; }
      if (c.d.totalStuck > 6 && d > 14) { c.on = false; c.wait = 0.2; continue; }
      v.step(dt);
    }
    // les voitures de police ne se chevauchent pas
    for (let i = 0; i < this.cops.length; i++) for (let j = i + 1; j < this.cops.length; j++) {
      const a = this.cops[i], b = this.cops[j]; if (!a.on || !b.on) continue; const dx = b.v.x - a.v.x, dz = b.v.z - a.v.z, d2 = dx * dx + dz * dz; if (d2 > 7.3 || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), q = (2.7 - d) / 2, nx = dx / d, nz = dz / d; a.v.x -= nx * q; a.v.z -= nz * q; b.v.x += nx * q; b.v.z += nz * q; if (a.v.speed > b.v.speed) a.v.speed *= 0.985; else b.v.speed *= 0.985;
    }
    this.count = on; this.nearest = near; this.seen = seen;
    if (seen) this.unseenT = 0; else this.unseenT += dt;
    this._block(dt, stars);
  }

  // Barrage en travers de la rue, posé loin devant le joueur, toujours avec un passage.
  _block(dt, stars) {
    const b = this.block, g = this.g, p = g.player, T = g.traffic, cars = T.cars, n0 = T.nMoving;
    if (b.on) {
      const dx = p.x - b.x, dz = p.z - b.z, f = dx * b.dx + dz * b.dz, d = Math.sqrt(dx * dx + dz * dz);
      if (!b.passed && f > 3 && Math.abs(-dx * b.dz + dz * b.dx) < 18) { b.passed = true; if (d < 40) g.trick('block'); }
      b.life -= dt;
      if ((b.passed && f > 45 && g.hidden(b.x, b.z)) || d > 420 || (b.life < 0 && g.hidden(b.x, b.z))) { b.on = false; b.t = 15 - stars; for (let i = n0; i < cars.length; i++) { cars[i].st = CAR_STATE.OFF; cars[i].x = cars[i].z = -9999; } }
      return;
    }
    if (stars < 3 || p.speed < 18) return;
    b.t -= dt; if (b.t > 0) return; b.t = 1.5;
    // prochaine rue dans l'axe de déplacement
    const R = g.city.roads, sp = p.speed, ux = p.vx / sp, uz = p.vz / sp; let best = null, bd = 1e9, bs = 1;
    for (const r of R) {
      if (r.bridge) continue; const al = r.dx * ux + r.dz * uz; if (Math.abs(al) < 0.9) continue;
      const mx = (r.a.x + r.b.x) / 2, mz = (r.a.z + r.b.z) / 2, f = (mx - p.x) * ux + (mz - p.z) * uz, l = Math.abs(-(mx - p.x) * uz + (mz - p.z) * ux);
      if (f < 215 || f > 340 || l > 16) continue; if (!g.w.isFree(mx, mz, 0, 2)) continue; if (f < bd) { bd = f; best = r; bs = Math.sign(al); }
    }
    if (!best) return;
    const mx = (best.a.x + best.b.x) / 2, mz = (best.a.z + best.b.z) / 2, k = best.av ? 5 : 3, gap = g.rng.int(0, k - 1), step = best.av ? 5.5 : 5.6;
    T.freeNear(mx, mz, 24);
    for (let i = 0, q = n0; i < k; i++) { if (i === gap || q >= cars.length) continue; const c = cars[q++], o = (i - (k - 1) / 2) * step; c.st = CAR_STATE.PARK; c.x = mx + (best.av ? o : 0); c.z = mz + (best.av ? 0 : o); c.y = 0; c.yaw = (best.av ? Math.PI / 2 : 0) + (g.rng() - 0.5) * 0.3; c.vx = c.vz = c.v = 0; c.spin = 0; c.roll = 0; T._save(c); }
    b.on = true; b.passed = false; b.x = mx; b.z = mz; b.dx = best.dx * bs; b.dz = best.dz * bs; b.life = 30; b.gx = mx + (best.av ? (gap - (k - 1) / 2) * step : 0); b.gz = mz + (best.av ? 0 : (gap - (k - 1) / 2) * step);
    g.emit('barrage', mx, 0, mz, 1);
  }
}
