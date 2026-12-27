// 生物圖鑑：在選單打開，一次看一種生物，可以拖曳轉動。用自己的小畫布，不影響遊戲畫面
import * as THREE from 'three';
import {SPECIES} from './creatures.js';
const $ = id => document.getElementById(id);
let r = null, scene, cam, mesh, cur = 0, yaw = .6, pitch = .55, drag = null, raf = 0, open = false;
const keys = Object.keys(SPECIES);
function show(i){
  cur = (i + keys.length) % keys.length; const K = SPECIES[keys[cur]];
  if (mesh) scene.remove(mesh);
  mesh = new THREE.Mesh(K.geo, K.material); scene.add(mesh);
  K.geo.computeBoundingSphere(); const b = K.geo.boundingSphere; mesh.position.copy(b.center).multiplyScalar(-1); mesh.userData.r = b.radius;
  $('galN').innerHTML = ''; $('galN').append(K.name, Object.assign(document.createElement('i'), {textContent: K.sci}));
  $('galF').textContent = K.fact; $('galH').textContent = `棲地：${K.home}　·　${K.pts} 分`;
  for (const [j, b] of [...$('galL').children].entries()) b.setAttribute('aria-pressed', j === cur);
}
function frame(){
  if (!open) return; raf = requestAnimationFrame(frame);
  const c = $('galC'), w = c.clientWidth, h = c.clientHeight; if (c.width !== w * devicePixelRatio | 0){ r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
  if (!drag) yaw += .004;
  const d = (mesh?.userData.r || 1) * (cam.aspect < 1 ? 3.6 : 2.6); cam.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(0, 0, 0);
  r.render(scene, cam);
}
export function openGallery(){
  if (!r){
    r = new THREE.WebGLRenderer({canvas: $('galC'), antialias: true}); r.setPixelRatio(Math.min(2, devicePixelRatio));
    scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, .05, 50);
    scene.add(new THREE.HemisphereLight(0xfff0d8, 0x2a2418, .9)); const l = new THREE.DirectionalLight(0xfff3dc, 2.2); l.position.set(2, 4, 3); scene.add(l);
    $('galL').append(...keys.map((k, i) => Object.assign(document.createElement('button'), {textContent: SPECIES[k].name, onclick: () => show(i)})));
    const c = $('galC');
    c.onpointerdown = e => { drag = {x: e.clientX, y: e.clientY}; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (!drag) return; yaw -= (e.clientX - drag.x) * .01; pitch = Math.max(-.2, Math.min(1.45, pitch + (e.clientY - drag.y) * .01)); drag = {x: e.clientX, y: e.clientY}; };
    c.onpointerup = c.onpointercancel = () => { drag = null; };
    $('galX').onclick = closeGallery;
    addEventListener('keydown', e => { if (!open) return; if (e.key === 'ArrowRight') show(cur + 1); else if (e.key === 'ArrowLeft') show(cur - 1); else if (e.key === 'Escape') closeGallery(); });
  }
  open = true; $('gal').hidden = false; show(cur); cancelAnimationFrame(raf); frame();
}
export function closeGallery(){ open = false; $('gal').hidden = true; cancelAnimationFrame(raf); }
export const isGalleryOpen = () => open;
