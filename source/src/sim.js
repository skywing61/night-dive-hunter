import {VW, VH, clamp} from './coords.js';
import {solveH, applyH} from './detector.js';
// ---------- 模擬鏡頭 ----------
// 沒有投影機時用：把真正畫出來的投影畫面加上延遲、斜拍、環境光、鏡頭光暈、手電筒、雜訊與自動曝光，再交給同一套辨識。
// 亮度以「投影全白打在牆上」為 1。lock：none 只有自動曝光；time 可設定曝光時間；bad 切到手動時會跳到過曝的預設值且不能調。
// step 模仿實測的鏡頭：曝光只有幾段、要的值會往上跳，曝光太長就掉張數；toe 是鏡頭把暗部壓成全黑的程度。
export class SimCam {
  constructor(o = {}){
    this.o = Object.assign({w: 320, h: 180, lat: 90, fps: 30, ambient: .004, leak: .006, torch: 3, lock: 'time', noise: 1.6, gamma: 2.1, glare: .05, toe: 0, sat: 1, contrast: 1, tint: [.95, 1, 1.05], sens: .27, person: 0, bloom: .1, target: .17, quad: [[.14, .16], [.88, .1], [.93, .86], [.09, .9]]}, o);
    const {w, h, quad} = this.o; this.H = solveH(quad, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    this.q = []; this.t = 0; this.exp = 1; this.manual = false; this.out = new Uint8ClampedArray(w * h * 4).fill(255); this.uv = new Float32Array(w * h * 2);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++){ const [a, b] = applyH(this.H, (x + .5) / w, (y + .5) / h); this.uv[i * 2] = a; this.uv[i * 2 + 1] = b; }
    this.P = Float32Array.from({length: 256}, (_, i) => Math.pow(i / 255, this.o.gamma)); this.N = Float32Array.from({length: 4096}, () => (Math.random() + Math.random() + Math.random() - 1.5) * 2);
    this.lin = new Float32Array(w * h * 3);
  }
  caps(){ return this.o.lock === 'step' ? {exposureMode: ['continuous', 'manual'], exposureTime: {min: 39.0625, max: 10000, step: 39.0625}} : this.o.lock === 'none' ? {} : {exposureMode: ['continuous', 'manual'], ...(this.o.lock === 'time' ? {exposureTime: {min: .02, max: 60, step: .001}} : {})}; }
  settings(){ return {exposureMode: this.manual ? 'manual' : 'continuous', exposureTime: this.o.lock === 'time' ? this.exp : this.o.lock === 'step' ? this.T || 156.25 : undefined}; }
  apply(c){ if (this.o.lock === 'step'){ if ('exposureTime' in c){ this.T = 39.0625 * 2 ** Math.ceil(Math.log2(Math.max(1, c.exposureTime / 39.0625)) - .01); this.exp = this.T / 625 * this.o.sens; } if (c.exposureMode) this.manual = c.exposureMode === 'manual'; return; }
    if ('exposureTime' in c && this.o.lock === 'time') this.exp = c.exposureTime; else if (c.exposureMode){ this.manual = c.exposureMode === 'manual'; if (this.manual) this.exp = 9; } }   // 有些鏡頭切到手動時會跳回自己的預設曝光
  step(t, image, torches){   // image(w, h) 回傳投影畫面的像素
    const {w, h, lat, fps, ambient, leak, torch, noise, glare, bloom} = this.o, P = this.P, L = this.lin;
    this.q.push({t, d: image(w, h)});
    if (t - this.t < Math.max(1000 / fps, this.o.lock === 'step' && this.manual ? this.T / 10 : 0) - 4) return null; this.t = t;
    while (this.q.length > 1 && this.q[1].t <= t - lat) this.q.shift();
    const d = this.q[0].d, o = this.out, ar = VH / VW, sum = [0, 0, 0]; let n = Math.random() * 4096 | 0;
    const lt = torches.map(l => ({x: l.x / VW, y: l.y / VW, r: l.r / VW, k: l.k ?? 1})), spill = lt.reduce((s, l) => s + l.k * torch * .004, 0);
    const bw = w >> 3, bh = Math.ceil(h / 8), S = new Float32Array(bw * bh * 3);
    for (let i = 0; i < w * h; i++){
      const u = this.uv[i * 2], v = this.uv[i * 2 + 1]; let r = ambient + spill, g = r * .85, b = r * .7;
      if (u >= 0 && v >= 0 && u < 1 && v < 1){
        const p = ((v * h | 0) * w + (u * w | 0)) * 4, R = P[d[p]] + leak, G = P[d[p + 1]] + leak, B = P[d[p + 2]] + leak, vg = 1 - .5 * ((u - .5) ** 2 + (v - .5) ** 2);
        r += (R * .85 + G * .13 + B * .02) * vg; g += (R * .1 + G * .8 + B * .1) * vg; b += (R * .02 + G * .14 + B * .84) * vg;
      }
      if (this.o.person){ const px = (i % w + .5) / w, py = ((i / w | 0) + .5) / h, q = Math.hypot((px - .07) / .05, (py - .45 - .03 * Math.sin(t / 300)) / .14); if (q < 1){ const f = this.o.person * (.6 + .4 * Math.sin(px * 90 + t / 170)); r += f; g += f * .8; b += f * .6; } }   // 投影旁邊有人在燈下走動
      for (const l of lt){ const e = Math.hypot(u - l.x, v * ar - l.y) / l.r; if (e > 2.6) continue; const f = torch * l.k * (Math.exp(-Math.pow(e, 4) * 1.1) + .09 * Math.exp(-e * e * .5)); r += f * this.o.tint[0]; g += f * this.o.tint[1]; b += f * this.o.tint[2]; }
      L[i * 3] = r; L[i * 3 + 1] = g; L[i * 3 + 2] = b; sum[0] += r; sum[1] += g; sum[2] += b;
      const k = (Math.min(bh - 1, (i / w | 0) >> 3) * bw + Math.min(bw - 1, (i % w) >> 3)) * 3; S[k] += r / 64; S[k + 1] += g / 64; S[k + 2] += b / 64;
    }
    const N = w * h, mean = sum.map(s => s / N);
    for (let y = 0, i = 0, j = 0; y < h; y++) for (let x = 0; x < w; x++, i++, j += 4){
      // 鏡頭光暈：全畫面的霧光，加上亮塊旁邊的暈開
      const fx = Math.min(bw - 1.001, Math.max(0, x / 8 - .5)), fy = Math.min(bh - 1.001, Math.max(0, y / 8 - .5)), ix = fx | 0, iy = fy | 0, a = fx - ix, b = fy - iy, k = (iy * bw + ix) * 3;
      const Y = this.o.sat === 1 ? 0 : L[i * 3] * .3 + L[i * 3 + 1] * .6 + L[i * 3 + 2] * .1;   // sat：鏡頭加強飽和度
      for (let c = 0; c < 3; c++){
        const bl = (S[k + c] * (1 - a) + S[k + 3 + c] * a) * (1 - b) + (S[k + bw * 3 + c] * (1 - a) + S[k + bw * 3 + 3 + c] * a) * b;
        const cv = v => this.o.contrast === 1 ? v : this.exp * Math.pow(Math.max(0, v / this.exp), this.o.contrast);   // contrast：以投影全白為基準加強對比
        o[j + c] = 255 * Math.pow(Math.max(0, Math.min(1, cv(((Y ? Math.max(0, Y + (L[i * 3 + c] - Y) * this.o.sat) : L[i * 3 + c]) * (1 - bloom) + bl * bloom + mean[c] * glare) * this.exp)) - this.o.toe), 1 / 2.2) + this.N[n = (n + 1) & 4095] * noise * Math.max(1, Math.min(3, Math.sqrt(this.exp / 4)));
      }
    }
    if (this.manual ? false : true){ const y = mean[0] * .3 + mean[1] * .6 + mean[2] * .1; this.exp = Math.min(60, Math.max(.02, this.exp * Math.pow(Math.min(3, Math.max(.33, this.o.target / (y * this.exp + .001))), .1))); }
    return {d: o, w, h};
  }
}
