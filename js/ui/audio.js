// Son 100 % synthétisé : moteur, vent, sirènes, impacts et musique synthwave (pré-rendue en trois pistes).
import { clamp } from '../core/util.js';
import { stockage } from '../core/stockage.js';
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class Audio {
  constructor() { this.ctx = null; this.muted = stockage.get('muet') === '1'; this.last = {}; this.ready = false; this.inten = 0; this.playing = false; }

  // À appeler depuis un geste de l'utilisateur.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const c = (this.ctx = new AC()); c.resume();
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.8; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; this.master.connect(comp).connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master); this.loops = c.createGain(); this.loops.gain.value = 0; this.loops.connect(this.master); this.music = c.createGain(); this.music.gain.value = 0.5; this.music.connect(this.master);
    const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this._engine(); this._sirens(); this._music(); this.ready = true;
  }
  setMuted(m) { this.muted = m; stockage.set('muet', m ? '1' : '0'); if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.04); }
  suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

  _engine() {
    const c = this.ctx, e = (this.eng = {}); e.g = c.createGain(); e.g.gain.value = 0; e.f = c.createBiquadFilter(); e.f.type = 'lowpass'; e.f.Q.value = 2.5; const sh = c.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6); } sh.curve = cv;
    e.o = [['sawtooth', 1, 0.42], ['square', 0.5, 0.34], ['sawtooth', 2.01, 0.13]].map(([t, m, v]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; g.gain.value = v; o.connect(g).connect(sh); o.start(); return { o, m }; }); sh.connect(e.f).connect(e.g).connect(this.loops);
    const w = (this.wind = { g: c.createGain(), f: c.createBiquadFilter() }), ns = c.createBufferSource(); ns.buffer = this.noise; ns.loop = true; w.f.type = 'bandpass'; w.f.Q.value = 0.6; w.g.gain.value = 0; ns.connect(w.f).connect(w.g).connect(this.loops); ns.start();
    const t = (this.tyre = { g: c.createGain(), f: c.createBiquadFilter() }), n2 = c.createBufferSource(); n2.buffer = this.noise; n2.loop = true; n2.playbackRate.value = 1.3; t.f.type = 'bandpass'; t.f.frequency.value = 1500; t.f.Q.value = 5; t.g.gain.value = 0; n2.connect(t.f).connect(t.g).connect(this.loops); n2.start();
    const b = (this.jet = { g: c.createGain(), f: c.createBiquadFilter() }), n3 = c.createBufferSource(); n3.buffer = this.noise; n3.loop = true; n3.playbackRate.value = 0.6; b.f.type = 'lowpass'; b.f.frequency.value = 900; b.g.gain.value = 0; n3.connect(b.f).connect(b.g).connect(this.loops); n3.start(); this.rpm = 0.2; this.gear = 1;
  }
  _sirens() { const c = this.ctx; this.sir = [0, 1].map((i) => { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); o.type = 'sawtooth'; o.frequency.value = 900 + i * 40; l.type = i ? 'square' : 'sine'; l.frequency.value = i ? 3.1 : 0.42; lg.gain.value = i ? 170 : 330; f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 0.9; g.gain.value = 0; l.connect(lg).connect(o.frequency); o.connect(f).connect(g).connect(p).connect(this.loops); o.start(); l.start(); return { g, p }; }); }

  // Boucles continues, pilotées à chaque image.
  update(game, active, dt) {
    if (!this.ready) return; const t = this.ctx.currentTime, p = game.player, v = Math.abs(p.speed); this.loops.gain.setTargetAtTime(active ? 1 : 0, t, 0.08); if (!active) return;
    const G = [0, 14, 25, 36, 47, 58, 72]; let g = 1; while (g < 6 && v > G[g]) g++; const lo = G[g - 1] * 0.62, r = clamp((v - lo) / (G[g] - lo), 0, 1); const want = (p.grounded ? 0.28 + r * 0.72 : 0.75 + 0.25 * p.in.throttle) * (p.in.throttle || p.boosting ? 1 : 0.86); this.rpm += (want - this.rpm) * Math.min(1, dt * (want < this.rpm ? 16 : 9));
    const f = 42 + this.rpm * 118 + g * 5 + (p.boosting ? 14 : 0); for (const q of this.eng.o) q.o.frequency.setTargetAtTime(f * q.m, t, 0.02); this.eng.f.frequency.setTargetAtTime(420 + this.rpm * 2300 + p.in.throttle * 900, t, 0.03); this.eng.g.gain.setTargetAtTime(p.crashed ? 0.02 : 0.1 + 0.08 * p.in.throttle + this.rpm * 0.05, t, 0.05);
    const s = clamp(v / 70, 0, 1); this.wind.g.gain.setTargetAtTime(s * s * (p.grounded ? 0.17 : 0.3), t, 0.1); this.wind.f.frequency.setTargetAtTime(380 + s * 1500, t, 0.1); this.tyre.g.gain.setTargetAtTime(p.grounded && !p.crashed && (p.drifting || (p.in.brake && v > 14)) ? 0.16 + Math.abs(p.slip) * 0.25 : 0, t, 0.04); this.jet.g.gain.setTargetAtTime(p.boosting || p.padT > 0 ? 0.42 : 0, t, 0.06);
    // sirènes : les deux voitures les plus proches
    let a = null, b = null, da = 1e9, db = 1e9; for (const k of game.police.cops) { if (!k.on) continue; if (k.dist < da) { b = a; db = da; a = k; da = k.dist; } else if (k.dist < db) { b = k; db = k.dist; } }
    this._sir(0, a, da, p, t); this._sir(1, b, db, p, t); if (game.mode.id === 'traque') { this.sir[0].g.gain.setTargetAtTime(0.045, t, 0.2); if (this.sir[0].p.pan) this.sir[0].p.pan.setTargetAtTime(0, t, 0.1); }
  }
  _sir(i, k, d, p, t) { const s = this.sir[i]; s.g.gain.setTargetAtTime(k ? 0.17 / (1 + (d / 26) * (d / 26)) : 0, t, 0.1); if (k && s.p.pan) { const dx = k.v.x - p.x, dz = k.v.z - p.z; s.p.pan.setTargetAtTime(clamp((-dx * Math.cos(p.yaw) + dz * Math.sin(p.yaw)) / (d + 4), -0.9, 0.9), t, 0.1); } }

  // ---------- sons ponctuels ----------
  _ok(k, gap) { if (!this.ready || this.muted) return false; const t = this.ctx.currentTime; if (t - (this.last[k] || -9) < gap) return false; this.last[k] = t; return true; }
  _n(dur, type, f0, f1, vol, q = 0.8, rate = 1, delay = 0) { const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.playbackRate.value = rate; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); s.connect(f).connect(g).connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02); }
  _o(type, f0, f1, dur, vol, delay = 0, att = 0.004) { const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(g).connect(this.sfx); o.start(t); o.stop(t + dur + 0.02); }
  _arp(notes, step, vol, type = 'square', dur = 0.16) { notes.forEach((n, i) => this._o(type, mtof(n), mtof(n), dur, vol, i * step)); }

  hit(k) { if (!this._ok('hit', 0.07)) return; const v = clamp(k / 30, 0.1, 1); this._n(0.16 + v * 0.2, 'lowpass', 1800 + v * 2600, 160, 0.55 * v, 0.8, 0.8); this._o('sine', 130, 42, 0.18 + v * 0.14, 0.7 * v); if (v > 0.5) this._n(0.3, 'highpass', 3000, 5200, 0.12); }
  crash() { if (!this._ok('crash', 0.3)) return; this._n(0.7, 'lowpass', 4200, 120, 0.9, 0.7, 0.7); this._o('sine', 105, 28, 0.6, 0.95); for (let i = 0; i < 4; i++) this._n(0.14, 'bandpass', 2500 + i * 700, 1200, 0.3, 5, 1.2, 0.12 + i * 0.13); }
  scrape() { if (this._ok('scrape', 0.09)) this._n(0.12, 'bandpass', 3400, 2600, 0.09, 3); }
  land(k) { if (!this._ok('land', 0.12)) return; const v = clamp(k / 18, 0.12, 1); this._o('sine', 92, 38, 0.2, 0.7 * v); this._n(0.14, 'lowpass', 900, 140, 0.45 * v); }
  splash() { if (this._ok('splash', 0.3)) { this._n(1.1, 'lowpass', 2600, 240, 0.85, 0.6, 0.8); this._o('sine', 80, 30, 0.4, 0.5); } }
  prop() { if (this._ok('prop', 0.05)) { this._n(0.09, 'bandpass', 900 + Math.random() * 900, 420, 0.4, 2); this._o('triangle', 260 + Math.random() * 200, 90, 0.08, 0.28); } }
  near() { if (this._ok('near', 0.1)) { this._n(0.34, 'bandpass', 700, 2900, 0.42, 1.6); this._o('square', 880, 1320, 0.1, 0.09, 0.03); } }
  trick(n = 1) { if (this._ok('trick', 0.1)) this._arp([69, 76, 81, 88].map((x) => x + n * 2), 0.055, 0.12, 'sawtooth', 0.2); }
  combo(n) { if (this._ok('combo', 0.1)) this._arp([64 + n * 2, 71 + n * 2], 0.07, 0.11, 'square', 0.14); }
  whoosh() { if (this._ok('whoosh', 0.2)) this._n(0.65, 'bandpass', 260, 1700, 0.5, 0.9); }
  pad() { if (this._ok('pad', 0.3)) { this._o('sawtooth', 170, 780, 0.42, 0.15); this._n(0.5, 'bandpass', 500, 3200, 0.4); } }
  checkpoint() { if (this._ok('cp', 0.2)) this._arp([72, 76, 79, 84], 0.07, 0.15, 'square', 0.22); }
  star(up) { if (this._ok('star', 0.3)) this._arp(up ? [62, 68, 62, 68] : [74, 69, 65], 0.1, 0.15, 'sawtooth', 0.14); }
  beep(go) { if (this._ok('beep', 0.1)) this._o('square', go ? 1046 : 523, go ? 1046 : 523, go ? 0.5 : 0.18, 0.17); }
  arrest() { if (this._ok('arrest', 0.5)) this._arp([60, 64, 67, 72, 76, 79, 84], 0.065, 0.15, 'sawtooth', 0.3); }
  horn() { if (this._ok('horn', 0.8)) { this._o('sawtooth', 392, 388, 0.34, 0.07); this._o('sawtooth', 494, 490, 0.34, 0.06); } }
  end(win) { if (this._ok('end', 0.5)) win ? this._arp([60, 64, 67, 72, 67, 72, 76, 84], 0.1, 0.15, 'square', 0.36) : this._arp([64, 60, 57, 52, 45], 0.15, 0.17, 'sawtooth', 0.4); }
  ui() { if (this._ok('ui', 0.04)) this._o('square', 660, 880, 0.06, 0.07); }

  // ---------- musique ----------
  async _music() {
    const bpm = 116, spb = 60 / bpm, bars = 16, len = bars * 4 * spb, SR = 32000, st = spb / 4, OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC) return;
    const ch = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 56, 59]], roots = [45, 41, 36, 43, 45, 41, 38, 40];
    const mk = async (chn, f) => { const c = new OAC(chn, Math.ceil(len * SR), SR), out = c.createGain(); out.connect(c.destination); const nb = c.createBuffer(1, SR, SR), nd = nb.getChannelData(0); for (let i = 0; i < SR; i++) nd[i] = Math.random() * 2 - 1;
      const tone = (type, f0, t, d, v, dst = out, det = 0, att = 0.005) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f0; o.detune.value = det; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.setValueAtTime(v, Math.max(t + att, t + d * 0.6)); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g).connect(dst); o.start(t); o.stop(Math.min(len, t + d + 0.01)); return o; };
      const ns = (t, d, v, type, fr, dst = out) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; q.type = type; q.frequency.value = fr; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); s.connect(q).connect(g).connect(dst); s.start(t, Math.random() * 0.5); s.stop(Math.min(len, t + d + 0.01)); };
      f(c, out, tone, ns); return c.startRendering(); };
    const drums = mk(1, (c, out, tone, ns) => { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 5; lp.connect(out); const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 1 / (spb * 16); lg.gain.value = 480; lfo.connect(lg).connect(lp.frequency); lfo.start();
      for (let b = 0; b < bars; b++) for (let s = 0; s < 16; s++) { const t = (b * 16 + s) * st, r = roots[b % 8];
        if (s % 4 === 0) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); g.gain.setValueAtTime(0.85, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.26); o.connect(g).connect(out); o.start(t); o.stop(t + 0.28); }
        if (s % 8 === 4) { ns(t, 0.24, 0.5, 'bandpass', 1900); ns(t, 0.1, 0.35, 'highpass', 4000); tone('triangle', 190, t, 0.1, 0.3); } if (b % 8 === 7 && s > 11) { ns(t, 0.1, 0.3, 'bandpass', 2200); }
        if (s % 2 === 0) ns(t, s % 4 === 2 ? 0.1 : 0.035, s % 4 === 2 ? 0.17 : 0.11, 'highpass', 8000);
        if (s % 4 !== 0) { tone('sawtooth', mtof(r - (s % 8 === 6 ? 0 : 12)), t, st * 0.92, 0.34, lp); tone('square', mtof(r - 12), t, st * 0.8, 0.1, lp); } } });
    const pads = mk(2, (c, out, tone) => { const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1500; lp.connect(out); const dl = c.createDelay(1), fb = c.createGain(), dp = c.createStereoPanner(); dl.delayTime.value = spb * 0.75; fb.gain.value = 0.42; dp.pan.value = 0.5; dl.connect(fb).connect(dl); dl.connect(dp).connect(out); const ar = c.createBiquadFilter(); ar.type = 'lowpass'; ar.frequency.value = 2600; ar.Q.value = 3; ar.connect(out); const snd = c.createGain(); snd.gain.value = 0.5; ar.connect(snd).connect(dl);
      for (let b = 0; b < bars; b++) { const C = ch[b % 8], t = b * 16 * st; for (const n of C) for (const d of [-9, 8]) tone('sawtooth', mtof(n), t, 16 * st, 0.06, lp, d, 0.12); for (let s = 0; s < 16; s++) { const n = C[[0, 1, 2, 1, 0, 2, 1, 2][s % 8]] + (s % 16 > 7 ? 24 : 12); tone('square', mtof(n), t + s * st, st * 0.7, 0.05, ar); } } });
    const lead = mk(2, (c, out, tone, ns) => { const dl = c.createDelay(1), fb = c.createGain(); dl.delayTime.value = spb * 0.75; fb.gain.value = 0.45; dl.connect(fb).connect(dl); dl.connect(out); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.connect(out); lp.connect(dl);
      const M = [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 69, 4], [16, 72, 6], [22, 74, 2], [24, 69, 8], [32, 79, 6], [38, 76, 2], [40, 74, 4], [44, 72, 4], [48, 74, 10], [58, 71, 3], [61, 74, 3], [64, 76, 6], [70, 79, 2], [72, 81, 8], [80, 77, 6], [86, 76, 2], [88, 72, 8], [96, 74, 6], [102, 77, 2], [104, 81, 4], [108, 77, 4], [112, 76, 8], [120, 80, 8]];
      for (const o of [0, 128]) for (const [s, n, d] of M) { for (const q of [-7, 7]) { const x = tone('sawtooth', mtof(n), (s + o) * st, d * st * 0.95, 0.1, lp, q, 0.02); const v = c.createOscillator(), g = c.createGain(); v.frequency.value = 5.5; g.gain.value = 9; v.connect(g).connect(x.detune); v.start((s + o) * st); v.stop(Math.min(len, (s + o + d) * st)); } } for (let s = 0; s < bars * 16; s++) if (s % 2) ns(s * st, 0.03, 0.09, 'highpass', 9000); });
    try { const bufs = await Promise.all([drums, pads, lead]), c = this.ctx, t = c.currentTime + 0.1; this.stem = bufs.map((b, i) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.loop = true; s.loopEnd = len; g.gain.value = 0; s.connect(g).connect(this.music); s.start(t); return g; }); this.level(this.inten); } catch (e) { console.info('Musique indisponible', e); }
  }
  // 0 menu, 1 jeu calme … 3 poursuite intense
  level(k) { this.inten = k; if (!this.stem) return; const t = this.ctx.currentTime, V = [[0.3, 0.95, 0], [0.9, 0.8, 0.25], [1, 0.85, 0.7], [1.05, 0.9, 1]][k]; this.stem.forEach((g, i) => g.gain.setTargetAtTime(V[i], t, 0.6)); }
  duck(on) { if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.2 : 0.5, this.ctx.currentTime, 0.12); }
}
