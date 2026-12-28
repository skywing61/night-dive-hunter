import * as THREE from 'three';
import {Builder, loft, dense, tube, ball, cone, v, col, mixC} from './build.js';
import {surface, LIMB, SWIM, rand} from './gfx.js';
// 頭朝 -z（畫面上方），離地面 y = 0。尺寸單位約 10 公分，為了投影好認，刻意比真實比例大。
const EYE = col('#0a0604'), CREAM = col('#ecd9a4');
const banded = (a, b, axis, freq, duty = .5) => q => ((q[axis] * freq) % 1 + 1) % 1 < duty ? a : b;
function leg(B, s, z0, zEnd, reach, y0, r, c1, c2, i, amp = .1){
  const root = v(s * .17, y0, z0), g = tube([root, v(s * reach * .5, y0 + .16, z0 + (zEnd - z0) * .45), v(s * reach * .82, y0 + .02, z0 + (zEnd - z0) * .8), v(s * reach, .01, zEnd)], r, r * .35, 6, 12, u => 1 + .35 * Math.exp(-(((u - .36) / .05) ** 2)) + .3 * Math.exp(-(((u - .7) / .05) ** 2)));
  B.add(g, q => Math.sin(Math.abs(q.x) * 34) > .35 ? c2 : c1, {anim: [root.x, root.y, root.z, amp, i * 1.7 + (s > 0 ? 0 : 2), 0]});
}
function tailFan(B, z, y, w, len, c1, c2){
  for (const [a, l] of [[0, 1], [.5, .95], [-.5, .95], [1, .86], [-1, .86]]){
    const g = ball(w * .42, .025, len * .5, 12); g.translate(0, 0, len * .5);
    B.add(g, q => mixC(c1, c2, (Math.hypot(q.x, q.z - z) - len * .62) / (len * .3)), {rot: [.08, a, 0], scale: [l, 1, l], at: [0, y - Math.abs(a) * .02, z]});
  }
}
function lobster(){
  const B = new Builder(), r = rand(4), R = col('#8a2a12'), D = col('#4a130a'), O = col('#d9661f');
  // 頭胸甲
  B.add(loft([[0, .2, -.62, .001, .001], [0, .21, -.6, .1, .09], [0, .23, -.5, .165, .14], [0, .25, -.3, .215, .19], [0, .26, -.08, .24, .215], [0, .25, .12, .235, .205], [0, .24, .24, .2, .175], [0, .23, .27, .16, .14]], 26, {flat: .35, bump: (a, u) => 1 + .02 * Math.sin(a * 9) - (Math.abs(u - .6) < .04 ? .05 : 0)}),
    q => mixC(mixC(D, R, (q.y - .14) * 5), O, (q.y - .36) * 6 + Math.abs(q.x) * .3));
  for (let i = 0; i < 74; i++){ const a = .25 + r() * 2.64, z = -.52 + r() * .72, w = .165 + .075 * Math.sin(Math.min(1, (z + .55) * 1.8) * 1.57), x = Math.cos(a) * w, y = .25 + Math.sin(a) * w * .87, s = .03 + r() * .035; B.add(cone(v(x, y, z), v(x * 1.14, y + s * .7, z - s * 1.2), .014), q => mixC(O, CREAM, (q.y - y) * 20)); }
  // 眼上角、眼
  B.mirror(s => {
    B.add(tube([v(s * .08, .34, -.5), v(s * .1, .43, -.6), v(s * .09, .46, -.72)], .036, .006, 7, 6), O);
    B.add(tube([v(s * .06, .29, -.56), v(s * .12, .32, -.63)], .025, .025, 6, 3), R); B.add(ball(.042, .042, .042, 12), EYE, {at: [s * .125, .335, -.645]});
    // 第二觸角：粗壯帶刺的基節，加上比身體還長的鞭
    B.add(tube([v(s * .1, .2, -.56), v(s * .16, .22, -.7), v(s * .2, .25, -.86)], .075, .055, 9, 8, u => 1 + .12 * Math.sin(u * 19)), q => mixC(R, O, (q.y - .2) * 6));
    for (let i = 0; i < 9; i++){ const u = i / 9, x = s * (.1 + u * .1), z = -.58 - u * .26; B.add(cone(v(x, .27, z), v(x + s * .02 * (i % 3), .34, z - .04), .013), CREAM); }
    B.add(tube([v(s * .2, .25, -.86), v(s * .36, .36, -1.25), v(s * .72, .4, -1.62), v(s * 1.2, .34, -1.8), v(s * 1.62, .24, -1.66)], .042, .006, 7, 34), banded(O, D, 'x', 7, .62), {anim: [s * .2, .25, -.86, .05, s, 1]});
    B.add(tube([v(s * .05, .22, -.62), v(s * .08, .3, -.95), v(s * .2, .33, -1.25)], .014, .004, 5, 10), CREAM, {anim: [s * .05, .22, -.62, .12, s * 2, 1]});
    for (let i = 0; i < 5; i++) leg(B, s, -.36 + i * .13, -.62 + i * .34, .62 + (i === 1 || i === 2 ? .1 : 0), .16, .034, R, CREAM, i);
  });
  // 六節腹部
  for (let i = 0; i < 6; i++){
    const z = .25 + i * .135, w = .2 - i * .013, y = .225 - i * .012;
    B.add(loft([[0, y, z, w * .9, w * .78], [0, y, z + .02, w * 1.05, w * .9], [0, y, z + .088, w * 1.04, w * .89], [0, y, z + .096, w * 1.04, w * .89], [0, y, z + .116, w * 1.01, w * .87], [0, y, z + .124, w, w * .86], [0, y, z + .15, w * .88, w * .76]], 22, {flat: .4}), q => q.z > z + .092 && q.z < z + .12 ? CREAM : mixC(D, R, (q.y - .12) * 6));
    B.mirror(s => { B.add(cone(v(s * w * .95, y - .03, z + .06), v(s * w * 1.32, y - .12, z + .16), .045, 6), O); B.add(ball(.022, .014, .022, 8), CREAM, {at: [s * w * .62, y + w * .72, z + .06]}); });
  }
  tailFan(B, 1.05, .14, .3, .36, R, O);
  return B.done(true);
}
function plate(rad, teeth, dome, seg = 44){   // 扇蝦的板狀觸角與甲緣：鋸齒圓盤
  const P = [0, dome, 0], I = []; for (let k = 1; k <= 4; k++) for (let j = 0; j < seg; j++){ const a = j / seg * Math.PI * 2, u = k / 4, t = k === 4 ? 1 + .1 * Math.abs(Math.sin(a * teeth / 2)) : 1; P.push(Math.cos(a) * rad * u * t, dome * (1 - u * u), Math.sin(a) * rad * u * t); }
  for (let j = 0; j < seg; j++){ I.push(0, 1 + (j + 1) % seg, 1 + j); for (let k = 0; k < 3; k++){ const a = 1 + k * seg + j, b = 1 + k * seg + (j + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
function slipper(){
  const B = new Builder(), r = rand(9), S = col('#b0803a'), D = col('#5a3214'), O = col('#c8562a'), shade = q => mixC(D, S, (q.y - .06) * 6);
  // 寬扁、四角方正的頭胸甲
  B.add(loft([[0, .12, -.42, .001, .001], [0, .13, -.41, .36, .06], [0, .15, -.32, .43, .1], [0, .165, -.1, .425, .13], [0, .165, .12, .4, .13], [0, .15, .28, .33, .115], [0, .14, .31, .28, .08]], 40, {flat: .6, bump: a => 1 + .10 * Math.exp(-((Math.sin(a) / .3) ** 2)) + .05 * Math.exp(-((Math.cos(a) / .18) ** 2))}), shade);
  B.mirror(s => {
    for (let i = 0; i < 11; i++){ const z = -.38 + i * .062, x = s * (.45 - Math.max(0, z - .05) * .22); B.add(cone(v(x, .13, z), v(x + s * .08, .125, z - .05), .034, 5), O); }
    // 兩對圓扇形觸角板，這是牠最好認的特徵
    B.add(plate(.225, 13, .035), q => mixC(S, O, (Math.hypot(q.x - s * .26, q.z + .66) - .13) * 9), {scale: [1, 1, 1.12], at: [s * .26, .13, -.66], anim: [s * .2, .13, -.45, .05, s, 0]});
    B.add(plate(.13, 9, .03), q => mixC(S, O, (Math.hypot(q.x - s * .1, q.z + .86) - .07) * 14), {at: [s * .105, .15, -.88], anim: [s * .1, .13, -.6, .06, s, 0]});
    B.add(plate(.15, 9, .03), q => mixC(S, D, .35), {at: [s * .43, .115, -.46]});
    B.add(tube([v(s * .04, .15, -.5), v(s * .035, .2, -.8), v(s * .07, .21, -1.02)], .013, .005, 5, 8), O, {anim: [s * .04, .15, -.5, .2, s, 1]});
    B.add(ball(.045, .035, .045, 12), EYE, {at: [s * .27, .215, -.33]}); B.add(ball(.062, .025, .062, 10), S, {at: [s * .27, .2, -.33]});
    for (let i = 0; i < 4; i++) leg(B, s, -.2 + i * .13, -.3 + i * .24, .6, .08, .03, O, D, i, .06);
  });
  for (let i = 0; i < 150; i++){ const x = (r() - .5) * .7, z = -.34 + r() * .6, y = .165 + .13 * Math.sqrt(Math.max(0, 1 - (x / .43) ** 2)); B.add(ball(.014 + r() * .012, .012, .016, 5), r() < .4 ? O : CREAM, {at: [x, y - .003, z]}); }
  for (let i = 0; i < 6; i++){
    const z = .3 + i * .105, w = .31 - i * .026, y = .14 - i * .006;
    B.add(loft([[0, y, z, w * .92, .085], [0, y, z + .02, w * 1.02, .1], [0, y, z + .08, w, .098], [0, y, z + .115, w * .88, .08]], 26, {flat: .6}), q => q.z > z + .07 ? D : shade(q));
    B.mirror(s => { B.add(cone(v(s * w * .92, y - .01, z + .05), v(s * w * 1.24, y - .04, z + .13), .05, 5), O); }); B.add(ball(.035, .03, .045, 8), O, {at: [0, y + .09, z + .05]});
  }
  tailFan(B, .92, .1, .36, .32, S, O);
  return B.done(true);
}
function turban(){
  const B = new Builder(), turns = 3.6, N = 260, M = 26, P = [], I = [], C = [], A = col('#8a7a34'), Z = col('#dcc684'), D = col('#2a1c0e'), G = col('#6f8a3e');
  for (let i = 0; i <= N; i++){
    const th = (i / N - 1) * turns * Math.PI * 2, k = Math.exp(th * .118), R = .38 * k, r = .33 * k, cy = .92 - 1.1 * k + .4;
    for (let j = 0; j < M; j++){
      const a = j / M * Math.PI * 2, rib = 1 + .035 * Math.sin(a * 11), kn = Math.pow(Math.max(0, Math.cos(th * 5.5)), 6), sp = kn * (Math.exp(-(((a - .75) / .22) ** 2)) * .62 + Math.exp(-(((a - 6.0) / .2) ** 2)) * .45) * (k > .42 ? 1 : .35), q = r * rib * (1 + sp);
      P.push(Math.cos(th) * (R + Math.cos(a) * q), cy + Math.sin(a) * q, Math.sin(th) * (R + Math.cos(a) * q));
      const f = .5 + .5 * Math.sin(th * 7 + Math.sin(a * 3) * 1.2); C.push(mixC(mixC(mixC(A, G, .5 + .5 * Math.sin(a * 2 + th)), D, f > .72 ? .75 : 0), Z, sp * 2 + (rib - 1) * 9));
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++){ const a = i * M + j, b = i * M + (j + 1) % M; I.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  B.add(g, (q, n, i) => C[i]);
  // 殼口的石灰質口蓋
  B.add(ball(.29, .06, .29, 20), q => mixC(col('#8a7a4e'), CREAM, Math.sin(Math.atan2(q.z, q.x) + Math.hypot(q.x, q.z) * 30) * .5 + .5), {rot: [Math.PI / 2, 0, 0], at: [.38, .22, .03]});
  const o = B.done(false); o.rotateX(-.55); o.rotateZ(.35); o.scale(1.02, 1.02, 1.02); o.translate(0, .12, 0); return o;
}
function crab(){
  const B = new Builder(), r = rand(3), R = col('#a83a14'), O = col('#e07a2a'), D = col('#46140a');
  B.add(loft([[0, .22, -.33, .001, .001], [0, .22, -.32, .2, .05], [0, .235, -.26, .36, .11], [0, .245, -.12, .5, .16], [0, .245, .02, .49, .17], [0, .24, .16, .38, .15], [0, .22, .28, .24, .1], [0, .2, .33, .14, .05], [0, .2, .335, .001, .001]], 36, {flat: .3}), q => mixC(mixC(D, R, (q.y - .2) * 7), O, Math.max(0, Math.sin(q.x * 15) * Math.sin(q.z * 17 + 1)) * .9 - Math.abs(q.x) * .6));
  B.mirror(s => {
    for (let i = 0; i < 6; i++){ const z = -.27 + i * .05, x = s * (.33 + i * .034); B.add(cone(v(x, .23, z), v(x + s * .085, .24, z - .055), .034, 5), O); }
    for (let i = 0; i < 9; i++) B.add(ball(.02, .014, .02, 6), CREAM, {at: [s * r() * .3, .4 - r() * .02, -.15 + r() * .28]});
    B.add(tube([v(s * .1, .27, -.3), v(s * .13, .34, -.37)], .024, .03, 6, 3), R); B.add(ball(.038, .038, .038, 10), EYE, {at: [s * .135, .355, -.385]});
    // 螯
    const an = [s * .38, .2, -.2, .09, s * 1.5, 0];
    B.add(tube([v(s * .36, .2, -.18), v(s * .62, .27, -.3), v(s * .66, .24, -.5)], .075, .085, 9, 10), q => mixC(R, O, (q.y - .24) * 8), {anim: an});
    const pal = loft([[0, 0, -.22, .02, .02], [0, 0, -.2, .08, .08], [0, 0, -.1, .13, .11], [0, 0, .05, .135, .115], [0, 0, .18, .07, .07], [0, 0, .2, .001, .001]], 16, {bump: (a, u) => 1 + .05 * Math.sin(a * 6 + u * 14)});
    B.add(pal, q => mixC(R, O, (q.y - .22) * 6), {rot: [0, s * .45, 0], at: [s * .58, .24, -.62], anim: an});
    for (const [dx, bend] of [[-.05, .05], [.075, -.04]]) B.add(tube([v(s * (.48 - dx * .6), .25, -.76), v(s * (.42 - dx * 1.4), .26, -.9), v(s * (.36 - dx * .2), .25, -1.02)], .058, .012, 8, 9), q => mixC(O, D, (-.84 - q.z) * 12), {anim: an});
    for (let i = 0; i < 4; i++) leg(B, s, -.08 + i * .1, -.34 + i * .34, 1.02 - Math.abs(i - 1.3) * .08, .2, .052, R, i % 2 ? O : CREAM, i, .16);
  });
  return B.done(true);
}
function fish(kind){
  const B = new Builder(), sq = kind === 'soldier';
  const body = sq ? [[0, .02, .02], [-.72, .03, .05], [-.62, .09, .15], [-.42, .135, .25], [-.15, .15, .3], [.15, .125, .26], [.42, .08, .15], [.62, .04, .075], [.72, .03, .07]] : [[0, .02, .02], [-.78, .03, .04], [-.66, .1, .15], [-.42, .15, .24], [-.1, .165, .275], [.25, .135, .23], [.55, .08, .14], [.74, .05, .1], [.82, .04, .1]];
  body[0] = [body[1][0] - .02, .001, .001];
  const red = col('#d43a1c'), pale = col('#f3b89a'), gold = col('#e8b83a'), dk = col('#3a2410'), olive = col('#7d8a2c'), cream = col('#f1e0a8');
  const paint = sq ? q => q.z > -.44 && q.z < -.37 ? dk : mixC(pale, red, .35 + q.y * 1.6 + .25 * Math.sin(q.y * 60)) : q => Math.sin(q.z * 11 + 1.2) > .45 && q.z > -.6 ? dk : mixC(cream, q.z < -.4 ? gold : olive, .62 + q.y * 2);
  B.add(loft(dense(body.map(([z, a, b]) => [0, 0, z, a, b]), 60), 28), paint);
  const fin = (pts, c) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), g = new THREE.ShapeGeometry(s, 4); g.rotateY(-Math.PI / 2); const h = g.clone(); h.setIndex([...h.index.array].reverse()); h.attributes.normal.array.forEach((n, i, a) => a[i] = -n); return [g, h].map(x => [x, c]); };
  const E = body.at(-1)[0], fc = sq ? q => mixC(red, cream, Math.abs(Math.sin(q.z * 40)) * .5) : q => mixC(gold, dk, Math.abs(Math.sin(q.z * 38)) * .5);
  // 形狀座標是 (z, y)：背鰭、臀鰭、尾鰭
  for (const [g, c] of [...fin([[-.4, .2], [-.3, .42], [-.1, .4], [.15, .38], [.4, .27], [.5, .1], [0, .2]], fc), ...fin([[.05, -.2], [.18, -.42], [.42, -.26], [.45, -.1]], fc), ...fin([[E - .06, .06], [E + .12, .16], [E + .38, .34], [E + .24, .05], [E + .24, -.05], [E + .38, -.34], [E + .12, -.16], [E - .06, -.06]], fc)]) B.add(g, c);
  B.mirror(s => {
    B.add(ball(.022, .068, .068, 14), cream, {at: [s * .115, .07, -.56]}); B.add(ball(.02, .043, .043, 12), EYE, {at: [s * .13, .07, -.565]});
    const g = ball(.17, .008, .1, 12); B.add(g, q => mixC(sq ? pale : gold, cream, Math.abs(Math.sin(q.x * 60))), {rot: [0, s * .5, s * -.25], at: [s * .27, -.03, -.18]});
  });
  return B.done(false);
}
// 大鸚哥魚：陡峭隆起的額頭直接長在身體輪廓上、鸚鵡嘴狀的齒板被厚嘴唇蓋住一半；身上一片片大鱗，每片鱗都有粉橘色的邊；
// 臉頰有從嘴角往後的綠色條紋；背鰭和臀鰭又長又低、邊緣粉橘色；尾鰭是兩端延長的新月形。真魚偏藍綠，這裡刻意做成黃綠帶粉橘，免得藍光太多被當成手電筒
function parrot(){
  const B = new Builder(), green = col('#5c7430'), deep = col('#34431a'), lime = col('#8a9a3c'), pink = col('#e0785c'), salmon = col('#d8946a'), cream = col('#f2e2b0'), gold = col('#d8a43a'), lip = col('#b8563e');
  // 側面輪廓：z、背緣、腹緣、半寬（前額陡升、嘴在低處）
  const P = [[-.885, .0, -.05, .025], [-.86, .07, -.1, .06], [-.82, .16, -.15, .1], [-.76, .25, -.2, .14], [-.68, .33, -.24, .17], [-.56, .39, -.28, .195], [-.4, .425, -.3, .21], [-.2, .43, -.31, .215], [0, .41, -.3, .205], [.2, .36, -.27, .185], [.38, .28, -.21, .15], [.54, .18, -.14, .1], [.68, .11, -.09, .06], [.78, .085, -.075, .045], [.82, .085, -.075, .045]];
  const sec = dense(P.map(([z, t, b, w]) => [0, (t + b) / 2, z, w, (t - b) / 2]), 160);
  sec.unshift([0, sec[0][1], sec[0][2] - .004, .001, .001]);
  const top = z => { for (let i = 1; i < P.length; i++) if (z <= P[i][0]){ const [z0, t0] = P[i - 1], [z1, t1] = P[i], k = (z - z0) / (z1 - z0); return t0 + (t1 - t0) * k; } return P.at(-1)[1]; };
  const bot = z => { for (let i = 1; i < P.length; i++) if (z <= P[i][0]){ const [z0, , b0] = P[i - 1], [z1, , b1] = P[i], k = (z - z0) / (z1 - z0); return b0 + (b1 - b0) * k; } return P.at(-1)[2]; };
  // 大鱗：錯開排列，每片鱗中央綠、邊緣粉橘；越往背部越深、腹部偏金黃
  const scale = q => { const sz = .1, h = sz * .78, r = Math.floor(q.y / h), x = q.z / sz + (r & 1) * .5, fx = x - Math.floor(x), fy = q.y / h - r, d = Math.hypot(fx - .32, (fy - .5) * 1.1); return fx > .42 ? clamp01(1 - Math.abs(d - .5) * 9) : 0; };
  const paint = q => {
    const face = clamp01((-.5 - q.z) * 6), belly = clamp01((-.08 - q.y) * 5), back = clamp01(q.y * 2.6);
    let c = mixC(mixC(lime, green, .4 + back * .6), deep, back * back * .5); c = mixC(c, gold, belly * .55);
    if (face < .5) c = mixC(c, salmon, scale(q) * .7 * (1 - face * 2) * (1 - belly * .5));   // 鱗片的粉橘邊
    c = mixC(c, pink, face * .8);
    const st = Math.abs(Math.sin((q.y + (q.z + .9) * .55) * 32)); if (q.z < -.5 && q.y < .2 && st > .86) c = mixC(c, green, .75 * (1 - clamp01((q.z + .5) * -4 - 2.6)));   // 臉頰的綠色條紋
    return c;
  };
  B.add(loft(sec, 80), paint);
  // 鸚鵡嘴：上下兩片奶油色齒板，被厚嘴唇蓋住一半
  B.add(ball(.05, .032, .06, 16), q => mixC(cream, lime, clamp01((q.z + .86) * 12)), {at: [0, .01, -.87]}); B.add(ball(.044, .026, .052, 16), cream, {at: [0, -.05, -.86]});
  B.add(ball(.07, .035, .07, 16), lip, {at: [0, .04, -.845]}); B.add(ball(.062, .03, .06, 16), lip, {at: [0, -.075, -.835]});
  // 鰭：長而低的背鰭與臀鰭（沿著身體輪廓）、新月形尾鰭；鰭條紋路，邊緣粉橘
  const ray = q => mixC(mixC(green, lime, Math.abs(Math.sin(q.z * 46)) * .55), pink, 0);
  const fin = (pts, paintFn) => { const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), 6); g.rotateY(-Math.PI / 2); const h = g.clone(); h.setIndex([...h.index.array].reverse()); h.attributes.normal.array.forEach((n, i, a) => a[i] = -n); B.add(g, paintFn); B.add(h, paintFn); };
  const dz = []; for (let z = -.46; z <= .7; z += .04) dz.push(z);
  const dH = z => .13 + .03 * Math.sin((z + .46) * 2.7);
  fin([...dz.map(z => [z, top(z) - .02]), ...dz.slice().reverse().map(z => [z, top(z) + dH(z)])], q => mixC(ray(q), pink, clamp01((q.y - top(q.z) - dH(q.z) * .55) / (dH(q.z) * .3))));
  const az = []; for (let z = .1; z <= .7; z += .04) az.push(z);
  fin([...az.map(z => [z, bot(z) + .02]), ...az.slice().reverse().map(z => [z, bot(z) - .1 - .02 * Math.sin((z - .1) * 5)])], q => mixC(ray(q), pink, clamp01((bot(q.z) - q.y - .06) / .04)));
  const E = .8;
  fin([[E - .04, .07], [E + .08, .16], [E + .22, .3], [E + .46, .46], [E + .3, .2], [E + .24, .07], [E + .23, 0], [E + .24, -.07], [E + .3, -.2], [E + .46, -.46], [E + .22, -.3], [E + .08, -.16], [E - .04, -.07]], q => mixC(mixC(ray(q), gold, clamp01((q.z - E - .1) * 3) * .4), pink, clamp01((Math.abs(q.y) - .26) * 6 + (q.z - E - .3) * 3)));
  B.mirror(s => {
    // 小眼睛在高處，金色虹膜；腹鰭；略透明感的胸鰭帶鰭條
    B.add(ball(.024, .052, .052, 16), gold, {at: [s * .158, .17, -.66]}); B.add(ball(.022, .032, .032, 14), EYE, {at: [s * .176, .17, -.664]});
    B.add(ball(.2, .008, .1, 16), q => mixC(mixC(lime, gold, Math.abs(Math.sin(Math.atan2(q.z + .3, Math.abs(q.x) - .2) * 9)) * .5), pink, clamp01((Math.abs(q.x) - .33) * 7)), {rot: [0, s * .45, s * -.3], at: [s * .3, -.04, -.38]});
    B.add(ball(.05, .006, .11, 10), q => mixC(gold, pink, .4), {rot: [.5, s * .2, s * .6], at: [s * .07, -.31, -.3]});
  });
  return B.done(false);
}
const clamp01 = x => Math.min(1, Math.max(0, x));
export const SPECIES = {
  parrot:  {name: '大鸚哥魚', pts: 8, size: 1.75, w: 0, swim: true, lean: .75, alt: 1.5, make: parrot, mat: {roughness: .38, anim: SWIM}, surf: 'fish'},   // w 為 0：不隨機抽，由 main.js 每隔一段路放一隻
  lobster: {name: '龍蝦', pts: 5, size: 1, w: 2, make: lobster, mat: {spots: 1, roughness: .42, anim: LIMB}},
  slipper: {name: '犀牛蝦', pts: 4, size: 1.12, w: 2.4, make: slipper, mat: {spots: .5, roughness: .62, bump: 1.4, anim: LIMB}},
  soldier: {name: '魚', pts: 3, size: 1.05, w: 2, swim: true, make: () => fish('soldier'), mat: {roughness: .35, anim: SWIM}, surf: 'fish'},
  grouper: {name: '魚', pts: 3, size: 1.15, w: 2, swim: true, make: () => fish('grouper'), mat: {roughness: .4, anim: SWIM}, surf: 'fish'},
  crab:    {name: '螃蟹', pts: 2, size: .95, w: 3, make: crab, mat: {spots: .4, roughness: .48, anim: LIMB}},
  turban:  {name: '蠑螺', pts: 1, size: .82, w: 3, make: turban, mat: {spots: .3, roughness: .6, bump: 1.6}},
};
export function initSpecies(){ for (const s of Object.values(SPECIES)){ s.geo = s.make(); s.material = surface(s.surf || 'shell', s.mat); } }
