// 全部即時合成：呼吸管的呼吸聲、水底低鳴、氣泡
let ac = null, on = true, amb = null, timer = 0;
export function unlock(){ try { ac ||= new AudioContext(); if (ac.state === 'suspended') ac.resume(); } catch {} }
export function enable(v){ on = v; if (!v) stop(); }
function noise(sec){ const n = ac.sampleRate * sec, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; const s = ac.createBufferSource(); s.buffer = b; s.loop = true; return s; }
export function start(){
  if (!ac || !on || amb) return; const out = ac.createGain(); out.gain.value = 1; out.connect(ac.destination);
  const low = noise(3), lf = ac.createBiquadFilter(), lg = ac.createGain(); lf.type = 'lowpass'; lf.frequency.value = 170; lg.gain.value = .22; low.connect(lf).connect(lg).connect(out); low.start();
  const br = noise(2), bf = ac.createBiquadFilter(), bg = ac.createGain(); bf.type = 'bandpass'; bf.Q.value = 1.1; bg.gain.value = 0; br.connect(bf).connect(bg).connect(out); br.start(); amb = {out, src: [low, br]};
  const breathe = () => { if (!amb) return; const t = ac.currentTime + .05, g = bg.gain, f = bf.frequency; g.cancelScheduledValues(t); g.setValueAtTime(.0001, t); g.linearRampToValueAtTime(.05, t + .7); g.linearRampToValueAtTime(.0001, t + 1.5); f.setValueAtTime(900, t); f.linearRampToValueAtTime(1500, t + 1.4); g.setValueAtTime(.0001, t + 2); g.linearRampToValueAtTime(.075, t + 2.4); g.linearRampToValueAtTime(.0001, t + 4.1); f.setValueAtTime(620, t + 2); f.linearRampToValueAtTime(380, t + 4); for (let i = 0; i < 5; i++) blip(2.3 + Math.random() * 1.5, 260 + Math.random() * 300, .025, (Math.random() - .5)); timer = setTimeout(breathe, 4900); }; breathe();
}
export function stop(){ clearTimeout(timer); if (amb){ for (const s of amb.src) s.stop(); amb.out.disconnect(); amb = null; } }
function blip(at, f, vol, pan, dur = .12, up = 2){ if (!ac || !on) return; const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(), p = ac.createStereoPanner(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * up, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); p.pan.value = Math.max(-1, Math.min(1, pan)); o.connect(g).connect(p).connect(ac.destination); o.start(t); o.stop(t + dur + .03); }
export const tick = pan => blip(0, 700, .05, pan, .07, 1.3);
export function caught(pts, pan){ for (let i = 0; i < 6; i++) blip(i * .045, 320 + Math.random() * 500, .08, pan); [0, 4, 7, 12, 16, 19, 24, 28].slice(0, pts).forEach((n, i) => blip(.06 + i * .08, 440 * 2 ** (n / 12), .13, pan, .32, 1)); }
export function finish(){ [0, 7, 12].forEach((n, i) => blip(i * .16, 330 * 2 ** (n / 12), .16, 0, .7, 1)); }
