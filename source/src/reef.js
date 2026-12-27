import * as THREE from 'three';
import {Builder, loft, tube, ball, cone, blob, v, col, mixC} from './build.js';
import {surface, SWAY, rand, fbm, vnoise, noise3} from './gfx.js';
import {smooth} from './coords.js';

// 海床高度：中間一條蜿蜒的沙溝，兩側是礁岩
export const lane = z => Math.sin(z * .21) * 2.1 + Math.sin(z * .083 + 1) * 2.2;
export function rocky(x, z){ return smooth(.9, 3.4, Math.abs(x - lane(z)) + (fbm(x * .4, z * .4, 3) - .5) * 3.4); }
export function height(x, z){ const r = rocky(x, z); return r * (.25 + 1.5 * fbm(x * .42, z * .42, 7) + .3 * (1 - Math.abs(2 * vnoise(x * .95, z * .95, 9) - 1))) + r * .5 * Math.abs(fbm(x * 1.9, z * 1.9, 14) - .5) + .1 * fbm(x * 1.4, z * 1.4, 12); }

const LEN = 6, WID = 25;
// 鹿角形的軸孔珊瑚 Acropora（樹枝狀）
function staghorn(seed, tint){
  const r = rand(seed), B = new Builder(), base = col(tint), tip = col('#f6e6b8');
  const grow = (p, d, len, rad, lv) => {
    const q = p.clone().addScaledVector(d, len), m = p.clone().lerp(q, .5).add(v((r() - .5) * .06, .02, (r() - .5) * .06));
    B.add(tube([p, m, q], rad, rad * .72, 7, 4, u => u > .9 ? .8 : 1), k => mixC(base, tip, (k.distanceTo(p) / len + lv - 3.35) * 1.8));
    if (lv < 3) for (let i = 0, n = 2 + (r() < .6); i < n; i++) grow(q.clone().lerp(p, r() * .25), d.clone().add(v((r() - .5) * 1.5, r() * .75, (r() - .5) * 1.5)).normalize(), len * (.62 + r() * .3), rad * .7, lv + 1);
  };
  for (let i = 0; i < 8; i++){ const a = i / 8 * 6.28 + r(); grow(v(Math.cos(a) * .1, 0, Math.sin(a) * .1), v(Math.cos(a) * .9, .55 + r() * .5, Math.sin(a) * .9).normalize(), .34, .1, 0); }
  return B.done();
}
// 桌形的軸孔珊瑚 Acropora：桌面狀的群體，是印度—太平洋珊瑚礁的特色
function table(seed, tint){
  const r = rand(seed), B = new Builder(), c = col(tint), tip = col('#f3dcae');
  for (const [y, R, x, z] of [[.5, .95, 0, 0], [.3, .6, .75, .4]]){
    B.add(tube([v(x * .5, 0, z * .5), v(x, y * .6, z), v(x, y, z)], .16, .34, 9, 5), c);
    const n = 72, P = [x, y, z], I = []; for (let k = 1; k <= 5; k++) for (let j = 0; j < n; j++){ const a = j / n * 6.283, q = R * k / 5 * (1 + (k > 3 ? .1 * Math.sin(a * 5 + seed) + .05 * Math.sin(a * 17) : 0)); P.push(x + Math.cos(a) * q, y + .1 * (k / 5) ** 2 + (k === 5 ? -.03 : 0), z + Math.sin(a) * q); }
    for (let j = 0; j < n; j++){ I.push(0, 1 + (j + 1) % n, 1 + j); for (let k = 0; k < 4; k++){ const a = 1 + k * n + j, b = 1 + k * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); B.add(g, q => mixC(c, tip, (Math.hypot(q.x - x, q.z - z) / R - .88) * 6));
    for (let i = 0; i < 330 * R * R; i++){ const a = r() * 6.283, q = Math.sqrt(r()) * R * .97, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, py = y + .1 * (q / R) ** 2 - .02; B.add(cone(v(px, py, pz), v(px + Math.cos(a) * .05, py + .1 + r() * .05, pz + Math.sin(a) * .05), .032, 5), k => mixC(c, tip, (k.y - py - .03) * 11)); }
  }
  return B.done();
}
// 管狀海綿：外形泛用，沒有指定物種
function sponge(seed, tint){
  const r = rand(seed), B = new Builder(), c = col(tint), dk = col('#2a0d06');
  for (let i = 0; i < 9; i++){ const a = i * 2.4, d = .1 + i * .045, h = .35 + r() * .55, R = .1 + r() * .07, x = Math.cos(a) * d, z = Math.sin(a) * d, lx = x * .8, lz = z * .8;
    B.add(loft([[x, 0, z, R * .75, R * .75], [x + lx * .5, h * .5, z + lz * .5, R, R], [x + lx, h, z + lz, R * 1.08, R * 1.08], [x + lx, h + .03, z + lz, R * .86, R * .86], [x + lx, h - .05, z + lz, R * .66, R * .66], [x + lx * .8, h * .4, z + lz * .8, R * .5, R * .5]], 14, {axis: 'y', bump: a => 1 + .05 * Math.sin(a * 5 + i)}), (k, n, i2) => i2 >= 56 ? dk : mixC(c, col('#ffe0a0'), (k.y - h + .08) * 6)); }
  return B.done();
}
// 海葵：長鬚海葵 Heteractis crispa（觸手長、米色，len 較大）與奶嘴海葵 Entacmaea quadricolor（觸手尖端鼓成小球，紅橘色）
function anemone(seed, tint, tipC, len = 1){
  const r = rand(seed), B = new Builder(), c = col(tint), t = col(tipC);
  B.add(ball(.42, .16, .42, 18), c);
  for (let i = 0; i < 130; i++){ const a = i * 2.39996, d = Math.sqrt(i / 130) * .46, L = (.3 + r() * .22) * len, x = Math.cos(a) * d, z = Math.sin(a) * d, o = .25 + d * 1.1; B.add(tube([v(x, .1, z), v(x + Math.cos(a) * o * L * .6, .12 + L * .6, z + Math.sin(a) * o * L * .6), v(x + Math.cos(a) * o * L * 1.5, .12 + L * .9, z + Math.sin(a) * o * L * 1.5)], .034, .03, 5, 5, u => u > .75 ? 1.25 : 1), k => mixC(c, t, (k.y - .12 - L * .55) * 7)); }
  return B.done();
}
// 刺冠海膽 Diadema setosum：黑色、刺又細又長；肛門錐周圍一圈亮橘色，殼上有五個淡色斑點（真實的藍色斑點不畫，避開藍光）
function urchin(){
  const B = new Builder(), dk = col('#140a10'), t = col('#4a2a38'), r = rand(5); B.add(ball(.22, .17, .22, 16).translate(0, .16, 0), dk);
  B.add(new THREE.TorusGeometry(.05, .018, 6, 18).rotateX(Math.PI / 2), col('#e8641c'), {at: [0, .33, 0]});
  for (let i = 0; i < 5; i++){ const a = i * 1.2566 + .63; B.add(ball(.03, .012, .03, 6), col('#d8c89a'), {at: [Math.cos(a) * .13, .3, Math.sin(a) * .13]}); }
  for (let i = 0; i < 210; i++){ const y = 1 - i / 210 * 1.25, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), d = v(Math.cos(a) * q, y, Math.sin(a) * q), L = .5 + r() * .28; B.add(cone(v(d.x * .18, .16 + d.y * .14, d.z * .18), v(d.x * L, .16 + d.y * L, d.z * L), .014, 4), k => mixC(dk, t, k.length() - .2)); }
  return B.done();
}
// cushion 為 false：瘤海星 Protoreaster nodosus，紅色、五條腕各有一列黑色圓錐狀突起，住在沙地與海草床
// cushion 為 true：麵包海星 Culcita novaeguineae，鼓鼓的五角形、腕很短，顏色是斑駁的黃褐與橘色
function star(tint, cushion){
  const B = new Builder(), c = col(tint), t = col(cushion ? '#d8a050' : '#1c120c'), h = cushion ? .3 : .16, P = [0, h, 0], I = [], n = 60;
  for (let k = 1; k <= 4; k++) for (let j = 0; j < n; j++){ const a = j / n * 6.283, R = cushion ? .42 + .07 * Math.pow(Math.abs(Math.cos(a * 2.5)), 2) : .17 + .42 * Math.pow(Math.abs(Math.cos(a * 2.5)), 3.2), u = k / 4; P.push(Math.cos(a) * R * u, h * (1 - Math.pow(u, cushion ? 4 : 2)) + .01, Math.sin(a) * R * u); }
  for (let j = 0; j < n; j++){ I.push(0, 1 + (j + 1) % n, 1 + j); for (let k = 0; k < 3; k++){ const a = 1 + k * n + j, b = 1 + k * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); B.add(g, cushion ? q => mixC(c, col('#5e4018'), .3 + .35 * Math.sin(q.x * 17 + Math.sin(q.z * 13) * 2)) : c);
  if (cushion){ for (let i = 0; i < 70; i++){ const a = i * 2.39996, d = Math.sqrt(i / 70) * .4; B.add(ball(.03, .015, .03, 6), t, {at: [Math.cos(a) * d, h * (1 - (d / .45) ** 4) + .008, Math.sin(a) * d]}); } return B.done(); }
  for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++){ const a = i * 1.2566, d = .08 + k * .08, y = .16 * (1 - (d / .6) ** 2) + .005; B.add(cone(v(Math.cos(a) * d, y, Math.sin(a) * d), v(Math.cos(a) * d, y + .07 - k * .006, Math.sin(a) * d), .03, 6), t); } return B.done();
}
// 海藻：外形泛用，沒有指定物種
function weed(seed, tint){
  const r = rand(seed), B = new Builder(), c = col(tint), t = col('#c9b04a');
  for (let i = 0; i < 38; i++){ const a = r() * 6.283, d = r() * .3, h = .3 + r() * .5, o = .3 + r() * .5; const g = tube([v(Math.cos(a) * d, 0, Math.sin(a) * d), v(Math.cos(a) * (d + o * h * .4), h * .6, Math.sin(a) * (d + o * h * .4)), v(Math.cos(a) * (d + o * h), h, Math.sin(a) * (d + o * h))], .03, .012, 4, 5); B.add(g, k => mixC(c, t, k.y / h - .35)); }
  return B.done();
}
const rock = seed => blob(11, q => { const n = noise3(q.x * 1.1 + seed, q.y * 1.1, q.z * 1.1, seed), m = noise3(q.x * 3 + seed, q.y * 3, q.z * 3, seed + 4); q.multiplyScalar(.55 + n * .75 + Math.abs(m - .5) * .55); q.y *= .72; });
// 腦紋珊瑚：以精巧扁腦珊瑚 Platygyra daedalea 這類半球形、表面有彎曲溝紋的珊瑚為原型
const dome = seed => { const g = blob(9, q => { q.multiplyScalar(.88 + noise3(q.x * 1.6 + seed, q.y * 1.6, q.z * 1.6, seed) * .28); q.y *= .74; }); return g; };
const withColor = (g, h) => { const c = col(h), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };

export class Reef {
  constructor(world){
    this.world = world; this.chunks = []; this.kinds = {}; const M = {coral: surface('coral', {roughness: .75}), sway: surface('coral', {roughness: .6, anim: SWAY}), brain: surface('brain', {roughness: .85}), rock: surface('rock', {roughness: .92}), hard: surface('coral', {roughness: .5})};
    const add = (id, geo, mat, cap) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = cap; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < cap; i++) m.setMatrixAt(i, z); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(m); this.kinds[id] = {m, i: 0, cap}; };
    [1, 2, 3, 4].forEach(s => add('rock' + s, rock(s * 7), M.rock, 60));
    add('stag1', staghorn(3, '#a8662a'), M.coral, 14); add('stag2', staghorn(8, '#8a7a34'), M.coral, 14);
    add('table1', table(2, '#8f5a3a'), M.coral, 9); add('table2', table(6, '#6b5a2c'), M.coral, 9);
    add('brain1', withColor(dome(4), '#8a7432'), M.brain, 14); add('brain2', withColor(dome(9), '#7c4530'), M.brain, 14);
    add('sponge1', sponge(3, '#d8641c'), M.coral, 12); add('sponge2', sponge(7, '#c9a52c'), M.coral, 12);
    add('anem1', anemone(2, '#7a5a3a', '#d8b48a', 1.35), M.sway, 12); add('anem2', anemone(5, '#8a2a2a', '#ff9a6a'), M.sway, 10);   // 長鬚海葵、奶嘴海葵
    add('urchin', urchin(), M.hard, 18); add('star1', star('#b8301a'), M.coral, 10); add('star2', star('#a8682a', true), M.coral, 10);
    add('weed1', weed(3, '#4a5a1c'), M.sway, 26); add('weed2', weed(9, '#7a3a24'), M.sway, 22);
    this.ground = surface('ground', {roughness: .95, vertexColors: false}); this.next = 0; this.dummy = new THREE.Object3D(); this.seed = 1;
  }
  put(id, x, z, s, {sink = 0, tilt = .25, flat = 1} = {}){
    const k = this.kinds[id], d = this.dummy, r = this.r; d.position.set(x, height(x, z) - sink * s, z); d.rotation.set((r() - .5) * tilt, r() * 6.283, (r() - .5) * tilt); d.scale.set(s, s * flat, s); d.updateMatrix();
    k.m.setMatrixAt(k.i, d.matrix); k.i = (k.i + 1) % k.cap; k.m.instanceMatrix.needsUpdate = true;
  }
  // 新的一段礁岩；keep 是生物的位置，不讓珊瑚蓋住牠們
  // 一次做完要 40 毫秒以上，畫面會卡一下，所以拆成很多小步（yield），由 update 分散到好幾格做
  *chunk(keep){
    const z0 = -this.next * LEN; this.next++; const r = this.r = rand(this.next * 977 + this.seed);
    const nx = 112, nz = 27, g = new THREE.PlaneGeometry(WID, LEN, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, z0 - LEN / 2), p = g.attributes.position, ro = new Float32Array(p.count), N = g.attributes.normal;
    const dx = WID / nx, dz = LEN / nz, w = nx + 3, H = new Float32Array(w * (nz + 3)); for (let j = 0; j < nz + 3; j++){ for (let i = 0; i < w; i++) H[j * w + i] = height(-WID / 2 + (i - 1) * dx, z0 - LEN + (j - 1) * dz); yield; }
    for (let i = 0; i < p.count; i++){ if (i % 113 === 0) yield; const x = p.getX(i), z = p.getZ(i), q = (Math.floor(i / (nx + 1)) + 1) * w + i % (nx + 1) + 1; p.setY(i, H[q]); ro[i] = rocky(x, z); const a = (H[q + 1] - H[q - 1]) / (2 * dx), b = (H[q + w] - H[q - w]) / (2 * dz), l = Math.hypot(a, 1, b); N.setXYZ(i, -a / l, 1 / l, -b / l); }
    g.setAttribute('rocky', new THREE.BufferAttribute(ro, 1)); const m = new THREE.Mesh(g, this.ground); m.receiveShadow = true; m.frustumCulled = false; this.world.add(m); this.chunks.push({m, z: z0 - LEN}); yield;
    const used = keep.map(k => [k.x, k.z, k.r]);
    const spot = (R, want, tries = 14) => { for (let i = 0; i < tries; i++){ const x = (r() - .5) * 20, z = z0 - r() * LEN, k = rocky(x, z); if (want > 0 ? k < .55 : want < 0 ? k > .35 : false) continue; if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + R)) continue; used.push([x, z, R * .8]); return [x, z]; } return null; };
    const todo = [], batch = (...a) => todo.push(a), run = (ids, a, b, R, want, o) => { const s = a + r() * r() * (b - a), q = spot(s * R, want); if (q) this.put(ids[Math.floor(r() * ids.length)], ...q, s, o); };
    batch(11, ['rock1', 'rock2', 'rock3', 'rock4'], .7, 1.7, .5, 1, {sink: .16, tilt: .8});
    batch(2, ['table1', 'table2'], .8, 1.35, .95, 1); batch(3, ['brain1', 'brain2'], .5, 1.1, .85, 1, {sink: .15});
    batch(4, ['stag1', 'stag2'], .7, 1.2, .8, 1); batch(3, ['sponge1', 'sponge2'], .7, 1.2, .5, 1); batch(3, ['anem1', 'anem2'], .7, 1.1, .5, 1);
    batch(18, ['rock1', 'rock2', 'rock3', 'rock4'], .12, .6, .6, 0, {sink: .1, tilt: .9});
    batch(3, ['urchin'], .6, .95, .55, 0); batch(1, ['star1'], .7, 1.05, .5, -1); batch(1, ['star2'], .6, .9, .5, 1);   // 瘤海星在沙地、麵包海星在礁石 batch(6, ['weed1', 'weed2'], .6, 1.2, .35, 0);
    for (const [n, ...a] of todo) for (let i = 0; i < n; i++){ run(...a); yield; }
  }
  reset(seed){ for (const c of this.chunks){ this.world.remove(c.m); c.m.geometry.dispose(); } this.chunks = []; this.job = null; this.next = -1; this.seed = seed; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (const k of Object.values(this.kinds)){ for (let i = 0; i < k.cap; i++) k.m.setMatrixAt(i, z); k.m.instanceMatrix.needsUpdate = true; } }
  // scroll：已經往前游了多遠。ahead(z0, z1) 負責放生物並回傳要避開的位置
  update(scroll, ahead){
    // 提早約 3 秒開始，每格最多花 2 毫秒；真的來不及才一次做完
    const start = () => { this.job = this.chunk(ahead(-this.next * LEN, -(this.next + 1) * LEN)); this.job.next(); this.end = this.next * LEN; };
    while ((this.job ? this.end - LEN : this.next * LEN) < scroll + 15){ if (!this.job) start(); while (!this.job.next().done); this.job = null; }
    if (!this.job && this.next * LEN < scroll + 18) start();
    if (this.job){ const t = performance.now(); while (performance.now() - t < 2) if (this.job.next().done){ this.job = null; break; } }
    while (this.chunks.length && this.chunks[0].z > -scroll + 11){ const c = this.chunks.shift(); this.world.remove(c.m); c.m.geometry.dispose(); }
  }
}
