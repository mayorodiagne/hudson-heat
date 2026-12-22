// Score, combo et statistiques d'une partie.
import { clamp } from '../core/util.js';
export class Score {
  constructor() { this.reset(); }
  reset() { this.total = 0; this.combo = 1; this.events = 0; this.timer = 0; this.window = 4.2; this.shown = 1; this.driftPts = 0;
    this.stats = { distance: 0, longestJump: 0, bestAir: 0, jumps: 0, near: 0, tricks: 0, drift: 0, crashes: 0, topSpeed: 0, checkpoints: 0, takedowns: 0, blocks: 0, bestCombo: 1, props: 0 }; }
  // Ajoute un exploit : points multipliés par le combo, qui monte d'un cran tous les 2 exploits.
  add(pts, chain = 1) {
    if (chain) { this.events += chain; this.timer = this.window; this.combo = clamp(1 + Math.floor(this.events / 2), 1, 10); if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo; }
    const p = Math.round(pts * this.combo); this.total += p; return p;
  }
  raw(p) { this.total += p; }
  step(dt) { if (this.timer > 0) { this.timer -= dt; if (this.timer <= 0) this.break(); } }
  break() { this.combo = 1; this.events = 0; this.timer = 0; }
}
