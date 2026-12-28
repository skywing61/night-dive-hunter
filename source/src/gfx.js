import * as THREE from 'three';
export const time = {value: 0};
export const rand = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
// 梯度雜訊（0～1）；per 不為 0 時可無縫重複
export function vnoise(x, y, s = 0, per = 0){
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const w = per ? n => ((n % per) + per) % per : n => n, d = (a, b) => { const t = h2(w(i + a), w(j + b), s) * 6.28318; return Math.cos(t) * (f - a) + Math.sin(t) * (g - b); };
  const a = d(0, 0), b = d(1, 0), c = d(0, 1), e = d(1, 1); return Math.min(1, Math.max(0, .5 + .85 * (a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v)));
}
export const fbm = (x, y, s = 0) => vnoise(x, y, s) * .55 + vnoise(x * 2.1, y * 2.1, s + 1) * .28 + vnoise(x * 4.3, y * 4.3, s + 2) * .17;
export const noise3 = (x, y, z, s = 0) => (fbm(x + 11, y + z * .7, s) + fbm(y + 31, z + x * .6, s + 5) + fbm(z + 57, x + y * .8, s + 9)) / 3;

// 可無縫重複的雜訊貼圖：R 大塊、G 中等、B 稜線、A 細粒
function noiseTexture(){
  const N = 256, d = new Uint8Array(N * N * 4), oct = (x, y, per, n, s, f) => { let v = 0, a = .5, t = 0; for (let i = 0; i < n; i++){ v += a * f(vnoise(x * per, y * per, s + i, per)); t += a; a *= .5; per *= 2; } return v / t; };
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4){
    const x = i / N, y = j / N;
    d[k] = 255 * oct(x, y, 4, 5, 1, v => v); d[k + 1] = 255 * oct(x, y, 9, 4, 20, v => v);
    d[k + 2] = 255 * oct(x, y, 6, 4, 40, v => 1 - Math.abs(2 * v - 1)); d[k + 3] = 255 * oct(x, y, 40, 2, 60, v => v);
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const noise = {value: null};
const FN = `
uniform sampler2D uNoise; uniform float uTime; varying vec3 vP; varying vec3 vN0; varying float vR;
vec4 tri(vec3 p){ vec3 w = pow(abs(vN0), vec3(3.)); w /= w.x + w.y + w.z; return texture2D(uNoise, p.zy) * w.x + texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy) * w.z; }
vec3 bumpN(vec3 N, vec3 vp, float h, float k, float fd){ vec3 sx = dFdx(vp), sy = dFdy(vp), r1 = cross(sy, N), r2 = cross(N, sx); float dt = dot(sx, r1) * fd; vec3 g = sign(dt) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(dt) * N - k * g); }
`;
// 每種表面只寫兩段：怎麼上色（改 diffuseColor.rgb 與 hgt）、起伏多深
// 照片貼圖（photo）只壓掉藍色與太亮的白（見下方 USE_MAP），免得被當成手電筒；不再疊加程式花紋
const SURF = {
  photo: `hgt = 0.;`,
  skin: `hgt = 0.;`,
  ground: `vec4 a = tri(vP * .11), b = tri(vP * .43), c = tri(vP * 1.7);
    float rock = smoothstep(.34, .62, vR + (b.r - .5) * .5);
    float rip = sin(vP.z * 9. + a.r * 26. + b.r * 7.) * .5 + .5;
    vec3 sand = mix(vec3(.17, .145, .105), vec3(.40, .35, .26), c.a * .7 + b.g * .7 - .2) * (.78 + .26 * rip) * .62;
    sand = mix(sand, vec3(.07, .055, .04), smoothstep(.62, .72, c.a) * .7); sand = mix(sand, vec3(.55, .48, .36), smoothstep(.66, .74, 1. - c.a) * .6);
    vec3 rk = mix(vec3(.035, .03, .022), vec3(.20, .165, .11), b.b * .9 + c.g * .6 - .55);
    rk = mix(rk, vec3(.30, .085, .11), smoothstep(.54, .66, a.g + (c.g - .5) * .4) * .8);
    rk = mix(rk, vec3(.11, .125, .035), smoothstep(.52, .64, b.r + (c.r - .5) * .4) * .8);
    rk *= .65 + .8 * c.a; rk *= .45 + .75 * smoothstep(.45, .85, b.b);
    diffuseColor.rgb = mix(sand, rk, rock); hgt = mix(rip * .03 + c.a * .003, b.b * .10 + c.b * .022 + c.a * .004, rock);`,
  rock: `vec4 a = tri(vP * .16 + vR), b = tri(vP * .55), c = tri(vP * 1.9);
    vec3 rk = mix(vec3(.04, .034, .025), vec3(.26, .215, .145), b.b * .9 + c.g * .6 - .55);
    rk = mix(rk, vec3(.34, .09, .125), smoothstep(.50, .60, a.r + (c.g - .5) * .4) * .8);
    rk = mix(rk, vec3(.13, .14, .04), smoothstep(.52, .62, b.g + (c.r - .5) * .4) * .85);
    rk = mix(rk, vec3(.50, .24, .06), smoothstep(.74, .80, a.b * .75 + c.a * .25) * .7);
    rk *= .65 + .8 * c.a; rk *= .45 + .75 * smoothstep(.45, .85, b.b);
    diffuseColor.rgb = rk; hgt = b.b * .10 + c.b * .022 + c.a * .004;`,
  brain: `vec4 a = tri(vP * .22 + vR), c = tri(vP * 2.4); float g = abs(sin(a.r * 50. + a.g * 14.)); g = smoothstep(.05, .7, g);
    diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.34, .36, .26), diffuseColor.rgb * .95, g) * (.8 + c.a * .4); hgt = g * .03 + c.a * .002;`,
  coral: `vec4 b = tri(vP * .9 + vR), c = tri(vP * 3.1); diffuseColor.rgb *= .62 + .45 * b.g + .45 * c.a * c.a; hgt = c.a * .004 + c.b * .007;`,
  shell: `vec4 b = tri(vP * .8 + vR), c = tri(vP * 2.7); float m = smoothstep(.45, .62, b.r + (c.g - .5) * .35);
    diffuseColor.rgb *= mix(vec3(.55, .42, .36), vec3(1.2, 1.12, 1.), m); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .70, .42), smoothstep(.71, .77, c.a) * .75 * uSpots);
    hgt = c.a * .0035 + c.b * .006;`,
  fish: `vec4 c = tri(vP * 2.2); vec2 q = vec2(vP.z * 26., vP.y * 30.); q.x += step(.5, fract(q.y * .5)) * .5; vec2 f = fract(q) - vec2(.2, .5); float s = 1. - smoothstep(.2, .75, length(f));
    diffuseColor.rgb *= .72 + .42 * s + .2 * c.a; hgt = s * .004;`,
};
export function surface(kind, o = {}){
  const {bump = 1, spots = 0, anim = '', world = false, ...std} = o;
  noise.value ||= noiseTexture();
  const m = new THREE.MeshStandardMaterial({vertexColors: kind !== 'rock', roughness: .8, metalness: 0, ...std});
  m.onBeforeCompile = sh => {
    sh.uniforms.uNoise = noise; sh.uniforms.uTime = time; sh.uniforms.uSpots = {value: spots};
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uTime; varying vec3 vP; varying vec3 vN0; varying float vR; ${anim ? 'attribute vec4 aw; attribute vec2 ap;' : ''} ${kind === 'skin' ? 'attribute float pw; varying float vPw;' : ''} ${kind === 'ground' ? 'attribute float rocky;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vP = position; vN0 = normalize(normal); vR = ${kind === 'ground' ? 'rocky' : '0.'}; ${kind === 'skin' ? 'vPw = pw;' : ''}
float ph = modelMatrix[3].x * 3.1;
#ifdef USE_INSTANCING
  vP *= length(instanceMatrix[0].xyz); vR = fract(instanceMatrix[3].x * 1.37 + instanceMatrix[3].z * .71); ph = instanceMatrix[3].x * 3. + instanceMatrix[3].z;
#endif
${anim}`);
    // skin：照片依 pw 的比重蓋在頂點色上（腳、觸角等沒有照片的部位用頂點色），照片的明暗也做成細微的凹凸；pw 大於 1 的部位依照片透明度剪出形狀
    const SKIN = `vec4 sk = texture2D(map, vMapUv); sk.b = min(sk.b, sk.g * .8); sk.rgb *= .85; float sw = min(vPw, 1.) * sk.a;
      if (vPw > 1.5 && sk.a < .5) discard; diffuseColor.rgb = mix(diffuseColor.rgb, sk.rgb, sw); hgt = dot(sk.rgb, vec3(.3, .6, .1)) * .014 * sw;`;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSpots;' + FN + (kind === 'skin' ? 'varying float vPw;' : ''))
      .replace('#include <map_fragment>', kind === 'skin' ? '' : '#include <map_fragment>')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${kind === 'skin' ? '' : '#ifdef USE_MAP\ndiffuseColor.b = min(diffuseColor.b, diffuseColor.g * .8); diffuseColor.rgb *= .85;\n#endif'}\nfloat hgt = 0.; {${SURF[kind]}}\n${kind === 'skin' ? '#ifdef USE_MAP\n' + SKIN + '\n#endif' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, -vViewPosition, hgt * ${bump.toFixed(2)}, 1., faceDirection);`);
  };
  m.customProgramCacheKey = () => kind + bump + anim + spots; return m;
}
// 關節擺動：aw = 支點與幅度，ap = 相位與模式（0 腳、1 觸角）
export const LIMB = `{ float s = sin(uTime * (ap.y > .5 ? 1.3 : 5.) + ap.x + ph) * aw.w; vec3 d = transformed - aw.xyz;
  if (ap.y > .5){ float L = dot(d, d); transformed.x += s * L; transformed.y += .4 * s * L; } else { float c = cos(s), n = sin(s); transformed = aw.xyz + vec3(c * d.x + n * d.z, d.y, -n * d.x + c * d.z); } }`;
export const SWIM = `{ float k = smoothstep(-.7, 1., position.z); transformed.x += sin(position.z * 3.2 - uTime * 7. + ph) * (.03 + .16 * k); }`;
export const SWAY = `{ float k = position.y * position.y; transformed.x += sin(uTime * 1.1 + ph + position.x * 2.) * .16 * k; transformed.z += cos(uTime * .9 + ph) * .13 * k; }`;
// 海參慢慢蠕動：身體一節一節地起伏、尾端輕輕擺
export const WORM = `{ float k = position.z + .9; transformed.y += sin(position.z * 7. - uTime * 1.6 + ph) * .012 * (1. + position.y * 4.); transformed.x += sin(position.z * 2.2 - uTime * .6 + ph) * .035 * k * k; }`;
// 睡覺的魚：尾巴和胸鰭偶爾輕輕擺
export const REST = `{ float k = smoothstep(-.2, 1., position.z); transformed.x += sin(position.z * 2.6 - uTime * 1.4 + ph) * .035 * k; }`;
