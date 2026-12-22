// Physique arcade commune à la moto du joueur, aux motos IA et aux voitures de police.
// Convention : avant = (sin yaw, cos yaw) ; droite = (-cos yaw, sin yaw), donc tourner à droite diminue yaw.
// pitch > 0 = nez levé ; lean > 0 = penché à droite ; slip = angle entre le cap et la trajectoire.
import { G, WATER_Y } from '../core/config.js';
import { TAU, clamp, damp, wrap } from '../core/util.js';

const NOP = () => {};
export const noHooks = { takeoff: NOP, land: NOP, crash: NOP, wall: NOP, splash: NOP, respawn: NOP, flip: NOP, drift: NOP, pad: NOP };
const STEP_GROUND = 0.5, STEP_AIR = 1.15, CRASH_TIME = 1.25;

export class Vehicle {
  constructor(world, spec, hooks = noHooks) {
    this.world = world; this.spec = spec; this.hooks = hooks;
    this.in = { steer: 0, throttle: 0, brake: 0, hand: 0, nitro: 0 };
    this.id = 0; this.isPlayer = false;
    this.reset(0, 0, 0, 0);
  }

  reset(x, z, yaw, speed = 0, y = null) {
    this.x = x; this.z = z; this.yaw = yaw; this.speed = speed; this.slip = 0;
    this.y = y === null ? Math.max(0, this.world.ground(x, z, 0.2, 0.5)) : y;
    this.vx = Math.sin(yaw) * speed; this.vz = Math.cos(yaw) * speed; this.vy = 0;
    this.pitch = 0; this.pitchV = 0; this.spin = 0; this.spinV = 0;
    this.wheelie = 0; this.lean = 0; this.steerS = 0; this.wheel = 0; this.susp = 0; this.suspV = 0;
    this.grounded = true; this.airT = 0; this.airX = x; this.airZ = z; this.airTop = 0; this.airPitch = 0; this.airSpin = 0;
    this.flipsAnnounced = 0; this.spinsAnnounced = 0; this.noFrontflip = false;
    this.nitro = 60; this.boosting = false; this.drifting = false; this.driftT = 0; this.driftBoost = 0;
    this.crashT = 0; this.invuln = 0; this.tumble = 0; this.tumbleV = 0; this.wet = false; this.wobble = 0;
    this.power = 1; this.accMul = 1; this.lowG = 1; this.wallT = 0; this.padT = 0; this.shoveX = 0; this.shoveZ = 0;
    this.maxAir = 0; this.lastRamp = null; this.slopePitch = 0;
    const i = this.in; i.steer = i.throttle = i.brake = i.hand = i.nitro = 0;
    this.save();
  }

  // Mémorise l'état précédent pour l'interpolation du rendu.
  save() {
    this.px = this.x; this.py = this.y; this.pz = this.z; this.pyaw = this.yaw; this.ppitch = this.pitch + this.wheelie;
    this.plean = this.lean; this.pspin = this.spin; this.ptumble = this.tumble;
  }

  get crashed() { return this.crashT > 0; }

  step(dt) {
    this.save();
    if (this.invuln > 0) this.invuln -= dt;
    if (this.crashT > 0) { this._stepCrash(dt); return; }
    if (this.grounded) this._driveGround(dt); else this._driveAir(dt);
    this._integrate(dt);
    this._pose(dt);
  }

  turnRate(v) {
    const s = this.spec, a = Math.abs(v);
    const lo = a < 7 ? a / 7 : 1;
    return (s.turn * lo) / (1 + Math.pow(a / s.turnV, 1.7));
  }

  _driveGround(dt) {
    const s = this.spec, inp = this.in;
    const st = clamp(inp.steer, -1, 1);
    // Montée progressive du braquage, retour au centre plus vif.
    const k = Math.abs(st) > Math.abs(this.steerS) && st * this.steerS >= 0 ? 9 : 15;
    this.steerS = damp(this.steerS, st, k, dt);
    let v = this.speed;

    const wasDrift = this.drifting;
    this.drifting = !!inp.hand && v > 11;
    this.boosting = !!inp.nitro && this.nitro > (this.boosting ? 0 : 4) && v > -1 && !inp.brake;
    const vm = (this.boosting ? s.vnitro : s.vmax) * this.power;

    if (this.boosting) this.nitro = Math.max(0, this.nitro - 27 * dt);
    if (inp.brake && v > 0.4) v = Math.max(0, v - s.brake * inp.brake * dt);
    else if (inp.brake && !inp.throttle) v = Math.max(-9, v - 16 * dt);
    else if (inp.throttle || this.boosting) {
      const a = s.acc * this.accMul * (this.boosting ? 1.75 : 1) * Math.max(inp.throttle, this.boosting ? 1 : 0);
      if (v < vm) v = Math.min(vm, v + a * Math.max(0.05, 1 - Math.pow(Math.max(0, v) / vm, 2.1)) * dt);
    } else v -= v * 0.32 * dt + Math.sign(v) * Math.min(Math.abs(v), 2.5 * dt);
    if (v > vm) v -= (v - vm) * 1.1 * dt;

    // Bande d'accélération
    const pad = this.world.padAt(this.x, this.z);
    if (pad && Math.sin(this.yaw) * pad.dx + Math.cos(this.yaw) * pad.dz > 0.4) {
      v = Math.min(Math.max(v, pad.speed), v + 95 * dt);
      if (this.padT <= 0) this.hooks.pad(this);
      this.padT = 0.35;
    } else if (this.padT > 0) this.padT -= dt;

    // Direction : le cap tourne, la trajectoire suit selon l'adhérence.
    const d = this.steerS * this.turnRate(v) * (this.drifting ? s.driftTurn : 1) * (v < 0 ? -1 : 1) * dt;
    this.yaw -= d;
    this.slip += d;
    if (this.drifting) {
      v -= (inp.throttle ? 3.5 : 13) * dt + Math.abs(this.slip) * 5 * dt;
      this.driftT += dt;
      const gain = Math.min(1, Math.abs(this.slip) / 0.5) * clamp(v / 25, 0, 1);
      this.nitro = Math.min(100, this.nitro + 24 * gain * dt);
      this.hooks.drift(this, gain, dt);
    } else if (wasDrift) {
      if (this.driftT > 0.5 && Math.abs(this.slip) > 0.12) { v = Math.min(v + 7, Math.max(v, s.vnitro)); this.driftBoost = 0.45; }
      this.driftT = 0;
    }
    if (this.driftBoost > 0) this.driftBoost -= dt;
    const grip = this.drifting ? s.driftGrip : s.grip * (1 - 0.35 * clamp(Math.abs(this.slip) * 1.3, 0, 1));
    this.slip *= Math.exp(-grip * dt);
    if (Math.abs(this.slip) > 1.05) { const over = this.slip - Math.sign(this.slip) * 1.05; this.slip -= over; this.yaw += over; }
    if (this.wobble > 0) { this.wobble -= dt; }

    this.speed = v;
    const t = this.yaw + this.slip;
    this.vx = Math.sin(t) * v; this.vz = Math.cos(t) * v;
    // Bousculade latérale (coup d'épaule), amortie rapidement.
    if (this.shoveX || this.shoveZ) {
      this.vx += this.shoveX; this.vz += this.shoveZ;
      const f = Math.exp(-4.5 * dt); this.shoveX *= f; this.shoveZ *= f;
      if (Math.abs(this.shoveX) + Math.abs(this.shoveZ) < 0.2) this.shoveX = this.shoveZ = 0;
    }
    if (s.car === false) this.noFrontflip = !!inp.throttle;
  }

  _driveAir(dt) {
    const inp = this.in, s = this.spec;
    this.airT += dt;
    if (!inp.throttle) this.noFrontflip = false;
    this.steerS = damp(this.steerS, clamp(inp.steer, -1, 1), 8, dt);
    this.drifting = false;
    this.boosting = !!inp.nitro && this.nitro > (this.boosting ? 0 : 4);
    if (this.boosting) {
      this.nitro = Math.max(0, this.nitro - 27 * dt);
      const vm = s.vnitro * this.power;
      if (this.speed < vm) this.speed = Math.min(vm, this.speed + 22 * dt);
    }
    const spinning = !s.car && inp.hand && Math.abs(inp.steer) > 0.3;
    // Correction de trajectoire en vol : cap et vitesse tournent ensemble.
    if (!spinning) this.yaw -= this.steerS * 0.75 * dt;
    if (!s.car) {
      let target = 0, spinT = 0;
      if (inp.brake) target = 8.2;                                  // backflip
      else if (inp.throttle && !this.noFrontflip) target = -8.2;    // frontflip
      if (spinning) spinT = -9 * Math.sign(inp.steer);
      if (target) this.pitchV = damp(this.pitchV, target, 9, dt);
      else {
        // Redressement automatique vers l'assiette la plus proche.
        const want = clamp(this.vy / Math.max(12, this.speed), -0.45, 0.5) * 0.8;
        const e = wrap(want - this.pitch);
        this.pitchV = damp(this.pitchV, clamp(e * 7, -8.5, 8.5), 10, dt);
      }
      this.pitch += this.pitchV * dt; this.airPitch += this.pitchV * dt;
      if (spinT) this.spinV = damp(this.spinV, spinT, 10, dt);
      else this.spinV = damp(this.spinV, clamp(-wrap(this.spin) * 8, -10, 10), 12, dt);
      this.spin += this.spinV * dt; this.airSpin += this.spinV * dt;
      const f = Math.floor((Math.abs(this.airPitch) + 0.75) / TAU), q = Math.floor((Math.abs(this.airSpin) + 0.7) / TAU);
      if (f > this.flipsAnnounced) { this.flipsAnnounced = f; this.hooks.flip(this, this.airPitch > 0 ? 'back' : 'front', f); }
      if (q > this.spinsAnnounced) { this.spinsAnnounced = q; this.hooks.flip(this, 'spin', q); }
    } else this.pitch = damp(this.pitch, clamp(this.vy / Math.max(12, this.speed), -0.4, 0.4), 4, dt);
    const t = this.yaw + this.slip;
    this.vx = Math.sin(t) * this.speed; this.vz = Math.cos(t) * this.speed;
  }

  _integrate(dt) {
    const w = this.world, s = this.spec;
    const n = Math.max(1, Math.ceil((Math.sqrt(this.vx * this.vx + this.vz * this.vz) * dt) / 0.4)), h = dt / n;
    for (let k = 0; k < n; k++) {
      const oy = this.y;
      this.x += this.vx * h; this.z += this.vz * h;
      const g = G * this.lowG * (this.boosting && !this.grounded ? 0.9 : 1);
      if (!this.grounded) { this.vy -= g * h; this.y += this.vy * h; }
      this._collide();
      if (this.crashT > 0) return;
      const gh = w.ground(this.x, this.z, this.grounded ? this.y : Math.max(this.y, oy), this.grounded ? STEP_GROUND : (this.vy > 2 ? 0.3 : STEP_AIR));
      const sv = w.sx * this.vx + w.sz * this.vz;
      if (this.grounded) {
        const yb = this.y + this.vy * h - 0.5 * g * h * h;
        // Décollage si le sol se dérobe plus vite que la gravité, ou si la pente casse net (lèvre de tremplin).
        if (gh < yb - 0.004 || sv < this.vy - g * h - 0.6) this._takeoff(Math.max(yb, gh));
        else {
          this.y = gh; this.vy = sv; this.lastRamp = w.solid;
          this.slopePitch = Math.atan(w.sx * Math.sin(this.yaw) + w.sz * Math.cos(this.yaw));
        }
      } else if (this.y <= gh) {
        if (gh <= WATER_Y + 0.1) { this._splash(); return; }
        this._land(gh, sv);
        if (this.crashT > 0) return;
      }
    }
    if (this.y < WATER_Y + 1.5) this._splash();
  }

  _takeoff(yb) {
    this.grounded = false; this.airT = 0; this.y = yb;
    const ramp = this.lastRamp && this.lastRamp.t === 1 && this.lastRamp.kind === 'ramp' && this.vy > 2;
    if (ramp) {
      this.vy *= this.lastRamp.pop || 1.08; this.lowG = this.lastRamp.lowG || 1;
      if (!this.lastRamp.mega && this.vy > 15) this.vy = 15 + (this.vy - 15) * 0.35;   // garde les vols lisibles
    } else this.lowG = 1;
    this.airX = this.x; this.airZ = this.z; this.airTop = this.y;
    this.airPitch = 0; this.airSpin = 0; this.flipsAnnounced = 0; this.spinsAnnounced = 0; this.pitchV = 0;
    if (!this.spec.car) this.noFrontflip = !!this.in.throttle;
    this.pitch = this.slopePitch;
    this.hooks.takeoff(this, ramp ? this.lastRamp : null);
  }

  _land(gh, sv) {
    const w = this.world, hit = sv - this.vy;
    const gp = Math.atan(w.sx * Math.sin(this.yaw) + w.sz * Math.cos(this.yaw));
    const dp = Math.abs(wrap(this.pitch - gp)), ds = Math.abs(wrap(this.spin));
    this.y = gh; this.vy = sv; this.grounded = true; this.lowG = 1; this.slopePitch = gp;
    this.lastRamp = w.solid;
    const t = this.airT;
    if (this.isPlayer && t > 0.3 && (dp > 1.35 || ds > 1.9)) { this.crash(0, 0, 'figure'); return; }
    const dist = Math.sqrt((this.x - this.airX) ** 2 + (this.z - this.airZ) ** 2);
    const flips = Math.floor((Math.abs(this.airPitch) + 1.5) / TAU), spins = Math.floor((Math.abs(this.airSpin) + 1.9) / TAU);
    if (dp > 0.75) { this.speed *= 0.86; this.wobble = 0.5; }
    this.wheelie = wrap(this.pitch - gp); this.pitch = gp; this.spin = wrap(this.spin);
    this.suspV -= Math.min(hit, 22) * 0.22;
    if (t > 0.22) this.hooks.land(this, t, dist, flips, spins, this.airPitch > 0 ? 'back' : 'front', hit);
    this.airPitch = 0; this.airSpin = 0;
  }

  _collide() {
    const w = this.world, s = this.spec, step = this.grounded ? STEP_GROUND : STEP_AIR;
    for (let i = 0; i < 3; i++) {
      const pen = w.push(this.x, this.z, this.y, s.r, s.h, step);
      if (pen <= 0) return;
      const nx = w.nx, nz = w.nz;
      this.x += nx * (pen + 0.001); this.z += nz * (pen + 0.001);
      const vn = this.vx * nx + this.vz * nz;
      if (vn < 0) this._hitWall(nx, nz, -vn);
      if (this.crashT > 0) return;
    }
  }

  // Choc avec une paroi : glissade si l'angle est faible, chute si frontal et rapide.
  _hitWall(nx, nz, impact) {
    const sp = Math.sqrt(this.vx * this.vx + this.vz * this.vz) || 1e-4, ratio = impact / sp;
    if (!this.spec.car && impact > 25 && ratio > 0.72 && this.invuln <= 0) { this.crash(nx, nz, 'mur'); return; }
    let tx = this.vx + nx * impact, tz = this.vz + nz * impact;
    const keep = 1 - 0.42 * ratio * ratio - (this.wallT > 0 ? 0 : 0.05);
    tx *= keep; tz *= keep;
    const back = ratio > 0.64 ? impact * 0.16 : 0.3;
    tx += nx * back; tz += nz * back;
    this.shoveX *= 0.3; this.shoveZ *= 0.3;
    const fwd = tx * Math.sin(this.yaw) + tz * Math.cos(this.yaw);
    const nsp = Math.sqrt(tx * tx + tz * tz);
    this.vx = tx; this.vz = tz;
    this.speed = fwd < -0.05 ? -nsp : nsp;
    if (ratio < 0.85 && nsp > 1) {
      // On aligne la moto sur le mur pour ne pas rester collé.
      const dir = Math.atan2(tx * sign1(this.speed), tz * sign1(this.speed));
      this.yaw += wrap(dir - this.yaw) * 0.45;
      this.slip = clamp(wrap(dir - this.yaw), -1, 1);
    } else this.slip = clamp(wrap(Math.atan2(tx, tz) - this.yaw - (this.speed < 0 ? Math.PI : 0)), -1, 1);
    this.hooks.wall(this, impact, nx, nz, this.wallT > 0);
    this.wallT = 0.12;
  }

  crash(nx, nz, why) {
    if (this.crashT > 0) return;
    this.crashT = CRASH_TIME; this.wet = false;
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) { this.vx -= nx * vn * 1.35; this.vz -= nz * vn * 1.35; }
    this.vx *= 0.55; this.vz *= 0.55; this.vy = Math.max(this.vy * 0.2, 4.5);
    this.grounded = false; this.boosting = false; this.drifting = false; this.shoveX = this.shoveZ = 0;
    this.tumble = 0; this.tumbleV = 9;
    this.hooks.crash(this, why);
  }

  _splash() {
    this.crashT = 1.0; this.wet = true; this.vx *= 0.1; this.vz *= 0.1; this.vy = 0;
    this.boosting = false; this.drifting = false; this.tumbleV = 2;
    this.hooks.splash(this);
  }

  _stepCrash(dt) {
    const w = this.world;
    this.crashT -= dt;
    if (this.wet) { this.y = Math.max(WATER_Y - 2.5, this.y - 2.2 * dt); }
    else {
      const n = 3, h = dt / n;
      for (let i = 0; i < n; i++) {
        this.vy -= G * h; this.x += this.vx * h; this.z += this.vz * h; this.y += this.vy * h;
        const pen = w.push(this.x, this.z, this.y, 0.6, 1, 0.5);
        if (pen > 0) {
          this.x += w.nx * pen; this.z += w.nz * pen;
          const vn = this.vx * w.nx + this.vz * w.nz;
          if (vn < 0) { this.vx -= 1.3 * vn * w.nx; this.vz -= 1.3 * vn * w.nz; }
        }
        const g = w.ground(this.x, this.z, this.y + 0.4, 0.6);
        if (this.y < g) {
          this.y = g; this.vy = this.vy < -3 ? -this.vy * 0.35 : 0;
          const f = Math.exp(-2.6 * h); this.vx *= f; this.vz *= f; this.tumbleV *= Math.exp(-2 * h);
        }
      }
    }
    this.tumble += this.tumbleV * dt;
    this.speed = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
    if (this.crashT <= 0) { this.crashT = 0; this.hooks.respawn(this); }
  }

  // Attitude visuelle : inclinaison, cabrage, plongée, suspension.
  _pose(dt) {
    const inp = this.in, s = this.spec, v = this.speed;
    if (this.wallT > 0) this.wallT -= dt;
    if (this.grounded) {
      this.pitch = damp(this.pitch, this.slopePitch, 16, dt);
      let w = 0;
      if (inp.throttle && !inp.brake) w = 0.15 * clamp(1 - v / 45, 0, 1) * clamp(v / 6, 0, 1);
      if (this.boosting) w += 0.17;
      if (this.padT > 0) w += 0.1;
      if (inp.brake && v > 4) w = -0.11 * clamp(v / 20, 0, 1);
      this.wheelie = damp(this.wheelie, w, 7, dt);
      this.spin = damp(this.spin, 0, 12, dt);
      const leanMax = s.car ? -0.05 : 0.72;
      let l = this.steerS * clamp(Math.abs(v) / 24, 0, 1) * leanMax;
      if (this.drifting && !s.car) l = l * 0.8 + this.slip * 0.25;
      if (this.wobble > 0) l += Math.sin(this.wobble * 34) * 0.22 * this.wobble;
      this.lean = damp(this.lean, l, 10, dt);
    } else {
      this.wheelie = damp(this.wheelie, 0, 6, dt);
      this.lean = damp(this.lean, this.steerS * 0.35, 5, dt);
      if (this.y > this.airTop) this.airTop = this.y;
    }
    this.suspV += (-this.susp * 190 - this.suspV * 15) * dt;
    this.susp = clamp(this.susp + this.suspV * dt, -0.32, 0.18);
    this.wheel += v * dt / 0.34;
  }
}
const sign1 = (v) => (v < 0 ? -1 : 1);
