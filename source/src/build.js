import * as THREE from 'three';
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
const V3 = THREE.Vector3;
export const v = (x, y, z) => new V3(x, y, z);
export const col = h => new THREE.Color(h);
export const mixC = (a, b, t) => a.clone().lerp(b, Math.min(1, Math.max(0, t)));
// 沿著一串截面放樣：sec = [中心 x, y, z, 半寬, 半高]，bump(角度, 進度) 可改半徑
export function loft(sec, seg = 20, {bump, flat = 0, axis} = {}){
  const P = [], I = [], n = sec.length;
  sec.forEach(([x, y, z, rx, ry], i) => {
    for (let j = 0; j < seg; j++){
      const a = j / seg * Math.PI * 2, k = bump ? bump(a, i / (n - 1), i) : 1; let c = Math.cos(a), s = Math.sin(a);
      if (s < 0) s *= 1 - flat;
      if (axis === 'y') P.push(x + c * rx * k, y, z + s * ry * k); else P.push(x + c * rx * k, y + s * ry * k, z);
    }
  });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++){ const a = i * seg + j, b = i * seg + (j + 1) % seg, c = a + seg, d = b + seg; axis === 'y' ? I.push(a, c, b, b, c, d) : I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export function tube(pts, r0, r1, seg = 7, n = 10, radius){
  const c = new THREE.CatmullRomCurve3(pts), P = [], I = [], up = v(0, 1, 0), p = v(), t = v(), a = v(), b = v();
  for (let i = 0; i <= n; i++){
    const u = i / n; c.getPoint(u, p); c.getTangent(u, t); a.crossVectors(t, Math.abs(t.y) > .95 ? v(1, 0, 0) : up).normalize(); b.crossVectors(a, t);
    const r = i === n ? 0.0001 : (r0 + (r1 - r0) * u) * (radius ? radius(u) : 1);
    for (let j = 0; j < seg; j++){ const w = j / seg * Math.PI * 2, x = Math.cos(w) * r, y = Math.sin(w) * r; P.push(p.x + a.x * x + b.x * y, p.y + a.y * x + b.y * y, p.z + a.z * x + b.z * y); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++){ const q = i * seg + j, s = i * seg + (j + 1) % seg; I.push(q, s, q + seg, s, s + seg, q + seg); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
export const ball = (rx, ry, rz, d = 14) => new THREE.SphereGeometry(1, d, Math.ceil(d * .7)).scale(rx, ry, rz);
export function cone(from, to, r, seg = 5){ const d = to.clone().sub(from), g = new THREE.ConeGeometry(r, d.length(), seg, 1, true); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), d.normalize())); g.translate(from.x, from.y, from.z); return g; }
export function blob(detail, f){ let g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4); const p = g.attributes.position, q = v(); for (let i = 0; i < p.count; i++){ q.fromBufferAttribute(p, i); f(q); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); return g; }
export class Builder {
  constructor(){ this.p = []; this.n = []; this.c = []; this.i = []; this.aw = []; this.ap = []; this.uv = []; this.pw = []; this.skin = false; }
  // photo：這個部位貼照片的比重（0 只用頂點色、1 用照片、2 用照片且依透明度剪出形狀，例如魚鰭）；proj(位置) 傳回照片上的 [u, v]，在 rot、scale、at 之前計算
  add(g, color, {at, rot, scale, anim, photo = 0, proj} = {}){
    { const P0 = g.attributes.position, q0 = v(); for (let i = 0; i < P0.count; i++){ q0.fromBufferAttribute(P0, i); const uv = proj ? proj(q0) : [0, 0]; this.uv.push(uv[0], uv[1]); this.pw.push(typeof photo === 'function' ? photo(q0) : photo); } if (photo) this.skin = true; }
    if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot))); if (scale) g.scale(...scale); if (at) g.translate(...at);
    const P = g.attributes.position, N = g.attributes.normal, base = this.p.length / 3, q = v(), m = v();
    for (let i = 0; i < P.count; i++){
      q.fromBufferAttribute(P, i); m.fromBufferAttribute(N, i); this.p.push(q.x, q.y, q.z); this.n.push(m.x, m.y, m.z);
      const c = typeof color === 'function' ? color(q, m, i) : color; this.c.push(c.r, c.g, c.b);
      this.aw.push(...(anim ? anim.slice(0, 4) : [0, 0, 0, 0])); this.ap.push(...(anim ? anim.slice(4, 6) : [0, 0]));
    }
    const idx = g.index ? g.index.array : P.count; if (typeof idx === 'number') for (let i = 0; i < idx; i++) this.i.push(base + i); else for (const k of idx) this.i.push(base + k);
    return this;
  }
  mirror(f){ f(1); f(-1); return this; }
  done(limb){
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
    A('position', this.p, 3); A('normal', this.n, 3); A('color', this.c, 3); if (limb){ A('aw', this.aw, 4); A('ap', this.ap, 2); } if (this.skin){ A('uv', this.uv, 2); A('pw', this.pw, 1); } g.setIndex(this.i); return g;
  }
}

// 把稀疏的截面補成平滑的 n 段，頂點色的花紋才會清楚
export function dense(sec, n){
  const at = (i, k) => sec[Math.min(sec.length - 1, Math.max(0, i))][k], out = [];
  for (let q = 0; q <= n; q++){ const u = q / n * (sec.length - 1), i = Math.min(sec.length - 2, Math.floor(u)), t = u - i; out.push(sec[0].map((_, k) => { const a = at(i - 1, k), b = at(i, k), c = at(i + 1, k), d = at(i + 2, k); const w = b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a))); return k > 2 ? Math.max(.001, w) : w; })); }
  return out;
}
