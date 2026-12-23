// Cœur du jeu : simulation à pas fixe, collisions entre véhicules, figures, réapparitions.
// Aucune dépendance au rendu : les événements partent par emit(type, x, y, z, p, obj).
import { Vehicle } from './vehicle.js';
import { Traffic, CAR_STATE } from './traffic.js';
import { Props } from './props.js';
import { Police } from './police.js';
import { Score } from './score.js';
import { Driver } from './driver.js';
import { BIKE, DT, KMH } from '../core/config.js';
import { clamp, makeRng, wrap, hyp } from '../core/util.js';
import { Cavale } from './modes/cavale.js';
import { Traque } from './modes/traque.js';
import { Duel } from './modes/duel.js';
import { Ecole } from './modes/ecole.js';
import { Aide } from './aide.js';

import { NIVEAUX, borneNiveau } from './niveaux.js';

export const MAX_BIKES = 5;
export class Game {
  constructor(city) {
    this.city = city; this.w = city.w; this.rng = makeRng(Date.now() & 0xffffff); this.seed = 0;
    this.listener = null; this.input = null; this.tick = 0; this.time = 0; this.state = 'menu'; this.result = null;
    this.camYaw = 0; this.camX = 0; this.camZ = 0; this.timeScale = 1; this.slowT = 0; this.slowTo = 1;
    this.score = new Score(); this.autopilot = false; this.pilot = null;
    this.player = new Vehicle(this.w, BIKE, this._hooks(true)); this.player.isPlayer = true; this.player.id = 0;
    this.pilot = new Driver(this.player, city); this.pilot.useNitro = true; this.pilot.cornerV = 29;
    // motos IA : fugitif ou rivaux
    this.bikes = [];
    for (let i = 0; i < MAX_BIKES; i++) { const v = new Vehicle(this.w, BIKE, this._hooks(false)); v.id = i + 1; const b = { i, v, d: new Driver(v, city), on: false, hit: 0, skin: 'r' + i }; v.owner = b; this.bikes.push(b); }
    this.traffic = new Traffic(city, this.rng); this.props = new Props(city, this.rng); this.police = new Police(this);
    this.others = [this.player]; this.beacons = [{ on: false, x: 0, z: 0, r: 13, kind: 'cp', y: 0 }, { on: false, x: 0, z: 0, r: 13, kind: 'next', y: 0 }];
    this.modes = { cavale: new Cavale(this), traque: new Traque(this), duel: new Duel(this), ecole: new Ecole(this) }; this.mode = this.modes.cavale;
    this.hidden = this.hidden.bind(this); this.respawnCool = 0; this.bust = 0; this.lock = 0; this.jumpBig = false; this.niveau = 3; this.diff = NIVEAUX[2]; this.guide = new Aide(this.w, city); this.aide = false;
  }

  emit(type, x = 0, y = 0, z = 0, p = 0, o = null) { if (this.listener) this.listener(type, x, y, z, p, o); }

  // Remise à zéro complète, puis lancement du mode.
  start(modeId, opt = {}) {
    if (this.seed) this.rng.seed(this.seed); else this.rng.seed((Math.random() * 1e9) | 0);
    this.niveau = borneNiveau(opt.niveau); this.diff = NIVEAUX[this.niveau - 1];
    this.city.rand = this.rng; this.mode = this.modes[modeId]; this.state = 'play'; this.result = null; this.time = 0; this.tick = 0; this.timeScale = 1; this.slowT = 0; this.lock = 0; this.bust = 0; this.respawnCool = 0; this.jumpBig = false;
    this.score.reset(); this.props.reset(); this.police.reset(); this.pilot.clear(); this._replan = 0; this._pilotKey = null; this.others.length = 1; this.slowTo = 1; this.beacons[0].on = this.beacons[1].on = false;
    for (const b of this.bikes) { b.on = false; b.hit = 0; b.combo = 0; b.last = -9; b.d.cornerV = 27; b.d.useNitro = false; b.v.reset(-9999, -9999, 0, 0, 0); b.d.clear(); b.d.lane = 0; }
    this.player.reset(0, 0, 0, 0); this.traffic.vide = false;
    this.mode.init(opt);
    this.traffic.reset(this.player.x, this.player.z, this.player.yaw);
    for (const b of this.bikes) if (b.on) this.traffic.freeNear(b.v.x, b.v.z, 14);
    this.camYaw = this.player.yaw; this.camX = this.player.x; this.camZ = this.player.z;
    this._lx = this.player.x; this._lz = this.player.z;
    this.emit('debut');
  }
  end(result) { if (this.state !== 'play') return; this.state = 'over'; this.result = { mode: this.mode.id, niveau: this.niveau, score: this.score.total, stats: this.score.stats, time: this.time, ...result }; this.emit('fin', 0, 0, 0, 0, this.result); }

  // Un point est-il hors de la vue du joueur ? (pour faire apparaître ou retirer des véhicules)
  hidden(x, z) {
    const dx = x - this.camX, dz = z - this.camZ, d = Math.sqrt(dx * dx + dz * dz);
    if (d > 330) return true; if (d < 30) return false;
    if ((dx * Math.sin(this.camYaw) + dz * Math.cos(this.camYaw)) / d < 0.25) return true;
    return !this.w.los(this.camX, this.camZ, x, z, 3.2);
  }

  step() {
    if (this.state !== 'play') return;
    const dt = DT, p = this.player; this.tick++; this.time += dt;
    if (this.lock > 0) { this.lock -= dt; if (this.lock <= 0) this.emit('partez'); }
    // commandes
    if (this.autopilot) this._autopilot(dt); else if (this.input) { this.input.apply(p.in, p.grounded); if (this.aide || this.mode.aide) this.guide.applique(p); }
    if (this.lock > 0) { const i = p.in; i.steer = i.brake = i.hand = i.nitro = 0; i.throttle = 0; p.speed = 0; }
    p.step(dt);
    if (this.respawnCool > 0) this.respawnCool -= dt;
    if (hyp(p.x - this._lx, p.z - this._lz) < 5) { const d = hyp(p.x - this._lx, p.z - this._lz); this.score.stats.distance += d; if (this.lock <= 0) this.score.raw(d * 0.5 * (p.speed > 40 ? 1.5 : 1)); }
    this._lx = p.x; this._lz = p.z; if (p.speed * KMH > this.score.stats.topSpeed) this.score.stats.topSpeed = p.speed * KMH;
    this.camX = p.x; this.camZ = p.z; if (Math.abs(p.speed) > 2) this.camYaw += wrap(p.yaw + p.slip - this.camYaw) * 0.12;

    this.mode.step(dt);
    if (this.state !== 'play') return;
    // obstacles mobiles vus par le trafic
    this.others.length = 1; for (const b of this.bikes) if (b.on) this.others.push(b.v); for (const c of this.police.cops) if (c.on) this.others.push(c.v);
    this.traffic.step(dt, p, this.others, this.others.length, this.hidden);
    this.props.step(dt);
    this._collisions(dt);
    this.score.step(dt);
  }

  _autopilot(dt) {
    const p = this.player, d = this.pilot, t = this.mode.pilotTarget && this.mode.pilotTarget();
    p.in.hand = 0;
    if (!t) { p.in.steer = 0; p.in.throttle = 1; p.in.brake = 0; p.in.nitro = 0; return; }
    if (t.direct) { d.chase(dt, t.x, t.z, 90); p.in.nitro = p.nitro > 20 && Math.abs(p.in.steer) < 0.3 && t.boost ? 1 : 0; return; }
    { const ex = t.x - p.x, ez = t.z - p.z, e2 = ex * ex + ez * ez; if (!t.nodirect && e2 < 90 * 90 && this.w.los(p.x, p.z, t.x, t.z, 1)) { const e = Math.sqrt(e2), al = (ex * Math.sin(p.yaw) + ez * Math.cos(p.yaw)) / (e + 0.1); d.chase(dt, t.x, t.z, al < 0.7 ? 20 : 60); if (d.totalStuck > 4) { this.respawn(p); d.totalStuck = 0; } return; } }
    this._replan = (this._replan || 0) - dt;
    if (this._replan <= 0 || d.done || this._pilotKey !== t.key) {
      this._replan = t.keep ? 1e9 : 2.5; this._pilotKey = t.key;
      const a = this.city.nearestNav(p.x + p.vx * 0.4, p.z + p.vz * 0.4, Math.sin(p.yaw), Math.cos(p.yaw)), b = this.city.nearestNav(t.x, t.z);
      const n = this.city.route(a, b, d.ids, !!t.jump); d.setRoute(d.ids, n);
    }
    d.follow(dt, this.traffic.scan); if (d.totalStuck > 4) { this.respawn(p); d.totalStuck = 0; this._replan = 0; }
  }

  slow(scale, dur) { this.slowTo = scale; this.slowT = dur; }
  // Temps réel : mise à jour du ralenti (appelé par la boucle de rendu).
  updateSlow(real) { if (this.slowT > 0) this.slowT -= real; const t = this.slowT > 0 ? this.slowTo : 1; this.timeScale += (t - this.timeScale) * (1 - Math.exp(-real * 9)); if (t === 1 && this.timeScale > 0.985) this.timeScale = 1; }

  // Récompense d'une action : points, nitro et texte à l'écran.
  trick(kind, n = 1, extra = 0) {
    const S = this.score, p = this.player, st = S.stats; let pts = 0, label = '', nitro = 0, chain = 1;
    switch (kind) {
      case 'near': pts = 100; label = 'NEAR MISS!'; nitro = 9; st.near++; break;
      case 'back': pts = 500 * n; label = n > 1 ? (n > 2 ? 'TRIPLE' : 'DOUBLE') + ' BACKFLIP!' : 'BACKFLIP!'; nitro = 28 * n; st.tricks += n; chain = 2 * n; break;
      case 'front': pts = 600 * n; label = n > 1 ? 'DOUBLE FRONTFLIP!' : 'FRONTFLIP!'; nitro = 30 * n; st.tricks += n; chain = 2 * n; break;
      case 'spin': pts = 400 * n; label = `${360 * n}° !`; nitro = 22 * n; st.tricks += n; chain = 2 * n; break;
      case 'jump': pts = Math.round(extra * 3); label = `SAUT ${Math.round(extra)} m`; nitro = 10; break;
      case 'mega': pts = 1500; label = 'SAUT GÉANT !'; nitro = 40; chain = 3; break;
      case 'drift': pts = Math.round(extra); label = 'DÉRAPAGE'; break;
      case 'bump': pts = 150; label = "COUP D'ÉPAULE !"; nitro = 12; break;
      case 'ram': pts = 200; label = 'IMPACT !'; nitro = 8; break;
      case 'roof': pts = 250; label = 'REBOND !'; nitro = 14; break;
      case 'take': pts = 400; label = 'POLICE AU TAPIS !'; nitro = 20; st.takedowns++; chain = 2; break;
      case 'block': pts = 500; label = 'BARRAGE FRANCHI !'; nitro = 25; st.blocks++; chain = 2; break;
    }
    const before = S.combo, got = S.add(pts, chain); p.nitro = Math.min(100, p.nitro + nitro);
    this.emit('figure', p.x, p.y, p.z, got, label); if (S.combo > before) this.emit('combo', 0, 0, 0, S.combo);
  }

  _hooks(isP) {
    const g = this;
    return {
      takeoff(v, ramp) { if (!isP) return; g.jumpBig = false; if (g.mode.onEnvol) { g.mode.onEnvol(ramp); return; } if (!ramp) return; const air = (2 * v.vy) / (24 * v.lowG); g.emit('envol', v.x, v.y, v.z, air); if (ramp.mega && v.speed > 55) { g.slow(0.3, 1.5); g.jumpBig = true; } else if (air > 1.38) { g.slow(0.45, 0.42); g.jumpBig = true; } },
      land(v, t, dist, flips, spins, kind, hit) {
        g.emit('atterri', v.x, v.y, v.z, hit, v); if (!isP) return;
        const st = g.score.stats; if (dist > 12 && v.lastRamp !== undefined) { st.jumps++; if (dist > st.longestJump) st.longestJump = dist; if (t > st.bestAir) st.bestAir = t; }
        if (flips) g.trick(kind, flips); if (spins) g.trick('spin', spins);
        if (dist > 120 && g.wasMega) g.trick('mega'); else if (dist > 25) g.trick('jump', 1, dist); g.wasMega = false; if (g.mode.onLand) g.mode.onLand(t, dist, flips, spins, kind);
      },
      flip(v, kind, n) { if (isP) g.emit('rotation', v.x, v.y, v.z, n, kind); },
      crash(v, why) { g.emit('chute', v.x, v.y + 0.5, v.z, 1, v); if (isP) { g.score.stats.crashes++; g.score.break(); g.wasMega = false; g.slow(0.5, 0.25); if (g.mode.onChute) g.mode.onChute(); } },
      splash(v) { g.emit('plouf', v.x, 0, v.z, 1, v); if (isP) { g.score.stats.crashes++; g.score.break(); g.wasMega = false; } },
      wall(v, imp, nx, nz, again) { if (!again || imp > 6) g.emit('mur', v.x - nx * 0.6, v.y + 0.6, v.z - nz * 0.6, imp, v); else g.emit('frotte', v.x - nx * 0.6, v.y + 0.5, v.z - nz * 0.6, imp, v); if (isP && imp > 12) g.score.break(); },
      respawn(v) { g.respawn(v); },
      drift(v, gain, dt) { if (isP) { g.score.stats.drift += dt * gain; g.score.driftPts += gain * dt * 160; } g.emit('derape', v.x, v.y, v.z, gain, v); },
      pad(v) { g.emit('pad', v.x, v.y, v.z, 1, v); },
    };
  }

  // Remet un véhicule sur la rue la plus proche, orienté vers sa destination.
  respawn(v) {
    const c = this.city, r0 = c.nearestRoad(v.x, v.z), r = r0.road; let t = clamp(r0.t, 14, r.len - 14);
    let dirYaw = v.yaw; const hint = v.isPlayer ? this.mode.heading && this.mode.heading() : null;
    if (hint) dirYaw = Math.atan2(hint.x - v.x, hint.z - v.z); else if (v.owner && v.owner.d.n > v.owner.d.k + 1) { const d = v.owner.d; dirYaw = Math.atan2(d.x[d.k + 1] - v.x, d.z[d.k + 1] - v.z); }
    const s = Math.sin(dirYaw) * r.dx + Math.cos(dirYaw) * r.dz >= 0 ? 1 : -1, yaw = Math.atan2(r.dx * s, r.dz * s), OFF = r.av ? [0, 8.9, -8.9, 3, -3] : [0, 3, -3, 6];
    let bx = r.a.x + r.dx * t, bz = r.a.z + r.dz * t, by = r.bridge ? this.w.ground(bx, bz, 30, 0) : 0, found = false;
    for (let k = 0; k < 9 && !found; k++) { const tt = clamp(t + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 9, 12, r.len - 12);
      for (const o of OFF) { const x = r.a.x + r.dx * tt - r.dz * o, z = r.a.z + r.dz * tt + r.dx * o, y = r.bridge ? this.w.ground(x, z, 30, 0) : 0; if ((r.bridge && Math.abs(o) < 7) || (this.w.isFree(x, z, y, 1.6) && this.w.isFree(x + r.dx * s * 12, z + r.dz * s * 12, 0, 1.6) && this.w.isFree(x + r.dx * s * 24, z + r.dz * s * 24, 0, 1.2))) { bx = x; bz = z; by = y; found = true; break; } } }
    const nitro = v.nitro, power = v.power; v.reset(bx, bz, yaw, 17, by); v.nitro = nitro; v.power = power; v.invuln = 2.2;
    this.traffic.freeNear(bx + r.dx * s * 8, bz + r.dz * s * 8, 20);
    if (v.isPlayer) { this.respawnCool = 1.5; this.pilot.clear(); this._replan = 0; this._lx = bx; this._lz = bz; this.emit('retour', bx, by, bz); for (const k of this.police.cops) if (k.on && (k.v.x - bx) ** 2 + (k.v.z - bz) ** 2 < 100) { k.v.speed *= 0.2; k.v.shoveX = (k.v.x - bx) * 2; k.v.shoveZ = (k.v.z - bz) * 2; } if (this.mode.onRespawn) this.mode.onRespawn(); }
    else if (v.owner) { this.mode.onBikeRespawn && this.mode.onBikeRespawn(v.owner); }
  }
  manualRespawn() { if (this.state !== 'play' || this.respawnCool > 0 || this.player.crashed || this.lock > 0) return; this.score.break(); this.respawn(this.player); if (this.mode.onReplace) this.mode.onReplace(); }

  // ---------- collisions entre véhicules ----------
  _collisions(dt) {
    const p = this.player, T = this.traffic, S = this.score;
    // dérapage : points au relâchement
    if (!p.drifting && S.driftPts > 0) { if (S.driftPts > 90 && !p.crashed) this.trick('drift', 1, S.driftPts); S.driftPts = 0; }
    if (!p.grounded && p.lastRamp && p.lastRamp.mega && p.airT > 1) this.wasMega = true;
    if (!p.crashed) { this.props.hit(p, this._prop); this._cars(p, true); }
    for (const b of this.bikes) if (b.on) { if (b.hit > 0) b.hit -= dt; if (!b.v.crashed) { this.props.hit(b.v, this._prop); this._cars(b.v, false); } }
    for (const c of this.police.cops) if (c.on && !c.v.crashed) { this.props.hit(c.v, this._prop); this._cars(c.v, false); }
    // joueur contre police
    if (!p.crashed) for (const c of this.police.cops) {
      if (!c.on || c.v.crashed) continue; const v = c.v, dx = p.x - v.x, dz = p.z - v.z; if (c.nm > 0) c.nm -= dt;
      if (dx * dx + dz * dz > 36 || Math.abs(p.y - v.y) > 1.6) continue;
      T.nx = 0; const body = this._body; body.x = v.x; body.z = v.z; body.yaw = v.yaw; const pen = T.overlap(body, p.x, p.z, 0.55);
      if (pen <= 0) { const s = T.side(body, p.x, p.z); if (s > 0 && s < 1.7 && c.nm <= 0 && p.speed > 24 && hyp(p.vx - v.vx, p.vz - v.vz) > 16) { c.nm = 2; this.trick('near'); } continue; }
      this._bikeVsCar(p, v, T.nx, T.nz, pen, c);
    }
    // motos entre elles
    for (let i = 0; i < this.bikes.length; i++) { const b = this.bikes[i]; if (!b.on || b.v.crashed) continue; if (!p.crashed) this._bikeBike(p, b, dt); for (let j = i + 1; j < this.bikes.length; j++) { const o = this.bikes[j]; if (o.on && !o.v.crashed) this._separate(b.v, o.v); } }
  }
  _prop = (o, v) => { this.emit(o.t === 'bouche' ? 'geyser' : 'objet', o.x, 0.4, o.z, 1, o); if (v.isPlayer) { this.score.stats.props++; this.score.raw(20); this.player.nitro = Math.min(100, this.player.nitro + 1.5); } };
  _body = { x: 0, z: 0, yaw: 0, hl: 2.3, hw: 0.95 };

  // Véhicule piloté contre le trafic
  _cars(v, isP) {
    const T = this.traffic, cars = T.cars, r = v.spec.car ? 1.15 : 0.55, bike = !v.spec.car;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i]; if (c.st === CAR_STATE.OFF) continue; const dx = v.x - c.x, dz = v.z - c.z, R = c.hl + 3; if (dx * dx + dz * dz > R * R) continue;
      const over = v.y - c.y;
      if (over > c.h) continue;
      const pen = T.overlap(c, v.x, v.z, r);
      if (pen <= 0) { if (isP && c.near <= 0 && v.speed > 22) { const s = T.side(c, v.x, v.z); if (s > 0 && s < 1.75 && hyp(v.vx - c.vx, v.vz - c.vz) > 15 && over < 1.6) { c.near = 3; this.trick('near'); } } continue; }
      c.near = 3;
      if (bike && !v.grounded && over > c.h * 0.45) { // atterrissage sur un toit : rebond
        v.y = c.y + c.h; v.vy = 8.5; T.knock(c, v.vx * 0.05, v.vz * 0.05, 0.5); this.emit('mur', v.x, v.y, v.z, 10, v); if (isP) this.trick('roof'); continue;
      }
      const nx = T.nx, nz = T.nz, vn = (v.vx - c.vx) * nx + (v.vz - c.vz) * nz; v.x += nx * pen; v.z += nz * pen; if (vn >= 0) continue; const imp = -vn;
      const heavy = c.type === 3 || c.type === 4 ? 0.35 : 1;
      if (imp > 7) T.knock(c, -nx * imp * (bike ? 0.45 : 0.75) * heavy, -nz * imp * (bike ? 0.45 : 0.75) * heavy, (this.rng() - 0.5) * imp * 0.16, imp > 25 ? 3.5 : 0);
      if (imp > 2.5) this.emit('choc', v.x - nx * r, v.y + 0.6, v.z - nz * r, imp, v);
      if (bike && imp > (isP ? 29 : 36) && v.invuln <= 0) { v.crash(nx, nz, 'voiture'); return; }
      this._deflect(v, nx, nz, imp, bike ? 1 : 0.55);
    }
  }
  // Annule la vitesse normale et réoriente légèrement le véhicule le long de l'obstacle.
  _deflect(v, nx, nz, imp, k) {
    let vx = v.vx + nx * imp * k, vz = v.vz + nz * imp * k; const nsp = Math.sqrt(vx * vx + vz * vz), fwd = vx * Math.sin(v.yaw) + vz * Math.cos(v.yaw);
    v.speed = (fwd < 0 ? -1 : 1) * nsp * 0.96; v.vx = vx; v.vz = vz; if (nsp > 1) { const d = Math.atan2(vx * Math.sign(v.speed || 1), vz * Math.sign(v.speed || 1)); v.yaw += wrap(d - v.yaw) * 0.35; v.slip = clamp(wrap(d - v.yaw), -0.9, 0.9); }
    v.shoveX += nx * 1.5; v.shoveZ += nz * 1.5; if (v.isPlayer) v.wobble = Math.max(v.wobble, 0.3);
  }
  _bikeVsCar(p, v, nx, nz, pen, c) {
    p.x += nx * pen; p.z += nz * pen; const vn = (p.vx - v.vx) * nx + (p.vz - v.vz) * nz; if (vn >= 0) return; const imp = -vn; c.nm = 2;
    if (imp > 2.5) this.emit('choc', p.x - nx * 0.5, p.y + 0.6, p.z - nz * 0.5, imp, p);
    if (!p.grounded && p.y > v.y + 0.7) { p.vy = 8.5; v.speed *= 0.3; this.trick('roof'); return; }
    const toCar = -(p.vx * nx + p.vz * nz); // vitesse du joueur vers la voiture
    if (imp > 30 && toCar > 24 && p.invuln <= 0) { p.crash(nx, nz, 'police'); v.speed *= 0.5; return; }
    this._deflect(p, nx, nz, Math.min(imp, 14) , 0.75); v.speed *= 0.8; v.shoveX -= nx * imp * 0.25; v.shoveZ -= nz * imp * 0.25; this.mode.onCopHit && this.mode.onCopHit(c, imp);
  }
  _separate(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 > 1.9 || d2 < 1e-6 || Math.abs(a.y - b.y) > 1.5) return 0;
    const d = Math.sqrt(d2), q = (1.38 - d) / 2, nx = dx / d, nz = dz / d; a.x -= nx * q; a.z -= nz * q; b.x += nx * q; b.z += nz * q; a.shoveX -= nx * 0.8; a.shoveZ -= nz * 0.8; b.shoveX += nx * 0.8; b.shoveZ += nz * 0.8; return d;
  }
  // Contact entre le joueur et une moto IA : coup d'épaule ou percussion par l'arrière.
  _bikeBike(p, b, dt) {
    const v = b.v, dx = v.x - p.x, dz = v.z - p.z; if (Math.abs(p.y - v.y) > 1.7) return; const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), f = dx * fx + dz * fz, l = -dx * fz + dz * fx, al = Math.abs(l);
    const toward = p.in.steer * l > 0;
    if (b.hit <= 0 && p.invuln <= 0) {
      // épaule : l'adversaire est à côté et le joueur braque vers lui (allonge généreuse)
      if (Math.abs(f) < 2.3 && al < 2.7 && al > 0.25 && toward && p.speed > 12) {
        const s = l > 0 ? 1 : -1, sx = -fz * s, sz = fx * s; v.shoveX += sx * 13; v.shoveZ += sz * 13; v.wobble = 0.7; p.shoveX += sx * 2.5; p.shoveZ += sz * 2.5; b.hit = 0.7; b.bumps = (b.bumps || 0) + 1;
        this.emit('choc', (p.x + v.x) / 2, p.y + 0.8, (p.z + v.z) / 2, 16, p); this.mode.onBump(b, 16, 'side'); return;
      }
      if (f > 0 && f < 2.6 && al < 1.15) { const rel = p.speed - (v.vx * fx + v.vz * fz); if (rel > 1.5) { b.hit = 0.6; v.speed = Math.min(74, v.speed + rel * 0.7 + 3); v.wobble = 0.6; p.speed = Math.max(4, p.speed - rel * 0.75); this.emit('choc', (p.x + v.x) / 2, p.y + 0.8, (p.z + v.z) / 2, 8 + rel, p); this.mode.onBump(b, rel, 'rear'); return; } }
    }
    this._separate(p, v);
  }
}
