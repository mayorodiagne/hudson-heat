// DUEL : course de rue contre 5 rivaux sur 3 parcours.
import { clamp, hyp } from '../../core/util.js';
// Parcours : suite de points de passage « i,j » (carrefours) ou « @x,z » (nœuds intermédiaires).
export const COURSES = [
  { name: 'Tour de Midtown', laps: 3, desc: 'Avenues rapides, écrans géants et tremplins', pts: ['4,1', '4,3', '4,5', '2,5', '2,7', '1,7', '1,4', '1,1', '4,1'] },
  { name: 'Les Deux Rives', laps: 3, desc: 'Grand pont suspendu et saut géant du retour', pts: ['8,1', '8,3', '9,3', '10,3', '10,5', '10,7', '9,7', '8,7', '7,7', '7,4', '7,1', '8,1'] },
  { name: 'Toits et Parc', laps: 3, desc: 'Course sur les toits, étang du parc et ruelles', pts: ['@300,-500', '@300,-100', '@300,0', '5,5', '5,6', '5,9', '3,9', '3,6', '3,3', '3,0', '4,0', '6,0', '@300,-500'] },
];
const NAMES = ['Nova', 'Rex', 'Iris', 'Vega', 'Diesel'];

export class Duel {
  constructor(g) {
    this.g = g; this.id = 'duel'; this.course = 0; this.stars = 0; this.racers = [];
    this.courses = COURSES.map((c) => {
      const nav = g.city.nav, ids = c.pts.map((s) => { if (s[0] === '@') { const [x, z] = s.slice(1).split(',').map(Number); return nav.find((n) => n.x === x && n.z === z).id; } const [i, j] = s.split(',').map(Number); return g.city.nodeAt(i, j).nav.id; });
      const full = [], tmp = new Int16Array(256), cps = []; let len = 0; const seg = [];
      for (let k = 0; k + 1 < ids.length; k++) { const direct = g.city.linkOf(ids[k], ids[k + 1]); let n = 2; if (direct) { tmp[0] = ids[k]; tmp[1] = ids[k + 1]; } else n = g.city.route(ids[k], ids[k + 1], tmp, false); let L = 0; for (let q = 0; q < n - 1; q++) { full.push(tmp[q]); L += g.city.linkOf(tmp[q], tmp[q + 1]).len; } cps.push(ids[k + 1]); seg.push(L); len += L; }
      // tracé complet du tour et abscisse curviligne de chaque nœud, pour mesurer la progression le long des rues
      const px = full.map((i) => nav[i].x), pz = full.map((i) => nav[i].z), ps = [0]; px.push(px[0]); pz.push(pz[0]); for (let q = 1; q < px.length; q++) ps.push(ps[q - 1] + hyp(px[q] - px[q - 1], pz[q] - pz[q - 1]));
      const cs = [0]; for (let k = 0, q = 0; k < cps.length; k++) { do q++; while (q < full.length && full[q] !== cps[k]); cs.push(ps[q]); }
      return { ...c, ids: full, cps, seg, len, px, pz, ps, cs, tour: ps[ps.length - 1] };
    });
    for (let i = 0; i < 6; i++) this.racers.push({ i, v: null, b: null, cp: 0, lap: 0, prog: 0, done: 0, pos: 1, name: i ? NAMES[i - 1] : 'Vous', k: 0 });
  }
  init(opt) {
    const g = this.g; if (opt.course !== undefined) this.course = opt.course; const C = (this.C = this.courses[this.course]), nav = g.city.nav, a = nav[C.ids[0]], b = nav[C.ids[1]];
    const L = hyp(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / L, dz = (b.z - a.z) / L, yaw = Math.atan2(dx, dz); this.timeLeft = 0; this.finishT = 0; this.order = 0; this.total = C.laps * C.cps.length; this.pos = 6; this.stars = 0;
    // grille de départ juste après la ligne, avant le premier tremplin
    for (let i = 0; i < 6; i++) {
      const r = this.racers[i], row = 5 - i, back = 22 - Math.floor((i === 0 ? 5 : i - 1) / 2) * 5, side = ((i === 0 ? 5 : i - 1) % 2 ? 1 : -1) * 2.1; r.v = i ? g.bikes[i - 1].v : g.player; r.b = i ? g.bikes[i - 1] : null; r.cp = 0; r.lap = 0; r.prog = 0; r.done = 0; r.pos = i ? i : 6; r.off = 0;
      r.v.reset(a.x + dx * back - dz * side, a.z + dz * back + dx * side, yaw, 0); r.v.nitro = i ? 60 : 70;
      if (r.b) { r.b.on = true; r.b.skin = 'r' + (i - 1); r.b.d.lane = [-2.4, 2.4, -1.1, 1.3, 0.1][i - 1]; const D = g.diff.duel; r.b.d.prudent = true; r.b.d.cornerV = 26 + D.virage + (i % 3) * 1.1; r.skill = D.force + (i - 1) * 0.017; this._route(r); }
    }
    g.lock = 2.4; g.emit('compte', 0, 0, 0, 3); this._show();
  }
  // Itinéraire du rival : reste du tour en cours, puis tour suivant.
  _route(r) {
    const C = this.C, d = r.b.d, ids = d.ids; let n = 0, from = 0, c = 0; const cpId = r.cp > 0 ? C.cps[r.cp - 1] : C.ids[0];
    // position dans la liste complète correspondant au dernier checkpoint franchi
    let k = 0; for (let q = 0; q < C.ids.length && c < r.cp; q++) if (q > 0 && C.ids[q] === C.cps[c]) { c++; k = q; } if (r.cp === 0) k = 0;
    from = r.lap * 1000; for (let q = k; q < C.ids.length; q++) ids[n++] = C.ids[q]; for (let q = 0; q < Math.min(C.ids.length, 50); q++) ids[n++] = C.ids[q]; ids[n++] = C.ids[0];
    d.setRoute(ids, n, false); d.k = 0; r.routeLap = r.lap; return cpId + from * 0;
  }
  onBikeRespawn(b) { const r = this.racers[b.i + 1]; this._route(r); const n = this._target(r); if (hyp(n.x - b.v.x, n.z - b.v.z) > 900) return; }
  _target(r) { return this.g.city.nav[this.C.cps[r.cp % this.C.cps.length]]; }
  heading() { return this._target(this.racers[0]); }
  pilotTarget() { const r = this.racers[0], n = this._target(r), t = this._pt || (this._pt = {}); t.x = n.x; t.z = n.z; t.key = r.lap * 100 + r.cp; t.nodirect = true; const prev = r.cp ? this.C.cps[r.cp - 1] : this.C.ids[0], l = this.g.city.linkOf(prev, this.C.cps[r.cp]); t.jump = !!(l && l.jump); return t; }
  _show() {
    const g = this.g, r = this.racers[0], C = this.C, a = this._target(r), b0 = g.beacons[0], b1 = g.beacons[1], last = r.lap * C.cps.length + r.cp + 1 >= this.total; b0.on = true; b0.x = a.x; b0.z = a.z; b0.y = 0; b0.r = 15; b0.kind = last ? 'arrivee' : 'cp';
    b1.on = !last; if (!last) { const n = g.city.nav[C.cps[(r.cp + 1) % C.cps.length]]; b1.x = n.x; b1.z = n.z; b1.y = 0; b1.r = 15; b1.kind = 'next'; }
  }
  step(dt) {
    const g = this.g, C = this.C, me = this.racers[0];
    if (g.lock > 0) { for (const r of this.racers) if (r.b) { r.v.save(); } return; }
    for (const r of this.racers) {
      if (r.done) { if (r.b) { r.b.d.useNitro = false; r.v.power = 0.7; r.b.d.follow(dt, g.traffic.scan); r.v.step(dt); if (r.b.d.done) this._route(r); } continue; }
      if (r.b) {
        const lead = r.prog - me.prog; // élastique discret, borné selon le niveau, jamais de téléportation
        r.v.power = r.skill - clamp(lead / 700, -g.diff.duel.avance, g.diff.duel.retard); r.b.d.useNitro = lead < g.diff.duel.nitro; if (r.v.nitro < 100) r.v.nitro += 4 * dt;
        r.b.d.follow(dt, g.traffic.scan); r.v.step(dt); if (r.b.d.done) this._route(r);
        if (r.b.d.totalStuck > 3 && !r.v.crashed) { g.respawn(r.v); r.b.d.totalStuck = 0; }
        // égaré (tombé d'un toit, projeté hors parcours) : itinéraire recalculé vers son checkpoint
        r.off = Math.abs(r.b.d.lat) > 24 ? r.off + dt : 0; if (r.off > 1.2) { r.off = 0; this._reroute(r); }
      }
      const n = this._target(r), d = hyp(n.x - r.v.x, n.z - r.v.z);
      if (d < (r.b ? 24 : 16) && !r.v.crashed) this._pass(r);
      r.prog = r.lap * C.tour + this._along(r);
    }
    // classement
    let pos = 1; for (const r of this.racers) { if (r === me) continue; if (r.done ? !me.done || r.done < me.done : r.prog > me.prog && !me.done) pos++; } if (pos !== this.pos) { g.emit(pos < this.pos ? 'gagne' : 'perd', 0, 0, 0, pos); this.pos = pos; }
    if (this.order > 0 && !me.done) { this.finishT += dt; if (this.finishT > 40) g.end({ reason: 'hors-delai', title: 'HORS DÉLAI', win: false, detail: `${this.pos}e sur 6 · ${C.name}`, pos: this.pos }); }
  }
  // Distance parcourue dans le tour : point du tracé le plus proche, entre le dernier checkpoint (moins sa zone de validation) et le prochain.
  _along(r) {
    const C = this.C, x = r.v.x, z = r.v.z, s0 = C.cs[r.cp] - 26, s1 = C.cs[r.cp + 1]; let best = 1e18, out = C.cs[r.cp];
    for (let q = 0; q + 1 < C.ps.length; q++) {
      const a = C.ps[q], L = C.ps[q + 1] - a; if (a >= s1 || a + L <= s0) continue; const ux = (C.px[q + 1] - C.px[q]) / L, uz = (C.pz[q + 1] - C.pz[q]) / L;
      const t = clamp((x - C.px[q]) * ux + (z - C.pz[q]) * uz, Math.max(0, s0 - a), Math.min(L, s1 - a)), dx = x - C.px[q] - ux * t, dz = z - C.pz[q] - uz * t, d = dx * dx + dz * dz; if (d < best) { best = d; out = a + t; }
    }
    return out;
  }
  _reroute(r) { const g = this.g, d = r.b.d, a = g.city.nearestNav(r.v.x, r.v.z, Math.sin(r.v.yaw), Math.cos(r.v.yaw)), t = this.C.cps[r.cp]; const n = g.city.route(a, t, d.ids, false); if (n) { let m = n, k = 0, c = 0; for (let q = 0; q < this.C.ids.length && c <= r.cp; q++) if (q > 0 && this.C.ids[q] === this.C.cps[c]) { c++; k = q; } if (r.cp < this.C.cps.length - 1) for (let q = k + 1; q < this.C.ids.length; q++) d.ids[m++] = this.C.ids[q]; if (m === n || true) for (let q = r.cp < this.C.cps.length - 1 ? 0 : 1; q < this.C.ids.length; q++) d.ids[m++] = this.C.ids[q]; d.setRoute(d.ids, Math.min(m, 90)); } }
  _pass(r) {
    const g = this.g, C = this.C; r.cp++; if (r.cp >= C.cps.length) { r.cp = 0; r.lap++; }
    const idx = r.lap * C.cps.length + r.cp;
    if (idx >= this.total) { r.done = ++this.order; if (!r.b) { const pos = r.done, pts = [5000, 3000, 2000, 1200, 600, 300][pos - 1]; g.score.raw(pts); this.pos = pos; g.end({ reason: 'arrivee', title: pos === 1 ? 'VICTOIRE !' : `${pos}e PLACE`, win: pos === 1, detail: `${C.name} · ${pos}${pos === 1 ? 'er' : 'e'} sur 6`, pos }); } else g.emit('rivalArrive', 0, 0, 0, r.done, r.name); return; }
    if (!r.b) { g.score.stats.checkpoints++; const got = g.score.add(150, 1); g.player.nitro = Math.min(100, g.player.nitro + 12); g.emit(r.cp === 0 ? 'tour' : 'checkpoint', this._target(r).x, 0, this._target(r).z, r.cp === 0 ? r.lap + 1 : 0, got); this._show(); }
  }
  onBump(b, rel, kind) { const g = this.g; g.trick(kind === 'side' ? 'bump' : 'ram'); const v = b.v; if (kind === 'side') { b.combo = (g.time - (b.last || -9) < 2.5 ? b.combo || 0 : 0) + 1; b.last = g.time; v.speed *= 0.86; if (b.combo >= 2) { b.combo = 0; v.crash(0, 0, 'épaule'); g.score.stats.takedowns++; } } }
}
