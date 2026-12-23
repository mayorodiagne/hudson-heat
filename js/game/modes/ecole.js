// ENTRAÎNEMENT : une commande à la fois, sans police, sans trafic ni chrono.
// Ce fichier juge seulement la réussite ; les textes et le dessin de la manette sont dans ui/ecole.js.
import { clamp } from '../../core/util.js';
export const LECONS = ['gaz', 'frein', 'gauche', 'droite', 'nitro', 'derape', 'saut', 'back', 'front', 'spin', 'place', 'pause'];
const AIR = { saut: 1, back: 1, front: 1, spin: 1 }, DEPART = { x: -480, z: -470, yaw: 0 }; // avenue 1 : 700 m tout droit, sans tremplin

export class Ecole {
  constructor(g) { this.g = g; this.id = 'ecole'; this.aide = true; this.liste = LECONS; this.k = 0; this.prog = 0; this.bravo = 0; this.rate = 0; this.vol = false; }
  init(opt) {
    this.g.traffic.vide = true; this.g.police.hold = 1e9; this.liste = LECONS.filter((l) => !(opt.sans || []).includes(l)); this.k = 0;
    this._place(DEPART, 0); this._prepare();
  }
  get lecon() { return this.liste[this.k]; }
  get enVol() { return !!AIR[this.lecon]; }
  heading() { const p = this.g.player; return this.enVol ? { x: 0, z: 900 } : { x: DEPART.x, z: p.z + 300 }; }

  _place(o, v) { const g = this.g, p = g.player; p.reset(o.x, o.z, o.yaw, v); p.nitro = 100; p.invuln = 2; g._lx = o.x; g._lz = o.z; g.camYaw = o.yaw; g.camX = o.x; g.camZ = o.z; g.slowT = 0; if (g.time > 0) g.emit('retour', o.x, 0, o.z); }
  _prepare() {
    const p = this.g.player, l = this.lecon; this.ac = 0; this.arme = 0; this.prog = 0; this.bravo = this.rate = this.t = 0; this.vol = false;
    if (this.enVol) this._place(this.g.city.jumps[0].run, 30); else if (!this._dansZone() || p.z > -40) this._place(DEPART, l === 'gaz' ? 0 : 17);
    p.power = this.enVol || l === 'nitro' ? 1 : 0.7;
  }
  _dansZone() { const p = this.g.player; return p.x > -560 && p.x < -400 && p.z > -490 && p.z < 235; }
  _reussie() { if (this.bravo > 0) return; this.bravo = 1.5; this.prog = 1; this.rate = 0; this.g.emit('lecon', 0, 0, 0, this.k + 1, this.liste.length); }
  _suite() { if (++this.k >= this.liste.length) { this.k = this.liste.length - 1; this.g.end({ reason: 'ecole', title: 'BRAVO !', win: true, detail: 'Vous connaissez toutes les commandes.' }); } else this._prepare(); }
  passer() { if (this.bravo <= 0) this._suite(); }

  step(dt) {
    const p = this.g.player, i = p.in, v = p.speed; this.t += dt; p.nitro = Math.max(p.nitro, 45);
    if (this.bravo > 0) { this.bravo -= dt; if (this.bravo <= 0) this._suite(); return; }
    if (this.rate > 0) { this.rate -= dt; if (this.rate <= 0) this._prepare(); return; }
    const tient = (c, but) => { if (c) this.ac += dt; this.prog = clamp(this.ac / but, 0, 1); };
    switch (this.lecon) {
      case 'gaz': this.prog = clamp(Math.min((v * 3.6) / 70, this.t / 3), 0, 1); break; // trois secondes au moins : le temps de lire
      case 'frein': if (i.brake && v > 8 && !this.arme) this.arme = v; if (!i.brake && v > 3) this.arme = 0; this.prog = this.arme ? clamp(1 - (v - 1.5) / this.arme, 0, 1) : 0; break;
      case 'gauche': tient(i.steer < -0.35 && v > 5 && p.grounded, 0.8); break;
      case 'droite': tient(i.steer > 0.35 && v > 5 && p.grounded, 0.8); break;
      case 'nitro': tient(p.boosting, 1); break;
      case 'derape': tient(p.drifting && Math.abs(p.slip) > 0.15, 0.7); break;
    }
    if (this.prog >= 1) { this._reussie(); return; }
    // Sorti du terrain d'exercice : on y revient.
    if (this.enVol) { const r = this.g.city.jumps[0].run; if (p.grounded && !p.crashed && (Math.abs(p.x - r.x) > 30 || p.z > r.z + 200 || p.z < r.z - 60 || this.t > 25)) this._prepare(); } else if (!this._dansZone() && !p.crashed) { this._place(DEPART, 17); p.power = this.lecon === 'nitro' ? 1 : 0.7; }
  }
  onEnvol(ramp) { if (!this.enVol || !ramp || this.bravo > 0) return; this.vol = true; this.g.slow(this.lecon === 'saut' ? 0.6 : 0.36, 3); } // ralenti : le temps de trouver le bouton
  onLand(t, dist, flips, spins, kind) {
    this.g.slowT = 0; if (!this.enVol || !this.vol || this.bravo > 0) return; this.vol = false;
    const l = this.lecon; if (l === 'saut' ? t > 0.5 : l === 'spin' ? spins > 0 : flips > 0 && kind === l) this._reussie(); else this.rate = 1.1;
  }
  onChute() { this.g.slowT = 0; this.vol = false; }
  onRespawn() { if (this.enVol) this._prepare(); else this.g.player.power = this.lecon === 'nitro' ? 1 : 0.7; }
  onReplace() { if (this.lecon === 'place') this._reussie(); }
  onPause(on) { if (!on && this.lecon === 'pause') this._reussie(); }
  onBump() {}
}
