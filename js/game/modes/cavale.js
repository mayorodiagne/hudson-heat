// CAVALE : fuir la police de checkpoint en checkpoint.
import { clamp, hyp } from '../../core/util.js';
const SPECIAL = [[300, -150], [-300, 150], [120, 345], [-568, 90], [-82, 60]]; // parvis, parc, jetée, place

export class Cavale {
  constructor(g) { this.g = g; this.id = 'cavale'; this.spots = []; for (const n of g.city.nodes) this.spots.push({ x: n.x, z: n.z, nav: n.nav.id }); for (const [x, z] of SPECIAL) this.spots.push({ x, z, nav: g.city.nearestNav(x, z), sp: true }); this.tmp = new Int16Array(256); }
  init() {
    const g = this.g; g.player.reset(0, -478, 0, 26); g.player.nitro = 75; this.timeLeft = g.diff.cavale.temps; this.heat = 1; this.stars = 1; this.n = 0; this.evade = false; this.hist = [-1, -1, -1, -1]; this.extraCops = 0;
    this.cp = this.spots.find((s) => s.x === 0 && s.z === -100); this.total = 370; this._show(); this.bonus = 13;
    g.police.place(g.police.cops[0], 0, -522, 0, 24); g.police.hold = 5;
  }
  _show() { const b = this.g.beacons[0]; b.on = true; b.x = this.cp.x; b.z = this.cp.z; b.r = 14; b.kind = 'cp'; }
  heading() { return this.cp; }
  pilotTarget() { const t = this._pt || (this._pt = {}); t.x = this.cp.x; t.z = this.cp.z; t.key = this.n; t.jump = true; return t; }

  // Prochain checkpoint : 260 à 560 m par les rues, plutôt devant, jamais un des derniers visités.
  _next() {
    const g = this.g, p = g.player, rng = g.rng, from = this.cp.nav, ux = Math.sin(p.yaw), uz = Math.cos(p.yaw); let best = null, bs = -1e9, len = 0;
    for (let k = 0; k < 26; k++) {
      const s = this.spots[Math.floor(rng() * this.spots.length)]; if (s === this.cp || this.hist.includes(s)) continue; const dx = s.x - this.cp.x, dz = s.z - this.cp.z, d = hyp(dx, dz); if (d < 190 || d > 480) continue;
      const n = g.city.route(from, s.nav, this.tmp, true); if (!n) continue; const L = g.city.routeLen(s.nav) + hyp(s.x - g.city.nav[s.nav].x, s.z - g.city.nav[s.nav].z); if (L < 240 || L > 580) continue;
      const sc = ((dx * ux + dz * uz) / d) * 1.2 + (s.sp ? 0.5 : 0) + rng() * 1.1 - Math.abs(L - 390) / 500; if (sc > bs) { bs = sc; best = s; len = L; }
    }
    if (!best) { best = this.spots[(this.spots.indexOf(this.cp) + 23) % g.city.nodes.length]; len = 420; }
    this.hist.shift(); this.hist.push(this.cp); this.cp = best; this.total = len;
    this.bonus = Math.round(clamp((len / 36 + 5.5) * g.diff.cavale.bonus - this.n * 0.26 - Math.max(0, g.time - 120) * 0.058 * g.diff.cavale.declin, 3, 22)); this._show();
  }
  step(dt) {
    const g = this.g, p = g.player, S = g.score; this.timeLeft -= dt;
    const d = hyp(p.x - this.cp.x, p.z - this.cp.z);
    if (d < 14 && !p.crashed) { this.n++; S.stats.checkpoints++; this.timeLeft = Math.min(75, this.timeLeft + this.bonus); const got = S.add(400 + this.n * 50, 1); p.nitro = Math.min(100, p.nitro + 20); this.heat += 0.24 * g.diff.cavale.chaleur; g.emit('checkpoint', this.cp.x, 0, this.cp.z, this.bonus, got); this._next(); }
    this.heat = clamp(this.heat + dt * 0.011 * g.diff.cavale.chaleur, 1, 5.99); const st = Math.min(5, Math.floor(this.heat)); if (st !== this.stars) { g.emit(st > this.stars ? 'etoile' : 'etoileMoins', 0, 0, 0, st); this.stars = st; }
    g.police.step(dt, this.stars);
    // semer la police
    if (g.police.unseenT > 5 && g.time > 12) { if (!this.evade) { this.evade = true; const got = S.add(350, 1); g.emit('semes', 0, 0, 0, got); this.heat = Math.max(1, this.heat - 0.55); g.police.hold = 3.5; } } else if (g.police.seen) this.evade = false;
    // immobilisation près d'une voiture de police
    if (Math.abs(p.speed) < 4.5 && p.grounded && !p.crashed && g.police.nearest < 12) g.bust += dt; else g.bust = Math.max(0, g.bust - dt * 1.5);
    if (g.bust >= 3) { g.end({ reason: 'busted', title: 'BUSTED', win: false, detail: 'La police vous a coincé.' }); return; }
    if (this.timeLeft <= 0) { this.timeLeft = 0; g.end({ reason: 'temps', title: 'TEMPS ÉCOULÉ', win: false, detail: `${this.n} checkpoint${this.n > 1 ? 's' : ''} franchi${this.n > 1 ? 's' : ''}` }); }
  }
  onCopHit(c, imp) { this.heat += 0.03; if (Math.abs(c.v.speed) < 8 && imp > 16) this.g.trick('take'); }
  onBump() {}
}
