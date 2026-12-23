// Aide à la conduite : corrige un peu la direction, jamais les gaz ni le frein. Trois « antennes » mesurent la place devant la moto.
// Un joueur qui braque franchement garde la main : la correction devient alors très faible.
import { clamp, wrap } from '../core/util.js';
const PAS = 1.5;
export class Aide {
  constructor(world, city) { this.w = world; this.city = city; this.tic = 0; this.mur = 0; this.axe = 0; }
  // Distance libre dans une direction. La hauteur suit les tremplins, pour ne pas les prendre pour des murs.
  _libre(p, a, D) { const w = this.w, s = Math.sin(a), c = Math.cos(a); let y = p.y; for (let d = 2.5; d < D; d += PAS) { const x = p.x + s * d, z = p.z + c * d; y = Math.max(y, w.ground(x, z, y, 0.95)); if (w.push(x, z, y, 0.8, 1.4, 0.95) > 0) return d; if (y < -2) return d; } return D; }
  applique(p) {
    const i = p.in, v = p.speed; if (v < 9 || i.hand || !p.grounded || p.crashed) { this.mur = this.axe = 0; return; }
    if (this.tic++ % 3 === 0) {
      const cap = p.yaw + p.slip, D = clamp(v * 0.62, 9, 34), g = this._libre(p, cap + 0.2, D), d = this._libre(p, cap - 0.2, D), m = this._libre(p, cap, D); this.mur = this.axe = 0;
      if (g < D || d < D || m < D) { // positif : vers la droite
        let s = Math.sign(d - g); if (Math.abs(d - g) < 3 && m < D) { const G = this._libre(p, cap + 0.6, D), R = this._libre(p, cap - 0.6, D); s = Math.abs(R - G) > 2 ? Math.sign(R - G) : s || 1; }
        this.mur = s * clamp(1.15 - Math.min(g, d, m) / D, 0, 1) * 0.85;
      } else { // route dégagée : on se remet dans l'axe si l'écart est petit
        const n = this.city.nearestRoad(p.x, p.z), r = n && n.road; if (r) { const a = Math.atan2(r.dx, r.dz), e1 = wrap(a - cap), e2 = wrap(a + Math.PI - cap), e = Math.abs(e1) < Math.abs(e2) ? e1 : e2; if (Math.abs(e) < 0.42) this.axe = clamp(-e * 2.2, -0.35, 0.35); }
      }
    }
    const s = i.steer, a = Math.abs(s); if (this.mur) i.steer = clamp(s + this.mur * (s * this.mur >= 0 ? 1 : 1 - 0.75 * Math.min(1, a / 0.55)), -1, 1); else if (a < 0.12) i.steer = s + this.axe;
  }
}
