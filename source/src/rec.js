// 測試記錄：只有由 tools/record-server.mjs 開啟頁面時才會有 window.NDREC；直接打開可玩版時，這裡什麼都不做。
// 送出的內容只到本機（同一個 127.0.0.1 網址），由那支程式寫進「測試記錄」資料夾。
const cfg = window.NDREC;
export const on = !!cfg;
const EVERY = 500, W = 320, MAXWAIT = 4;   // 每半秒一張縮圖；寫不及就丟掉，不拖慢遊戲
const id = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + Math.random().toString(36).slice(2, 6).padEnd(4, '0');
let lastAt = -1e9, waiting = 0, peaks = [];
export let trouble = '';
export async function send(type, data, img){
  if (!on || (type === 'sample' && waiting >= MAXWAIT)) return; waiting++;
  try {
    const r = await fetch('/rec', {method: 'POST', headers: {'content-type': 'application/json', 'x-nd-token': cfg.token}, body: JSON.stringify({id, type, at: Date.now(), data, img})});
    trouble = r.ok ? (await r.json()).note || '' : `記錄寫入失敗（${r.status}）`;
  } catch { trouble = '記錄程式沒有回應，請確認黑色視窗還開著'; }
  waiting--;
}
// 每一張辨識過的畫面都記下最亮倍數，才看得出兩張縮圖之間有沒有閃爍
export function peak(v){ if (on) peaks.push(v); }
// 統計與壓縮縮圖放到背景執行緒：在主執行緒做，每半秒畫面就會頓一下
const JOB = `onmessage = async e => {
  const {n, d, w, h, W} = e.data, v = []; let clip = 0; for (let i = 0; i < d.length; i += 68){ const m = Math.max(d[i], d[i + 1], d[i + 2]); v.push(m); if (m > 250) clip++; }
  v.sort((a, b) => a - b); const q = p => v[Math.min(v.length - 1, Math.floor(v.length * p))]; let img;
  try { const full = new OffscreenCanvas(w, h), c = new OffscreenCanvas(W, Math.round(W * h / w)); full.getContext('2d').putImageData(new ImageData(d, w, h), 0, 0); c.getContext('2d').drawImage(full, 0, 0, c.width, c.height); img = new FileReaderSync().readAsDataURL(await c.convertToBlob({type: 'image/jpeg', quality: .7})); } catch {}
  postMessage({n, img, cam: {p50: q(.5), p90: q(.9), p99: q(.99), max: v.at(-1), clip: +(clip / v.length).toFixed(4)}});
};`;
let worker, jobs = new Map(), jobN = 0;
export function sample(t, f, state){
  if (!on || t - lastAt < EVERY || jobs.size >= MAXWAIT) return; lastAt = t;
  if (!worker){ worker = new Worker(URL.createObjectURL(new Blob([JOB], {type: 'text/javascript'}))); worker.onmessage = e => { const q = jobs.get(e.data.n); jobs.delete(e.data.n); send('sample', {...q, cam: e.data.cam}, e.data.img); }; worker.onerror = e => { jobs.clear(); trouble = '縮圖壓縮失敗：' + e.message; }; }
  const pk = peaks, d = new Uint8ClampedArray(f.d); peaks = [];
  jobs.set(++jobN, {...state(), peaks: pk.length ? {n: pk.length, min: +Math.min(...pk).toFixed(2), max: +Math.max(...pk).toFixed(2)} : null}); worker.postMessage({n: jobN, d, w: f.w, h: f.h, W}, [d.buffer]);
}
if (on){
  addEventListener('error', e => send('error', {m: e.message, s: e.error?.stack?.slice(0, 1500)}));
  addEventListener('unhandledrejection', e => send('error', {m: String(e.reason), s: e.reason?.stack?.slice(0, 1500)}));
}
