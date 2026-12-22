// Monde physique : sol en champ de hauteurs + obstacles, indexés dans une grille.
// Trois sortes de solides, tous alignés sur les axes :
//   box  : boîte pleine (son toit est praticable)
//   prof : surface profilée le long d'un axe (rampe, pont) ; ses flancs sont des murs
//   cyl  : cylindre vertical (tronc d'arbre, pylône)
import { WATER_Y } from '../core/config.js';

const CELL = 20, MINX = -720, MINZ = -720, NX = 100, NZ = 74, PAD = 3;

export class PhysWorld {
  constructor() {
    this.solids = [];
    this.land = [];      // rectangles de terre ferme (hauteur 0)
    this.ponds = [];     // ellipses d'eau dans la terre
    this.pads = [];      // bandes d'accélération
    this.cells = Array.from({ length: NX * NZ }, () => []);
    // résultats des requêtes (évite toute allocation)
    this.sx = 0; this.sz = 0; this.solid = null;
    this.nx = 0; this.nz = 0; this.hitSolid = null;
  }

  addLand(x0, x1, z0, z1) { this.land.push({ x0, x1, z0, z1 }); }
  addPond(x, z, rx, rz) { this.ponds.push({ x, z, rx, rz }); }
  addPad(x0, x1, z0, z1, dx, dz, speed) { this.pads.push({ x0, x1, z0, z1, dx, dz, speed }); }

  addBox(x0, x1, z0, z1, top, bottom = -10, tag = 'mur') {
    return this._add({ t: 0, x0, x1, z0, z1, top, bottom, tag });
  }
  addCyl(x, z, r, top, tag = 'arbre') {
    return this._add({ t: 2, x0: x - r, x1: x + r, z0: z - r, z1: z + r, x, z, r, top, bottom: -10, tag });
  }
  // p : { axis:'x'|'z', dir:±1, start, c (centre transversal), w, L1, flat, L2, H, blend, base, tag }
  // kind 'ramp' : montée L1, plat, descente L2. kind 'arch' : arche en cosinus sur L1.
  addProfile(p) {
    const s = Object.assign({ t: 1, kind: 'ramp', dir: 1, flat: 0, L2: 0, blend: 0.35, base: 0, bottom: -10, tag: 'rampe' }, p);
    s.L = s.kind === 'arch' ? s.L1 : s.L1 + s.flat + s.L2;
    s.slope = s.kind === 'arch' ? 0 : s.H / (s.L1 * (1 - s.blend / 2));
    s.slope2 = s.L2 ? s.H / (s.L2 * (1 - s.blend / 2)) : 0;
    const a = s.start, b = s.start + s.dir * s.L, lo = Math.min(a, b), hi = Math.max(a, b);
    if (s.axis === 'x') { s.x0 = lo; s.x1 = hi; s.z0 = s.c - s.w / 2; s.z1 = s.c + s.w / 2; }
    else { s.z0 = lo; s.z1 = hi; s.x0 = s.c - s.w / 2; s.x1 = s.c + s.w / 2; }
    s.top = s.base + s.H;
    return this._add(s);
  }

  _add(s) {
    s.id = this.solids.length;
    this.solids.push(s);
    const i0 = this._ix(s.x0 - PAD), i1 = this._ix(s.x1 + PAD), j0 = this._iz(s.z0 - PAD), j1 = this._iz(s.z1 + PAD);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.cells[j * NX + i].push(s);
    return s;
  }
  _ix(x) { const i = Math.floor((x - MINX) / CELL); return i < 0 ? 0 : i >= NX ? NX - 1 : i; }
  _iz(z) { const j = Math.floor((z - MINZ) / CELL); return j < 0 ? 0 : j >= NZ ? NZ - 1 : j; }
  cell(x, z) { return this.cells[this._iz(z) * NX + this._ix(x)]; }

  // Hauteur d'un profil à l'abscisse u ; la pente (dh/du) est écrite dans this._sl.
  profile(s, u) {
    if (s.kind === 'arch') {
      const k = (2 * Math.PI) / s.L;
      this._sl = 0.5 * s.H * k * Math.sin(k * u);
      return s.base + 0.5 * s.H * (1 - Math.cos(k * u));
    }
    let q = u, L = s.L1, sl = s.slope, sg = 1;
    if (u > s.L1) {
      if (u <= s.L1 + s.flat) { this._sl = 0; return s.base + s.H; }
      q = s.L - u; L = s.L2; sl = s.slope2; sg = -1;
    }
    if (q < 0) q = 0;
    const b = s.blend * L;
    if (q < b) { this._sl = (sg * sl * q) / b; return s.base + (sl * q * q) / (2 * b); }
    this._sl = sg * sl;
    return s.base + sl * (q - b / 2);
  }
  solidHeight(s, x, z) {
    if (s.t !== 1) return s.top;
    return this.profile(s, ((s.axis === 'x' ? x : z) - s.start) * s.dir);
  }

  base(x, z) {
    for (let i = 0; i < this.land.length; i++) {
      const l = this.land[i];
      if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) {
        for (let k = 0; k < this.ponds.length; k++) {
          const p = this.ponds[k], dx = (x - p.x) / p.rx, dz = (z - p.z) / p.rz;
          if (dx * dx + dz * dz < 1) return WATER_Y;
        }
        return 0;
      }
    }
    return WATER_Y;
  }

  // Plus haute surface praticable sous (y + step). Pente dans sx, sz ; solide porteur dans solid.
  ground(x, z, y, step) {
    let best = this.base(x, z);
    this.sx = 0; this.sz = 0; this.solid = null;
    const list = this.cell(x, z), lim = y + step;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.t === 2 || x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) continue;
      const h = this.solidHeight(s, x, z);
      if (h <= lim && h >= best) {
        best = h; this.solid = s;
        if (s.t === 1) {
          const sl = this._sl * s.dir;
          if (s.axis === 'x') { this.sx = sl; this.sz = 0; } else { this.sx = 0; this.sz = sl; }
        } else { this.sx = 0; this.sz = 0; }
      }
    }
    return best;
  }

  // Pénétration d'un cercle avec le premier obstacle trouvé. Normale unitaire dans nx, nz. 0 si libre.
  push(x, z, y, r, h, step) {
    const list = this.cell(x, z);
    let worst = 0;
    this.hitSolid = null;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (y + h <= s.bottom || y + step >= s.top) continue;
      if (x < s.x0 - r || x > s.x1 + r || z < s.z0 - r || z > s.z1 + r) continue;
      let nx, nz, pen;
      if (s.t === 2) {
        const dx = x - s.x, dz = z - s.z, d = Math.sqrt(dx * dx + dz * dz) || 1e-4;
        pen = s.r + r - d;
        if (pen <= 0) continue;
        nx = dx / d; nz = dz / d;
      } else {
        const cx = x < s.x0 ? s.x0 : x > s.x1 ? s.x1 : x, cz = z < s.z0 ? s.z0 : z > s.z1 ? s.z1 : z;
        if (s.t === 1 && this.solidHeight(s, cx, cz) <= y + step) continue;
        const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          pen = r - d;
          if (pen <= 0) continue;
          nx = dx / d; nz = dz / d;
        } else {
          // centre à l'intérieur : on sort par la face la plus proche
          const a = x - s.x0, b = s.x1 - x, c = z - s.z0, e = s.z1 - z, m = Math.min(a, b, c, e);
          nx = 0; nz = 0; pen = m + r;
          if (m === a) nx = -1; else if (m === b) nx = 1; else if (m === c) nz = -1; else nz = 1;
        }
      }
      if (pen > worst) { worst = pen; this.nx = nx; this.nz = nz; this.hitSolid = s; }
    }
    return worst;
  }

  // Emplacement libre et plat (hauteur ~ y) pour un cercle de rayon r ?
  isFree(x, z, y, r) {
    if (this.push(x, z, y, r, 1.6, 0.3) > 0) return false;
    const g = this.ground(x, z, y, 0.3);
    return Math.abs(g - y) < 0.3 && Math.abs(this.sx) + Math.abs(this.sz) < 0.05;
  }

  // Un point est-il dans un solide ? (caméra, ligne de vue)
  inside(x, y, z, m) {
    const list = this.cell(x, z);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (x < s.x0 - m || x > s.x1 + m || z < s.z0 - m || z > s.z1 + m) continue;
      if (s.t === 2) continue;
      if (y >= s.bottom && y < this.solidHeight(s, x < s.x0 ? s.x0 : x > s.x1 ? s.x1 : x, z < s.z0 ? s.z0 : z > s.z1 ? s.z1 : z) + m * 0.5) return true;
    }
    return false;
  }
  // Ligne de vue horizontale à hauteur y (échantillonnée tous les 4 m).
  los(ax, az, bx, bz, y = 2.4) {
    const dx = bx - ax, dz = bz - az, d = Math.sqrt(dx * dx + dz * dz), n = Math.ceil(d / 4);
    for (let i = 1; i < n; i++) {
      const t = i / n, x = ax + dx * t, z = az + dz * t, list = this.cell(x, z);
      for (let k = 0; k < list.length; k++) {
        const s = list[k];
        if (s.t === 0 && s.top > y && s.bottom < y && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) return false;
      }
    }
    return true;
  }
  padAt(x, z) {
    for (let i = 0; i < this.pads.length; i++) {
      const p = this.pads[i];
      if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p;
    }
    return null;
  }
}
