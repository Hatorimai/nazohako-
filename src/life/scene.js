// ホームの 3D：部屋（room.js）を描き、年齢で窓の空が朝から夕方へ変わる。
import * as THREE from '../../vendor/three/build/three.module.min.js';
import { buildRoom } from './room.js';

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const sky = new THREE.Color(0xcfe8f5);
  const room = buildRoom(sky);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  const t0 = performance.now();

  // 22 歳は朝、50 歳は昼、70 歳を過ぎると夕方。
  function setAge(age) {
    const k = Math.max(0, Math.min(1, (age - 22) / 58));
    const stops = [[0, 0xcfe8f5], [0.45, 0xb8e0f5], [0.7, 0xf3e6cc], [0.88, 0xf4c49c], [1, 0xc9aecb]];
    let i = 0;
    while (i < stops.length - 2 && k > stops[i + 1][0]) i++;
    const [k0, c0] = stops[i], [k1, c1] = stops[i + 1];
    sky.copy(new THREE.Color(c0).lerp(new THREE.Color(c1), Math.min(1, (k - k0) / (k1 - k0))));
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const v = aspect < 1 ? 2.4 : 2.2;
    const hH = aspect > 1 ? v : v / aspect, hW = hH * aspect;
    Object.assign(camera, { left: -hW, right: hW, top: hH * (aspect < 1 ? 1.26 : 1.1), bottom: -hH * (aspect < 1 ? 0.74 : 0.9) });
    camera.updateProjectionMatrix();
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    camera.position.set(6 + Math.sin(t * 0.1) * 0.4, 6.2, 6 - Math.sin(t * 0.1) * 0.4);
    camera.lookAt(0, 0.55, 0);
    room.tick(now, sky);
    renderer.render(room.scene, camera);
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(frame);
  return { setAge, resize, setLife: room.update, activity: room.activity, snapshot: () => canvas.toDataURL('image/png') };
}
