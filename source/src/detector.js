import {GW, GH, CS, VW, VH, INSET, clamp} from './coords.js';
export function median(a){ const s = Float32Array.from(a).sort(); return s.length ? s[s.length >> 1] : 0; }
export function pct(a, q){ const s = Float32Array.from(a).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : 0; }

// ---------- 單應性矩陣 ----------
export function solveH(src, dst){
  const A = [];
  for (let i = 0; i < 4; i++){
    const [u, v] = src[i], [x, y] = dst[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  }
  for (let c = 0; c < 8; c++){
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-10) return null;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < 8; r++){
      if (r === c) continue;
      const m = A[r][c] / A[c][c];
      for (let k = c; k < 9; k++) A[r][k] -= m * A[c][k];
    }
  }
  return [...A.map((row, i) => row[8] / row[i]), 1];
}
export function applyH(h, u, v){ const w = h[6] * u + h[7] * v + h[8]; return [(h[0] * u + h[1] * v + h[2]) / w, (h[3] * u + h[4] * v + h[5]) / w]; }

// ---------- 光圈辨識 ----------
// 鏡頭看到的光 = 環境光 + 投影機的光 + 手電筒的光。投影內容是我們自己畫的，所以前兩項算得出來；
// 扣掉之後剩下的才是手電筒。這樣畫面在光圈裡亮起來，也不會被當成手電筒而自我回饋。
export const LIN = Float32Array.from({length: 256}, (_, i) => Math.pow(i / 255, 2.2));
const CLIP = .84;   // 鏡頭讀值超過這個就當成過曝
const NEAR = [-GW - 1, -GW, -GW + 1, -1, 0, 1, GW - 1, GW, GW + 1];
export class Detector {
  constructor(){ this.ready = false; this.hist = []; this.tracks = []; this.nextId = 1; this.lat = 120; this.exclude = null; this.sens = 5; this.single = true; }   // single：只認一支手電筒（使用者 2026-12-27 決定）；要支援兩支就改成 false
  // map：每格 9 個取樣點在鏡頭畫面中的像素索引
  setGeometry(wallToCam, cw, ch){
    const n = GW * GH; this.n = n; this.cw = cw; this.ch = ch;
    this.map = new Int32Array(n * 9); this.valid = new Uint8Array(n); this.ring = []; this.inner = [];
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++){
      const k = j * GW + i; let ok = 1;
      for (let s = 0; s < 9; s++){
        const [u, v] = applyH(wallToCam, (i + (s % 3 + .5) / 3) / GW, (j + ((s / 3 | 0) + .5) / 3) / GH);
        const px = Math.floor(u * cw), py = Math.floor(v * ch);
        if (px < 0 || py < 0 || px >= cw || py >= ch) ok = 0;
        this.map[k * 9 + s] = clamp(py, 0, ch - 1) * cw + clamp(px, 0, cw - 1);
      }
      this.valid[k] = ok;
      const e = Math.min(i, j, GW - 1 - i, GH - 1 - j);
      if (ok && e < 2) this.ring.push(k); else if (ok) this.inner.push(k);
    }
    this.distrust = new Float32Array(n); this.gain = [1, 1, 1];
    this.L = new Float32Array(n); this.V = new Float32Array(n);
  }
  // 鏡頭畫面（RGBA 8 位元或校正用的線性 RGB）取樣成格子
  sample(img, stride, linear){
    const o = new Float32Array(this.n * 3);
    for (let k = 0; k < this.n; k++){
      let r = 0, g = 0, b = 0;
      for (let s = 0; s < 9; s++){
        const p = this.map[k * 9 + s] * stride;
        if (linear){ r += img[p]; g += img[p + 1]; b += img[p + 2]; }
        else { r += LIN[img[p]]; g += LIN[img[p + 1]]; b += LIN[img[p + 2]]; }
      }
      o[k * 3] = r / 9; o[k * 3 + 1] = g / 9; o[k * 3 + 2] = b / 9;
    }
    return o;
  }
  // 外框亮度永遠不變，拿它當基準就能抵銷鏡頭自動曝光／白平衡造成的整體變化。曝光已鎖定（fixed）時不需要
  ringGain(obs){
    if (this.fixed) return [1, 1, 1];
    return [0, 1, 2].map(c => {
      const ok = this.ring.filter(k => { const a = this.B[k * 3 + c], b = obs[k * 3 + c]; return a > this.noise * 4 && a < CLIP && b > .004 && b < CLIP; });   // 過曝或全黑的格子不能當基準
      if (ok.length > 40) return clamp(median(ok.map(k => obs[k * 3 + c] / this.B[k * 3 + c])), .01, 20);
      if (median(this.ring.map(k => this.B[k * 3 + c])) < this.noise * 2) return 1;
      return clamp(median(this.ring.map(k => obs[k * 3 + c] / Math.max(1e-5, this.B[k * 3 + c]))), .1, 8);
    });
  }
  // 亮度模式：曝光鎖定後，手電筒比投影機能打出的最亮白色還亮，直接看亮度就能分辨，不必知道投影正在畫什麼。
  // white 是投影全白時的取樣；每格各有門檻，投影中央亮、邊緣暗也沒關係
  setBright(black, white, noise){
    const {n} = this, y = o => k => (o[k * 3] + o[k * 3 + 1] + o[k * 3 + 2]) / 3, yb = y(black), yw = y(white), W = new Float32Array(n);
    const src = k => clamp(Math.floor(k / GW), INSET + 1, GH - 2 - INSET) * GW + clamp(k % GW, INSET + 1, GW - 2 - INSET);
    this.B = black; this.noise = noise; this.W = new Float32Array(n); this.gain = [1, 1, 1]; this.margin = 0;
    for (let k = 0; k < n; k++) W[k] = Math.max(yw(src(k)), yb(k));
    for (const k of this.inner) this.W[k] = Math.max(...NEAR.map(d => W[k + d]), noise * 4);
    this.white = median(this.inner.map(k => yw(src(k)) - yb(k))); this.ambient = median(this.inner.map(yb));
    this.mode = 'bright'; this.peak = 0; this.hist = []; this.tracks = []; this.ready = true;
  }
  processBright(obs, t){
    const {n, V, inner, W} = this, R = this.L, T0 = this.T0 = .25 * Math.pow(2, (5 - this.sens) / 2); let peak = 0;   // V：比投影全白亮幾成
    this.U = new Uint8Array(n); V.fill(0); R.fill(0);
    for (const k of inner) if (!this.exclude?.(k)) R[k] = (obs[k * 3] + obs[k * 3 + 1] + obs[k * 3 + 2]) / 3 / W[k];
    for (const k of inner){ let s = 0; for (const d of NEAR) s += R[k + d] || R[k]; s /= 9; if (s > peak) peak = s; V[k] = Math.max(0, Math.min(R[k], s) - 1); }
    this.S = V; this.peak = peak; this.track(this.blobs(T0), t); return this.tracks;
  }
  // 色差模式（預設）：遊戲畫面刻意偏黃、幾乎沒有藍光，手電筒則偏藍白。以投影全白為 1，投影內容的藍光一定低於紅光的 beta 倍，
  // 超出的部分就是手電筒。不必預測畫面，所以不受延遲影響，文字和畫面再亮也不會被當成光
  setHue(black, white, beta, noise){
    const {n} = this, src = k => clamp(Math.floor(k / GW), INSET + 1, GH - 2 - INSET) * GW + clamp(k % GW, INSET + 1, GW - 2 - INSET);
    this.B = black; this.noise = noise; this.beta = beta; this.mode = 'hue'; this.margin = 0; this.gain = [1, 1, 1]; const Y = this.Y = new Float32Array(n * 3);
    const mid = [0, 1, 2].map(c => median(this.inner.map(k => white[src(k) * 3 + c] - black[src(k) * 3 + c])));
    for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) Y[k * 3 + c] = Math.max(white[src(k) * 3 + c] - black[src(k) * 3 + c], mid[c] * .4, noise * 2);
    this.white = (mid[0] + mid[1] + mid[2]) / 3; this.ambient = median(this.inner.map(k => (black[k * 3] + black[k * 3 + 1] + black[k * 3 + 2]) / 3)); this.peak = 0; this.hist = []; this.tracks = []; this.ready = true;
  }
  processHue(obs, t){
    const {n, V, inner, B, Y, beta} = this, L = this.L, S = this.S = new Float32Array(n), T0 = this.T0 = .027 * Math.pow(2, (5 - this.sens) / 2); let peak = 0; this.U = new Uint8Array(n); L.fill(0); V.fill(0);
    for (const k of inner){
      if (this.exclude?.(k)) continue; const i = k * 3, r = Math.max(0, obs[i] - B[i]) / Y[i], b = Math.max(0, obs[i + 2] - B[i + 2]) / Y[i + 2];
      if (b < r * .7 && beta * r > T0) this.U[k] = 1;   // 被偏黃的投影內容蓋住，看不出有沒有照到
      L[k] = Math.max(0, b - beta * r, b > 1 || obs[i + 2] > CLIP ? b * .5 : 0); if (b > peak) peak = b;   // 比全白還藍，或亮到過曝，一定是手電筒
    }
    this.peak = peak; const base = median(inner.map(k => L[k]));   // 手電筒會把整面牆微微照亮
    for (const k of inner){ let s = 0; for (const d of NEAR) s += Math.max(0, L[k + d] - base); S[k] = V[k] = s / 9; if (S[k] >= T0) this.U[k] = 0; }   // 量得到手電筒的格子就不算看不清楚
    this.track(this.blobs(T0), t); return this.tracks;
  }
  // 校正時量手電筒：投影全黑的地方（top～bottom 之間的列）有沒有一塊亮起來，不管是什麼顏色。
  // 回傳 {v 亮度, ratio 藍光比紅光, s 色差, area 格數}，都以投影全白為 1；沒照到就回傳 null
  measure(img, top, bottom){
    const o = this.sample(img, 4, false), {B, Y} = this, ks = this.inner.filter(k => { const y = Math.floor(k / GW) / GH; return y > top && y < bottom; }), q = (k, c) => Math.max(0, o[k * 3 + c] - B[k * 3 + c]) / Y[k * 3 + c];
    const v = ks.map(k => (q(k, 0) + q(k, 1) + q(k, 2)) / 3), base = median(v), pk = pct(v, .995) - base; if (pk < .06) return null;
    const lit = ks.filter((k, i) => v[i] - base > pk * .35); if (lit.length < 8) return null;
    // 過曝的格子量不出顏色，只看沒過曝的
    const ok = lit.filter(k => Math.max(o[k * 3], o[k * 3 + 1], o[k * 3 + 2]) < CLIP * .9); let r = 0, b = 0; for (const k of ok){ r += q(k, 0); b += q(k, 2); }
    return {v: pk, area: lit.length, ratio: ok.length > 5 && r > 0 ? b / r : null, s: median(lit.map(k => q(k, 2) - this.beta * q(k, 0)))};
  }
  // 第 k 格、鏡頭的第 c 色，在投影內容 p 之下應該讀到多少
  mix(k, c, p){
    const a = k * 9 + c * 3, i = k * 3, G = this.G, x = G[a] * p[i] + G[a + 1] * p[i + 1] + G[a + 2] * p[i + 2]; return x;
  }
  // 某個圓的範圍內有幾格確定照到手電筒。用在投影全黑的地方（開始圈圈的中間），不會跟投影內容混淆
  litCells(x, y, r){ if (!this.ready || !this.V) return 0; const min = this.mode === 'bright' ? 0 : this.mode === 'hue' ? this.T0 * 1.6 : this.white * .1; let m = 0; for (const k of this.inner) if (this.V[k] > min && Math.hypot((k % GW + .5) * CS - x, (Math.floor(k / GW) + .5) * CS - y) < r) m++; return m; }
  // black 是全黑的取樣；prim 是紅綠藍三個色塊 [{obs, level}]；tests 是 [{obs, rgb}]，用來估投影機 gamma 與模型誤差
  setPhotometry(black, prim, tests, noise){
    const n = this.n;
    this.B = black; this.noise = noise; this.mode = 'subtract';
    const norm = o => { const g = this.ringGain(o), out = new Float32Array(o.length); for (let i = 0; i < o.length; i++) out[i] = o[i] / g[i % 3]; return out; };
    // 色塊沒有畫到最外圍（免得光暈污染外框），外圍沿用最近的內側格子
    const src = k => clamp(Math.floor(k / GW), INSET + 1, GH - 2 - INSET) * GW + clamp(k % GW, INSET + 1, GW - 2 - INSET);
    this.G = new Float32Array(n * 9);
    prim.forEach(({obs}, j) => { const q = norm(obs); for (let k = 0; k < n; k++){ const e = src(k); for (let c = 0; c < 3; c++) this.G[k * 9 + c * 3 + j] = Math.max(0, q[e * 3 + c] - black[e * 3 + c]); } });
    const T = tests.map(t => ({o: norm(t.obs), raw: t.obs, rgb: t.rgb}));
    const errs = gm => {
      const e = [];
      for (const t of T){
        const p = t.rgb.map((v, j) => Math.pow(v / prim[j].level, gm));
        for (const k of this.inner) if (src(k) === k) for (let c = 0; c < 2; c++){   // 藍色在測試色裡太弱，不納入比例
          const g = k * 9 + c * 3, q = this.G[g] * p[0] + this.G[g + 1] * p[1] + this.G[g + 2] * p[2];
          if (q > noise * 3 && t.raw[k * 3 + c] < CLIP) e.push((t.o[k * 3 + c] - black[k * 3 + c] - q) / q);
        }
      }
      return e;
    };
    let bestG = 2.2, bestE = 1e9;
    for (let gm = 1.2; gm <= 3.4; gm += .1){ const e = median(errs(gm).map(Math.abs)); if (e < bestE){ bestE = e; bestG = gm; } }
    this.gamma = bestG;
    this.PL = prim.map(q => Float32Array.from({length: 256}, (_, i) => Math.pow(i / q.level, bestG)));
    this.margin = clamp(.1 + 1.2 * pct(errs(bestG).map(Math.abs), .9), .15, .7);
    this.white = median(this.inner.map(k => { let s = 0; for (let i = 0; i < 9; i++) s += this.G[k * 9 + i]; return s / 3; }));
    this.ambient = median(this.inner.map(k => (black[k * 3] + black[k * 3 + 1] + black[k * 3 + 2]) / 3));
    this.hist = []; this.tracks = []; this.ready = true;
  }
  // 每畫一格投影畫面，就記下縮小版（2 倍格子解析度）；比對時要用「鏡頭當時看到的那一格」
  pushProjection(t, d){
    if (this.mode !== 'subtract') return;
    const p = new Float32Array(this.n * 3), w = GW * 2;
    for (let j = 0, k = 0; j < GH; j++) for (let i = 0; i < GW; i++, k++){
      const a = (j * 2 * w + i * 2) * 4, b = a + w * 4;
      for (let c = 0; c < 3; c++){ const PL = this.PL[c]; p[k * 3 + c] = (PL[d[a + c]] + PL[d[a + 4 + c]] + PL[d[b + c]] + PL[d[b + 4 + c]]) / 4; }
    }
    this.hist.push({t, p});
    while (this.hist.length > 2 && t - this.hist[0].t > this.lat + 300) this.hist.shift();
  }
  process(img, t){
    const {n, B, L, V, inner} = this, obs = this.sample(img, 4, false); this.R = null;
    if (this.mode === 'bright') return this.processBright(obs, t); if (this.mode === 'hue') return this.processHue(obs, t);
    // 延遲會飄，所以取一小段時間內投影亮度的上下限
    let win = this.hist.filter(h => h.t >= t - this.lat - 100 && h.t <= t - this.lat + 55);
    if (!win.length) win = this.hist.slice(0, 1);
    if (!win.length) return this.tracks;
    const hi = win[0].p.slice(), lo = win[0].p.slice();
    for (const h of win.slice(1)) for (let i = 0; i < hi.length; i++){ if (h.p[i] > hi[i]) hi[i] = h.p[i]; else if (h.p[i] < lo[i]) lo[i] = h.p[i]; }
    const hn = new Float32Array(hi.length);   // 鄰格最大值：校正差個半格時，亮塊邊緣不該被當成手電筒
    for (const k of inner) for (let c = 0; c < 3; c++){ let m = 0; for (const d of NEAR){ const v = hi[(k + d) * 3 + c]; if (v > m) m = v; } hn[k * 3 + c] = m; }
    const g = this.ringGain(obs); for (let c = 0; c < 3; c++) this.gain[c] += (g[c] - this.gain[c]) * .9;
    const nz = this.noise / Math.min(1, ...this.gain);   // 鏡頭調暗後再放大回來，雜訊也跟著放大
    // 鏡頭還看得到的亮度空間有限時，門檻不能高過它
    const room = Math.max(.02, 1 / Math.max(...this.gain) - this.ambient), T0 = this.T0 = Math.max(nz * 5, Math.min(this.white * .07, room * .2)) * Math.pow(2, (5 - this.sens) / 2);
    // 曝光鎖住時順便記下比投影全白亮幾倍：超過就一定是手電筒，不可能是自己投的畫面
    if (this.fixed && this.W){ const R = this.R = new Float32Array(n); let peak = 0; for (const k of inner) if (!this.exclude?.(k)){ R[k] = (obs[k * 3] + obs[k * 3 + 1] + obs[k * 3 + 2]) / 3 / this.W[k]; if (R[k] > peak) peak = R[k]; } this.peak = peak; }
    L.fill(0);
    const T = new Float32Array(n), U = this.U = new Uint8Array(n);   // U：投影本身就讓鏡頭過曝，看不出有沒有手電筒
    const halo = this.halo(hi), Q = this.Q = new Float32Array(n);   // Q：投影內容本身的亮度
    for (const k of inner){
      if (this.exclude && this.exclude(k)) continue;
      let sw = 0, s = 0;
      for (let c = 0; c < 3; c++){
        const i = k * 3, q = this.mix(k, c, hi), qn = this.mix(k, c, hn), ql = this.mix(k, c, lo); Q[k] += q / 3;
        if (obs[i + c] > CLIP && (B[i + c] + q) * this.gain[c] > CLIP * .75) continue;
        // 各色依可信度加權：畫面刻意少用藍色，所以投影很亮時主要靠藍色分辨手電筒
        const sg = nz + (this.margin + this.distrust[k]) * q + 
          .5 * Math.max(0, qn - ql) + .12 * this.mix(k, c, halo) + .06 * B[i + c], w = 1 / (sg * sg);
        s += w * (obs[i + c] / this.gain[c] - B[i + c] - q); sw += w;
      }
      if (!sw){ U[k] = 1; continue; }
      L[k] = s / sw; T[k] = T0 + 1.8 / Math.sqrt(sw);
    }
    // 手電筒打在牆上會把整面牆微微照亮；扣掉全牆的中位數
    const base = Math.max(0, median(inner.map(k => L[k])));
    // V 是確定有手電筒的格子，用來起頭；S 是所有格子的估計值，往外連時用。投影內容蓋住的地方較不確定，但仍屬於同一個光圈
    V.fill(0); const S = this.S = new Float32Array(n);
    for (const k of inner){
      let s = 0; for (const d of NEAR) s += Math.max(0, L[k + d] - base);
      S[k] = s / 9; if (L[k] - base >= T[k]) V[k] = S[k];
    }
    this.track(this.blobs(T0), t);
    return this.tracks;
  }
  // 投影亮塊在鏡頭裡會暈開：附近的平均投影亮度，算進不確定度
  halo(p){
    const R = 4, o = new Float32Array(p.length), tmp = new Float32Array(p.length);
    for (let c = 0; c < 3; c++){
      for (let j = 0; j < GH; j++){ let s = 0; for (let i = -R; i < GW; i++){ if (i + R < GW) s += p[(j * GW + i + R) * 3 + c]; if (i - R - 1 >= 0) s -= p[(j * GW + i - R - 1) * 3 + c]; if (i >= 0) tmp[(j * GW + i) * 3 + c] = s / (2 * R + 1); } }
      for (let i = 0; i < GW; i++){ let s = 0; for (let j = -R; j < GH; j++){ if (j + R < GH) s += tmp[((j + R) * GW + i) * 3 + c]; if (j - R - 1 >= 0) s -= tmp[((j - R - 1) * GW + i) * 3 + c]; if (j >= 0) o[(j * GW + i) * 3 + c] = s / (2 * R + 1); } }
    }
    return o;
  }
  blobs(T0){
    const {n, V, U, S} = this, used = new Uint8Array(n), out = [];
    const order = this.inner.filter(k => V[k] >= T0 * 1.6).sort((a, b) => V[b] - V[a]);
    const faint = this.mode === 'bright' || !order.length ? 0 : this.mode === 'hue' ? Math.min(.1, V[order[0]] * .12) : V[order[0]] * .06;   // 比最亮的手電筒暗太多的，是它的散光
    for (const k0 of order){
      if (used[k0] || out.length >= 6 || V[k0] < faint) continue;
      // 外圍散光由內往外遞減，不是局部最亮點，不會被當成另一支手電筒
      const pk = V[k0]; let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++) for (let dx = -2; dx <= 2; dx++) if (V[k0 + dy * GW + dx] > pk){ isMax = false; break; }
      if (!isMax) continue;
      const thr = Math.max(T0, pk * .35), cells = [k0], seen = new Uint8Array(n), depth = new Uint8Array(n); seen[k0] = 1; let litN = 0;
      for (let i = 0; i < cells.length; i++) for (const d of [-1, 1, -GW, GW]){ const q = cells[i] + d; if (seen[q] || used[q]) continue; const lit = S[q] >= thr; if (lit || (U[q] && depth[cells[i]] < 12)){ seen[q] = 1; depth[q] = lit ? 0 : depth[cells[i]] + 1; cells.push(q); } }
      for (const q of cells) if (!U[q] || S[q] >= thr) litN++;
      // 投影預測的誤差大致跟內容亮度成正比（細字最明顯）；多出來的光要明顯超過這個比例才算手電筒
      if (this.mode === 'subtract'){ let a = 0, b = 0; for (const q of cells){ a += S[q]; b += this.Q[q]; } if (a < b * .45){ for (const q of cells) used[q] = 1; continue; } }
      for (const q of cells) used[q] = 1;
      if (cells.length < 5 || litN < cells.length * .15) continue;   // 過曝的格子要有真正照亮的格子圍著才算數
      // 兩支手電筒的光圈疊在一起時，依原本追蹤的位置拆開
      const near = this.tracks.filter(tr => { if (this.mode === 'hue' && tr.hits < 30) return false; const c = Math.floor(tr.my / CS) * GW + Math.floor(tr.mx / CS); return seen[c]; });
      const parts = near.length < 2 ? [cells] : near.map(() => []);
      if (near.length > 1) for (const q of cells){
        const x = (q % GW + .5) * CS, y = (Math.floor(q / GW) + .5) * CS; let b = 0, bd = 1e9;
        near.forEach((tr, i) => { const d = Math.hypot(tr.mx - x, tr.my - y) / tr.mr; if (d < bd){ bd = d; b = i; } });
        parts[b].push(q);
      }
      for (const p of parts) if (p.length >= 5){ const s = this.mode === 'hue' ? this.fill(p, S, thr) : this.shape(p); s.mass = p.reduce((m, q) => m + S[q], 0); if (this.mode === 'hue') Object.assign(s, {cells: p, thr}); if (s.ry > CS * 1.3 && s.rx < s.ry * 4) out.push(s); }   // 太細長的是殘影，不是光圈
      const b = this.shape(cells), R = Math.max(b.rx, b.ry) * 1.6;
      for (const q of this.inner) if (Math.hypot((q % GW + .5) * CS - b.x, (Math.floor(q / GW) + .5) * CS - b.y) < R) used[q] = 1;
    }
    return this.mode === 'hue' ? this.join(out) : out;
  }
  // 一個大而暗的光圈會被中間的珊瑚或生物切成幾塊：挨在一起的合成一個。兩塊各自有穩定一秒以上的追蹤，才是兩支手電筒
  join(list){
    const own = b => this.tracks.filter(tr => tr.hits >= 30).map(tr => [Math.hypot(tr.mx - b.x, tr.my - b.y), tr]).filter(q => q[0] < Math.max(b.rx, b.ry) + 40).sort((p, q) => p[0] - q[0])[0]?.[1];
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++){
      const a = list[i], b = list[j]; if (Math.hypot(a.x - b.x, a.y - b.y) > (a.rx + a.ry + b.rx + b.ry) / 2 * (this.single ? 1.6 : 1.1)) continue; if (!this.single){ const p = own(a), q = own(b); if (p && q && p !== q) continue; }
      const cells = a.cells.concat(b.cells), thr = Math.min(a.thr, b.thr); list[i] = Object.assign(this.fill(cells, this.S, thr), {cells, thr, mass: a.mass + b.mass}); list.splice(j, 1); i = -1; break;
    }
    return list;
  }
  // 光圈裡有生物或珊瑚時，那幾格看不出有沒有照到。先用確定照到的格子估出圓，再把圓裡面看不出來的補進來重估，中心才不會被擠到一邊
  fill(cells, S, thr){
    const sure = cells.filter(q => S[q] >= thr); if (sure.length < 5) return this.shape(cells); let s = this.shape(sure); const most = Math.max(s.rx, s.ry) * 1.5, hid = this.inner.filter(q => this.U[q] && S[q] < thr && Math.hypot((q % GW + .5) * CS - s.x, (Math.floor(q / GW) + .5) * CS - s.y) < s.rx * 2.5); if (!hid.length) return s;
    for (let i = 0; i < 5; i++){ const r = Math.min(most, Math.max(s.rx, s.ry)), {x, y} = s; s = this.shape(sure.concat(hid.filter(q => Math.hypot((q % GW + .5) * CS - x, (Math.floor(q / GW) + .5) * CS - y) < r))); }
    return s;
  }
  shape(cells){
    let x = 0, y = 0, sure = this.mode !== 'subtract'; const m = cells.length; if (this.R) for (const q of cells) if (this.R[q] > 1.35){ sure = true; break; }
    for (const q of cells){ x += q % GW + .5; y += Math.floor(q / GW) + .5; } x /= m; y /= m;
    let a = .08, b = 0, d = .08;
    for (const q of cells){ const u = q % GW + .5 - x, v = Math.floor(q / GW) + .5 - y; a += u * u / m; b += u * v / m; d += v * v / m; }
    const tr = (a + d) / 2, df = Math.sqrt((a - d) ** 2 / 4 + b * b);   // 均勻橢圓：半徑 = 2√特徵值
    return {x: x * CS, y: y * CS, rx: 2 * Math.sqrt(tr + df) * CS, ry: 2 * Math.sqrt(Math.max(.08, tr - df)) * CS, ang: .5 * Math.atan2(2 * b, a - d), sure, pk: this.mode !== 'subtract' ? 9 : Math.max(...cells.map(q => this.S[q]))};
  }
  track(blobs, t){
    if (this.single && blobs.length){   // 只留一個：選光最多的，但目前跟著的那一個優先，免得在兩處之間跳來跳去
      const tr = this.tracks[0], far = b => tr ? Math.hypot(tr.mx + tr.vx * (t - tr.seen) - b.x, tr.my + tr.vy * (t - tr.seen) - b.y) : 0, rate = b => b.mass * (tr && far(b) < 150 + tr.mr ? 4 : 1);
      const b = blobs.reduce((p, q) => rate(q) > rate(p) ? q : p); blobs = [b]; this.tracks.length = Math.min(1, this.tracks.length);
      if (tr && far(b) >= 260 + tr.mr) Object.assign(tr, {mx: b.x, my: b.y, vx: 0, vy: 0, ax: b.x, ay: b.y, seen: t - 33, still: t, probe: 0});   // 一下子移到很遠：直接搬過去，不留下舊的
    }
    const pairs = [];
    for (const tr of this.tracks) for (const b of blobs){ const d = Math.hypot(tr.mx + tr.vx * (t - tr.seen) - b.x, tr.my + tr.vy * (t - tr.seen) - b.y); if (d < 260 + tr.mr) pairs.push([d, tr, b]); }
    pairs.sort((p, q) => p[0] - q[0]);
    const doneT = new Set(), doneB = new Set();
    for (const [, tr, b] of pairs){
      if (doneT.has(tr) || doneB.has(b)) continue; doneT.add(tr); doneB.add(b);
      // 位置與速度一起估：先照速度推到現在，再用看到的位置修正
      const dt = Math.max(10, t - tr.seen), ex = b.x - tr.mx - tr.vx * dt, ey = b.y - tr.my - tr.vy * dt;
      // 光圈越大越暗，中心越會抖，速度就估得越保守
      const q = clamp(75 / tr.mr, .2, 1), hold = .55 - .4 * q; tr.mx = b.x - ex * hold; tr.my = b.y - ey * hold; tr.vx += .4 * q * ex / dt; tr.vy += .4 * q * ey / dt; tr.rx += (b.rx - tr.rx) * .25; tr.ry += (b.ry - tr.ry) * .25; tr.mr = (tr.rx + tr.ry) / 2;
      const da = Math.atan2(Math.sin(2 * (b.ang - tr.ang)), Math.cos(2 * (b.ang - tr.ang))) / 2; tr.ang += da * .25;
      tr.seen = t; tr.hits += b.pk > .15 * this.white ? 1 : .5; if (b.sure) tr.still = t;   // 比投影白色還亮，不必熄燈確認
      if (Math.hypot(tr.ax - tr.mx, tr.ay - tr.my) > 10){ tr.ax = tr.mx; tr.ay = tr.my; tr.still = t; }
    }
    for (const b of blobs) if (!doneB.has(b)) this.tracks.push({id: this.nextId++, mx: b.x, my: b.y, rx: b.rx, ry: b.ry, mr: (b.rx + b.ry) / 2, ang: b.ang, vx: 0, vy: 0, ax: b.x, ay: b.y, still: t, seen: t, born: t, hits: 1, probe: 0});
    // 熄燈確認：手持的光一定會晃；完全不動的光圈就把裡面的畫面熄掉一瞬間，光還在才是真的手電筒
    const need = this.lat + 110;
    this.tracks = this.tracks.filter(tr => {
      if (tr.probe && t - tr.probe > need){
        if (t - tr.seen > 1){
          for (const k of this.inner) if (Math.hypot((k % GW + .5) * CS - tr.mx, (Math.floor(k / GW) + .5) * CS - tr.my) < tr.mr * 1.3) this.distrust[k] = Math.min(1.2, this.distrust[k] + .3);
          return false;
        }
        tr.probe = 0; tr.still = t + 5000;
      } else if (!tr.probe && t - tr.still > 2500) tr.probe = t;
      return t - tr.seen < 220;
    });
    for (const a of this.tracks) for (const b of this.tracks) if (a.id < b.id && Math.hypot(a.mx - b.mx, a.my - b.my) < .5 * Math.max(a.mr, b.mr)) b.dead = true;
    this.tracks = this.tracks.filter(tr => !tr.dead);
  }
}
