// Petits objets (cônes, poubelles, cartons, bouches d'incendie…) qui s'envolent au contact.
import { G } from '../core/config.js';
export const PROP_TYPES = { cone: 0.35, poubelle: 0.45, carton: 0.45, sac: 0.45, bouche: 0.3, distributeur: 0.45 };
const CELL = 10;

export class Props {
  constructor(city, rng) {
    this.w = city.w; this.rng = rng; this.list = []; this.grid = new Map(); this.active = []; this.touched = [];
    const idx = {};
    city.props.forEach((p) => {
      const k = (idx[p.t] = (idx[p.t] ?? -1) + 1), o = { t: p.t, k, r: PROP_TYPES[p.t], hx: p.x, hy: p.y, hz: p.z, hr: (p.x * 7 + p.z * 3) % 6.28, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wz: 0, st: 0, life: 0, dirty: true };
      o.ry = o.hr; this.list.push(o); const key = Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL); let c = this.grid.get(key); if (!c) this.grid.set(key, (c = [])); c.push(o);
    });
    this.counts = Object.fromEntries(Object.entries(idx).map(([k, v]) => [k, v + 1]));
  }
  reset() { for (const o of this.touched) { o.x = o.hx; o.y = o.hy; o.z = o.hz; o.rx = o.rz = 0; o.ry = o.hr; o.st = 0; o.dirty = true; } this.touched.length = 0; this.active.length = 0; }
  // Teste un véhicule ; renvoie l'objet touché ou null.
  hit(v, emit) {
    const i = Math.floor(v.x / CELL), j = Math.floor(v.z / CELL), reach = v.spec.car ? 1.5 : 0.75; let got = null;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const c = this.grid.get(a * 1000 + b); if (!c) continue;
      for (let k = 0; k < c.length; k++) { const o = c[k]; if (o.st) continue; const dx = o.x - v.x, dz = o.z - v.z, r = o.r + reach; if (dx * dx + dz * dz > r * r || Math.abs(v.y - o.y) > 1.3) continue;
        const sp = Math.abs(v.speed); if (sp < 2) continue; o.st = 1; o.life = 4; const R = this.rng;
        o.vx = v.vx * R.range(0.7, 1.15) + R.range(-5, 5); o.vz = v.vz * R.range(0.7, 1.15) + R.range(-5, 5); o.vy = 4 + sp * 0.13 * R.range(0.6, 1.4); o.wx = R.range(-14, 14); o.wz = R.range(-14, 14);
        this.active.push(o); this.touched.push(o); got = o; emit(o, v); }
    }
    return got;
  }
  step(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) { const o = this.active[i]; o.life -= dt; o.vy -= G * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.rx += o.wx * dt; o.rz += o.wz * dt; o.dirty = true;
      const g = this.w.ground(o.x, o.z, o.y + 0.3, 0.5); if (o.y < g + 0.1) { o.y = g + 0.1; if (o.vy < 0) o.vy *= -0.38; o.vx *= 0.8; o.vz *= 0.8; o.wx *= 0.7; o.wz *= 0.7; }
      if (o.life < 0) { o.y = -50; this.active[i] = this.active[this.active.length - 1]; this.active.pop(); } }
  }
}
