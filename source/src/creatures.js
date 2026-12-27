import * as THREE from 'three';
import {Builder, loft, dense, tube, ball, cone, v, col, mixC} from './build.js';
import {surface, LIMB, SWIM, WORM, REST, rand} from './gfx.js';
import akahata from './models/akahata.js';
// 頭朝 -z（畫面上方），離地面 y = 0。尺寸單位約 10 公分，為了投影好認，刻意比真實比例大。
// 每種生物的外觀與棲地依據見 物種考究.md。顏色刻意避開藍色和白色（手電筒辨識靠藍光），白色部位一律用奶油色代替。
const EYE = col('#0a0604');
const clamp01 = x => Math.min(1, Math.max(0, x));
// 步足。stripe：'band' 一圈圈的橫紋、'line' 沿著腳的縱紋（看法線朝上的那一面）、'plain' 單色漸層
function leg(B, s, z0, zEnd, reach, y0, r, c1, c2, i, amp = .1, stripe = 'band'){
  const root = v(s * .17, y0, z0), g = tube([root, v(s * reach * .5, y0 + .16, z0 + (zEnd - z0) * .45), v(s * reach * .82, y0 + .02, z0 + (zEnd - z0) * .8), v(s * reach, .01, zEnd)], r, r * .35, 6, 12, u => 1 + .35 * Math.exp(-(((u - .36) / .05) ** 2)) + .3 * Math.exp(-(((u - .7) / .05) ** 2)));
  const paint = stripe === 'line' ? (q, n) => n.y > .5 ? c2 : c1 : stripe === 'plain' ? q => mixC(c1, c2, (Math.abs(q.x) - .17) / Math.max(.1, reach - .17)) : q => Math.sin(Math.abs(q.x) * 34) > .35 ? c2 : c1;
  B.add(g, paint, {anim: [root.x, root.y, root.z, amp, i * 1.7 + (s > 0 ? 0 : 2), 0]});
}
function tailFan(B, z, y, w, len, c1, c2){
  for (const [a, l] of [[0, 1], [.5, .95], [-.5, .95], [1, .86], [-1, .86]]){
    const g = ball(w * .42, .025, len * .5, 12); g.translate(0, 0, len * .5);
    B.add(g, q => mixC(c1, c2, (Math.hypot(q.x, q.z - z) - len * .62) / (len * .3)), {rot: [.08, a, 0], scale: [l, 1, l], at: [0, y - Math.abs(a) * .02, z]});
  }
}
function plate(rad, teeth, dome, seg = 44){   // 扇蝦的板狀觸角與甲緣：鋸齒圓盤
  const P = [0, dome, 0], I = []; for (let k = 1; k <= 4; k++) for (let j = 0; j < seg; j++){ const a = j / seg * Math.PI * 2, u = k / 4, t = k === 4 ? 1 + .1 * Math.abs(Math.sin(a * teeth / 2)) : 1; P.push(Math.cos(a) * rad * u * t, dome * (1 - u * u), Math.sin(a) * rad * u * t); }
  for (let j = 0; j < seg; j++){ I.push(0, 1 + (j + 1) % seg, 1 + j); for (let k = 0; k < 3; k++){ const a = 1 + k * seg + j, b = 1 + k * seg + (j + 1) % seg; I.push(a, b, a + seg, b, b + seg, a + seg); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// 魚鰭：形狀座標是 (z, y)，正反兩面
function finShape(pts){ const g = new THREE.ShapeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), 4); g.rotateY(-Math.PI / 2); const h = g.clone(); h.setIndex([...h.index.array].reverse()); h.attributes.normal.array.forEach((n, i, a) => a[i] = -n); return [g, h]; }

// 密毛龍蝦 Panulirus penicillatus：身體橄欖綠到鏽褐色，背甲與腹部滿是小淡斑，第一腹節外緣有一對大淡斑；
// 腳是暗綠色帶黃色縱紋；第一觸角沒有環紋；兩根第二觸角之間的觸角板上有四根基部相連的粗刺
function lobster(){
  const B = new Builder(), r = rand(4), D = col('#1c1e0b'), G = col('#4a4d1f'), Rs = col('#7c4418'), Y = col('#d8b445'), SP = col('#e4d29a'), LG = col('#2a3212');
  const shell = q => mixC(mixC(D, G, (q.y - .14) * 5), Rs, .3 + .28 * Math.sin(q.z * 7 + q.x * 6) + .15 * Math.sin(q.x * 23 - q.z * 11));
  // 頭胸甲
  B.add(loft([[0, .2, -.62, .001, .001], [0, .21, -.6, .1, .09], [0, .23, -.5, .165, .14], [0, .25, -.3, .215, .19], [0, .26, -.08, .24, .215], [0, .25, .12, .235, .205], [0, .24, .24, .2, .175], [0, .23, .27, .16, .14]], 26, {flat: .35, bump: (a, u) => 1 + .02 * Math.sin(a * 9) - (Math.abs(u - .6) < .04 ? .05 : 0)}), shell);
  const onShell = (a, z) => { const w = .165 + .075 * Math.sin(Math.min(1, (z + .55) * 1.8) * 1.57); return [Math.cos(a) * w, .25 + Math.sin(a) * w * .87]; };
  for (let i = 0; i < 64; i++){ const a = .25 + r() * 2.64, z = -.52 + r() * .72, [x, y] = onShell(a, z), s = .025 + r() * .03; B.add(cone(v(x, y, z), v(x * 1.14, y + s * .7, z - s * 1.2), .013), q => mixC(G, SP, (q.y - y) * 22)); }
  for (let i = 0; i < 46; i++){ const a = .3 + r() * 2.54, z = -.45 + r() * .66, [x, y] = onShell(a, z); B.add(ball(.017, .01, .017, 6), SP, {at: [x * 1.02, y + .004, z]}); }
  // 觸角板上四根基部相連的粗刺
  B.mirror(s => { for (const k of [0, 1]) B.add(cone(v(s * (.025 + k * .03), .2, -.6 - k * .02), v(s * (.05 + k * .05), .31, -.7 - k * .03), .028, 6), q => mixC(Rs, SP, (q.y - .22) * 9)); });
  B.mirror(s => {
    // 眼上角、眼
    B.add(tube([v(s * .08, .34, -.5), v(s * .1, .43, -.6), v(s * .09, .46, -.72)], .036, .006, 7, 6), q => mixC(G, Rs, (q.y - .36) * 6));
    B.add(tube([v(s * .06, .29, -.56), v(s * .12, .32, -.63)], .025, .025, 6, 3), D); B.add(ball(.042, .042, .042, 12), EYE, {at: [s * .125, .335, -.645]});
    // 第二觸角：粗壯帶刺的基節，加上比身體還長、沒有環紋的鞭
    B.add(tube([v(s * .1, .2, -.56), v(s * .16, .22, -.7), v(s * .2, .25, -.86)], .075, .055, 9, 8, u => 1 + .12 * Math.sin(u * 19)), q => mixC(D, Rs, (q.y - .2) * 6));
    for (let i = 0; i < 9; i++){ const u = i / 9, x = s * (.1 + u * .1), z = -.58 - u * .26; B.add(cone(v(x, .27, z), v(x + s * .02 * (i % 3), .34, z - .04), .013), q => mixC(Rs, SP, (q.y - .28) * 14)); }
    B.add(tube([v(s * .2, .25, -.86), v(s * .36, .36, -1.25), v(s * .72, .4, -1.62), v(s * 1.2, .34, -1.8), v(s * 1.62, .24, -1.66)], .042, .006, 7, 34), q => mixC(Rs, D, .25 + .2 * Math.sin(Math.abs(q.x) * 3)), {anim: [s * .2, .25, -.86, .05, s, 1]});
    // 第一觸角：細、沒有環紋
    B.add(tube([v(s * .05, .22, -.62), v(s * .08, .3, -.95), v(s * .2, .33, -1.25)], .014, .004, 5, 10), mixC(D, Rs, .5), {anim: [s * .05, .22, -.62, .12, s * 2, 1]});
    for (let i = 0; i < 5; i++) leg(B, s, -.36 + i * .13, -.62 + i * .34, .62 + (i === 1 || i === 2 ? .1 : 0), .16, .034, LG, Y, i, .1, 'line');
  });
  // 六節腹部
  for (let i = 0; i < 6; i++){
    const z = .25 + i * .135, w = .2 - i * .013, y = .225 - i * .012;
    B.add(loft([[0, y, z, w * .9, w * .78], [0, y, z + .02, w * 1.05, w * .9], [0, y, z + .088, w * 1.04, w * .89], [0, y, z + .096, w * 1.04, w * .89], [0, y, z + .116, w * 1.01, w * .87], [0, y, z + .124, w, w * .86], [0, y, z + .15, w * .88, w * .76]], 22, {flat: .4}), q => q.z > z + .092 && q.z < z + .12 ? D : shell(q));
    B.mirror(s => { B.add(cone(v(s * w * .95, y - .03, z + .06), v(s * w * 1.32, y - .12, z + .16), .045, 6), G);
      for (let k = 0; k < 4; k++){ const a = .5 + r() * 1.1; B.add(ball(.016, .01, .016, 6), SP, {at: [s * Math.cos(a) * w, y + Math.sin(a) * w * .87 + .003, z + .02 + r() * .07]}); }
    });
    if (i === 0) B.mirror(s => B.add(ball(.045, .018, .04, 10), SP, {at: [s * w * .86, y + w * .5, z + .055]}));   // 第一腹節外緣的一對大淡斑
  }
  tailFan(B, 1.05, .14, .3, .36, G, col('#9c8236'));
  return B.done(true);
}

// 鱗突擬扇蝦 Scyllarides squammosus：沒有長鞭狀觸角，第二觸角變成扁平的板；背甲布滿疣狀突起；金褐色、邊緣帶紫紅
function slipper(){
  const B = new Builder(), r = rand(9), S = col('#a8783a'), D = col('#4a2a12'), Pu = col('#6e2a2a'), L = col('#c8a058'), shade = q => mixC(D, S, (q.y - .06) * 6);
  // 寬扁、四角方正的頭胸甲
  B.add(loft([[0, .12, -.42, .001, .001], [0, .13, -.41, .36, .06], [0, .15, -.32, .43, .1], [0, .165, -.1, .425, .13], [0, .165, .12, .4, .13], [0, .15, .28, .33, .115], [0, .14, .31, .28, .08]], 40, {flat: .6, bump: a => 1 + .10 * Math.exp(-((Math.sin(a) / .3) ** 2)) + .05 * Math.exp(-((Math.cos(a) / .18) ** 2))}), q => mixC(shade(q), Pu, clamp01((Math.abs(q.x) - .36) * 12)));
  B.mirror(s => {
    for (let i = 0; i < 11; i++){ const z = -.38 + i * .062, x = s * (.45 - Math.max(0, z - .05) * .22); B.add(cone(v(x, .13, z), v(x + s * .08, .125, z - .05), .034, 5), Pu); }
    // 兩對圓扇形觸角板，這是牠最好認的特徵
    B.add(plate(.225, 13, .035), q => mixC(S, Pu, (Math.hypot(q.x - s * .26, q.z + .66) - .15) * 12), {scale: [1, 1, 1.12], at: [s * .26, .13, -.66], anim: [s * .2, .13, -.45, .05, s, 0]});
    B.add(plate(.13, 9, .03), q => mixC(S, Pu, (Math.hypot(q.x - s * .1, q.z + .86) - .08) * 18), {at: [s * .105, .15, -.88], anim: [s * .1, .13, -.6, .06, s, 0]});
    B.add(plate(.15, 9, .03), q => mixC(S, D, .35), {at: [s * .43, .115, -.46]});
    B.add(tube([v(s * .04, .15, -.5), v(s * .035, .2, -.8), v(s * .07, .21, -1.02)], .013, .005, 5, 8), D, {anim: [s * .04, .15, -.5, .2, s, 1]});
    B.add(ball(.045, .035, .045, 12), EYE, {at: [s * .27, .215, -.33]}); B.add(ball(.062, .025, .062, 10), S, {at: [s * .27, .2, -.33]});
    for (let i = 0; i < 4; i++) leg(B, s, -.2 + i * .13, -.3 + i * .24, .6, .08, .03, D, Pu, i, .06, 'plain');
  });
  // 疣狀突起：和殼同色、頂端稍亮
  for (let i = 0; i < 150; i++){ const x = (r() - .5) * .7, z = -.34 + r() * .6, y = .165 + .13 * Math.sqrt(Math.max(0, 1 - (x / .43) ** 2)); B.add(ball(.014 + r() * .012, .012, .016, 5), mixC(S, L, r() * .8), {at: [x, y - .003, z]}); }
  for (let i = 0; i < 6; i++){
    const z = .3 + i * .105, w = .31 - i * .026, y = .14 - i * .006;
    B.add(loft([[0, y, z, w * .92, .085], [0, y, z + .02, w * 1.02, .1], [0, y, z + .08, w, .098], [0, y, z + .115, w * .88, .08]], 26, {flat: .6}), q => q.z > z + .07 ? D : mixC(shade(q), Pu, clamp01((Math.abs(q.x) - w * .8) * 14)));
    B.mirror(s => { B.add(cone(v(s * w * .92, y - .01, z + .05), v(s * w * 1.24, y - .04, z + .13), .05, 5), Pu); }); B.add(ball(.035, .03, .045, 8), L, {at: [0, y + .09, z + .05]});
  }
  tailFan(B, .92, .1, .36, .32, S, Pu);
  return B.done(true);
}

// 琵琶蝦（東方扁蝦）Thenus orientalis：全身極扁，眼睛長在頭胸甲兩側的前角；第二觸角是寬大的扁板；住在沙泥底
function thenus(){
  const B = new Builder(), T = col('#9c7646'), D = col('#4a3018'), P = col('#caa86a');
  const speck = q => Math.sin(q.x * 91.7 + q.z * 57.3) * Math.sin(q.x * 43.1 - q.z * 77.9) > .5 ? .55 : 0;
  const paint = q => mixC(mixC(D, T, (q.y - .02) * 12), D, speck(q));
  // 頭胸甲：前寬後窄的扁平梯形
  B.add(loft([[0, .06, -.4, .001, .001], [0, .065, -.395, .48, .02], [0, .075, -.36, .52, .045], [0, .085, -.2, .5, .06], [0, .088, 0, .46, .062], [0, .082, .14, .42, .05], [0, .075, .19, .37, .035], [0, .07, .2, .001, .001]], 44, {flat: .75}), q => mixC(paint(q), P, clamp01((Math.abs(q.x) - .42) * 10)));
  for (let i = 0; i < 7; i++) B.add(ball(.022, .016, .03, 6), mixC(T, P, .4), {at: [0, .145, -.3 + i * .065]});   // 背中央一列小突起
  B.mirror(s => {
    for (let i = 0; i < 9; i++){ const z = -.33 + i * .055, x = s * (.5 - Math.max(0, z + .1) * .3); B.add(cone(v(x, .075, z), v(x + s * .06, .07, z - .03), .022, 5), P); }
    // 眼睛在前外角
    B.add(ball(.05, .03, .05, 10), mixC(T, D, .3), {at: [s * .47, .1, -.37]}); B.add(ball(.036, .036, .036, 12), EYE, {at: [s * .49, .125, -.38]});
    // 第二觸角：一節窄板加上寬大的扇板，前緣有齒
    B.add(plate(.12, 7, .02), q => mixC(T, P, (Math.hypot(q.x - s * .17, q.z + .48) - .08) * 16), {scale: [.9, 1, 1], at: [s * .17, .075, -.48], anim: [s * .12, .07, -.4, .04, s, 0]});
    B.add(plate(.2, 9, .025), q => mixC(paint(q), P, (Math.hypot(q.x - s * .24, q.z + .68) - .14) * 12), {scale: [1.15, 1, 1], at: [s * .24, .07, -.68], anim: [s * .12, .07, -.4, .05, s, 0]});
    B.add(tube([v(s * .03, .08, -.42), v(s * .04, .1, -.6), v(s * .06, .1, -.72)], .012, .005, 5, 6), D, {anim: [s * .03, .08, -.42, .15, s, 1]});   // 短短的第一觸角
    for (let i = 0; i < 4; i++) leg(B, s, -.12 + i * .1, -.16 + i * .16, .56, -.1, .022, D, P, i, .05, 'plain');   // 腳藏在扁平的身體下面
  });
  for (let i = 0; i < 5; i++){
    const z = .2 + i * .1, w = .4 - i * .032, y = .07 - i * .004;
    B.add(loft([[0, y, z, w * .92, .04], [0, y, z + .02, w * 1.02, .05], [0, y, z + .075, w, .05], [0, y, z + .105, w * .9, .04]], 28, {flat: .7}), q => q.z > z + .07 ? D : paint(q));
    B.mirror(s => B.add(cone(v(s * w * .95, y, z + .05), v(s * w * 1.18, y - .02, z + .1), .045, 5), P));
  }
  tailFan(B, .72, .05, .3, .26, T, P);
  return B.done(true);
}

// 紅斑瓢蟹 Carpilius maculatus：背甲光滑隆起、奶油底色上有 11 個大紅斑；大螯指尖深色；兩眼之間有四個小齒
function crab(){
  const B = new Builder(), Cr = col('#e2c58e'), Rd = col('#b3261a'), Dk = col('#24100a'), Rt = col('#c46a40');
  const SP = [[-.08, -.29, .035], [.08, -.29, .035], [-.2, -.2, .07], [.2, -.2, .07], [0, -.07, .085], [-.35, -.06, .075], [.35, -.06, .075], [-.11, .12, .072], [.11, .12, .072], [-.31, .13, .062], [.31, .13, .062]];
  const spot = q => SP.reduce((k, [x, z, rr]) => Math.max(k, clamp01(1 - (Math.hypot(q.x - x, q.z - z) - rr) / .008)), 0);
  const paint = q => mixC(mixC(mixC(Cr, Rt, clamp01((.3 - q.y) * 5) * .6), Rd, spot(q) * clamp01((q.y - .24) * 20)), Dk, clamp01((.17 - q.y) * 9));
  B.add(loft(dense([[0, .2, -.36, .001, .001], [0, .2, -.355, .16, .04], [0, .21, -.3, .32, .09], [0, .22, -.2, .45, .14], [0, .22, -.08, .52, .175], [0, .22, .04, .5, .18], [0, .215, .14, .44, .165], [0, .21, .24, .3, .12], [0, .2, .3, .14, .06], [0, .2, .305, .001, .001]], 56), 96, {flat: .4}), paint);   // 切細一點，紅斑才會圓
  B.mirror(s => {
    for (const x of [.03, .075]) B.add(cone(v(s * x, .25, -.345), v(s * (x + .01), .245, -.39), .022, 5), Rt);   // 額緣小齒
    B.add(ball(.05, .03, .04, 8), Rt, {at: [s * .14, .27, -.33]}); B.add(ball(.032, .032, .032, 10), EYE, {at: [s * .14, .3, -.345]});
    // 螯：粗短光滑，指尖深色
    const an = [s * .38, .2, -.2, .07, s * 1.5, 0];
    B.add(tube([v(s * .34, .18, -.16), v(s * .5, .22, -.26), v(s * .54, .22, -.4)], .07, .08, 9, 10), q => mixC(Rt, Cr, (q.y - .2) * 7), {anim: an});
    B.add(loft([[0, 0, -.2, .02, .02], [0, 0, -.18, .085, .075], [0, 0, -.08, .135, .11], [0, 0, .06, .14, .115], [0, 0, .17, .08, .07], [0, 0, .19, .001, .001]], 18), q => mixC(Cr, Rd, clamp01(Math.sin(q.x * 26 + 1) * Math.sin(q.z * 22) * 3 - 1.2) + clamp01((.22 - q.y) * 5) * .5), {rot: [0, s * .35, 0], at: [s * .48, .24, -.52], anim: an});
    for (const [dx, y] of [[-.04, .25], [.06, .2]]) B.add(tube([v(s * (.4 - dx), y, -.66), v(s * (.36 - dx * 1.4), y + .01, -.77), v(s * (.3 - dx * .4), y, -.85)], .055, .015, 8, 8), q => mixC(Rt, Dk, (-.69 - q.z) * 14), {anim: an});
    for (let i = 0; i < 4; i++) leg(B, s, -.06 + i * .1, -.2 + i * .26, .62 - Math.abs(i - 1.4) * .04, .17, .056, Rd, Rt, i, .14, 'plain');
  });
  return B.done(true);
}

// 黃疣海參 Holothuria hilla：圓筒狀、後端稍細，皮薄多皺，背上布滿奶油色的圓錐狀肉刺；腹面有幾列較長的黃色肉刺；口周圍一圈約 20 根黃色觸手
function seacuc(){
  const B = new Builder(), r = rand(21), Br = col('#5a2c12'), Gd = col('#a4622a'), Pk = col('#b05e3c'), Cm = col('#e6d09a'), Yl = col('#d4ac48');
  const sec = [[0, .15, -.82, .001, .001], [0, .15, -.8, .09, .08], [0, .16, -.7, .16, .14], [0, .165, -.3, .18, .16], [0, .16, .2, .165, .148], [0, .15, .6, .125, .112], [0, .14, .78, .07, .065], [0, .14, .8, .001, .001]];
  const D = dense(sec, 48);
  const paint = q => { const m = mixC(mixC(Br, Gd, .45 + .35 * Math.sin(q.z * 9 + Math.sin(q.x * 13) * 2)), Pk, clamp01((q.y - .24) * 4) * .3); return q.y < .08 ? mixC(m, Yl, .35) : m; };
  B.add(loft(D, 26, {flat: .5, bump: (a, u) => 1 + .05 * Math.sin(u * 44 + Math.cos(a) * 3) + .03 * Math.sin(a * 7 + u * 13)}), paint);
  const at = z => D.reduce((b, s) => Math.abs(s[2] - z) < Math.abs(b[2] - z) ? s : b);
  for (let i = 0; i < 95; i++){
    const z = -.68 + r() * 1.4, [, y, , rx, ry] = at(z), a = .3 + r() * 2.54, x = Math.cos(a) * rx * 1.02, yy = y + Math.sin(a) * ry * 1.02, L = .045 + r() * .04;
    B.add(cone(v(x * .98, yy - .004, z), v(x * (1 + L * 3), yy + L * Math.sin(a) * .9 + L * .3, z), .02 + r() * .01, 5), q => mixC(Gd, Cm, (q.y - yy) * 26 + .2));
  }
  for (let row = -1.5; row <= 1.5; row++) for (let i = 0; i < 20; i++){ const z = -.62 + i * .066, [, y, , rx, ry] = at(z); B.add(ball(.016, .02, .016, 5), Yl, {at: [row * rx * .32, y - ry * .5 - .01, z]}); }
  for (let i = 0; i < 20; i++){ const a = i / 20 * Math.PI * 2, x = Math.cos(a) * .065, y = .1 + Math.sin(a) * .05; B.add(tube([v(x, y, -.79), v(x * 1.5, y - .02, -.85), v(x * 1.9, y - .05, -.88)], .014, .01, 5, 4), Yl); B.add(ball(.018, .016, .018, 6), Yl, {at: [x * 1.95, y - .055, -.885]}); }
  return B.done(false);
}

// 康德鋸鱗魚 Myripristis kuntee：夜行性，大眼睛；身體上半部紅、下半部銀粉紅；頭後方有一條紅褐色的「肩帶」；尾鰭 V 形深叉
function soldier(){
  const B = new Builder(), red = col('#c42e18'), dred = col('#7a160a'), pink = col('#e8ae98'), bar = col('#3e1008'), cream = col('#eed8a4'), iris = col('#dcc68e');
  const body = [[-.7, .001, .001], [-.69, .04, .06], [-.62, .09, .17], [-.48, .13, .27], [-.28, .15, .32], [-.02, .145, .315], [.25, .12, .25], [.48, .075, .14], [.62, .045, .075], [.7, .035, .07]];
  const paint = q => { let c = mixC(red, pink, clamp01(.45 - q.y * 2.4)); c = mixC(c, dred, .25 * clamp01(Math.sin(q.z * 26 + Math.round(q.y * 18) * 1.6) * 3 - 2)); if (q.z > -.44 && q.z < -.37 && q.y > -.14) c = mixC(c, bar, .85); return c; };
  B.add(loft(dense(body.map(([z, a, b]) => [0, 0, z, a, b]), 60), 28), paint);
  const E = .7, fc = q => mixC(mixC(dred, red, .7), cream, clamp01((Math.abs(q.y) - .3) * 9) + clamp01((q.z - E - .3) * 6) * .4);
  // 背鰭硬棘部、軟條部、臀鰭、深叉的尾鰭
  for (const pts of [[[-.38, .25], [-.32, .44], [-.18, .4], [-.04, .3], [.04, .26], [-.1, .22]], [[.04, .26], [.14, .38], [.32, .34], [.46, .16], [.3, .18]], [[.08, -.25], [.2, -.4], [.4, -.3], [.46, -.12], [.3, -.18]], [[E - .05, .05], [E + .15, .18], [E + .42, .38], [E + .26, .08], [E + .22, 0], [E + .26, -.08], [E + .42, -.38], [E + .15, -.18], [E - .05, -.05]]]) for (const g of finShape(pts)) B.add(g, fc);
  B.mirror(s => {
    B.add(ball(.03, .112, .112, 16), iris, {at: [s * .11, .07, -.52]}); B.add(ball(.026, .085, .085, 14), EYE, {at: [s * .128, .07, -.522]});   // 大眼睛
    B.add(ball(.16, .008, .09, 12), q => mixC(pink, red, Math.abs(Math.sin(q.x * 50)) * .5), {rot: [0, s * .5, s * -.25], at: [s * .26, -.06, -.26]});
  });
  return B.done(false);
}

// 紅紫鸚哥魚 Scarus rubroviolaceus：頭部輪廓圓鈍陡峭；雌魚（初期相）紅褐到灰色，帶小黑點和不規則黑線，鰭偏紅；鸚鵡嘴狀的齒板被嘴唇蓋住一半以上
function parrot(){
  const B = new Builder(), rb = col('#7a3422'), gr = col('#6c5848'), dk = col('#1c100a'), belly = col('#b07258'), fin = col('#a03a2a'), cream = col('#e6d6a6');
  const body = [[-.84, .001, .001], [-.83, .05, .07], [-.74, .12, .19], [-.58, .185, .29], [-.32, .215, .345], [0, .205, .33], [.32, .15, .25], [.58, .085, .15], [.76, .055, .115], [.82, .045, .12]];
  const dots = q => Math.sin(q.z * 61 + q.y * 17) * Math.sin(q.y * 53 - q.z * 23) > .86, lines = q => Math.abs(Math.sin(q.z * 13 + Math.sin(q.y * 9) * 1.8 + q.y * 4)) > .975;
  const paint = q => dots(q) || lines(q) ? dk : mixC(mixC(rb, gr, .5 + .35 * Math.sin(q.z * 3.1 + q.y * 5)), belly, clamp01((-.1 - q.y) * 5) * .7);
  B.add(loft(dense(body.map(([z, a, b]) => [0, 0, z, a, b]), 64), 30), paint);
  B.add(ball(.13, .17, .19, 18), paint, {at: [0, .2, -.64]});   // 圓鈍陡峭的前額
  B.add(ball(.05, .036, .07, 14), cream, {at: [0, .02, -.85]}); B.add(ball(.045, .028, .06, 14), cream, {at: [0, -.05, -.835]});   // 上下齒板
  B.add(ball(.075, .05, .08, 14), rb, {at: [0, .04, -.82]}); B.add(ball(.07, .04, .07, 14), rb, {at: [0, -.07, -.81]});   // 蓋住齒板的嘴唇
  const edge = q => mixC(fin, dk, clamp01((Math.abs(q.y) - .36) * 7) * .7), E = .82;
  for (const pts of [[[-.42, .3], [-.32, .44], [0, .46], [.36, .4], [.56, .27], [.6, .12], [0, .24]], [[.08, -.26], [.2, -.43], [.46, -.34], [.56, -.12]], [[E - .08, .08], [E + .1, .24], [E + .4, .44], [E + .27, .16], [E + .24, 0], [E + .27, -.16], [E + .4, -.44], [E + .1, -.24], [E - .08, -.08]]]) for (const g of finShape(pts)) B.add(g, edge);
  B.mirror(s => {
    B.add(ball(.022, .058, .058, 14), col('#c8903a'), {at: [s * .165, .115, -.6]}); B.add(ball(.02, .034, .034, 12), EYE, {at: [s * .182, .115, -.605]});
    B.add(ball(.22, .009, .13, 12), q => mixC(fin, gr, clamp01((Math.abs(q.x) - .3) * 6)), {rot: [0, s * .5, s * -.25], at: [s * .34, -.05, -.2]});
  });
  return B.done(false);
}

// 銀口蠑螺 Turbo argyrostomus：殼綠褐色、肩角明顯、螺肋粗；殼口銀白；石灰質口蓋表面有細顆粒
function turban(){
  const B = new Builder(), turns = 3.4, N = 260, M = 30, P = [], I = [], C = [], A = col('#5a5628'), Lt = col('#968650'), D = col('#2c200c'), G = col('#6e7234');
  for (let i = 0; i <= N; i++){
    const th = (i / N - 1) * turns * Math.PI * 2, k = Math.exp(th * .118), R = .38 * k, r = .33 * k, cy = .92 - 1.1 * k + .4;
    for (let j = 0; j < M; j++){
      const a = j / M * Math.PI * 2, cord = Math.pow(Math.abs(Math.sin(a * 5.5)), .7), sh = 1 + .16 * Math.exp(-(((a - .95) / .32) ** 2)), kn = Math.pow(Math.max(0, Math.cos(th * 9)), 10) * Math.exp(-(((a - .95) / .16) ** 2)) * .12 * (k > .4 ? 1 : .3), q = r * (1 + .12 * cord) * sh * (1 + kn);
      P.push(Math.cos(th) * (R + Math.cos(a) * q), cy + Math.sin(a) * q, Math.sin(th) * (R + Math.cos(a) * q));
      const f = .5 + .5 * Math.sin(th * 6 + Math.sin(a * 2) * 1.6); C.push(mixC(mixC(mixC(mixC(A, G, .5 + .5 * Math.sin(a * 2 + th)), D, f > .74 ? .7 : 0), Lt, cord * .5 + kn * 4), D, (1 - cord) * .35));
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++){ const a = i * M + j, b = i * M + (j + 1) % M; I.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  B.add(g, (q, n, i) => C[i]);
  // 殼口的銀色唇緣與石灰質口蓋
  B.add(new THREE.TorusGeometry(.3, .035, 8, 32), col('#d6cfb0'), {at: [.38, .22, .03]});
  B.add(ball(.29, .06, .29, 22), q => mixC(col('#7a6a3e'), col('#d2c69c'), clamp01(Math.hypot(q.x - .38, q.y - .22) * 4 - .2) + .25 * Math.sin(q.x * 90) * Math.sin(q.y * 90)), {rot: [Math.PI / 2, 0, 0], at: [.38, .22, .03]});
  const o = B.done(false); o.rotateX(-.55); o.rotateZ(.35); o.scale(1.02, 1.02, 1.02); o.translate(0, .12, 0); return o;
}

// 由開放授權模型烘成的網格（見 scripts/bake_glb.py 與 NOTICE.md）
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function baked(d){
  const q = new Int16Array(b64(d.pos).buffer), c = b64(d.col), idx = new Uint16Array(b64(d.idx).buffer), n = q.length / 3, P = new Float32Array(n * 3), cs = [], t = new THREE.Color();
  for (let i = 0; i < n * 3; i++){ const k = i % 3; P[i] = d.lo[k] + (q[i] + 32768) / 65535 * (d.hi[k] - d.lo[k]); }
  for (let i = 0; i < n; i++){ t.setRGB(c[i * 3] / 255, c[i * 3 + 1] / 255, c[i * 3 + 2] / 255, THREE.SRGBColorSpace); t.b = Math.min(t.b, t.g * .8); const m = Math.max(t.r, t.g, t.b); if (m > .8) t.multiplyScalar(.8 / m); cs.push(t.clone()); }   // 壓掉藍色和太亮的白色
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals();
  return new Builder().add(g, (p, nn, i) => cs[i]).done(false);
}

// name 中文俗名、sci 學名、fact 抓到時顯示的一句介紹、home 棲地（圖鑑裡顯示）、where 只出現在礁石（reef）或沙地（sand），沒寫就兩邊都可以
export const SPECIES = {
  parrot:  {name: '紅紫鸚哥魚', sci: 'Scarus rubroviolaceus', fact: '晚上會停下來睡覺；很多鸚哥魚睡前會分泌黏液，把自己包成「睡袋」', home: '外礁斜坡的礁石與珊瑚區，水深約 1～36 公尺', pts: 8, size: 1.75, w: 0, rest: true, alt: .5, lean: .55, cocoon: true, where: 'reef', make: parrot, mat: {roughness: .38, anim: REST}, surf: 'fish'},   // w 為 0：不隨機抽，由 main.js 每隔一段路放一隻
  lobster: {name: '密毛龍蝦', sci: 'Panulirus penicillatus', fact: '白天躲在礁石縫，晚上才出來覓食；住在很淺的礁石區，沒有大螯', home: '浪大的淺礁與礁石縫，多在水深 4 公尺以內', pts: 5, size: 1, w: 2, walk: .12, where: 'reef', make: lobster, mat: {spots: .6, roughness: .42, anim: LIMB}},
  slipper: {name: '鱗突擬扇蝦', sci: 'Scyllarides squammosus', fact: '沒有長觸角，前面兩對扁扁的板子其實是觸角；背上滿是疣狀突起', home: '珊瑚礁與岩礁，水深約 7～70 公尺', pts: 4, size: 1.12, w: 1.8, where: 'reef', make: slipper, mat: {spots: .3, roughness: .62, bump: 1.4, anim: LIMB}},
  thenus:  {name: '琵琶蝦', sci: 'Thenus orientalis（東方扁蝦）', fact: '住在沙或泥質的海底，不住珊瑚礁；眼睛長在頭甲的兩側', home: '沙或泥質的海底，水深多在 10～50 公尺，不住在珊瑚礁上', pts: 4, size: 1.1, w: 1.6, where: 'sand', make: thenus, mat: {spots: .2, roughness: .7, bump: 1.2, anim: LIMB}},
  soldier: {name: '康德鋸鱗魚', sci: 'Myripristis kuntee', fact: '眼睛特別大，適合在暗處看東西；白天躲在礁洞，晚上才出來找食物', home: '珊瑚礁的洞穴與縫隙', pts: 3, size: 1.05, w: 2, swim: true, make: soldier, mat: {roughness: .35, anim: SWIM}, surf: 'fish'},
  grouper: {name: '橫帶石斑魚', sci: 'Epinephelus fasciatus', fact: '身上有 5～6 條紅色橫帶，背鰭棘之間的鰭膜尖端黑色；埋伏在礁石旁吃小蝦小蟹', home: '珊瑚礁、潟湖與礫石底，水深約 4 公尺起，常見於 15 公尺以深', pts: 3, size: 1.15, w: 2, swim: true, make: () => baked(akahata), mat: {roughness: .4, anim: SWIM}, surf: 'fish'},
  crab:    {name: '紅斑瓢蟹', sci: 'Carpilius maculatus', fact: '背甲上有 11 個紅斑；晚上出來找螺吃，用大螯把螺殼夾碎', home: '珊瑚礁與岩礁', pts: 2, size: .95, w: 3, where: 'reef', make: crab, mat: {spots: .2, roughness: .4, anim: LIMB}},
  seacuc:  {name: '黃疣海參', sci: 'Holothuria hilla', fact: '背上長滿奶油色的肉刺，嘴邊有一圈約 20 根黃色觸手', home: '沙地、礁石與珊瑚區，多在水深 30 公尺以內', pts: 2, size: 1, w: 2, walk: .03, make: seacuc, mat: {spots: .2, roughness: .55, bump: 1.4, anim: WORM}},
  turban:  {name: '銀口蠑螺', sci: 'Turbo argyrostomus', fact: '殼口是銀白色的；遇到危險就縮進殼裡，用石灰質的口蓋把門關上', home: '潮間帶與淺海的礁石', pts: 1, size: .82, w: 2.6, where: 'reef', make: turban, mat: {spots: .3, roughness: .6, bump: 1.6}},
};
export function initSpecies(){ for (const s of Object.values(SPECIES)){ s.geo = s.make(); s.material = surface(s.surf || 'shell', s.mat); } }
