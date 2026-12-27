// 座標：HUD 與光圈都用寬 1600 的虛擬座標；辨識用 GW×GH 的格子
export const VW = 1600, GW = 96, CS = VW / GW, FRAME = CS * 2;
// 外框外圈亮、內圈暗：不論鏡頭過曝或太暗，總有一圈讀得到亮度
export const RING = [0x58, 0x24], INSET = 5;
export let VH = 900, GH = 54;
export function setAspect(w, h){ GH = Math.round(Math.max(600, VW * h / w) / CS); VH = GH * CS; }
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
// 單一時鐘：畫面、校正與遊戲都看它，測試時可以逐格推進
export const clock = {t: 0, timers: []};
export const sleep = ms => new Promise(r => clock.timers.push({at: clock.t + ms, r}));
export function tickClock(t){ clock.t = t; const due = clock.timers.filter(x => x.at <= t); clock.timers = clock.timers.filter(x => x.at > t); for (const x of due) x.r(); }
