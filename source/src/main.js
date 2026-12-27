import * as THREE from 'three';
import {VW, VH, GW, GH, CS, FRAME, RING, INSET, setAspect, clamp, smooth, clock, sleep, tickClock} from './coords.js';
import {Detector, LIN, pct, median, solveH, applyH} from './detector.js';
import {SimCam} from './sim.js';
import {View} from './view.js';
import {Reef, height, rocky} from './reef.js';
import {SPECIES, initSpecies} from './creatures.js';
import {openGallery, isGalleryOpen} from './gallery.js';
import {time} from './gfx.js';
import * as snd from './sound.js';
import * as rec from './rec.js';

const $ = id => document.getElementById(id);
const FONT = '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const set = Object.assign({len: 90, snd: true, cam: '', sens: 5, max: 13}, load('nd-set', {}));
if (!(set.v >= 2)){ set.v = 2; if (set.max === 11) set.max = 13; }   // 舊的預設 11 可能已存在瀏覽器裡，換成新的預設
const best = load('nd-best', {});
const HOLD = 1, SPEED = .78, CARD = 5000;   // 照滿 1 秒抓到；每秒前游的距離（一格約 10 公分）；抓到後介紹卡顯示幾毫秒

const det = new Detector(); det.sens = set.sens;
const view = new View($('c')); initSpecies(); const reef = new Reef(view.world);
let state = 'menu', mode = 'mouse', T = 0, scroll = 0, spots = [], buttons = [], note = null, pattern = null, roll = 0;
let card = null, mobs = [], pops = [], bag = {}, score = 0, remain = 0, intro = 0, result = null, wallToCam = null;
const pointers = new Map();
const say = m => { note = {m, t: clock.t}; };

// ---------- 生物 ----------
const WEIGHT = Object.entries(SPECIES).flatMap(([k, s]) => Array(Math.round(s.w * 5)).fill(k));
let lastKind = '', nextBig = 0;   // nextBig：游到這個距離就放一隻大鸚哥魚，每回合都遇得到，但不多
// 棲地：where 為 'sand' 只放在中間的沙溝，'reef' 只放在礁石上（例如琵琶蝦住沙泥底、龍蝦躲礁石縫）
const fits = (K, x, z) => K.where === 'sand' ? rocky(x, z) < .15 : K.where === 'reef' ? rocky(x, z) > .45 : true;
let cocoon = null;   // 鸚哥魚睡覺時分泌的黏液「睡袋」：淡淡的一層光暈
function populate(z0, z1){
  const out = [];
  for (let i = 0; i < 4; i++){
    const z = z0 + (z1 - z0) * (i + .2 + Math.random() * .6) / 4; let kind, x = 0, ok = false;
    for (let k = 0; k < 6 && !ok; k++){
      if (!i && !k && -z0 >= nextBig) kind = 'parrot'; else do kind = WEIGHT[Math.floor(Math.random() * WEIGHT.length)]; while (kind === lastKind);
      const K = SPECIES[kind]; let fit = null;
      for (let t = 0; t < 24; t++){ const tx = (Math.random() - .5) * 2 * (view.halfW - 1.7); if (!fits(K, tx, z)) continue; fit ??= tx; if (mobs.every(m => Math.hypot(m.o.position.x - tx, m.o.position.z - z) > 2.6)){ fit = tx; break; } }
      if (fit !== null){ x = fit; ok = true; }
    }
    if (!ok) continue;   // 這一段找不到合適的棲地就空著
    if (kind === 'parrot') nextBig = -z0 + 19 + Math.random() * 11; lastKind = kind;
    const K = SPECIES[kind], o = new THREE.Mesh(K.geo, K.material); o.castShadow = o.receiveShadow = true; o.scale.setScalar(K.size); o.frustumCulled = true; view.world.add(o);
    if (K.cocoon){ cocoon ||= new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16).scale(.34, .4, 1.12).translate(0, 0, .12), new THREE.MeshBasicMaterial({color: 0x3a321c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})); o.add(cocoon.clone()); }
    const m = {kind, K, o, prog: 0, dir: Math.random() < .5 ? -1 : 1, yaw: Math.random() * 6.283, seed: Math.random() * 9, alt: K.swim ? (K.alt || 1.1) + Math.random() * .6 : K.rest ? K.alt : 0}; o.position.set(x, 0, z); place(m); mobs.push(m); out.push({x, z, r: K.swim ? .6 : 1.45});
  }
  return out;
}
const groundAt = (x, z) => Math.max(height(x, z), (height(x + .3, z) + height(x - .3, z) + height(x, z + .3) + height(x, z - .3)) / 4);
function place(m){
  const {o, K} = m, p = o.position; p.y = groundAt(p.x, p.z) + (m.alt || .02);
  o.rotation.set(0, m.yaw, 0, 'YXZ');
  if (K.swim || K.rest) o.rotation.z = (K.lean || .5) + Math.sin(T * (K.rest ? .3 : .9) + m.seed) * (K.rest ? .05 : .18);   // 魚微微側身，從上面才看得到體側花紋；睡覺的魚幾乎不動
  else { o.rotation.x = clamp((height(p.x + Math.sin(m.yaw) * .5, p.z + Math.cos(m.yaw) * .5) - height(p.x - Math.sin(m.yaw) * .5, p.z - Math.cos(m.yaw) * .5)) * -.7, -.45, .45); }
}
function moveMob(m, dt){
  const p = m.o.position;
  if (m.kind === 'crab'){
    if (Math.sin(T * .7 + m.seed * 5) > -.2){ const s = .32 * dt * m.dir; p.x += Math.cos(m.yaw) * s; p.z -= Math.sin(m.yaw) * s; }
    if (Math.abs(p.x) > view.halfW - 1.4) m.dir = -Math.sign(p.x * Math.cos(m.yaw)) || 1;
    place(m);
  } else if (m.K.swim){
    m.yaw += Math.sin(T * .5 + m.seed) * .25 * dt; if (Math.abs(p.x) > view.halfW - 1.8){ const want = p.x > 0 ? Math.PI / 2 : -Math.PI / 2; m.yaw += Math.sin(want - m.yaw) * 1.6 * dt; }
    p.x -= Math.sin(m.yaw) * .55 * dt; p.z -= Math.cos(m.yaw) * .55 * dt; place(m);
  } else if (m.K.walk){   // 龍蝦、海參晚上出來慢慢爬，不會離開自己的棲地
    m.yaw += Math.sin(T * .3 + m.seed) * .3 * dt; if (Math.abs(p.x) > view.halfW - 1.6){ const want = p.x > 0 ? Math.PI / 2 : -Math.PI / 2; m.yaw += Math.sin(want - m.yaw) * 1.2 * dt; }
    const s = Math.sin(T * .6 + m.seed * 3) > -.3 ? m.K.walk * dt : 0, nx = p.x - Math.sin(m.yaw) * s, nz = p.z - Math.cos(m.yaw) * s;
    if (fits(m.K, nx, nz)){ p.x = nx; p.z = nz; } else m.yaw += 1.5 * dt;
    place(m); if (m.prog > .02) m.o.rotation.z = Math.sin(T * 40) * .03;
  } else if (m.prog > .02) m.o.rotation.z = Math.sin(T * 40) * .03;
}
const removeMob = m => view.world.remove(m.o);
const wp = new THREE.Vector3();
const screenOf = m => { wp.copy(m.o.position); wp.y += .2; wp.z += view.world.position.z; return view.project(wp); };

// 抓到時的氣泡
const BUB = 90, bubP = new Float32Array(BUB * 3).fill(-99), bubV = new Float32Array(BUB * 2); let bubI = 0;
const bubG = new THREE.BufferGeometry(); bubG.setAttribute('position', new THREE.BufferAttribute(bubP, 3));
const bubbles = new THREE.Points(bubG, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = (10. + 10. * fract(position.x * 9.)) * 14. / -q.z; }', fragmentShader: 'void main(){ float d = length(gl_PointCoord - .5) * 2.; float r = smoothstep(1., .86, d) * smoothstep(.55, .95, d) + smoothstep(.22, .0, length(gl_PointCoord - vec2(.34, .32))); gl_FragColor = vec4(vec3(.95, .9, .75) * r * .8, 1.); }'})); bubbles.frustumCulled = false; view.scene.add(bubbles);
function burst(x, y, z){ for (let i = 0; i < 9; i++){ const k = bubI++ % BUB; bubP.set([x + (Math.random() - .5) * .8, y + Math.random() * .4, z + (Math.random() - .5) * .8], k * 3); bubV[k * 2] = 1.4 + Math.random() * 2; bubV[k * 2 + 1] = Math.random() * 6; } }

// ---------- 光圈來源 ----------
// 遊戲只認得「光圈清單」；要換成紅外線鏡頭等其他偵測方式，只需換掉這裡
// 遊戲光圈固定大小（半徑占畫面寬度的百分比），手電筒只決定位置。只有曝光鎖不住的鏡頭例外：畫面要縮在手電筒光圈裡面才認得準，固定大小就變成上限
const fixedSize = s => { const m = VW * set.max / 100; if (mode === 'cam' || mode === 'sim' ? det.fixed : true) return {...s, rx: m, ry: m, ang: 0}; const k = Math.min(1, m / Math.max(s.rx, s.ry)); return {...s, rx: s.rx * k, ry: s.ry * k}; };
const lights = () => [...pointers.values()].map(p => ({x: p.x / innerWidth * VW, y: p.y / innerHeight * VH, r: p.r ?? 150 * view.k, k: p.k}));
function torchSpots(){
  if (state === 'menu') return [0, 1].map(i => ({id: 'd' + i, x: VW * (.5 + .4 * Math.sin(T * .23 + i * 3)), y: VH * (.3 + .2 * Math.sin(T * .31 + i * 1.7)), rx: 270 * view.k, ry: 270 * view.k, ang: 0}));
  if (state === 'calib' || state === 'torch') return [];
  if (mode === 'mouse') return lights().slice(-1).map((p, i) => ({id: 'p' + i, x: p.x, y: p.y, rx: p.r * 1.15, ry: p.r * 1.15, ang: 0})).map(fixedSize);
  // 曝光鎖不住時，畫面縮在光圈內側，留一圈純手電筒光給鏡頭看
  const k = .88;
  // 鏡頭看到的是一段時間以前的光，畫面投出去又要一點時間：照目前的速度往前推一部分（實測推滿反而常衝過頭）。動得很慢時不推，免得手抖被放大
  // 已經有一個光圈正被看到時，第二個要連續看到幾次才算數，免得揮動時碎成兩塊亂跳；真的有第二支手電筒只會晚約 0.15 秒
  const now = Math.max(...det.tracks.map(q => q.seen)), sure = tr => tr.hits > (det.tracks.some(q => q !== tr && q.seen === now && q.born < tr.born) ? 6 : 1);
  return det.tracks.filter(sure).map(tr => ({id: tr.id, ...ahead(tr), rx: Math.max(60, tr.rx * k), ry: Math.max(60, tr.ry * k), ang: tr.ang, blank: tr.probe > 0})).map(fixedSize);
}
function ahead(tr){ const lead = (Math.min(clock.t - tr.seen, 80) + det.lat * .45) * smooth(.06, .24, Math.hypot(tr.vx, tr.vy) * clamp(110 / tr.mr, .4, 1)), dx = tr.vx * lead, dy = tr.vy * lead, m = Math.min(1, 420 / (Math.hypot(dx, dy) + 1)); return {x: clamp(tr.mx + dx * m, 0, VW), y: clamp(tr.my + dy * m, 0, VH)}; }
function lit(x, y){
  return spots.some(s => { if (s.alpha < .5 && !s.blank) return false; const c = Math.cos(s.ang), n = Math.sin(s.ang), dx = x - s.x, dy = y - s.y; return ((dx * c + dy * n) / s.rx) ** 2 + ((-dx * n + dy * c) / s.ry) ** 2 < .9; });
}

// ---------- 每一格 ----------
function update(dt){
  T += dt; time.value = T;
  for (const s of torchSpots()){
    const o = spots.find(q => q.id === s.id); if (!o){ spots.push({...s, alpha: 0, seen: clock.t}); continue; }
    const k = mode === 'mouse' && state !== 'menu' ? 1 : 1 - Math.exp(-dt * 60); o.seen = clock.t; o.blank = s.blank; o.ang = s.ang; for (const f of ['x', 'y', 'rx', 'ry']) o[f] += (s[f] - o[f]) * k;
  }
  for (const s of spots) s.alpha = clamp(s.alpha + (s.seen === clock.t ? dt : -dt) * 10, 0, 1); spots = spots.filter(s => s.alpha > 0 || s.seen === clock.t);
  if (state === 'calib' || state === 'torch') return;
  // 一直往前游，身體隨浪輕輕搖
  scroll += SPEED * dt * (state === 'play' ? 1 : .55); view.world.position.z = scroll; view.snow.material.uniforms.uZ.value = scroll;
  roll = Math.sin(T * .55) * .012 + Math.sin(T * .31 + 1) * .01; view.cam.position.x = Math.sin(T * .43) * .16;
  reef.update(scroll, populate);
  for (const b of buttons){ const q = Math.min(view.k, 1.9), bx = VW / 2 + (b.x - .5) * VW * q, by = VH / 2 + (b.y - .5) * VH * q;   // 圈圈中間投全黑，要在那裡真的量到光才算；自己投的畫面不會讓它前進
    b.prog = lit(bx, by) && (mode === 'mouse' || det.litCells(bx, by, (b.r - 36) * q) >= 4) ? b.prog + dt / 1.1 : Math.max(0, b.prog - dt * 2); if (b.prog >= 1){ b.act(); return; } }
  if (state === 'play'){ if (intro > 0) intro -= dt; else { remain -= dt; if (remain <= 0) endRound(); } }
  const active = state === 'play' && intro <= 0;
  for (const m of mobs){
    if (m.caught){   // 被撈起：往鏡頭方向浮上來、轉一圈消失
      m.caught += dt; const k = m.caught / .9, p = m.o.position; p.y += dt * (2 + 7 * k); p.z -= SPEED * dt; m.o.rotation.y += dt * 5; m.o.scale.setScalar(m.K.size * (1 + .5 * k) * (1 - smooth(.6, 1, k))); if (k >= 1) m.gone = true; continue;
    }
    moveMob(m, dt); if (m.o.position.z + scroll > 10.5){ m.gone = true; continue; }
    if (!active){ m.prog = 0; continue; }
    [m.sx, m.sy] = screenOf(m); const was = m.prog;
    m.prog = lit(m.sx, m.sy) ? m.prog + dt / HOLD : Math.max(0, m.prog - dt * 1.6); if (!was && m.prog) snd.tick(m.sx / VW * 2 - 1);
    if (m.prog >= 1){ m.caught = .001; m.o.castShadow = false; score += m.K.pts; bag[m.K.name] = (bag[m.K.name] || 0) + 1; pops.push({x: m.sx, y: m.sy, s: `${m.K.name} +${m.K.pts}`, t: 0}); card = {K: m.K, t: clock.t}; burst(m.o.position.x, m.o.position.y + .3, m.o.position.z + scroll); snd.caught(m.K.pts, m.sx / VW * 2 - 1); }
  }
  for (const m of mobs) if (m.gone) removeMob(m); mobs = mobs.filter(m => !m.gone);
  for (const p of pops) p.t += dt * .8; pops = pops.filter(p => p.t < 1);
  for (let i = 0; i < BUB; i++) if (bubP[i * 3 + 1] > -50){ bubP[i * 3 + 1] += bubV[i * 2] * dt; bubP[i * 3] += Math.sin(T * 6 + bubV[i * 2 + 1]) * .4 * dt; if (bubP[i * 3 + 1] > 10) bubP[i * 3 + 1] = -99; } bubG.attributes.position.needsUpdate = true;
}

// ---------- HUD（永遠看得到，刻意壓暗） ----------
function text(g, s, x, y, size, col, align = 'center', w = 700){ g.font = `${w} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y); }
function arc(g, x, y, r, k, col, w){ g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k)); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); }
let hudKey = '', painted = {p: null, t: 0};   // painted：校正圖樣真正畫出來的時間，量延遲用
function drawHud(){
  const live = mobs.some(m => m.prog > .02 && !m.caught) || pops.length || buttons.length || (card && clock.t - card.t < CARD);
  const key = [state, mode, score, Math.ceil(remain * 2), intro > 0 && Math.ceil(Math.min(intro, .6) * 30), note && clock.t - note.t < 2500 && note.m, det.fixed, JSON.stringify(pattern)].join(); if (!live && key === hudKey) return; hudKey = live ? '' : key;
  const g = view.hud, W = view.hudC.width, q = Math.min(view.k, 1.9), row = 74 * q; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, view.hudC.height); g.setTransform(W / VW, 0, 0, W / VW, 0, 0); g.globalAlpha = 1; view.hudT.needsUpdate = true;
  if (state === 'calib'){ g.fillStyle = '#000'; g.fillRect(0, 0, VW, VH); if (painted.p !== pattern) painted = {p: pattern, t: clock.t}; if (pattern?.fill){ const m = CS * INSET; g.fillStyle = `rgb(${pattern.fill})`; g.fillRect(m, m, VW - 2 * m, VH - 2 * m); } }
  if (state === 'calib' && pattern?.full){ g.fillStyle = '#fff'; g.fillRect(0, 0, VW, VH); }   // 整張全白，手動點角時邊界最清楚
  else if (mode !== 'mouse' && state !== 'menu' && !det.fixed){ const f = FRAME / 2;   // 灰框只給鎖不住曝光的鏡頭當亮度基準；鎖得住就不顯示
    RING.forEach((v, i) => { g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = f; g.strokeRect(f * (i + .5), f * (i + .5), VW - f * (2 * i + 1), VH - f * (2 * i + 1)); }); }
  if (state === 'calib'){
    if (pattern?.dot){ g.beginPath(); g.arc(pattern.dot[0] * VW, pattern.dot[1] * VH, 46, 0, 7); g.fillStyle = '#fff'; g.fill(); }
    pattern?.msg?.forEach((m, i) => text(g, m, VW / 2, VH / 2 - 40 + i * 76, i ? 36 : 58, '#d8d0b4')); return;
  }
  if (state === 'play'){
    if (intro > 0){ g.globalAlpha = Math.min(1, intro / .6);   // 淡出：大字突然消失，會被誤認成一瞬間的光
      text(g, '臺灣珊瑚礁淺海・夜間浮潛', VW / 2, VH * .42 - 110 * q, 36 * q, '#a39a74'); text(g, '往前游', VW / 2, VH * .42, 96 * q, '#e6dcb8', 'center', 900); text(g, '用光照住生物 1 秒，就抓到了', VW / 2, VH * .42 + 110 * q, 42 * q, '#b3a981'); g.globalAlpha = 1; }
    text(g, String(Math.max(0, Math.ceil(remain))), VW / 2, row, 48 * q, remain < 10 ? '#d8603a' : '#8b8466'); text(g, `${score} 分`, VW - 64, row, 48 * q, '#b3a981', 'right');
  }
  if (state === 'torch' && pattern){ text(g, pattern.a, VW / 2, VH * .1, 54, '#d8d0b4'); text(g, pattern.b, VW / 2, VH * .185, 32, '#8f8a76'); g.fillStyle = '#4a4632'; g.fillRect(VW / 2 - 200, VH * .235, 400, 10); g.fillStyle = '#ffb14a'; g.fillRect(VW / 2 - 200, VH * .235, 400 * pattern.p, 10); }
  if (state === 'ready') text(g, '把光照進圓圈，開始夜潛', VW / 2, VH * .2, 54, '#d8d0b4');
  if (state === 'ready' && det.ready && det.mode === 'bright' && !spots.length) text(g, `牆上最亮處是投影白色的 ${det.peak.toFixed(1)} 倍，超過 ${(1 + det.T0 * 1.6 || 1.4).toFixed(1)} 倍就會認出手電筒。照了也不到的話，按 B 換辨識方式`, VW / 2, VH * .28, 26, '#8f8a76');
  g.save(); g.translate(VW / 2, VH / 2); g.scale(q, q); g.translate(-VW / 2, -VH / 2);
  if (state === 'end'){
    g.fillStyle = 'rgba(0,0,0,.86)'; g.fillRect(VW / 2 - 400, VH / 2 - 330, 800, 660);
    text(g, `${result.score} 分`, VW / 2, VH / 2 - 230, 120, '#f0e4b8', 'center', 900); text(g, result.isBest ? '新紀錄' : `最高 ${result.best} 分`, VW / 2, VH / 2 - 138, 34, '#a39a74');
    Object.values(SPECIES).forEach((s, i) => { const n = bag[s.name] || 0, x = VW / 2 + (i % 3 - 1) * 250, y = VH / 2 - 98 + Math.floor(i / 3) * 44; text(g, `${s.name} ${n}`, x, y, 28, n ? '#e8a35c' : '#6f6a55'); });   // 九種生物各抓到幾隻，沒抓到的壓暗
  }
  for (const b of buttons){ const x = b.x * VW, y = b.y * VH; g.beginPath(); g.arc(x, y, b.r, 0, 7); g.fillStyle = '#000'; g.fill(); arc(g, x, y, b.r, 1, '#8b8466', 7); text(g, b.label, x, y + b.r + 38, 38, '#efe4bd'); if (b.prog > 0) arc(g, x, y, b.r, b.prog, '#ffb14a', 15); }
  g.restore();
  for (const m of mobs) if (m.prog > .02 && !m.caught){ const r = 105 * m.K.size * view.k; arc(g, m.sx, m.sy, r, 1, 'rgba(255,240,190,.22)', 8); arc(g, m.sx, m.sy, r, m.prog, '#ffc24a', 12); }
  for (const p of pops){ g.globalAlpha = 1 - p.t * p.t; text(g, p.s, p.x, p.y - (70 + p.t * 60) * q, 58 * q, '#ffd873', 'center', 900); } g.globalAlpha = 1;
  if (note && clock.t - note.t < 2500) text(g, note.m, VW / 2, VH - 84, 34, '#d8d0b4');
  if (state === 'play' && card && clock.t - card.t < CARD){   // 抓到後在下方介紹這種生物：中文名、學名、一句習性
    const a = Math.min(1, (CARD - (clock.t - card.t)) / 600), y = VH - 230, fit = (s, size) => { g.font = `700 ${size}px ${FONT}`; return Math.min(size, size * VW * .9 / g.measureText(s).width); };
    g.globalAlpha = a; g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(VW * .04, y - 62, VW * .92, 150);
    const s1 = fit(`${card.K.name}　${card.K.sci}`, 46); g.font = `900 ${s1}px ${FONT}`; const w1 = g.measureText(card.K.name + '　').width; g.font = `italic 400 ${s1 * .8}px ${FONT}`; const w2 = g.measureText(card.K.sci).width, x0 = VW / 2 - (w1 + w2) / 2;
    text(g, card.K.name, x0, y - 18, s1, '#ffd873', 'left', 900); g.font = `italic 400 ${s1 * .8}px ${FONT}`; g.textAlign = 'left'; g.fillStyle = '#b3a981'; g.fillText(card.K.sci, x0 + w1, y - 16);
    text(g, card.K.fact, VW / 2, y + 44, fit(card.K.fact, 32), '#d8d0b4', 'center', 500); g.globalAlpha = 1;
  }
}

// ---------- 流程 ----------
function newDive(){ for (const m of mobs) removeMob(m); mobs = []; pops = []; scroll = 0; nextBig = 10 + Math.random() * 14; view.world.position.z = 0; reef.reset(Math.floor(Math.random() * 1e6)); reef.update(0, populate); }
function startRound(){ state = 'play'; score = 0; bag = {}; card = null; remain = set.len; intro = 2.6; buttons = []; panel(null); newDive(); snd.start(); }
function endRound(){ const b = best[set.len] || 0; result = {score, best: Math.max(b, score), isBest: score > b}; if (score > b){ best[set.len] = score; save('nd-best', best); } state = 'end'; pops = []; snd.finish(); buttons = [{x: .5, y: .5 + 150 / VH, r: 108, label: '再潛一次', act: startRound, prog: 0}]; }
let pvBack = false;
function goReady(){ state = 'ready'; if (pvBack){ pvBack = false; togglePreview(); } pattern = null; panel(null); rec.send('diag', {result: 'ok', ...diagData()}); buttons = [{x: .5, y: .58, r: 150, label: '開始', act: startRound, prog: 0}]; }
function goMenu(){ calibRun++; stopCam(); mode = 'mouse'; state = 'menu'; buttons = []; pops = []; pattern = null; det.ready = false; det.tracks = []; snd.stop(); syncUI(); panel('menu'); }
function panel(id){ for (const p of ['menu', 'fail']) $(p).hidden = p !== id; $('c').style.cursor = id ? 'default' : 'none'; }
function fail(title, msg, keep){ calibRun++; const m = mode; if (!keep) stopCam(); mode = m; picks = []; $('shot').dataset.on = ''; if (!keep) calib.frame = null; drawShot(); state = 'menu'; buttons = []; $('failT').textContent = title; $('failM').textContent = msg; $('auto').hidden = !(keep && calib.corners[sizeKey()]); panel('fail'); }

// ---------- 鏡頭 ----------
const video = document.createElement('video'); video.muted = true; video.playsInline = true;
let stream = null, camBuf = null, sim = null, waiters = [], wake = null;
// 直接從鏡頭拿每一張新畫面；不支援的瀏覽器改用影片元素的新畫面通知。影片元素的 currentTime 會自己前進，不能拿來判斷有沒有新畫面
let reader = null, shot = null, shotT = 0, arrive = [];
const camFps = () => arrive.length > 5 ? (arrive.length - 1) * 1000 / (arrive.at(-1) - arrive[0]) : 0;
function arrived(){ shotT = performance.now(); arrive.push(shotT); if (arrive.length > 30) arrive.shift(); }
async function pump(track){
  if (window.MediaStreamTrackProcessor) try {
    const r = reader = new MediaStreamTrackProcessor({track, maxBufferSize: 1}).readable.getReader();
    while (reader === r){ const {done, value} = await r.read(); if (done) return; if (reader !== r){ value.close(); return; } shot?.close?.(); shot = value; arrived(); }
    return;
  } catch { reader = null; }
  const next = () => { if (stream?.getVideoTracks()[0] !== track) return; shot = video; arrived(); video.requestVideoFrameCallback(next); }; video.requestVideoFrameCallback(next);
}
async function startCam(){
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), {name: 'NoMedia'});
  const base = {width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 30}};
  try { stream = await navigator.mediaDevices.getUserMedia({audio: false, video: set.cam ? {...base, deviceId: {exact: set.cam}} : base}); }
  catch (e){ if (!set.cam || !['OverconstrainedError', 'NotFoundError'].includes(e.name)) throw e; set.cam = ''; persist(); stream = await navigator.mediaDevices.getUserMedia({audio: false, video: base}); }
  video.srcObject = stream; await video.play(); pump(stream.getVideoTracks()[0]);
  const h = Math.round(640 * video.videoHeight / video.videoWidth); camBuf = {c: Object.assign(document.createElement('canvas'), {width: 640, height: h})}; camBuf.g = camBuf.c.getContext('2d', {willReadFrequently: true});
  stream.getVideoTracks()[0].addEventListener('ended', () => fail('鏡頭中斷了', '鏡頭被拔除或被其他程式佔用。接回後再試一次。'));
  try { wake = await navigator.wakeLock?.request('screen'); } catch {}
  fillCams();
}
function stopCam(){ reader?.cancel().catch(() => {}); reader = null; shot?.close?.(); shot = null; arrive = []; for (const t of stream?.getTracks() || []) t.stop(); stream = null; sim = null; camBuf = null; waiters = []; wake?.release().catch(() => {}); wake = null; $('pv').hidden = true; pvBack = false; }
async function fillCams(){
  try {
    const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
    $('camSel').replaceChildren(new Option('預設鏡頭', ''), ...list.map((d, i) => new Option(d.label || `鏡頭 ${i + 1}`, d.deviceId))); $('camSel').value = set.cam;
  } catch {}
}
// 曝光控制：實體鏡頭與模擬鏡頭走同一套
const camTrack = () => stream?.getVideoTracks()[0];
const camCaps = () => sim ? sim.caps() : camTrack()?.getCapabilities?.() || {};
const camSettings = () => sim ? sim.settings() : camTrack()?.getSettings?.() || {};
let held = {};   // 每次都把目前的整組設定一起送出，免得改白平衡時把曝光設定蓋掉
async function camSet(c){
  held = {...held, ...c}; if (c.exposureMode) delete held.exposureTime;
  try { sim ? sim.apply(c) : await camTrack().applyConstraints({advanced: [held]}); return true; } catch { return false; }
}
// roi：投影在鏡頭畫面裡的範圍；量測只看這裡，旁邊有人走動或開燈都不影響
let roi = null;
const each = (f, step, fn) => { if (roi) for (let i = 0; i < roi.length; i += step) fn(roi[i] * 4); else for (let i = 0; i < f.d.length / 4; i += step) fn(i * 4); };
async function level(){ await sleep(Math.max(350, det.lat + 100)); const f = await nextFrame(), v = []; each(f, 13, i => v.push(LIN[Math.max(f.d[i], f.d[i + 1], f.d[i + 2])])); return pct(v, .97); }   // 畫面亮處的讀值
// 投影著全白時，把曝光壓到「投影最亮處只有四分之一」並鎖住，更亮的手電筒就會明顯跳出來。
// 不能只切到手動：有些鏡頭會跳回自己的預設曝光而整片過曝，所以每一步都量過才算數；調不動就退回自動曝光。
// 曝光時間不超過 1/30 秒：再長鏡頭就會掉到每秒 16 張，追蹤明顯變慢。畫面太暗才放寬（slow）
async function lockExposure(slow){
  const caps = camCaps(), auto = async () => { await camSet({exposureMode: 'continuous'}); await sleep(900); return false; };
  if (!caps.exposureMode?.includes('manual') || !(caps.exposureTime?.max > caps.exposureTime?.min)) return false;   // 不能指定曝光時間就不要碰，維持自動
  const lo = caps.exposureTime.min, free = sim && sim.o.lock !== 'step', hi = free ? caps.exposureTime.max : clamp(slow ? 640 : 312.5, lo, caps.exposureTime.max); let t = clamp(camSettings().exposureTime || 80, lo, hi);
  // 有些鏡頭只有幾段曝光，會自己往上跳一段；超過上限就再往下要
  const expose = async n => { const ok = await camSet({exposureTime: n}), got = camSettings().exposureTime; if (ok && got > hi * 1.1 && got > n * 1.2) return camSet({exposureTime: Math.max(lo, n * n / got)}); return ok; };
  if (!await camSet({exposureMode: 'manual'}) || !await expose(t)) return auto();
  let m = await level(), stuck = 0;
  for (let i = 0; i < 10; i++){
    calib.log.push(['exposure', +t.toFixed(3), +m.toFixed(3), camSettings().exposureTime]);
    if (m > .14 && m < .34) break;
    const n = clamp(t * (m > .93 ? .3 : clamp(.24 / Math.max(m, .02), .25, 4)), lo, hi); if (n === t) break;
    await expose(n); const m2 = await level(); if (Math.abs(m2 - m) < .03 && !(m > .93 && m2 > .93) && ++stuck > 1) return auto(); t = n; m = m2;
  }
  if (m < .06 && !slow && !free && hi < caps.exposureTime.max) return lockExposure(true);
  if (m < .06 || m > .8) return auto();
  if (caps.whiteBalanceMode?.includes('manual')) await camSet({whiteBalanceMode: 'manual', ...(caps.colorTemperature && camSettings().colorTemperature ? {colorTemperature: camSettings().colorTemperature} : {})}); calib.log.push(['wb', camSettings().whiteBalanceMode, camSettings().colorTemperature]); if (caps.focusMode?.includes('manual')) await camSet({focusMode: 'manual'});
  const again = await level(); return again > .06 && again < .85 ? true : auto();
}
async function unlockCam(){ held = {}; roi = null; const caps = camCaps(); for (const k of ['exposureMode', 'whiteBalanceMode', 'focusMode']) if (caps[k]?.includes('continuous')) await camSet({[k]: 'continuous'}); }
function camFrame(){   // 有新的鏡頭畫面就回傳 {d, w, h}
  if (sim) return sim.step(clock.t, (w, h) => view.readImage(w, h), state === 'calib' ? [] : lights());   // 校正時游標不算手電筒
  if (!stream || !shot || !camBuf) return null;
  const {c, g} = camBuf, q = shot; shot = null; g.drawImage(q, 0, 0, c.width, c.height); q.close?.();
  return {d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height, t: shotT};
}


// ---------- 自動校正 ----------
// 投影機自己打出校正點與色塊，鏡頭看著量，不需要人手去點。
let calibRun = 0;
const nextFrame = () => new Promise((res, rej) => { waiters.push(res); sleep(3000).then(() => rej(new Error('noframe'))); });
async function grab(n){   // n 張鏡頭畫面的線性平均
  let a = null, w, h;
  for (let i = 0; i < n; i++){ const f = await nextFrame(); w = f.w; h = f.h; a ||= new Float32Array(w * h * 3); for (let p = 0, q = 0; p < a.length; p += 3, q += 4){ a[p] += LIN[f.d[q]]; a[p + 1] += LIN[f.d[q + 1]]; a[p + 2] += LIN[f.d[q + 2]]; } }
  for (let i = 0; i < a.length; i++) a[i] /= n;
  return {a, w, h};
}
async function settle(max = 1500){   // 等延遲過去，並等自動曝光穩定
  await sleep(det.lat + 120); let prev = -1; const t0 = clock.t;
  while (clock.t - t0 < max){
    const f = await nextFrame(); let s = 0, n = 0; each(f, 16, i => { s += f.d[i + 1]; n++; });
    if (prev >= 0 && Math.abs(s - prev) < prev * .008 + n * .15) return; prev = s; await sleep(60);
  }
}
// 投全白與全黑相減，最大一塊變亮的區域就是投影；旁邊的人或燈光變化都比它小
function findWall(white, black){
  const {a, w, h} = white, n = w * h, d = new Float32Array(n), some = []; for (let i = 0; i < n; i++){ d[i] = a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2] - black.a[i * 3] - black.a[i * 3 + 1] - black.a[i * 3 + 2]; if (i % 11 === 0) some.push(d[i]); }
  const thr = Math.max(.03, pct(some, .97) * .3), seen = new Uint8Array(n); let bestC = [];
  for (let i = 0; i < n; i++){ if (seen[i] || d[i] < thr) continue; const c = [i]; seen[i] = 1; for (let j = 0; j < c.length; j++){ const p = c[j], x = p % w; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < n && !seen[q] && d[q] >= thr){ seen[q] = 1; c.push(q); } } if (c.length > bestC.length) bestC = c; }
  return bestC.length > n * .015 ? Int32Array.from(bestC) : null;
}
// 找校正點：先扣掉整張畫面的亮度漂移，再看亮起來的地方是不是集中成一點
function findDot(f, base){
  const {a, w, h} = f, d = new Float32Array(w * h), some = []; let mx = 0, at = 0;
  for (let i = 0; i < d.length; i++){ d[i] = a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2] - base.a[i * 3] - base.a[i * 3 + 1] - base.a[i * 3 + 2]; if (i % 37 === 0) some.push(d[i]); }
  if (roi){ some.length = 0; for (let i = 0; i < roi.length; i += 7) some.push(d[roi[i]]); }
  const off = median(some), dev = median(some.map(v => Math.abs(v - off)));
  if (roi){ const keep = new Uint8Array(d.length); for (const i of roi) keep[i] = 1; for (let i = 0; i < d.length; i++) if (!keep[i]) d[i] = off; }
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++){ const i = y * w + x, s = (d[i] * 2 + d[i - 1] + d[i + 1] + d[i - w] + d[i + w]) / 6 - off; if (s > mx){ mx = s; at = i; } }
  let sx = 0, sy = 0, sw = 0, near = 0, far = 0; const X = at % w, Y = at / w | 0, R = Math.round(w * .06);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++){ const v = d[y * w + x] - off; if (v < mx * .45) continue; if (Math.abs(x - X) <= R && Math.abs(y - Y) <= R){ near++; sx += (x + .5) * v; sy += (y + .5) * v; sw += v; } else far++; }
  return {mx, ok: mx > Math.max(.012, dev * 8) && near > far * 2, u: sx / sw / w, v: sy / sw / h};
}
let simple = false;   // B 鍵切換：只比亮度，不管顏色。手電筒是黃光時用；光圈放大變暗後會認不到
let warm = 1;   // 遊戲畫面的藍光再乘上這個倍數，校正時決定
// corners：手動點過的四個角，依視窗大小分開記；大小變了，投影到牆上的範圍也跟著變，不能沿用
const calib = {log: [], shots: [], corners: {}, size: '', frame: null, notes: []};
const sizeKey = () => `${innerWidth}x${innerHeight}`;
function snap(name, f){   // 留下鏡頭看到的畫面，校正失敗時給人看，也放進診斷檔
  const c = document.createElement('canvas'); c.width = f.w; c.height = f.h; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.d), f.w, f.h), 0, 0); calib.frame = c;
  const s = document.createElement('canvas'); s.width = 320; s.height = Math.round(320 * f.h / f.w); s.getContext('2d').drawImage(c, 0, 0, s.width, s.height); calib.shots.push({name, img: s.toDataURL('image/jpeg', .75)});
}
// corners：手動指定的四個角（鏡頭畫面 0～1 座標，左上起順時針）；不給就沿用這個視窗大小點過的，都沒有才自動找五個點；'auto' 會忘掉手動的角
// 校正最後請玩家照一下牆，量這支手電筒的顏色和亮度；沒照就用預設值。畫面保持全黑，只有上方有字，量測只看字以下的範圍
async function learnTorch(black, white, noise, q0, alive){
  if (sim && !sim.o.learn) return '';   // 模擬鏡頭沒有真的手電筒，不用量
  state = 'torch'; det.tracks = []; await sleep(det.lat + 100);
  const R = [], tell = (a, b, p) => { alive(); pattern = {a, b, p: Math.round(clamp(p, 0, 1) * 40) / 40}; }, look = async () => { const m = det.measure((await nextFrame()).d, .3, .95); alive(); if (m) R.push(m); return m; };
  let t0 = clock.t; const WAIT = 12000, NEED = 25;
  while (R.length < NEED){ tell('打開手電筒，照在下面的牆上', `沒照的話，${Math.max(0, Math.ceil((WAIT - clock.t + t0) / 1000))} 秒後自動跳過`, R.length / NEED); if (clock.t - t0 > WAIT){ calib.log.push(['torch', 'none', R.length]); return ''; } await look(); }
  const a0 = median(R.map(m => m.area)); let wide = 0; t0 = clock.t;
  while (wide < 20 && clock.t - t0 < 6000){ tell('把手電筒的光圈放到最大', '不能調整的手電筒，照著等一下就好', Math.max(wide / 20, (clock.t - t0) / 6000)); const m = await look(); if (m && m.area > a0 * 1.5) wide++; }
  const seen = R.map(m => m.ratio).filter(v => v != null), ratio = seen.length > 5 ? pct(seen, .2) : 9, top = pct(R.map(m => m.v), .8), dim = pct(R.map(m => m.s), .1); let act = 'ok', tip = '手電筒量好了';
  // 夠藍白就照原本的方式，門檻不動：再低就會碰到畫面文字造成的讀值（實測最高 .029，起頭門檻 .043）
  if (ratio < det.beta + .12){   // 偏黃的手電筒：把遊戲畫面調得更黃，拉開差距；還是不夠就改成只比亮度
    const w = .3, beta = clamp(q0 * Math.pow(w / warm, 1.5) * 1.25 + .06, .15, .5);
    if (warm > w && ratio >= beta + .12){ warm = w; det.beta = beta; act = 'warm'; tip = '手電筒偏黃，已把畫面調黃來分辨'; }
    else if (top > 1.7){ det.setBright(black, white, noise); act = 'bright'; tip = '手電筒偏黃，改用亮度分辨，光圈請不要放太大'; }
    else { act = 'weak'; tip = '這支手電筒偏黃又偏暗，可能認不太到，建議換白光的'; }
  }
  calib.log.push(['torch', act, R.length, +ratio.toFixed(3), +top.toFixed(3), +dim.toFixed(4), a0, wide, +det.beta.toFixed(3), warm]); return tip;
}
async function calibrate(corners, tries = 0){
  if (!$('pv').hidden){ $('pv').hidden = true; pvBack = true; }   // 預覽視窗會蓋住校正點，校正完再打開
  const key = calib.size = sizeKey(); if (Array.isArray(corners)) calib.corners[key] = corners; else if (corners === 'auto') delete calib.corners[key]; corners = calib.corners[key] || null;
  const run = ++calibRun, alive = () => { if (run !== calibRun) throw new Error('cancelled'); };
  state = 'calib'; det.ready = false; det.tracks = []; spots = []; buttons = []; panel(null); Object.assign(calib, {log: [], shots: [], notes: [], points: null});
  const show = async p => { alive(); pattern = p; await sleep(30); }, pic = async name => snap(name, await nextFrame());
  try {
    await show({msg: ['請關掉手電筒，離開牆面', '畫面會閃幾下，約半分鐘', ...(corners ? ['沿用手動點的四個角（Shift+C 改回自動找點）'] : [])]}); await sleep(sim ? 700 : 3000);
    const cream = [255, 255, 255]; await unlockCam(); await show({fill: cream}); await sleep(sim ? 900 : 1500); det.lat = 500; det.fixed = await lockExposure(); await show({full: true}); await settle(800); await pic('整張全白');
    { const on = await grab(3); await show({}); await settle(1500); roi = findWall(on, await grab(3)); calib.log.push(['roi', roi ? +(roi.length / on.w / on.h).toFixed(3) : 0]);
      // 剛才的曝光是看整個畫面決定的；若被旁邊的燈帶偏，就只看投影範圍重來
      await show({fill: cream}); await settle(500); if (roi && det.fixed){ const m = await level(); if (m < .06 || m > .45) det.fixed = await lockExposure(); } }
    // 亮轉暗，量「畫出來到鏡頭看見」的延遲
    // 量四次取中間值；在兩張鏡頭畫面之間內插，才不會只準到一張畫面的時間
    { const sum = f => { let s = 0; each(f, 16, i => s += LIN[f.d[i + 1]]); return s; }, got = [];
      for (let r = 0; r < 4; r++){
        const down = r % 2 === 0, seq = [[0, sum(await nextFrame())]], p = down ? {} : {fill: cream}; await show(p); const t0 = clock.t; while (clock.t - t0 < 750){ const f = await nextFrame(); if (painted.p === p && f.t > painted.t) seq.push([f.t - painted.t, sum(f)]); }
        const a = seq[0][1], z = seq.at(-1)[1], half = (a + z) / 2, i = seq.findIndex((q, j) => j && (down ? q[1] < half : q[1] > half)); if (i > 0 && Math.abs(a - z) > Math.max(a, z) * .15){ const [t1, s1] = seq[i - 1], [t2, s2] = seq[i]; got.push(t1 + (t2 - t1) * (half - s1) / (s2 - s1)); }
      }
      calib.log.push(['lat', ...got.map(Math.round)]); det.lat = got.length ? clamp(median(got), 40, 600) : 200; await show({}); }
    await settle(2500); const base = await grab(6), one = await grab(1); await pic('全黑');
    let nz = 0, m = 0; { const add = i => { for (let c = 0; c < 3; c++) nz += (one.a[i * 3 + c] - base.a[i * 3 + c]) ** 2; m += 3; }; if (roi) for (let i = 0; i < roi.length; i += 3) add(roi[i]); else for (let i = 0; i < base.a.length / 3; i += 5) add(i); }   // 只看投影範圍，旁邊有人走動不算雜訊
    const noise = Math.max(.0004, Math.sqrt(nz / m));
    let first = null; const pts = [[.1, .14], [.9, .14], [.9, .86], [.1, .86], [.5, .5]]; let h;
    if (corners) h = solveH([[0, 0], [1, 0], [1, 1], [0, 1]], corners);
    else {
      const got = []; calib.points = got;
      for (const [i, p] of pts.entries()){
        await show({}); await settle(400); const dark = i ? await grab(2) : base; await show({dot: p}); await settle(400); let f; const t0 = clock.t;
        for (;;){ f = findDot(await grab(3), dark); if (f.ok) break; alive(); if (clock.t - t0 > 1500){ await pic(`第 ${i + 1} 點`); throw new Error('nodot'); } }
        got.push([f.u, f.v]); first ||= {p, dark, u: f.u, v: f.v}; if (i === 4) await pic('中央點');
      }
      h = solveH(pts.slice(0, 4), got.slice(0, 4));
      const mid = h && applyH(h, .5, .5); if (!h || h.some(x => !isFinite(x)) || Math.hypot(mid[0] - got[4][0], mid[1] - got[4][1]) > .05) throw new Error('badquad');
      // 正常時誤差不到 0.001；偏一點就是校正途中鏡頭或投影機動過
      if (Math.hypot(mid[0] - got[4][0], mid[1] - got[4][1]) > .008) throw new Error('moved');
    }
    if (!h || h.some(x => !isFinite(x))) throw new Error('badquad');
    det.setGeometry(h, base.w, base.h); wallToCam = h; const seen = (det.inner.length + det.ring.length) / (GW * GH);
    if (seen < .75) throw new Error('cropped'); if (seen < .97) calib.notes.push('鏡頭沒拍到投影的邊緣，那裡照不出來');
    // 最後再看一次第一點，確定整段都沒動
    const still = async () => { if (!first) return; await show({}); await settle(400); const dark = await grab(2); await show({dot: first.p}); await settle(400); const f = findDot(await grab(3), dark); if (!f.ok || Math.hypot(f.u - first.u, f.v - first.v) > .006) throw new Error('moved'); };
    const field = async rgb => { await show({fill: rgb}); await settle(); return det.sample((await grab(4)).a, 3, true); };
    await show({}); await settle(2500); const black = det.sample((await grab(6)).a, 3, true);
    const mids = det.inner.filter(k => { const x = k % GW, y = Math.floor(k / GW); return Math.min(x, y, GW - 1 - x, GH - 1 - y) > INSET; }), avg = o => [0, 1, 2].map(c => +median(mids.map(k => o[k * 3 + c])).toFixed(4));
    calib.log.push(['black', ...avg(black)]);
    // 只比亮度的話，量一次全白即可，不必做色彩校正
    if (det.fixed){
      const white = await field([255, 255, 255]), aw = avg(white); calib.log.push(['white', ...aw]);
      // 投影出遊戲裡最不黃的顏色，看鏡頭眼中藍光占多少；不夠黃就把整個遊戲畫面再調黃一點，直到和手電筒分得開
      let beta = .5, lastQ = .5; warm = 1;
      if (!simple) for (const w of [1, .78, .6, .45]){ warm = w; const c = avg(await field([216, 208, Math.round(180 * w)])), q = (c[2] / Math.max(aw[2], 1e-4)) / Math.max(c[0] / Math.max(aw[0], 1e-4), .02); calib.log.push(['warm' + w, ...c, +q.toFixed(3)]); lastQ = q; beta = clamp(q * 1.25 + .06, .38, .62); if (q < .4) break; }
      await still(); alive(); simple ? det.setBright(black, white, noise) : det.setHue(black, white, beta, noise); calib.log.push(['beta', +beta.toFixed(3), warm]);
      if (!(det.white > noise * 8)) throw new Error('lowcontrast');
      await show({}); await sleep(det.lat + 100); alive(); const tip = simple ? '' : await learnTorch(black, white, noise, lastQ, alive); alive(); goReady(); if (tip) say(tip); return;
    }
    const prim = [];
    for (let j = 0; j < 3; j++) for (let lv = 230;; lv = Math.round(lv * .72)){   // 鏡頭過曝就調暗再量一次
      const obs = await field([0, 1, 2].map(c => c === j ? lv : 0)); calib.log.push(['RGB'[j] + lv, ...avg(obs)]);
      if (lv < 90 || pct(mids.map(k => Math.max(obs[k * 3], obs[k * 3 + 1], obs[k * 3 + 2])), .9) < .8){ prim.push({obs, level: lv}); await pic('RGB'[j]); break; }
    }
    const tests = []; for (const rgb of [[130, 120, 80], [225, 210, 140]]){ tests.push({rgb, obs: await field(rgb)}); calib.log.push(['test', ...avg(tests.at(-1).obs)]); }
    await still(); alive(); det.setPhotometry(black, prim, tests, noise); calib.log.push(['model', det.gamma, +det.margin.toFixed(3)]);
    // 色彩量得不理想只提醒，不擋下來；真的完全分不出投影亮暗才停
    if (!(det.white > noise * 8)) throw new Error('lowcontrast');
    if (det.white < det.ambient * .5) calib.notes.push('投影和背景的亮暗差距偏小，先試玩看看');
    if (pct(det.inner.map(k => black[k * 3 + 1]), .985) > det.ambient * 3 + det.white * .15) calib.notes.push('牆上有一塊固定的亮光，那裡會比較不準');
    await show({}); await sleep(det.lat + 100); alive(); goReady(); if (calib.notes.length) say(calib.notes[0]);
  } catch (e){
    if (e.message === 'cancelled' || run !== calibRun) return;
    const M = {
      nodot: ['鏡頭沒看到校正點', '看下面的鏡頭畫面：投影要整個入鏡，而且不能被擋住。畫面沒問題的話，請改用「手動點四個角」。'],
      moved: ['校正途中鏡頭一直在動', '請把鏡頭和投影機固定好，不要碰到桌子或腳架，再試一次。'],
      badquad: ['校正點位置不合理', '校正時可能有人經過，或有手電筒沒關。可以再試一次，或改用「手動點四個角」。'],
      cropped: ['鏡頭沒拍到整個投影畫面', '請把鏡頭往後移或調整角度，讓四個角都出現在下面的鏡頭畫面裡。'],
      lowcontrast: ['鏡頭分不出投影的亮和暗', '請確認選到的是朝向牆面的那顆鏡頭，而且鏡頭沒有被遮住。'],
      noframe: ['鏡頭沒有傳來畫面', '請關掉其他正在使用鏡頭的程式，再試一次。'],
    }[e.message] || (console.error(e), ['校正沒有完成', String(e.message)]);
    calib.log.push(['fail', e.message]); if (e.message === 'moved' && tries < 2){ rec.send('diag', {result: 'moved', ...diagData()}); state = 'calib'; pattern = {msg: ['鏡頭或投影機動過了', '請放穩，馬上重新校正']}; await sleep(2500); if (run === calibRun) calibrate(null, tries + 1); return; } rec.send('diag', {result: e.message, ...diagData()}); fail(...M, true);
  }
}
// 手動備援：在鏡頭畫面上依序點投影的四個角
let picks = [];
function drawShot(){
  const c = $('shot'), f = calib.frame; c.hidden = !f; $('manual').hidden = $('diag').hidden = !f; if (!f) return; c.width = f.width; c.height = f.height; const g = c.getContext('2d'); g.drawImage(f, 0, 0);
  const mark = (u, v, col, n) => { const x = u * c.width, y = v * c.height; g.strokeStyle = g.fillStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.stroke(); g.font = '700 16px sans-serif'; g.fillText(n, x + 10, y - 6); };
  picks.length ? picks.forEach((p, i) => mark(...p, '#ffb14a', i + 1)) : (calib.points || []).forEach((p, i) => mark(...p, '#4ad0ff', i + 1));
}
function startManual(){
  if (calib.size !== sizeKey()){ $('failM').textContent = '視窗大小變了，鏡頭畫面要重拍。請先按「再試一次」。'; return; }
  // 用整張全白那張，投影範圍最清楚
  const img = new Image(), s = calib.shots.find(q => q.name === '整張全白'); picks = []; calib.points = null; $('shot').dataset.on = '1'; $('failT').textContent = '依序點投影畫面的四個角'; $('failM').textContent = '照順序點白色畫面的角：左上、右上、右下、左下。';
  if (!s) return drawShot(); img.onload = () => { const c = document.createElement('canvas'); c.width = 640; c.height = 640 * img.height / img.width; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); calib.frame = c; drawShot(); }; img.src = s.img;
}
function pickCorner(e){
  const c = $('shot'); if (!c.dataset.on) return; if (calib.size !== sizeKey()){ c.dataset.on = ''; picks = []; return startManual(); } const r = c.getBoundingClientRect(); picks.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); drawShot();
  if (picks.length < 4) return; c.dataset.on = ''; const p = picks; picks = []; let sign = 0;
  for (let i = 0; i < 4; i++){ const a = p[i], b = p[(i + 1) % 4], d = p[(i + 2) % 4]; sign += Math.sign((b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])); }
  if (Math.abs(sign) !== 4){ startManual(); $('failM').textContent = '四個點的順序交叉了，請重點一次：左上、右上、右下、左下。'; return; }
  calibrate(p);
}
function diagData(){
  const t = camTrack(); return {source: sim ? 'sim' : 'cam', manual: calib.corners[calib.size] || null, time: new Date().toISOString(), ua: navigator.userAgent, screen: [innerWidth, innerHeight, devicePixelRatio], camera: t?.label, video: [video.videoWidth, video.videoHeight], caps: camCaps(), settings: camSettings(), fixed: det.fixed, mode: det.mode, peak: det.peak, sens: det.sens, lat: det.lat, margin: det.margin, gamma: det.gamma, white: det.white, ambient: det.ambient, noise: det.noise, gain: det.gain, H: wallToCam, points: calib.points, log: calib.log, notes: calib.notes, shots: calib.shots, tracks: det.tracks.length};
}
function saveDiag(){
  const d = diagData(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d)], {type: 'application/json'})); a.download = '夜礁獵手診斷.json'; a.click();
}
async function useCam(){
  mode = 'cam'; stopCam();
  try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); } catch {}
  try { await startCam(); } catch (e){
    return fail('鏡頭打不開', {NotAllowedError: '瀏覽器沒有允許使用鏡頭，請檢查網址列的鏡頭權限。', NotFoundError: '找不到鏡頭，請確認已經接上。', NotReadableError: '鏡頭被其他程式佔用了，請先關閉視訊會議或相機軟體。', NoMedia: '這個頁面不允許使用鏡頭，請用線上版或 localhost 開啟。'}[e.name] || String(e.message || e));
  }
  calibrate();
}
function useSim(o){ stopCam(); mode = 'sim'; sim = new SimCam(o); calibrate(); }

// ---------- 預覽 ----------
function drawPreview(f){
  const c = $('pv'), g = c.getContext('2d'), id = new ImageData(new Uint8ClampedArray(f.d), f.w, f.h), t = drawPreview.t ||= {c: document.createElement('canvas')}; t.g ||= t.c.getContext('2d');
  if (t.c.width !== f.w || t.c.height !== f.h){ t.c.width = f.w; t.c.height = f.h; }
  t.g.putImageData(id, 0, 0); g.drawImage(t.c, 0, 0, c.width, c.height);
  if (!wallToCam) return;
  const P = (x, y) => { const [u, v] = applyH(wallToCam, x / VW, y / VH); return [u * c.width, v * c.height]; };
  g.lineWidth = 2; g.strokeStyle = '#4ad0ff'; g.beginPath(); for (const p of [[0, 0], [VW, 0], [VW, VH], [0, VH], [0, 0]]) g.lineTo(...P(...p)); g.stroke();
  g.strokeStyle = '#ff4030';
  for (const tr of det.tracks){ g.beginPath(); for (let a = 0; a < 6.4; a += .3){ const x = Math.cos(a) * tr.rx, y = Math.sin(a) * tr.ry, C = Math.cos(tr.ang), S = Math.sin(tr.ang); g.lineTo(...P(tr.mx + x * C - y * S, tr.my + x * S + y * C)); } g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, c.height - 20, c.width, 20); g.fillStyle = '#fff'; g.font = '11px monospace';
  g.fillText(`光圈 ${det.tracks.length}  ${det.mode === 'hue' ? `色差辨識  最亮 ${det.peak.toFixed(1)} 倍` : det.mode === 'bright' ? `亮度辨識  最亮 ${det.peak.toFixed(1)} 倍` : `扣除辨識  誤差 ${(det.margin * 100 || 0) | 0}%  最亮 ${(det.peak || 0).toFixed(1)} 倍`}  ${det.fixed ? '曝光鎖定' : '自動曝光'}  處理 ${procMs.toFixed(1)}ms  ${fps | 0}fps`, 6, c.height - 6);
}
det.exclude = k => {   // 預覽視窗也會投到牆上，蓋住的格子不辨識
  if ($('pv').hidden) return false; const x = (k % GW) / GW, y = Math.floor(k / GW) / GH, r = pvRect; return x > r.l && x < r.r && y > r.t && y < r.b;
};
let pvRect = {l: 0, r: 0, t: 0, b: 0}, procMs = 0;
function togglePreview(){ if (mode === 'mouse' || state === 'calib' || state === 'torch') return; const p = $('pv'); p.hidden = !p.hidden; if (!p.hidden){ const r = p.getBoundingClientRect(); pvRect = {l: r.left / innerWidth - .03, r: r.right / innerWidth + .02, t: r.top / innerHeight - .04, b: r.bottom / innerHeight + .03}; } }

// ---------- 主迴圈 ----------
let fps = 60, slow = 0, stepping = false;
async function tick(t){
  const dt = clamp((t - clock.t) / 1000, 0, .05); tickClock(t); update(dt); drawHud();
  view.draw(spots, {roll, scene: state !== 'calib', all: 0, glow: state === 'menu' || mode === 'cam' ? 0 : .07, warm: det.ready && det.mode === 'hue' && state !== 'calib' ? warm : 1});
  if (mode === 'mouse' || !(state === 'calib' || det.ready)) return;
  if (det.ready && det.mode === 'subtract'){ const r = view.readSmall(stepping); r instanceof Uint8Array ? det.pushProjection(t, r) : r.then(d => det.ready && det.pushProjection(t, d)).catch(() => {}); }
  const f = camFrame(); if (!f) return; f.t ??= t;
  rec.sample(performance.now(), f, recState); const w = waiters; waiters = []; for (const r of w) r(f);
  if (det.ready && state !== 'calib'){ const p0 = performance.now(); det.process(f.d, f.t); if (det.fixed) rec.peak(det.peak); procMs += (performance.now() - p0 - procMs) * .1; }
  if (!$('pv').hidden) drawPreview(f);
}
const r2 = v => Math.round(v * 100) / 100;
const recState = () => ({state, mode, pattern, det: det.ready ? {mode: det.mode, fixed: det.fixed, need: r2(1 + det.T0 * 1.6), sens: det.sens, lat: r2(det.lat)} : null, camFps: r2(camFps()), mobs: mobs.filter(m => m.sx > 0 && m.sy > 0 && m.sy < VH).map(m => [m.kind, m.sx | 0, m.sy | 0, r2(m.prog)]), tracks: det.tracks.map(q => ({id: q.id, x: q.mx | 0, y: q.my | 0, rx: q.rx | 0, ry: q.ry | 0, hits: q.hits})), spots: spots.length, score, remain: r2(remain), cap: set.max, draw: spots.map(s => [s.x | 0, s.y | 0, s.rx | 0, s.ry | 0]), exposure: camSettings().exposureTime, wb: camSettings().whiteBalanceMode, fps: fps | 0, ms: r2(procMs), scale: view.scale});
let last = 0;
function loop(t){
  if (!stepping){ const d = t - last; last = t; if (d > 0 && d < 300){ fps += (1000 / d - fps) * .05; slow = fps < 38 ? slow + 1 : 0; if (slow > 70 && view.scale > .5){ view.setScale(view.scale - .15); slow = 0; fps = 50; } } tick(performance.now()); }   // 跑不動就自動降低 3D 解析度
  requestAnimationFrame(loop);
}
// 測試用：接管時鐘，逐格推進
window.dive = {step: async (n = 1, ms = 33) => { stepping = true; for (let i = 0; i < n; i++){ await tick(clock.t + ms); await 0; await 0; await 0; } }, det, view, pointers, SimCam, useSim: o => useSim(o), get s(){ return {state, mode, mobs, spots, score, bag, remain, scroll, buttons, wallToCam, scale: view.scale}; }, startRound, goMenu, calibrate, calib, startManual, set state(v){ state = v; }};

// ---------- 介面 ----------
function persist(){ save('nd-set', set); }
function syncUI(){ for (const b of $('len').children) b.setAttribute('aria-pressed', +b.dataset.v === set.len); $('snd').textContent = `音效：${set.snd ? '開' : '關'}`; snd.enable(set.snd); $('sens').value = set.sens; $('max').value = set.max; $('best').textContent = best[set.len] ? `${set.len} 秒最高紀錄 ${best[set.len]} 分` : ''; }
const point = e => { if (e.pointerType === 'touch' && e.type === 'pointermove' && !pointers.has(e.pointerId)) return; pointers.set(e.pointerId, {x: e.clientX, y: e.clientY}); };
$('c').addEventListener('pointermove', point); $('c').addEventListener('pointerdown', point);
for (const n of ['pointerup', 'pointercancel']) $('c').addEventListener(n, e => { if (e.pointerType !== 'mouse') pointers.delete(e.pointerId); });
$('c').addEventListener('pointerleave', e => pointers.delete(e.pointerId));
$('playMouse').onclick = () => { snd.unlock(); mode = 'mouse'; startRound(); };
$('playCam').onclick = () => { snd.unlock(); useCam(); };
$('playSim').onclick = () => { snd.unlock(); useSim(); };
$('failRetry').onclick = () => sim || stream ? calibrate() : mode === 'sim' ? useSim() : useCam();
$('failBack').onclick = goMenu; $('auto').onclick = () => calibrate('auto');
$('manual').onclick = startManual; $('diag').onclick = saveDiag; $('shot').onclick = pickCorner;
$('len').onclick = e => { const v = +e.target.dataset.v; if (v){ set.len = v; persist(); syncUI(); } };
$('snd').onclick = () => { set.snd = !set.snd; persist(); syncUI(); };
const fs = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch {} };
$('fs').onclick = fs;
$('book').onclick = openGallery;
$('pts').append(...Object.values(SPECIES).sort((a, b) => b.pts - a.pts).flatMap((s, i) => [i ? '　' : '', Object.assign(document.createElement('span'), {innerHTML: `${s.name} <b>${s.pts}</b> 分`})]));
$('camSel').onchange = e => { set.cam = e.target.value; calib.corners = {}; persist(); };   // 換鏡頭後，之前點的角就不對了
$('sens').oninput = e => { set.sens = det.sens = +e.target.value; persist(); };
$('max').oninput = e => { set.max = +e.target.value; persist(); };
addEventListener('keydown', e => {
  if (isGalleryOpen()) return;
  if (e.target.closest?.('input,select') || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase();
  if (k === 'escape') goMenu(); else if (k === 'f') fs(); else if (state === 'menu') return;
  else if (k === 'c' && mode !== 'mouse') calibrate(e.shiftKey ? 'auto' : null); else if (k === 'd' && mode !== 'mouse') saveDiag(); else if (k === 'b' && mode !== 'mouse'){ simple = !simple; calibrate(); } else if (k === 'p') togglePreview();
  else if (k === '[' || k === ']'){ set.sens = det.sens = clamp(set.sens + (k === ']' ? 1 : -1), 1, 9); persist(); say(`辨識靈敏度 ${set.sens}`); }
  else if (k === ',' || k === '.'){ set.max = clamp(set.max + (k === '.' ? 1 : -1), 4, 30); persist(); say(`光圈大小：直徑為畫面寬度的 ${set.max * 2}%`); }
});
const fit = () => { setAspect(innerWidth, innerHeight); view.resize(innerWidth, innerHeight); hudKey = ''; }; let rz = 0;
addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { fit(); if (mode !== 'mouse' && state !== 'menu') calibrate(); }, 200); });
document.addEventListener('visibilitychange', async () => { if (!document.hidden && stream) try { wake = await navigator.wakeLock?.request('screen'); } catch {} });
if (rec.on){   // 測試版：選單顯示記錄狀態；鏡頭已授權過就先列出名稱，不必先試錯一次
  const show = () => { $('rec').hidden = false; $('rec').textContent = rec.trouble || '測試版：用鏡頭玩時，每半秒存一張鏡頭縮圖和數值，只存在這台電腦的「測試記錄」資料夾。'; }; show(); setInterval(show, 1000);
  navigator.permissions?.query({name: 'camera'}).then(p => { if (p.state === 'granted') fillCams(); }).catch(() => {});
}
fit(); goMenu(); newDive(); requestAnimationFrame(loop);
