import * as THREE from 'three';
import {Builder, loft, tube, ball, cone, v, col, mixC} from './build.js';
import {surface, LIMB, SWIM, WORM, REST} from './gfx.js';
import sGrouper from './skins/grouper.js';
import sSoldier from './skins/soldier.js';
import sParrot from './skins/parrot.js';
import sLobster from './skins/lobster.js';
import sSlipper from './skins/slipper.js';
import sThenus from './skins/thenus.js';
import sCrab from './skins/crab.js';
import sSeacuc from './skins/seacuc.js';
import sTurban from './skins/turban.js';
// 頭朝 -z（畫面上方），離地面 y = 0。尺寸單位約 10 公分，為了投影好認，刻意比真實比例大。
// 每種生物都照真實身形做成立體模型：身體的輪廓直接取自該物種的照片（scripts/photo_skin.py），
// 腳、螯、觸角、眼睛另外做成會動的立體零件；照片由上方或側面投影上去，當作表面花紋（來源見 NOTICE.md）。
// 每種生物的外觀與棲地依據見 物種考究.md。遊戲裡不能有藍光（手電筒辨識靠藍光），照片的藍色在著色器裡壓低。
const EYE = col('#0a0604');
const clamp01 = x => Math.min(1, Math.max(0, x));
const lin = (a, b, t) => a + (b - a) * clamp01(t);
const hex = c => new THREE.Color().setRGB(...c, THREE.SRGBColorSpace);

// 由上往下拍的照片（蝦蟹、海參）：照片的身體範圍對到模型的 z0～z0 + L，at(i) 給第 i 段剖面的中心與半寬
function frameTop(sk, z0, L){
  const Hm = L / (sk.t1 - sk.t0), Wm = Hm * sk.aspect, n = sk.prof.length - 1, ox = (sk.prof.reduce((a, p) => a + p[0], 0) / (n + 1) - .5) * Wm;
  return {L, z0, Wm, n, at: i => { const p = sk.prof[Math.max(0, Math.min(n, Math.round(i)))]; return {t: i / n, z: z0 + i / n * L, x: (p[0] - .5) * Wm - ox, rx: p[1] * Wm}; },
    near: z => Math.max(0, Math.min(n, Math.round((z - z0) / L * n))), proj: q => [.5 + (q.x + ox) / Wm, sk.t0 + (q.z - z0) / Hm]};
}
// 側面照（魚）：頭在左。照片的身體範圍對到 z0～z0 + L，身體中線放在 y = 0
function frameSide(sk, z0, L){
  const Wm = L / (sk.t1 - sk.t0), Hm = Wm / sk.aspect, n = sk.prof.length - 1, vm = sk.prof.reduce((a, p) => a + (p[0] + p[1]) / 2, 0) / (n + 1);
  return {L, z0, Wm, Hm, n, vm, at: i => { const p = sk.prof[i]; return {t: i / n, z: z0 + i / n * L, y: (vm - (p[0] + p[1]) / 2) * Hm, ry: (p[1] - p[0]) / 2 * Hm}; },
    proj: q => [sk.t0 + (q.z - z0) / Wm, vm - q.y / Hm]};
}
// 從照片輪廓放樣出身體；h(t, 半寬) 是每一段的高度，頭尾各補一個收口
function shellFromTop(F, h, {lift = .03, flat = .55, seg = 40, bump} = {}){
  const sec = [];
  for (let i = 0; i <= F.n; i++){ const a = F.at(i), ry = Math.max(.002, h(a.t, a.rx)); sec.push([a.x, lift + ry * (1 - flat), a.z, Math.max(.002, a.rx), ry]); }
  const f = sec[0], l = sec[sec.length - 1];
  sec.unshift([f[0], f[1], f[2] - .004, .001, .001]); sec.push([l[0], l[1], l[2] + .004, .001, .001]);
  return loft(sec, seg, {flat, bump});
}
function fishBody(F, thick, seg = 36){
  const sec = [];
  for (let i = 0; i <= F.n; i++){ const a = F.at(i), ry = Math.max(.003, a.ry); sec.push([0, a.y, a.z, ry * thick(a.t), ry]); }
  const f = sec[0], l = sec[sec.length - 1];
  sec.unshift([0, f[1], f[2] - .006, .001, .001]); sec.push([0, l[1], l[2] + .006, .001, .001]);
  return loft(sec, seg);
}
// 魚鰭：在身體中央放一片照片平面，依照片透明度剪出背鰭、臀鰭、尾鰭的真實形狀（藏在身體裡的部分看不到）
function finSheet(F, sk){
  const z0 = F.z0 - sk.t0 * F.Wm, z1 = z0 + F.Wm, y0 = F.vm * F.Hm, y1 = (F.vm - 1) * F.Hm, g = new THREE.PlaneGeometry(1, 1, 64, 16), p = g.attributes.position;
  for (let i = 0; i < p.count; i++){ const u = p.getX(i) + .5, w = .5 - p.getY(i); p.setXYZ(i, 0, lin(y0, y1, w), lin(z0, z1, u)); }
  g.computeVertexNormals(); return g;
}
// 步足：根部在 (±rx, y0, z0)、往外伸 reach、腳尖落在 zEnd；stripe 'band' 橫紋、'line' 縱紋、'plain' 漸層
function leg(B, s, rx, z0, zEnd, reach, y0, r, c1, c2, i, amp = .1, stripe = 'band'){
  const root = v(s * rx, y0, z0), g = tube([root, v(s * (rx + reach * .42), y0 + .16, z0 + (zEnd - z0) * .45), v(s * (rx + reach * .78), y0 + .02, z0 + (zEnd - z0) * .8), v(s * (rx + reach), .01, zEnd)], r, r * .35, 7, 14, u => 1 + .35 * Math.exp(-(((u - .36) / .05) ** 2)) + .3 * Math.exp(-(((u - .7) / .05) ** 2)));
  const paint = stripe === 'line' ? (q, n) => n.y > .5 ? c2 : c1 : stripe === 'plain' ? q => mixC(c1, c2, (Math.abs(q.x) - rx) / Math.max(.1, reach)) : q => Math.sin(Math.abs(q.x) * 34) > .35 ? c2 : c1;
  B.add(g, paint, {anim: [root.x, root.y, root.z, amp, i * 1.7 + (s > 0 ? 0 : 2), 0]});
}

// 密毛龍蝦 Panulirus penicillatus：頭胸甲與腹部取自照片；兩根比身體還長的粗壯第二觸角、細的第一觸角、眼上角、五對步足
function lobster(){
  const sk = sLobster, F = frameTop(sk, -.66, 2.06), B = new Builder(), D = col('#1c1e0b'), Rs = col('#7c4418'), G = col('#4a4d1f'), Y = col('#d8b445'), LG = col('#2a3212'), SP = col('#e4d29a');
  B.add(shellFromTop(F, (t, rx) => rx * (t < .5 ? .82 : .72) * (t > .86 ? lin(1, .16, (t - .86) / .06) : 1) * lin(.55, 1, t / .08), {lift: .05, flat: .4}), col('#3a3a18'), {photo: 1, proj: F.proj});
  const zf = F.z0 + .04;
  B.mirror(s => {
    B.add(tube([v(s * .08, .3, -.5), v(s * .1, .4, -.6), v(s * .09, .44, -.72)], .036, .006, 8, 8), q => mixC(G, Rs, (q.y - .33) * 6));   // 眼上角
    B.add(tube([v(s * .06, .26, -.56), v(s * .12, .3, -.63)], .025, .025, 6, 3), D); B.add(ball(.042, .042, .042, 14), EYE, {at: [s * .125, .31, -.645]});
    // 第二觸角：粗壯帶刺的基節，加上比身體還長的鞭
    const base = [s * .1, .18, zf, .03, s, 1];
    B.add(tube([v(s * .1, .18, zf + .04), v(s * .16, .2, zf - .1), v(s * .2, .23, zf - .26)], .075, .055, 10, 10, u => 1 + .12 * Math.sin(u * 19)), q => mixC(D, Rs, (q.y - .18) * 6), {anim: base});
    for (let i = 0; i < 9; i++){ const u = i / 9, x = s * (.1 + u * .1), z = zf + .02 - u * .26; B.add(cone(v(x, .25, z), v(x + s * .02 * (i % 3), .32, z - .04), .013), q => mixC(Rs, SP, (q.y - .26) * 14), {anim: base}); }
    B.add(tube([v(s * .2, .23, zf - .26), v(s * .36, .34, zf - .65), v(s * .72, .38, zf - 1.02), v(s * 1.2, .32, zf - 1.2), v(s * 1.62, .22, zf - 1.06)], .042, .006, 8, 40), q => mixC(Rs, D, .25 + .2 * Math.sin(Math.abs(q.x) * 3)), {anim: [s * .2, .23, zf - .26, .05, s, 1]});
    B.add(tube([v(s * .05, .2, zf), v(s * .08, .28, zf - .33), v(s * .2, .31, zf - .63)], .014, .004, 6, 12), mixC(D, Rs, .5), {anim: [s * .05, .2, zf, .12, s * 2, 1]});   // 第一觸角
    for (let i = 0; i < 5; i++){ const a = F.at(F.near(-.36 + i * .13)); leg(B, s, Math.abs(s * a.x + a.rx * .7), a.z, -.62 + i * .34, .58 + (i === 1 || i === 2 ? .1 : 0), .14, .034, LG, Y, i, .1, 'line'); }
  });
  return B.done(true);
}

// 鱗突擬扇蝦 Scyllarides squammosus：極寬扁的身體與前方兩對扇形觸角板都取自照片；四對步足藏在身體下
function slipper(){
  const sk = sSlipper, F = frameTop(sk, -1.0, 2.2), B = new Builder(), D = col('#4a2a12'), Pu = col('#6e2a2a');
  B.add(shellFromTop(F, (t, rx) => rx * lin(.16, .34, (t - .12) / .14) * lin(.4, 1, t / .05) * (t > .9 ? lin(1, .3, (t - .9) / .08) : 1), {lift: .04, flat: .6}), col('#7a5228'), {photo: 1, proj: F.proj});
  B.mirror(s => {
    const e = F.at(F.near(-.33)); B.add(ball(.04, .03, .04, 12), EYE, {at: [e.x + s * e.rx * .55, .17, e.z]});
    for (let i = 0; i < 4; i++){ const a = F.at(F.near(-.2 + i * .13)); leg(B, s, a.rx * .55, a.z, a.z + .08 + i * .04, a.rx * .55 + .12, .02, .03, D, Pu, i, .06, 'plain'); }
  });
  return B.done(true);
}

// 琵琶蝦（東方扁蝦）Thenus orientalis：全身極扁，輪廓與花紋取自照片；眼睛在頭胸甲兩側的前角
function thenus(){
  const sk = sThenus, F = frameTop(sk, -.92, 1.86), B = new Builder(), D = col('#4a3018'), P = col('#caa86a');
  B.add(shellFromTop(F, (t, rx) => rx * lin(.12, .2, (t - .12) / .14) * lin(.4, 1, t / .05) * (t > .9 ? lin(1, .35, (t - .9) / .08) : 1), {lift: .03, flat: .7}), col('#9c7646'), {photo: 1, proj: F.proj});
  B.mirror(s => {
    const e = F.at(F.near(-.4)); B.add(ball(.038, .038, .038, 12), EYE, {at: [e.x + s * e.rx * .97, .1, e.z]}); B.add(ball(.05, .03, .05, 10), mixC(P, D, .4), {at: [e.x + s * e.rx * .95, .08, e.z]});
    for (let i = 0; i < 4; i++){ const a = F.at(F.near(-.12 + i * .1)); leg(B, s, a.rx * .5, a.z, a.z + .06 + i * .04, a.rx * .5 + .08, -.03, .02, D, P, i, .05, 'plain'); }
  });
  return B.done(true);
}

// 紅斑瓢蟹 Carpilius maculatus：光滑隆起的背甲貼上照片（11 個紅斑）；粗短的大螯、四對步足、眼睛
function crab(){
  const B = new Builder(), Pk = col('#c07a7c'), Cr = col('#e6cfb4'), Dk = col('#24100a'), Rd = col('#a84a46');
  const proj = q => [.065 + (q.x + .52) / 1.04 * .8, .32 + (q.z + .36) / .665 * .62];   // 照片裡背甲的範圍（貼圖座標）對到模型的背甲
  const sec = [[0, .2, -.36, .001, .001], [0, .2, -.355, .16, .04], [0, .21, -.3, .32, .09], [0, .22, -.2, .45, .14], [0, .22, -.08, .52, .175], [0, .22, .04, .5, .18], [0, .215, .14, .44, .165], [0, .21, .24, .3, .12], [0, .2, .3, .14, .06], [0, .2, .305, .001, .001]];
  const dense = [];
  for (let q = 0; q <= 48; q++){ const u = q / 48 * (sec.length - 1), i = Math.min(sec.length - 2, Math.floor(u)), t = u - i, s = t * t * (3 - 2 * t); dense.push(sec[i].map((a, k) => a + (sec[i + 1][k] - a) * s)); }
  B.add(loft(dense, 72, {flat: .4}), Pk, {photo: 1, proj});
  B.mirror(s => {
    B.add(ball(.05, .03, .04, 10), Pk, {at: [s * .14, .27, -.33]}); B.add(ball(.032, .032, .032, 12), EYE, {at: [s * .14, .3, -.345]});
    const an = [s * .38, .2, -.2, .07, s * 1.5, 0];
    B.add(tube([v(s * .34, .18, -.16), v(s * .5, .22, -.26), v(s * .54, .22, -.4)], .07, .08, 10, 12), q => mixC(Pk, Cr, (q.y - .2) * 7), {anim: an});
    B.add(loft([[0, 0, -.2, .02, .02], [0, 0, -.18, .085, .075], [0, 0, -.08, .135, .11], [0, 0, .06, .14, .115], [0, 0, .17, .08, .07], [0, 0, .19, .001, .001]], 22), q => mixC(Cr, Pk, clamp01((q.y - .2) * 6) + .3), {rot: [0, s * .35, 0], at: [s * .48, .24, -.52], anim: an});
    for (const [dx, y] of [[-.04, .25], [.06, .2]]) B.add(tube([v(s * (.4 - dx), y, -.66), v(s * (.36 - dx * 1.4), y + .01, -.77), v(s * (.3 - dx * .4), y, -.85)], .055, .015, 9, 10), q => mixC(Pk, Dk, (-.69 - q.z) * 14), {anim: an});
    for (let i = 0; i < 4; i++) leg(B, s, .17, -.06 + i * .1, -.2 + i * .26, .45 - Math.abs(i - 1.4) * .04, .17, .056, Rd, Pk, i, .14, 'plain');
  });
  return B.done(true);
}

// 黃疣海參 Holothuria hilla：圓筒狀身體的輪廓與花紋取自照片；身體兩側一排排奶油色圓錐肉刺，嘴邊一圈黃色觸手
function seacuc(){
  const sk = sSeacuc, F = frameTop(sk, -.9, 1.8), B = new Builder(), Cm = col('#e6d09a'), Yl = col('#d4ac48'), Br = col('#6a4022');
  B.add(shellFromTop(F, (t, rx) => rx * .95 * lin(.5, 1, t / .05) * lin(1, .6, (t - .92) / .08), {lift: .01, flat: .45, seg: 30, bump: (a, u) => 1 + .04 * Math.sin(u * 60 + Math.cos(a) * 3)}), Br, {photo: 1, proj: F.proj});
  for (let i = 0; i <= F.n; i += 2) for (const s of [-1, 1]){
    const a = F.at(i), x = a.x + s * a.rx * .96, y = .01 + a.rx * .95 * .55, L = .05 + .03 * Math.sin(i * 2.3);
    B.add(cone(v(x, y, a.z), v(x + s * L, y + L * .5, a.z + .01), .02, 5), q => mixC(Br, Cm, (Math.abs(q.x - a.x) - a.rx) * 20 + .3));
  }
  const h = F.at(0);
  for (let i = 0; i < 20; i++){ const w = i / 20 * Math.PI * 2, x = h.x + Math.cos(w) * .06, y = .1 + Math.sin(w) * .05; B.add(tube([v(x, y, h.z + .01), v(x + Math.cos(w) * .04, y - .02, h.z - .05), v(x + Math.cos(w) * .07, y - .05, h.z - .08)], .014, .01, 5, 4), Yl); }
  return B.done(false);
}

// 銀口蠑螺 Turbo argyrostomus：殼的側面輪廓取自照片，繞中軸轉一圈做成立體的殼；殼斜躺在伸出的腳上，前面一對觸角
function turban(){
  const sk = sTurban, B = new Builder(), Hs = 1.1, F = frameTop(sk, 0, Hs);   // 照片由上（殼頂）到下（殼底），這裡把 z 當作「離殼頂的距離」
  const sec = [];
  for (let i = 0; i <= F.n; i++){ const a = F.at(i); sec.push([a.x, Hs - (a.z - F.z0), 0, Math.max(.004, a.rx), Math.max(.004, a.rx)]); }
  const f = sec[0], l = sec[sec.length - 1]; sec.unshift([f[0], f[1] + .004, 0, .001, .001]); sec.push([l[0], l[1] - .004, 0, .001, .001]);
  B.add(loft(sec, 48, {axis: 'y'}), col('#6e7234'), {photo: 1, proj: q => F.proj({x: q.x, z: F.z0 + Hs - q.y}), rot: [.85, 0, 0], at: [0, .1, .02]});
  const Ft = col('#5e5038'), Fl = col('#8a7a58');
  B.add(ball(.3, .08, .46, 24), q => mixC(Ft, Fl, (q.y - .02) * 6), {at: [0, .06, -.04]});
  B.mirror(s => B.add(tube([v(s * .09, .1, -.45), v(s * .14, .15, -.6), v(s * .2, .16, -.7)], .022, .006, 6, 8), Fl, {anim: [s * .09, .1, -.45, .15, s, 1]}));
  return B.done(true);
}

// 魚：身體依照片的側面輪廓放樣（厚度照該物種的體型），背鰭、臀鰭、尾鰭用照片剪出真實形狀，尾巴會擺
function fish(sk, total, thick){
  const L = total * (sk.t1 - sk.t0), F = frameSide(sk, -total / 2 + sk.t0 * total, L), B = new Builder();
  B.add(fishBody(F, thick), hex(sk.color), {photo: 1, proj: F.proj});
  B.add(finSheet(F, sk), hex(sk.color), {photo: 2, proj: F.proj});
  return B.done(false);
}
// 康德鋸鱗魚：側扁、體高；橫帶石斑魚：較圓胖；紅紫鸚哥魚：厚實
const soldier = () => fish(sSoldier, 1.9, t => lin(.5, .42, t) * lin(1, .55, (t - .75) / .25));
const grouper = () => fish(sGrouper, 2.1, t => lin(.62, .5, t) * lin(1, .55, (t - .75) / .25));
const parrot = () => fish(sParrot, 2.3, t => lin(.62, .52, t) * lin(1, .55, (t - .75) / .25));

function photo(src){ const t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// name 中文俗名、sci 學名、fact 抓到時顯示的一句介紹、where 只出現在礁石（reef）或沙地（sand），沒寫就兩邊都可以；skin 是表皮照片
export const SPECIES = {
  parrot:  {name: '紅紫鸚哥魚', sci: 'Scarus rubroviolaceus', fact: '晚上會停下來睡覺；很多鸚哥魚睡前會分泌黏液，把自己包成「睡袋」', pts: 8, size: 1.6, w: 0, rest: true, alt: .5, lean: .6, cocoon: true, where: 'reef', make: parrot, skin: sParrot, mat: {roughness: .4, anim: REST}},   // w 為 0：不隨機抽，由 main.js 每隔一段路放一隻
  lobster: {name: '密毛龍蝦', sci: 'Panulirus penicillatus', fact: '白天躲在礁石縫，晚上才出來覓食；住在很淺的礁石區，沒有大螯', pts: 5, size: 1, w: 2, walk: .12, where: 'reef', make: lobster, skin: sLobster, mat: {roughness: .42, anim: LIMB}},
  slipper: {name: '鱗突擬扇蝦', sci: 'Scyllarides squammosus', fact: '沒有長觸角，前面兩對扁扁的板子其實是觸角；背上滿是疣狀突起', pts: 4, size: 1.05, w: 1.8, where: 'reef', make: slipper, skin: sSlipper, mat: {roughness: .62, anim: LIMB}},
  thenus:  {name: '琵琶蝦', sci: 'Thenus orientalis（東方扁蝦）', fact: '住在沙或泥質的海底，不住珊瑚礁；眼睛長在頭甲的兩側', pts: 4, size: 1.1, w: 1.6, where: 'sand', make: thenus, skin: sThenus, mat: {roughness: .7, anim: LIMB}},
  soldier: {name: '康德鋸鱗魚', sci: 'Myripristis kuntee', fact: '眼睛特別大，適合在暗處看東西；白天躲在礁洞，晚上才出來找食物', pts: 3, size: 1, w: 2, swim: true, lean: .6, make: soldier, skin: sSoldier, mat: {roughness: .35, anim: SWIM}},
  grouper: {name: '橫帶石斑魚', sci: 'Epinephelus fasciatus', fact: '身上有 5～6 條紅色橫帶，背鰭棘之間的鰭膜尖端黑色；埋伏在礁石旁吃小蝦小蟹', pts: 3, size: 1.05, w: 2, swim: true, lean: .6, make: grouper, skin: sGrouper, mat: {roughness: .4, anim: SWIM}},
  crab:    {name: '紅斑瓢蟹', sci: 'Carpilius maculatus', fact: '背甲上有 11 個紅斑；晚上出來找螺吃，用大螯把螺殼夾碎', pts: 2, size: .95, w: 3, where: 'reef', make: crab, skin: sCrab, mat: {roughness: .35, anim: LIMB}},
  seacuc:  {name: '黃疣海參', sci: 'Holothuria hilla', fact: '背上長滿奶油色的肉刺，嘴邊有一圈約 20 根黃色觸手', pts: 2, size: 1, w: 2, walk: .03, make: seacuc, skin: sSeacuc, mat: {roughness: .55, anim: WORM}},
  turban:  {name: '銀口蠑螺', sci: 'Turbo argyrostomus', fact: '殼口是銀白色的；遇到危險就縮進殼裡，用石灰質的口蓋把門關上', pts: 1, size: .8, w: 2.6, where: 'reef', make: turban, skin: sTurban, mat: {roughness: .55, anim: LIMB}},
};
export function initSpecies(){ for (const s of Object.values(SPECIES)){ s.geo = s.make(); s.material = surface('skin', {...s.mat, map: photo(s.skin.tex), side: THREE.DoubleSide}); } }
