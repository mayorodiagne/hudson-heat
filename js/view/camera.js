// Caméra de poursuite : recule et élargit le champ avec la vitesse, évite les murs, tremble aux impacts.
import * as THREE from 'three';
import { clamp, damp, wrap } from '../core/util.js';

export class ChaseCam {
  constructor(cam, world) {
    this.cam = cam; this.world = world; this.trauma = 0; this.t = 0; this.look = new THREE.Vector3(); this.reset(null);
  }
  reset(m) {
    this.yaw = m ? m.yaw : 0; this.dist = 6; this.free = 9; this.h = 2.4; this.y = m ? m.y : 0; this.fov = 66; this.roll = 0; this.trauma = 0; this.lift = 0;
  }
  shake(a) { this.trauma = Math.min(1, this.trauma + a); }

  update(dt, m, v) {
    this.t += dt;
    const w = this.world, s = clamp(Math.abs(v.speed) / 70, 0, 1.05), air = !v.grounded && !v.crashed;
    const want = m.yaw + (v.crashed ? 0 : v.slip * 0.75);
    this.yaw += wrap(want - this.yaw) * (1 - Math.exp(-(air ? 5 : 8.5) * dt));
    const portrait = this.cam.aspect < 0.8 ? 1.35 : 1;
    this.dist = damp(this.dist, (4.35 + 2.7 * s + (v.boosting ? 1.1 : 0) + (air ? 1.6 : 0)) * portrait, 4.5, dt);
    this.h = damp(this.h, 2.05 + 0.55 * s + (air ? 0.5 : 0), 4, dt);
    this.y = Math.abs(m.y - this.y) > 14 ? m.y : damp(this.y, m.y, m.y < this.y ? 11 : 13, dt);
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    // Recherche d'obstacle entre la moto et la caméra
    const hx = m.x, hz = m.z, hy = Math.max(this.y, 0) + 1.5, ty = this.y + this.h;
    let max = this.dist;
    for (let d = 0.4; d <= this.dist + 0.3; d += 0.35) {
      const k = d / this.dist;
      if (w.inside(hx - sn * d, hy + (ty - hy) * k, hz - cs * d, 0.5)) { max = Math.max(0.6, d - 0.45); break; }
    }
    this.free = max < this.free ? max : damp(this.free, max, 5, dt);
    const d = Math.min(this.dist, this.free), k = d / this.dist;
    this.lift = damp(this.lift, k < 0.6 ? (0.6 - k) * 2.2 : 0, 8, dt);
    this.trauma = Math.max(0, this.trauma - 1.7 * dt);
    const q = this.trauma * this.trauma, T = this.t * 38;
    const jx = q * 0.5 * Math.sin(T * 1.3), jy = q * 0.45 * Math.sin(T * 1.7 + 2), vib = s > 0.75 && v.grounded ? (s - 0.75) * 0.05 : 0;
    const cy = Math.max(hy + (ty - hy) * k + this.lift, w.ground(hx - sn * d, hz - cs * d, this.y + this.h + 2, 0) + 0.7);
    this.cam.position.set(hx - sn * d + jx * cs, cy + jy + vib * Math.sin(T * 2.1), hz - cs * d - jx * sn);
    const la = 3.5 + 7 * s;
    this.look.set(m.x + sn * la, this.y + 1.25 + (air ? -0.3 : 0), m.z + cs * la);
    this.cam.up.set(0, 1, 0); this.cam.lookAt(this.look);
    this.roll = damp(this.roll, v.lean * 0.09, 5, dt);
    this.cam.rotateZ(-this.roll + q * 0.05 * Math.sin(T));
    const f = 62 + 20 * s * s + (v.boosting ? 11 : 0) + (v.padT > 0 ? 6 : 0);
    this.fov = damp(this.fov, f, 5, dt);
    const fv = portrait > 1 ? Math.min(100, this.fov + 14) : this.fov;
    if (Math.abs(this.cam.fov - fv) > 0.02) { this.cam.fov = fv; this.cam.updateProjectionMatrix(); }
  }
}
