import * as THREE from 'three';
import {surface, SWIM, WORM, REST} from './gfx.js';
import akahata from './models/akahata.js';
import lobster from './models/lobster.js';
import slipper from './models/slipper.js';
import thenus from './models/thenus.js';
import soldier from './models/soldier.js';
import crab from './models/crab.js';
import seacuc from './models/seacuc.js';
import turban from './models/turban.js';
import parrot from './models/parrot.js';
// 頭朝 -z（畫面上方），離地面 y = 0。尺寸單位約 10 公分，為了投影好認，刻意比真實比例大。
// 每種生物都是「低面數網格 + 真實照片貼圖」：石斑魚來自 CC0 的 3D 模型，其他八種用 scripts/photo_relief.py 從開放授權照片做成（來源見 NOTICE.md）。
// 每種生物的外觀與棲地依據見 物種考究.md。遊戲裡不能有藍光（手電筒辨識靠藍光），貼圖的藍色會在著色器裡壓低。

// 網格加上照片貼圖（格式見 scripts/bake_glb.py、scripts/photo_relief.py）
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
function textured(d){
  const q = new Int16Array(b64(d.pos).buffer), u = new Uint16Array(b64(d.uv).buffer), idx = new Uint16Array(b64(d.idx).buffer), P = new Float32Array(q.length), UV = new Float32Array(u.length);
  for (let i = 0; i < q.length; i++){ const k = i % 3; P[i] = d.lo[k] + (q[i] + 32768) / 65535 * (d.hi[k] - d.lo[k]); }
  for (let i = 0; i < u.length; i++) UV[i] = u[i] / 65535;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); return g;
}
function photo(src){ const t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t; }

// name 中文俗名、sci 學名、fact 抓到時顯示的一句介紹、where 只出現在礁石（reef）或沙地（sand），沒寫就兩邊都可以
export const SPECIES = {
  parrot:  {name: '紅紫鸚哥魚', sci: 'Scarus rubroviolaceus', fact: '晚上會停下來睡覺；很多鸚哥魚睡前會分泌黏液，把自己包成「睡袋」', pts: 8, size: 1.75, w: 0, rest: true, alt: .5, lean: .9, cocoon: true, where: 'reef', make: () => textured(parrot), tex: parrot.tex, mat: {roughness: .4, anim: REST}},   // w 為 0：不隨機抽，由 main.js 每隔一段路放一隻
  lobster: {name: '密毛龍蝦', sci: 'Panulirus penicillatus', fact: '白天躲在礁石縫，晚上才出來覓食；住在很淺的礁石區，沒有大螯', pts: 5, size: 1, w: 2, walk: .12, where: 'reef', make: () => textured(lobster), tex: lobster.tex, mat: {roughness: .45}},
  slipper: {name: '鱗突擬扇蝦', sci: 'Scyllarides squammosus', fact: '沒有長觸角，前面兩對扁扁的板子其實是觸角；背上滿是疣狀突起', pts: 4, size: 1.12, w: 1.8, where: 'reef', make: () => textured(slipper), tex: slipper.tex, mat: {roughness: .6}},
  thenus:  {name: '琵琶蝦', sci: 'Thenus orientalis（東方扁蝦）', fact: '住在沙或泥質的海底，不住珊瑚礁；眼睛長在頭甲的兩側', pts: 4, size: 1.1, w: 1.6, where: 'sand', make: () => textured(thenus), tex: thenus.tex, mat: {roughness: .6}},
  soldier: {name: '康德鋸鱗魚', sci: 'Myripristis kuntee', fact: '眼睛特別大，適合在暗處看東西；白天躲在礁洞，晚上才出來找食物', pts: 3, size: 1.05, w: 2, swim: true, lean: .9, make: () => textured(soldier), tex: soldier.tex, mat: {roughness: .35, anim: SWIM}},
  grouper: {name: '橫帶石斑魚', sci: 'Epinephelus fasciatus', fact: '身上有 5～6 條紅色橫帶，背鰭棘之間的鰭膜尖端黑色；埋伏在礁石旁吃小蝦小蟹', pts: 3, size: 1.15, w: 2, swim: true, make: () => textured(akahata), tex: akahata.tex, mat: {roughness: .4, anim: SWIM}},
  crab:    {name: '紅斑瓢蟹', sci: 'Carpilius maculatus', fact: '背甲上有 11 個紅斑；晚上出來找螺吃，用大螯把螺殼夾碎', pts: 2, size: .95, w: 3, where: 'reef', make: () => textured(crab), tex: crab.tex, mat: {roughness: .4}},
  seacuc:  {name: '黃疣海參', sci: 'Holothuria hilla', fact: '背上長滿奶油色的肉刺，嘴邊有一圈約 20 根黃色觸手', pts: 2, size: 1, w: 2, walk: .03, make: () => textured(seacuc), tex: seacuc.tex, mat: {roughness: .55, anim: WORM}},
  turban:  {name: '銀口蠑螺', sci: 'Turbo argyrostomus', fact: '殼口是銀白色的；遇到危險就縮進殼裡，用石灰質的口蓋把門關上', pts: 1, size: .82, w: 2.6, where: 'reef', make: () => textured(turban), tex: turban.tex, mat: {roughness: .55}},
};
export function initSpecies(){ for (const s of Object.values(SPECIES)){ s.geo = s.make(); s.material = surface('photo', {...s.mat, map: photo(s.tex), alphaTest: .5, side: THREE.DoubleSide, vertexColors: false}); } }
