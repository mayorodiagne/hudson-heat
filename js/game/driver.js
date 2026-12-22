// Conducteur IA commun à la police, au fugitif et aux rivaux : suit un itinéraire du graphe de rues
// en pilotant le véhicule avec les mêmes commandes que le joueur.
import { clamp, wrap } from '../core/util.js';
const CAP = 96;

export class Driver {
  constructor(veh, city) {
    this.v = veh; this.city = city;
    this.x = new Float32Array(CAP); this.z = new Float32Array(CAP); this.hw = new Float32Array(CAP); this.jump = new Uint8Array(CAP); this.id = new Int16Array(CAP);
    this.ids = new Int16Array(256); this.n = 0; this.k = 0; this.lane = 0; this.cornerV = 27; this.useNitro = false; this.brakeB = 27; this.prudent = false; this.rampes = city.jumps.filter((j) => j.kind === 'chantier' || j.kind === 'camion');
    this.clear();
  }
  clear() { this.n = 0; this.k = 0; this.stuckT = 0; this.revT = 0; this.totalStuck = 0; this.dodge = 0; this.lat = 0; this.remain = 0; this.aim = 0; this.cool = 0; this.virage = 999; this.cote = 1; }
  get done() { return this.k >= this.n - 1; }

  // Itinéraire à partir d'une suite de nœuds du graphe ; part de la position actuelle.
  setRoute(ids, n, fromHere = true) {
    let m = 0; const nav = this.city.nav;
    if (fromHere) { this.x[0] = this.v.x; this.z[0] = this.v.z; this.hw[0] = 9; this.jump[0] = 0; this.id[0] = -1; m = 1; }
    for (let i = 0; i < n && m < CAP; i++, m++) {
      const q = nav[ids[i]]; this.x[m] = q.x; this.z[m] = q.z; this.id[m] = q.id;
      const l = i + 1 < n ? this.city.linkOf(ids[i], ids[i + 1]) : null; this.hw[m] = l ? l.hw : 9; this.jump[m] = l && l.jump ? (l.kind === 'mega' ? 1 : 2) : 0;
    }
    this.n = m; this.k = 0;
    if (fromHere && m > 2) { // premier point déjà dépassé : on le saute
      const ax = this.x[1] - this.x[0], az = this.z[1] - this.z[0], bx = this.x[2] - this.x[1], bz = this.z[2] - this.z[1];
      if (ax * ax + az * az < 100 || (ax * bx + az * bz < 0 && Math.min(Math.abs(ax), Math.abs(az)) < 12 && Math.abs(ax * bz - az * bx) < 12 * Math.sqrt(bx * bx + bz * bz))) this.k = 1;
    }
  }

  // Avance sur l'itinéraire et calcule les commandes. scan(veh, fx, fz, dist) : décalage d'évitement.
  follow(dt, scan) {
    const v = this.v, inp = v.in; let k = this.k;
    inp.hand = 0; inp.nitro = 0;
    if (v.crashed || this.n < 2 || k >= this.n - 1) { inp.steer = 0; inp.throttle = 0; inp.brake = v.crashed ? 0 : 1; return; }
    const X = this.x, Z = this.z;
    let ax = X[k], az = Z[k], dx = X[k + 1] - ax, dz = Z[k + 1] - az, L = Math.sqrt(dx * dx + dz * dz) || 0.01; dx /= L; dz /= L;
    let t = (v.x - ax) * dx + (v.z - az) * dz, lat = -(v.x - ax) * dz + (v.z - az) * dx;
    // passage au tronçon suivant
    for (let g = 0; g < 3 && k + 1 < this.n; g++) {
      let next = t >= L - 2;
      if (!next && k + 2 < this.n) {
        let ex = X[k + 2] - X[k + 1], ez = Z[k + 2] - Z[k + 1]; const M = Math.sqrt(ex * ex + ez * ez) || 0.01; ex /= M; ez /= M;
        const t2 = (v.x - X[k + 1]) * ex + (v.z - Z[k + 1]) * ez, l2 = -(v.x - X[k + 1]) * ez + (v.z - Z[k + 1]) * ex;
        next = t2 > 0.5 && t2 < M && Math.abs(l2) < Math.abs(lat) + 1;
      }
      if (!next) break;
      k++; if (k >= this.n - 1) { this.k = k; return; }
      ax = X[k]; az = Z[k]; dx = X[k + 1] - ax; dz = Z[k + 1] - az; L = Math.sqrt(dx * dx + dz * dz) || 0.01; dx /= L; dz /= L;
      t = (v.x - ax) * dx + (v.z - az) * dz; lat = -(v.x - ax) * dz + (v.z - az) * dx;
    }
    this.k = k; this.lat = lat; this.remain = L - t;
    const sp = Math.max(0, v.speed), jumping = this.jump[k];
    // point visé, en suivant la ligne brisée
    let look = clamp(6 + sp * (v.spec.car ? 0.46 : 0.42), 8, 30), q = k, qt = Math.max(0, t), qL = L, qx = dx, qz = dz;
    for (;;) { if (qt + look <= qL || q + 2 >= this.n) break; look -= qL - qt; q++; qx = X[q + 1] - X[q]; qz = Z[q + 1] - Z[q]; qL = Math.sqrt(qx * qx + qz * qz) || 0.01; qx /= qL; qz /= qL; qt = 0; }
    qt += look;
    const lim = Math.max(0, this.hw[q] - 2.2); let off = jumping || this.jump[q] ? clamp(this.lane, -1.2, 1.2) : clamp(this.lane + this.dodge, -lim, lim);
    // tremplin de rue suivi de près par un virage : on passe à côté plutôt que de survoler le carrefour
    if (this.prudent && !jumping) for (const j of this.rampes) {
      const rx = j.run.x, rz = (j.run.z + j.run.z2) / 2, s = (rx - ax) * dx + (rz - az) * dz - t; if (s < -18 || s > 85 || Math.abs(-(rx - ax) * dz + (rz - az) * dx) > 3 || this.virage - s > 135) continue;
      if (s > 60) this.cote = (this.lane || lat) < 0 ? -1 : 1; if (off * this.cote < 6.2) off = 6.2 * this.cote;
    }
    const tx = X[q] + qx * qt - qz * off, tz = Z[q] + qz * qt + qx * off;
    const err = wrap(Math.atan2(tx - v.x, tz - v.z) - v.yaw - v.slip * 0.5);
    inp.steer = clamp(-err * 2.6, -1, 1);

    // vitesse autorisée par les virages à venir
    let allow = 200, dist = L - t; this.virage = 999;
    for (let c = k; c + 2 < this.n && dist < 170; c++) {
      const ux = X[c + 1] - X[c], uz = Z[c + 1] - Z[c], wx = X[c + 2] - X[c + 1], wz = Z[c + 2] - Z[c + 1], ul = Math.sqrt(ux * ux + uz * uz) || 1, wl = Math.sqrt(wx * wx + wz * wz) || 1;
      const cs = clamp((ux * wx + uz * wz) / (ul * wl), -1, 1), ang = Math.acos(cs);
      if (ang > 0.9 && this.virage === 999) this.virage = dist;
      if (ang > 0.2) {
        const w = Math.min(this.hw[c], this.hw[c + 1]), base = w < 7 ? this.cornerV * 0.62 : this.cornerV;
        const vc = ang > 2.2 ? base * 0.4 : base * clamp(1.62 / (ang + 0.05), 0.9, 2.4), room = Math.max(0, dist - (w < 7 ? 10 : 15));
        const a = Math.sqrt(vc * vc + 2 * this.brakeB * room); if (a < allow) allow = a;
      }
      dist += wl;
    }
    if (Math.abs(err) > 0.75) allow = Math.min(allow, Math.max(9, this.cornerV * (1.5 - Math.abs(err))));
    if (jumping) allow = this.prudent && jumping === 2 ? 47 : 200;
    this.aim = allow;
    inp.throttle = sp < allow ? 1 : 0; inp.brake = sp > allow + 2.5 ? clamp((sp - allow) / 8, 0.3, 1) : 0;
    if (this.useNitro && v.nitro > 25 && allow > 75 && Math.abs(err) < 0.12) inp.nitro = 1;
    if (jumping && v.nitro > 5 && sp < 52) inp.nitro = 1;
    // évitement du trafic
    if (scan && !jumping && v.grounded) { const d = scan(v, dx, dz, 12 + sp * 0.95); this.dodge = d === 0 ? this.dodge * Math.exp(-1.6 * dt) : clamp(this.dodge + clamp(lat + d - this.lane - this.dodge, -1, 1) * 22 * dt, -9, 9); }
    this.unstick(dt);
  }

  // Vise directement un point (poursuite à vue).
  chase(dt, tx, tz, want) {
    const v = this.v, inp = v.in, err = wrap(Math.atan2(tx - v.x, tz - v.z) - v.yaw - v.slip * 0.5), a = Math.abs(err);
    inp.hand = 0; inp.nitro = 0; inp.steer = clamp(-err * 2.6, -1, 1);
    const allow = a > 0.5 ? Math.max(8, 34 - a * 14) : want;
    inp.throttle = v.speed < allow ? 1 : 0; inp.brake = v.speed > allow + 3 ? 1 : 0;
    if (want > 6) this.unstick(dt); else { this.stuckT = 0; this.totalStuck = 0; }
  }

  // Dégagement : marche arrière, puis signalement si toujours bloqué.
  unstick(dt) {
    const v = this.v;
    if (this.cool > 0) this.cool -= dt;
    if (this.revT > 0) { this.revT -= dt; v.in.throttle = 0; v.in.brake = 1; v.in.nitro = 0; v.in.steer *= -1; this.totalStuck += dt; return; }
    if (v.grounded && Math.abs(v.speed) < 3.5 && !v.crashed) { this.stuckT += dt; this.totalStuck += dt; if (this.stuckT > 0.9) { this.stuckT = 0; this.revT = 0.8; } }
    else { this.stuckT = 0; if (v.speed > 10) this.totalStuck = 0; }
  }
}
