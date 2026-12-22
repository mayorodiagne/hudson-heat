// Caméra de démonstration de l'écran titre : plans variés sur une moto en autopilote.
import { damp } from '../core/util.js';
export class Attract {
  constructor(cam, world) { this.cam = cam; this.w = world; this.t = 0; this.k = 0; this.px = 0; this.py = 0; this.pz = 0; this.lx = 0; this.ly = 0; this.lz = 0; this.cut = true; }
  reset() { this.t = 0; this.k = 0; this.cut = true; }
  update(dt, m, v, time) {
    this.t += dt; if (this.t > 6.5) { this.t = 0; this.k = (this.k + 1) % 4; this.cut = true; }
    const s = Math.sin(m.yaw), c = Math.cos(m.yaw), rx = -c, rz = s; let x, y, z, lx = m.x, ly = m.y + 1.0, lz = m.z, f = 55;
    if (this.k === 0) { const a = time * 0.25; x = m.x - s * 7 + rx * Math.sin(a) * 2.2; y = m.y + 2.1; z = m.z - c * 7 + rz * Math.sin(a) * 2.2; lx += s * 8; lz += c * 8; ly += 1.6; f = 66; }
    else if (this.k === 1) { x = m.x + rx * 3.4 + s * 2.4; y = m.y + 0.8; z = m.z + rz * 3.4 + c * 2.4; ly += 0.3; f = 58; }
    else if (this.k === 2) { x = m.x - s * 15 + rx * 1.5; y = m.y + 13; z = m.z - c * 15 + rz * 1.5; lx += s * 14; lz += c * 14; f = 60; }
    else { x = m.x + s * 8 - rx * 2.4; y = m.y + 1.5; z = m.z + c * 8 - rz * 2.4; ly += 0.9; f = 52; }
    let k = 1; for (let i = 1; i <= 24; i++) { const q = i / 24; if (this.w.inside(m.x + (x - m.x) * q, m.y + 1.4 + (y - m.y - 1.4) * q, m.z + (z - m.z) * q, 0.5)) { k = Math.max(0.12, q - 0.08); break; } } x = m.x + (x - m.x) * k; y = m.y + 1.4 + (y - m.y - 1.4) * k; z = m.z + (z - m.z) * k;
    y = Math.max(y, this.w.ground(x, z, y + 2, 0) + 0.5);
    if (this.cut || (x - this.px) ** 2 + (z - this.pz) ** 2 > 900) { this.cut = false; this.px = x; this.py = y; this.pz = z; this.lx = lx; this.ly = ly; this.lz = lz; } else { const q = 16; this.px = damp(this.px, x, q, dt); this.py = damp(this.py, y, 7, dt); this.pz = damp(this.pz, z, q, dt); this.lx = damp(this.lx, lx, 20, dt); this.ly = damp(this.ly, ly, 9, dt); this.lz = damp(this.lz, lz, 20, dt); }
    this.cam.up.set(0, 1, 0); this.cam.position.set(this.px, this.py, this.pz); this.cam.lookAt(this.lx, this.ly, this.lz); if (this.cam.fov !== f) { this.cam.fov = this.cam.aspect < 0.8 ? f + 16 : f; this.cam.updateProjectionMatrix(); }
  }
}
