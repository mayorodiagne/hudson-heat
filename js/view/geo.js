// Constructeur de géométries fusionnées : position, normale, couleur, lueur (aGlow), uv.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3(), _c = new THREE.Color();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const cache = {};
const prim = (k, f) => (cache[k] || (cache[k] = f().toNonIndexed()));

export class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.u = []; }

  // Ajoute une géométrie transformée. rot = [x,y,z] en radians.
  add(geom, pos, rot, scale, color, glow = 0) {
    _e.set(rot[0], rot[1], rot[2], 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(pos[0], pos[1], pos[2]), _q, _s.set(scale[0], scale[1], scale[2]));
    return this.addM(geom, _m, color, glow);
  }
  addM(geom, m, color, glow = 0) {
    const g = geom.index ? geom.toNonIndexed() : geom, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    _nm.getNormalMatrix(m); _c.set(color);
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(m); _n.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      this.p.push(_v.x, _v.y, _v.z); this.n.push(_n.x, _n.y, _n.z); this.c.push(_c.r, _c.g, _c.b); this.g.push(glow);
      this.u.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
    }
    return this;
  }
  box(x, y, z, sx, sy, sz, color, glow = 0, rot = [0, 0, 0]) { return this.add(prim('box', () => new THREE.BoxGeometry(1, 1, 1)), [x, y, z], rot, [sx, sy, sz], color, glow); }
  cyl(x, y, z, r, h, color, glow = 0, rot = [0, 0, 0], seg = 10, top = 1) {
    return this.add(prim('cyl' + seg + '_' + top, () => new THREE.CylinderGeometry(top, 1, 1, seg)), [x, y, z], rot, [r, h, r], color, glow);
  }
  sph(x, y, z, sx, sy, sz, color, glow = 0, rot = [0, 0, 0], seg = 12) { return this.add(prim('sph' + seg, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg * 0.7))), [x, y, z], rot, [sx, sy, sz], color, glow); }
  // Barre entre deux points (membre, câble, poutre).
  limb(a, b, r, color, glow = 0, seg = 6, rb = r) {
    _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    const d = _a.distanceTo(_b), t = rb / r;
    _q.setFromUnitVectors(UP, _v.copy(_b).sub(_a).normalize());
    _m.compose(_p.copy(_a).add(_b).multiplyScalar(0.5), _q, _s.set(r, d, r));
    return this.addM(prim('cyl' + seg + '_' + t.toFixed(2), () => new THREE.CylinderGeometry(t, 1, 1, seg)), _m, color, glow);
  }
  // Profil (z, y) extrudé en largeur x, avec chanfrein.
  slab(pts, w, color, glow = 0, bevel = 0.03, x = 0) {
    const sh = new THREE.Shape(); pts.forEach((q, i) => (i ? sh.lineTo(q[0], q[1]) : sh.moveTo(q[0], q[1])));
    const d = Math.max(0.001, w - bevel * 2);
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 4 });
    g.translate(0, 0, -d / 2); g.rotateY(-Math.PI / 2); // (z,y) -> plan ZY
    _m.makeTranslation(x, 0, 0);
    return this.addM(g, _m, color, glow);
  }
  // Quadrilatère a,b,c,d (sens anti-horaire vu de face) avec uv optionnels [u0,v0,u1,v1].
  quad(a, b, c, d, color, glow = 0, uv = [0, 0, 1, 1]) {
    _a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    _n.crossVectors(_a, _b).normalize(); _c.set(color);
    const P = [a, b, c, a, c, d], U = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    for (let i = 0; i < 6; i++) {
      this.p.push(P[i][0], P[i][1], P[i][2]); this.n.push(_n.x, _n.y, _n.z); this.c.push(_c.r, _c.g, _c.b); this.g.push(glow); this.u.push(U[i][0], U[i][1]);
    }
    return this;
  }
  // Rectangle horizontal tourné vers le haut.
  flat(x0, x1, z0, z1, y, color, glow = 0, uv) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, glow, uv); }

  get count() { return this.p.length / 3; }
  build(uv = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.g, 1));
    if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.computeBoundingSphere();
    return g;
  }
}
