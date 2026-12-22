// TRAQUE : motard de la police aux trousses d'un fugitif.
import { clamp, hyp } from '../../core/util.js';

export class Traque {
  constructor(g) { this.g = g; this.id = 'traque'; }
  init() {
    const g = this.g; g.player.reset(-240, 460, Math.PI, 24); g.player.nitro = 80; this.timeLeft = g.diff.traque.temps; this.level = 0; this.pause = 0; this.lost = 0; this.arrests = 0; this.draft = false; this.stars = 0;
    this._spawn(-240, 385, Math.PI);
  }
  get fug() { return this.g.bikes[0]; }
  heading() { return this.fug.v; }
  pilotTarget() { const f = this.fug.v, p = this.g.player, t = this._pt || (this._pt = {}); const d = hyp(f.x - p.x, f.z - p.z); t.x = f.x + f.vx * 0.25; t.z = f.z + f.vz * 0.25; t.jump = true; t.nodirect = true; if (d >= 60) { const D = this.fug.d, k = Math.min(D.k + 1, D.n - 1); if (D.n > 1) { t.x = D.x[k]; t.z = D.z[k]; } } t.direct = d < 60 && this.g.w.los(p.x, p.z, f.x, f.z); t.boost = d > 7; t.key = Math.floor(this.g.time / 0.8); return t; }

  _spawn(x, z, yaw) {
    const g = this.g, b = this.fug; b.on = true; b.skin = 'fugitif'; b.v.reset(x, z, yaw, 30); b.v.nitro = 100; b.hit = 1; this.hp = 100; this.level++; this.burst = 5; this.lastDest = -1; b.d.lane = 0;
    const D = g.diff.traque; b.d.prudent = false; b.d.cornerV = 23 + D.virage + Math.min(7, this.level * 1.3); this.base = Math.min(1.02, 0.77 + D.force + this.level * 0.045); this._route(); g.traffic.freeNear(x, z, 16); g.emit('fugitif', x, 0, z, this.level);
  }
  // Nouvelle destination : 4 à 9 carrefours plus loin, en s'éloignant du joueur, raccourcis et tremplins permis.
  _route() {
    const g = this.g, b = this.fug, v = b.v, nav = g.city.nav, rng = g.rng, p = g.player, ux = Math.sin(v.yaw), uz = Math.cos(v.yaw), a = g.city.nearestNav(v.x + v.vx * 0.5, v.z + v.vz * 0.5, ux, uz); let best = -1, bs = -1e9;
    for (let k = 0; k < 16; k++) { const n = nav[Math.floor(rng() * nav.length)], dx = n.x - v.x, dz = n.z - v.z, d = hyp(dx, dz); if (d < 260 || d > 800 || n.id === this.lastDest) continue;
      const s = ((dx * ux + dz * uz) / d) * 1.4 + rng() - ((dx * (p.x - v.x) + dz * (p.z - v.z)) / (d * (hyp(p.x - v.x, p.z - v.z) + 1))) * 0.6; if (s > bs) { bs = s; best = n.id; } }
    if (best < 0) best = (a + 40) % nav.length; this.lastDest = best;
    const n = g.city.route(a, best, b.d.ids, true, 0.7); b.d.setRoute(b.d.ids, n);
  }
  onBikeRespawn(b) { b.v.power = this.base; this._route(); }

  step(dt) {
    const g = this.g, p = g.player, b = this.fug, v = b.v; this.timeLeft -= dt;
    if (this.pause > 0) { // fugitif arrêté : le suivant démarre plus loin
      this.pause -= dt; b.v.crashT = Math.max(b.v.crashT, 0.2); if (b.v.crashT > 0.2) b.v.step(dt); b.v.save();
      if (this.pause <= 0) this._next();
    } else {
      const d = hyp(p.x - v.x, p.z - v.z); this.dist = d;
      if (b.d.done || b.d.totalStuck > 2.5) this._route(); if (b.d.totalStuck > 4 && !v.crashed) { g.respawn(v); b.d.totalStuck = 0; }
      // allure : ralentit s'il est trop loin, accélère par à-coups quand on le serre
      this.burst -= dt; const near = d < 16; if (this.burst < -1.5) this.burst = near ? Math.max(3.2, 6.5 - this.level * 0.4) : 2;
      let k = this.base * (d > 170 ? 0.62 : d > 120 ? 0.74 : d > 70 ? 0.86 : 1); if (this.burst < 0 && near) k += 0.16; v.power = k; b.d.useNitro = false;
      b.d.follow(dt, g.traffic.scan); v.step(dt);
      // sillage
      const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = (v.x - p.x) * fx + (v.z - p.z) * fz, l = Math.abs(-(v.x - p.x) * fz + (v.z - p.z) * fx);
      this.draft = !p.crashed && !v.crashed && f > 0 && f < 17 && l < 2.6 + f * 0.12 && p.speed > 15;
      if (this.draft) { this._dmg(7 * dt); p.nitro = Math.min(100, p.nitro + 7 * dt); g.score.raw(60 * dt); }
      if (this.pause <= 0) { if (d > 250) { this.lost += dt; if (this.lost > g.diff.traque.perte) { g.end({ reason: 'perdu', title: 'FUGITIF PERDU', win: false, detail: this._txt() }); return; } } else this.lost = Math.max(0, this.lost - dt * 3); }
    }
    const be = g.beacons[0]; be.on = this.pause <= 0; be.x = v.x; be.z = v.z; be.y = v.y; be.r = 3; be.kind = 'fugitif';
    if (this.timeLeft <= 0) { this.timeLeft = 0; g.end({ reason: 'temps', title: 'TEMPS ÉCOULÉ', win: false, detail: this._txt() }); }
  }
  _txt() { return `${this.arrests} arrestation${this.arrests > 1 ? 's' : ''}`; }
  _dmg(x) { if (this.pause > 0) return; this.hp -= x * this.g.diff.traque.degats; if (this.hp <= 0) { this.hp = 0; this._arrest(); } }
  onBump(b, rel, kind) { if (this.pause > 0) return; const dmg = kind === 'side' ? 13 : clamp(6 + rel * 0.8, 8, 20); this.g.trick(kind === 'side' ? 'bump' : 'ram'); this.burst = -0.01; this._dmg(dmg); }
  _arrest() {
    const g = this.g, b = this.fug; this.arrests++; this.g.score.stats.takedowns++; const t = Math.max(16, 34 - this.arrests * 2.5); this.timeLeft = Math.min(110, this.timeLeft + t); const got = g.score.add(1500 + this.arrests * 250, 3);
    b.v.invuln = 0; b.v.crash(0, 0, 'arrêt'); b.v.crashT = 2.4; this.pause = 2.2; this.lost = 0; g.slow(0.35, 0.9); g.emit('arrestation', b.v.x, b.v.y, b.v.z, t, got);
  }
  _next() { // nouveau fugitif sur une rue devant le joueur, hors de portée immédiate
    const g = this.g, p = g.player, nav = g.city.nav; let best = nav[0], bs = -1e9;
    for (const n of nav) { if (n.kind !== 'carrefour') continue; const dx = n.x - p.x, dz = n.z - p.z, d = hyp(dx, dz); if (d < 70 || d > 170) continue; const s = (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / d - Math.abs(d - 110) / 200; if (s > bs) { bs = s; best = n; } }
    this._spawn(best.x, best.z, Math.atan2(best.x - p.x, best.z - p.z));
  }
}
