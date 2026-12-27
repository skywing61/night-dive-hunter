import * as THREE from 'three';
import {VW, VH, GW, GH, clamp} from './coords.js';
import {time, rand} from './gfx.js';
export const MAXS = 4;
const QUAD = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
export class View {
  constructor(canvas){
    const r = this.r = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'});
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.autoClear = false;
    this.scene = new THREE.Scene(); this.world = new THREE.Group(); this.scene.add(this.world);
    this.cam = new THREE.PerspectiveCamera(38, 16 / 9, 1, 40);
    this.scene.add(new THREE.HemisphereLight(0xfff0d8, 0x3a3020, .22));
    // 手電筒：每個光圈一盞帶陰影的聚光燈，從玩家（畫面下方上空）照過去，影子會跟著移動
    this.torches = Array.from({length: 3}, () => { const l = new THREE.SpotLight(0xfff3dc, 0, 0, .3, .35, 0); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0012; l.shadow.normalBias = .02; l.shadow.radius = 2.5; l.shadow.camera.near = 2; l.shadow.camera.far = 26; this.scene.add(l, l.target); return l; });
    this.hudC = document.createElement('canvas'); this.hud = this.hudC.getContext('2d'); this.hudT = null;
    this.spots = Array.from({length: MAXS}, () => new THREE.Vector4()); this.spotA = Array.from({length: MAXS}, () => new THREE.Vector4());
    const mat = (u, f) => new THREE.ShaderMaterial({uniforms: u, vertexShader: QUAD, fragmentShader: f, depthTest: false, depthWrite: false, toneMapped: false});
    this.comp = mat({tS: {value: null}, tH: {value: null}, uS: {value: this.spots}, uA: {value: this.spotA}, uVH: {value: 900}, uT: time, uFade: {value: 1}, uAll: {value: 0}, uWarm: {value: 1}}, `
varying vec2 vUv; uniform sampler2D tS, tH; uniform vec4 uS[${MAXS}], uA[${MAXS}]; uniform float uVH, uT, uFade, uAll, uWarm;
void main(){
  vec2 p = vec2(vUv.x, 1. - vUv.y) * vec2(${VW}., uVH); float m = uAll, hz = 0.;
  for (int i = 0; i < ${MAXS}; i++){ if (uA[i].y <= 0.) continue; vec2 d = p - uS[i].xy; float c = cos(uA[i].x), s = sin(uA[i].x); d = vec2(d.x * c + d.y * s, -d.x * s + d.y * c) / uS[i].zw; float e = length(d); m = max(m, (1. - smoothstep(.84, 1., e)) * uA[i].y); hz = max(hz, (1. - e) * uA[i].y); }
  vec2 w = vUv + vec2(sin(vUv.y * 34. + uT * 1.7), cos(vUv.x * 41. + uT * 1.3)) * .0009;   // 水面折射的微微晃動
  vec3 c = m > 0. ? texture2D(tS, w).rgb : vec3(0.);
  c += vec3(.010, .016, .012) * max(hz, uAll * .5); c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)) * vec3(1., .97, .78) * m * uFade;   // 少用藍色，把藍色留給手電筒辨識
  vec4 h = texture2D(tH, vUv); gl_FragColor = vec4((c * (1. - h.a) + h.rgb) * vec3(1., 1., uWarm), 1.);
}`);
    this.copy = mat({t: {value: null}, uFlip: {value: 0}, uGlow: {value: 0}, uTap: {value: new THREE.Vector2()}, uS: {value: this.spots}, uA: {value: this.spotA}, uVH: {value: 900}}, `
varying vec2 vUv; uniform sampler2D t; uniform float uFlip, uGlow, uVH; uniform vec2 uTap; uniform vec4 uS[${MAXS}], uA[${MAXS}];
void main(){ vec2 q = uFlip > .5 ? vec2(vUv.x, 1. - vUv.y) : vUv; vec3 c = vec3(0.);
  // 縮小時要用光的實際亮度平均：直接平均像素值，細字會被低估好幾倍，看起來就像多了手電筒的光
  if (uTap.x > 0.){ for (int i = 0; i < 36; i++) c += pow(textureLod(t, q + (vec2(float(i % 6), float(i / 6)) - 2.5) / 6. * uTap, 0.).rgb, vec3(2.2)); c = pow(c / 36., vec3(1. / 2.2)); } else c = texture2D(t, q).rgb; vec2 p = vec2(vUv.x, 1. - vUv.y) * vec2(${VW}., uVH);
  if (uGlow > 0.) for (int i = 0; i < ${MAXS}; i++) if (uA[i].y > 0.){ float e = length(p - uS[i].xy) / uS[i].z; c += uGlow * vec3(1., .98, .9) * exp(-e * e * 2.) * uA[i].y; } gl_FragColor = vec4(c, 1.); }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const n = 420, P = new Float32Array(n * 3), rr = rand(2); for (let i = 0; i < n; i++) P.set([(rr() - .5) * 20, 1 + rr() * 8, (rr() - .5) * 16], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    this.snow = new THREE.Points(g, new THREE.ShaderMaterial({transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uT: time, uZ: {value: 0}, uPx: {value: 1}}, vertexShader: `uniform float uT, uZ, uPx; varying float vA; void main(){ vec3 p = position; p.z = mod(p.z + uZ + 8., 16.) - 8.; p.x += sin(uT * .4 + position.y * 9.) * .25; p.y += sin(uT * .3 + position.x * 5.) * .2; vec4 q = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = uPx * (1.4 + fract(position.x * 7.) * 2.6) * 10. / -q.z; vA = .05 + .16 * fract(position.z * 13.); }`, fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .94, .8) * vA * smoothstep(.5, .1, d), 1.); }`})); this.snow.frustumCulled = false; this.scene.add(this.snow);
    this.scale = 1; this.small = null; this.ray = new THREE.Raycaster();
  }
  resize(w, h){
    const k = Math.min(1, 1920 / w) * Math.min(devicePixelRatio || 1, Math.max(1, 1920 / w)); this.w = Math.round(w * k); this.h = Math.round(h * k); this.r.setPixelRatio(1); this.r.setSize(this.w, this.h, false);
    this.hudC.width = Math.min(VW, this.w); this.hudC.height = Math.round(this.hudC.width * VH / VW); this.hudT?.dispose(); this.hudT = new THREE.CanvasTexture(this.hudC); this.hudT.colorSpace = THREE.NoColorSpace; this.hudT.premultiplyAlpha = true; this.hudT.generateMipmaps = false; this.hudT.minFilter = THREE.LinearFilter;
    this.outRT?.dispose(); this.outRT = new THREE.WebGLRenderTarget(this.w, this.h, {depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter});
    this.small?.dispose(); this.small = new THREE.WebGLRenderTarget(GW * 2, GH * 2, {depthBuffer: false}); this.comp.uniforms.uVH.value = this.copy.uniforms.uVH.value = VH;
    // 相機幾乎垂直往下，稍微前傾才看得出立體感；水平視野固定，牆多寬都看得到一樣的範圍
    // 直式手機拉近，生物才不會太小
    const c = this.cam; c.aspect = VW / VH; const halfW = this.halfW = 8 * clamp(c.aspect / 1.25, .45, 1), d = 12.5; this.k = 8 / halfW; c.fov = 2 * Math.atan(halfW / c.aspect / d) * 180 / Math.PI; c.position.set(0, d + .4, 2.6); c.lookAt(0, .4, 0); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.base = c.quaternion.clone(); this.setScale(this.scale);
  }
  setScale(s){ this.scale = s; this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(Math.round(this.w * s), Math.round(this.h * s), {type: THREE.HalfFloatType, samples: s < .75 ? 2 : 4}); this.snow.material.uniforms.uPx.value = this.w * s / 1600 * (this.k || 1); }
  ground(x, y, h = .5){ const v = new THREE.Vector3(x / VW * 2 - 1, 1 - y / VH * 2, .5).unproject(this.cam).sub(this.cam.position); return v.multiplyScalar((h - this.cam.position.y) / v.y).add(this.cam.position); }
  project(p){ const v = p.clone().project(this.cam); return [(v.x + 1) / 2 * VW, (1 - v.y) / 2 * VH]; }
  // spots：光圈清單（虛擬座標）；all：整個畫面全亮的比例
  draw(spots, {all = 0, fade = 1, roll = 0, scene = true, glow = 0, warm = 1} = {}){
    const r = this.r; this.comp.uniforms.uAll.value = all; this.comp.uniforms.uFade.value = fade; this.comp.uniforms.uWarm.value = warm;
    const act = spots.filter(s => !s.blank && s.alpha > .01).slice(0, MAXS);
    for (let i = 0; i < MAXS; i++){ const s = act[i]; if (s){ this.spots[i].set(s.x, s.y, s.rx, s.ry); this.spotA[i].set(s.ang, s.alpha, 0, 0); } else this.spotA[i].set(0, 0, 0, 0); }
    if (scene && (act.length || all > 0)){
      this.cam.quaternion.copy(this.base); this.cam.rotateZ(roll); this.cam.updateMatrixWorld();
      this.torches.forEach((l, i) => {
        const s = act[i] || (all > 0 && i === 0 ? {x: VW / 2, y: VH / 2, rx: VW * .62, ry: VW * .62} : null); if (!s){ l.intensity = 0; l.shadow.needsUpdate = false; return; }
        const g = this.ground(s.x, s.y); l.target.position.copy(g); l.position.set(g.x * .55 + (i ? 1.6 : -1.2), 9.5, g.z * .5 + 6.2); l.target.updateMatrixWorld();
        const R = Math.max(s.rx, s.ry) / VW * 2 * this.halfW * 1.3; l.angle = clamp(Math.atan(R / l.position.distanceTo(g)), .08, 1.2); l.penumbra = .3; l.intensity = 6; l.shadow.needsUpdate = true;
      });
      r.shadowMap.needsUpdate = true;
      // 只算光圈涵蓋的範圍，其餘本來就是黑的
      let x0 = VW, y0 = VH, x1 = 0, y1 = 0; for (const s of act){ const R = Math.max(s.rx, s.ry) + 12; x0 = Math.min(x0, s.x - R); x1 = Math.max(x1, s.x + R); y0 = Math.min(y0, s.y - R); y1 = Math.max(y1, s.y + R); } if (all > 0){ x0 = y0 = 0; x1 = VW; y1 = VH; }
      const W = this.rt.width, H = this.rt.height, a = clamp(x0 / VW, 0, 1) * W | 0, b = clamp(1 - y1 / VH, 0, 1) * H | 0; this.rt.scissorTest = true; this.rt.scissor.set(a, b, Math.ceil(clamp(x1 / VW, 0, 1) * W) - a, Math.ceil(clamp(1 - y0 / VH, 0, 1) * H) - b);
      r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, this.cam);
    }
    this.comp.uniforms.tS.value = this.rt.texture; this.comp.uniforms.tH.value = this.hudT; this.pass(this.comp, this.outRT);
    this.copy.uniforms.t.value = this.outRT.texture; this.copy.uniforms.uFlip.value = 0; this.copy.uniforms.uGlow.value = glow; this.pass(this.copy, null);
  }
  pass(m, target){ this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  // 讀回縮小版的投影畫面（第一列是畫面最上方）
  shrink(rt){ this.copy.uniforms.uTap.value.set(1 / rt.width, 1 / rt.height); this.copy.uniforms.t.value = this.outRT.texture; this.copy.uniforms.uFlip.value = 1; this.copy.uniforms.uGlow.value = 0; this.pass(this.copy, rt); this.copy.uniforms.uTap.value.set(0, 0); this.r.setRenderTarget(null); }
  readSmall(sync){ const b = new Uint8Array(GW * GH * 16), {width: w, height: h} = this.small; this.shrink(this.small); if (sync){ this.r.readRenderTargetPixels(this.small, 0, 0, w, h, b); return b; } return this.r.readRenderTargetPixelsAsync(this.small, 0, 0, w, h, b); }
  readImage(w, h){ if (this.img?.width !== w){ this.img?.dispose(); this.img = new THREE.WebGLRenderTarget(w, h, {depthBuffer: false}); } this.shrink(this.img); const b = new Uint8Array(w * h * 4); this.r.readRenderTargetPixels(this.img, 0, 0, w, h, b); return b; }
}
