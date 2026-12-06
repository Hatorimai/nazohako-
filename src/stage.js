// 3D の舞台：夜の古道具屋のカウンターと、後ろの飾り棚。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodTex, feltTex, wallTex, makeItem, setDirt, addScar } from './models.js';

const { PI } = Math;

export const LAYOUT = {
  tray: [new THREE.Vector3(-0.8, 0, 0.32), new THREE.Vector3(0, 0, 0.32), new THREE.Vector3(0.8, 0, 0.32)],
  open: new THREE.Vector3(0, 0, 0.5),
  shelfZ: -2.05,
  shelfRows: [0.32, 0.92, 1.52, 2.12],
  shelfCols: 6,
  shelfW: 2.6,
};

export function slotPos(i) {
  const row = Math.floor(i / LAYOUT.shelfCols), col = i % LAYOUT.shelfCols;
  const x = -LAYOUT.shelfW / 2 + (col + 0.5) * (LAYOUT.shelfW / LAYOUT.shelfCols);
  return new THREE.Vector3(x, LAYOUT.shelfRows[row] + 0.02, LAYOUT.shelfZ);
}

// 視点。dir は注視点から見たカメラの向き、w・h は収めたい幅と高さ。
const VIEWS = {
  tray: { at: new THREE.Vector3(0, 0.24, 0.32), dir: new THREE.Vector3(0, 0.5, 1), w: 2.3, h: 0.9, top: 0.2, bottom: 0.16 },
  open: { at: new THREE.Vector3(0, 0.3, 0.5), dir: new THREE.Vector3(0, 0.75, 1), w: 1.55, h: 1.25, top: 0.14, bottom: 0.1 },
  item: { at: new THREE.Vector3(0, 0.88, 0.52), dir: new THREE.Vector3(0, 0.28, 1), w: 1.05, h: 1.0, top: 0.14, bottom: 0.42 },
  shelf: { at: new THREE.Vector3(0, 1.26, LAYOUT.shelfZ), dir: new THREE.Vector3(0, 0.06, 1), w: 2.8, h: 2.45, top: 0.1, bottom: 0.24 },
};

function radialTex(stops) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => gr.addColorStop(o, col));
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0e0b09);
  scene.fog = new THREE.Fog(0x0e0b09, 6, 14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);

  // ---------- 明かり ----------
  scene.add(new THREE.HemisphereLight(0xffe2c0, 0x1a1410, 0.22));
  const lamp = new THREE.SpotLight(0xffd8a8, 26, 7, PI / 5.2, 0.6, 1.8);
  lamp.position.set(0.2, 3.4, 1.3); lamp.target.position.set(0, 0, 0.35);
  lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0004; lamp.shadow.radius = 4;
  scene.add(lamp, lamp.target);
  const fill = new THREE.DirectionalLight(0x8fa8d8, 0.35); fill.position.set(-3, 2, 3); scene.add(fill);
  const shelfLight = new THREE.SpotLight(0xffc890, 16, 6, PI / 3.6, 0.75, 1.4);
  shelfLight.position.set(0, 3.1, -0.6); shelfLight.target.position.set(0, 1.1, LAYOUT.shelfZ); scene.add(shelfLight, shelfLight.target);

  // ---------- カウンター ----------
  const counterWood = new THREE.MeshStandardMaterial({ map: woodTex('#5a3620', 21), roughness: 0.55 });
  counterWood.map.repeat.set(3, 1);
  const counter = new THREE.Mesh(new RoundedBoxGeometry(4.4, 0.16, 2.0, 3, 0.04), counterWood);
  counter.position.set(0, -0.08, 0.2); counter.receiveShadow = true; scene.add(counter);
  const front = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.2, 0.1), new THREE.MeshStandardMaterial({ map: woodTex('#3a2414', 22), roughness: 0.7 }));
  front.position.set(0, -0.76, 1.15); scene.add(front);
  const felt = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.45), new THREE.MeshStandardMaterial({ map: feltTex(), roughness: 1 }));
  felt.material.map.repeat.set(3, 2);
  felt.rotation.x = -PI / 2; felt.position.set(0, 0.002, 0.35); felt.receiveShadow = true; scene.add(felt);
  const trim = new THREE.MeshStandardMaterial({ color: 0xb08a4a, metalness: 1, roughness: 0.35 });
  for (const z of [-0.375, 1.075]) { const b = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.012, 0.02), trim); b.position.set(0, 0.006, z); scene.add(b); }

  // 小物：帳面と真鍮のベル（雰囲気）
  const ledger = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.06, 0.4, 2, 0.015), new THREE.MeshStandardMaterial({ color: 0x5a1e1a, roughness: 0.7 }));
  ledger.position.set(-1.85, 0.03, 0.75); ledger.rotation.y = 0.3; ledger.castShadow = true; scene.add(ledger);
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.36), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 }));
  pages.position.set(-1.84, 0.035, 0.75); pages.rotation.y = 0.3; scene.add(pages);

  // ---------- 壁と棚 ----------
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.95 }));
  wall.material.map.repeat.set(6, 3);
  wall.position.set(0, 1.5, LAYOUT.shelfZ - 0.32); wall.receiveShadow = true; scene.add(wall);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshStandardMaterial({ color: 0x1a120c, roughness: 0.9 }));
  floor.rotation.x = -PI / 2; floor.position.y = -1.35; scene.add(floor);
  const shelfWood = new THREE.MeshStandardMaterial({ map: woodTex('#4a2c18', 31), roughness: 0.6 });
  const shelf = new THREE.Group(); scene.add(shelf);
  const sw = LAYOUT.shelfW + 0.2;
  for (const y of LAYOUT.shelfRows) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.05, 0.42), shelfWood); b.position.set(0, y - 0.025, LAYOUT.shelfZ); b.receiveShadow = b.castShadow = true; shelf.add(b);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.03, 0.015), trim); lip.position.set(0, y - 0.035, LAYOUT.shelfZ + 0.21); shelf.add(lip);
  }
  for (const x of [-sw / 2, sw / 2]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.4, 0.44), shelfWood); s.position.set(x, 1.2, LAYOUT.shelfZ); s.castShadow = true; shelf.add(s); }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(sw, 2.4), new THREE.MeshStandardMaterial({ color: 0x241612, roughness: 1 }));
  back.position.set(0, 1.2, LAYOUT.shelfZ - 0.21); shelf.add(back);
  const top = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.12, 0.08, 0.5), shelfWood); top.position.set(0, 2.42, LAYOUT.shelfZ); shelf.add(top);

  // 棚の台座（空いた場所に置く小さな台）
  const standGeo = new THREE.CylinderGeometry(0.12, 0.13, 0.025, 28);
  const standMat = new THREE.MeshStandardMaterial({ color: 0x3a1418, roughness: 0.9 });
  const stands = [];
  for (let i = 0; i < 24; i++) {
    const s = new THREE.Mesh(standGeo, standMat); s.position.copy(slotPos(i)); s.position.y += 0.0125; s.receiveShadow = true; s.visible = false; scene.add(s); stands.push(s);
  }

  // ---------- 吊りランプ ----------
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0x2c3a2a, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
  shade.position.set(0.2, 3.25, 1.2); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0d0 }));
  bulb.position.set(0.2, 3.13, 1.2); scene.add(bulb);

  // ---------- 浮かぶほこり ----------
  const dustN = 160, dustPos = new Float32Array(dustN * 3), dustVel = [];
  for (let i = 0; i < dustN; i++) { dustPos.set([(Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3], i * 3); dustVel.push(Math.random() * 0.03 + 0.005); }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dotTex = radialTex([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.025, map: dotTex, transparent: true, opacity: 0.5, depthWrite: false, color: 0xffe2b8, blending: THREE.AdditiveBlending }));
  scene.add(dust);

  // ---------- 光の演出 ----------
  const haloTex = radialTex([[0, 'rgba(255,255,255,.9)'], [0.25, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.6); scene.add(halo);
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const beamCanvas = document.createElement('canvas'); beamCanvas.width = 4; beamCanvas.height = 128;
  { const g = beamCanvas.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); }
  beamMat.alphaMap = new THREE.CanvasTexture(beamCanvas);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 1.3, 32, 1, true), beamMat);
  beam.visible = false; scene.add(beam);
  const glow = new THREE.PointLight(0xffd890, 0, 2.5, 1.5); scene.add(glow);

  // 火花の粒
  const PN = 400, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), parts = [];
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.028, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  for (let i = 0; i < PN; i++) parts.push({ life: 0 });
  function burst(pos, color, n = 40, speed = 1.6, opts = {}) {
    const c = new THREE.Color(color);
    for (let k = 0, i = 0; i < PN && k < n; i++) {
      const p = parts[i]; if (p.life > 0) continue; k++;
      p.life = p.max = (opts.life || 0.9) * (0.6 + Math.random() * 0.6);
      p.x = pos.x + (Math.random() - 0.5) * (opts.spread || 0.1); p.y = pos.y + (Math.random() - 0.5) * (opts.spread || 0.1); p.z = pos.z + (Math.random() - 0.5) * (opts.spread || 0.1);
      const a = Math.random() * PI * 2, up = opts.up ?? 0.8;
      const v = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * v * (1 - up * 0.5); p.vz = Math.sin(a) * v * (1 - up * 0.5); p.vy = v * (up + Math.random() * 0.5);
      p.g = opts.gravity ?? 3; p.c = c.clone().offsetHSL((Math.random() - 0.5) * 0.06, 0, (Math.random() - 0.5) * 0.15);
    }
  }
  function updateParts(dt) {
    for (let i = 0; i < PN; i++) {
      const p = parts[i];
      if (p.life <= 0) { pPos[i * 3 + 1] = -99; continue; }
      p.life -= dt; p.vy -= p.g * dt; p.vx *= 0.985; p.vz *= 0.985;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.01) { p.y = 0.01; p.vy *= -0.3; }
      const k = Math.max(0, p.life / p.max);
      pPos.set([p.x, p.y, p.z], i * 3); pCol.set([p.c.r * k, p.c.g * k, p.c.b * k], i * 3);
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;
  }

  // ---------- 後処理 ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.4, 0.5, 0.9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- カメラ ----------
  let W = 1, H = 1, viewName = 'tray';
  const camPos = new THREE.Vector3(0, 2, 4), camAt = new THREE.Vector3(0, 0.3, 0.3);
  const goalPos = camPos.clone(), goalAt = camAt.clone();
  // 画面の上下の UI を避けて、見せたい物が空いた所の真ん中に来るように、注視点をずらす
  function goalFor(name) {
    const v = VIEWS[name];
    const aspect = W / H;
    const usable = 1 - v.top - v.bottom;
    const fv = camera.fov * PI / 180;
    const fvU = 2 * Math.atan(Math.tan(fv / 2) * usable);
    const fh = 2 * Math.atan(Math.tan(fv / 2) * aspect);
    const d = Math.max(v.w / 2 / Math.tan(fh / 2), v.h / 2 / Math.tan(fvU / 2)) + 0.3;
    const dir = v.dir.clone().normalize();
    const pos = v.at.clone().addScaledVector(dir, d);
    const c = (v.top + (1 - v.bottom)) / 2; // 空いた所の中心（上から）
    const up = new THREE.Vector3(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
    const shift = (c - 0.5) * 2 * d * Math.tan(fv / 2);
    const at = v.at.clone().addScaledVector(up, shift);
    return { pos: pos.addScaledVector(up, shift), at };
  }
  function setView(name, instant) {
    viewName = name;
    const g = goalFor(name);
    goalPos.copy(g.pos); goalAt.copy(g.at);
    if (instant) { camPos.copy(goalPos); camAt.copy(goalAt); }
  }
  // 大きさは表示されているキャンバスそのものから取る（iPhone の Safari ではバーの出入りで
  // window.innerHeight とキャンバスの高さがずれ、タップの位置と描画がずれるため）
  let rect = canvas.getBoundingClientRect();
  function resize() {
    rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width)); H = Math.max(1, Math.round(rect.height));
    renderer.setSize(W, H, false);
    composer.setSize(W, H);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    const g = goalFor(viewName); goalPos.copy(g.pos); goalAt.copy(g.at);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize(); setView('tray', true);

  let shakeT = 0, shakeAmp = 0;
  const shake = (amp = 0.03, t = 0.25) => { shakeAmp = amp; shakeT = t; };

  let time = 0;
  function update(dt) {
    time += dt;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const k = 1 - Math.exp(-dt * 4.5);
    camPos.lerp(goalPos, k); camAt.lerp(goalAt, k);
    camera.position.copy(camPos);
    if (shakeT > 0) { shakeT -= dt; const a = shakeAmp * Math.max(0, shakeT) * 4; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }
    camera.lookAt(camAt);
    // ほこり
    for (let i = 0; i < dustN; i++) {
      let y = dustPos[i * 3 + 1] + dustVel[i] * dt;
      if (y > 3) y = 0;
      dustPos[i * 3 + 1] = y; dustPos[i * 3] += Math.sin(time * 0.3 + i) * 0.0008;
    }
    dustGeo.attributes.position.needsUpdate = true;
    updateParts(dt);
    lamp.intensity = 26 + Math.sin(time * 7.3) * 0.3 + Math.sin(time * 2.1) * 0.4;
  }
  function render() { composer.render(); }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  // x, y は画面（clientX, clientY）の座標
  const toNdc = (x, y) => ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  function pick(x, y, objs) {
    toNdc(x, y);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects(objs, true);
  }
  const tmp = new THREE.Vector3();
  function toScreen(v) {
    tmp.copy(v).project(camera);
    return { x: rect.left + (tmp.x + 1) / 2 * rect.width, y: rect.top + (1 - tmp.y) / 2 * rect.height, behind: tmp.z > 1 };
  }
  function worldOnPlane(x, y, planeY) {
    toNdc(x, y);
    ray.setFromCamera(ndc, camera);
    const t = (planeY - ray.ray.origin.y) / ray.ray.direction.y;
    return ray.ray.origin.clone().addScaledVector(ray.ray.direction, t);
  }

  return {
    renderer, scene, camera, composer, bloom, halo, beam, glow, stands, lamp,
    setView, update, render, pick, toScreen, worldOnPlane, burst, shake,
    get view() { return viewName; }, get size() { return { W, H }; },
  };
}

// ---------- 図鑑と共有画像のための、品だけの小さな撮影台 ----------
let thumbR = null, thumbScene = null, thumbCam = null;
function thumbSetup() {
  if (thumbR) return;
  thumbR = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  thumbR.setSize(256, 256, false);
  thumbR.outputColorSpace = THREE.SRGBColorSpace;
  thumbR.toneMapping = THREE.ACESFilmicToneMapping;
  thumbScene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(thumbR);
  thumbScene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  thumbScene.environmentIntensity = 0.6;
  thumbScene.add(new THREE.HemisphereLight(0xfff0e0, 0x302820, 0.8));
  const d = new THREE.DirectionalLight(0xffe8d0, 2.2); d.position.set(1.5, 3, 2.5); thumbScene.add(d);
  thumbCam = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
}

export function snapItem(item, size = 256, opts = {}) {
  thumbSetup();
  thumbR.setSize(size, size, false);
  const g = makeItem(item);
  if (item.scar) addScar(g, item.seed);
  setDirt(g, opts.dirt ?? 0);
  if (opts.silhouette) g.traverse(o => { if (o.isMesh) o.material = new THREE.MeshBasicMaterial({ color: 0x3a322a }); });
  return snapObj(g, size);
}

// 好きな模型を撮る（撮ったあと模型は捨てる）
export function snapObj(g, size = 256) {
  thumbSetup();
  thumbR.setSize(size, size, false);
  g.rotation.y = -0.5;
  thumbScene.add(g);
  const box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
  const dist = r / Math.sin((thumbCam.fov * PI / 180) / 2) * 1.02;
  thumbCam.position.set(c.x, c.y + dist * 0.35, c.z + dist * 0.94);
  thumbCam.lookAt(c);
  thumbR.render(thumbScene, thumbCam);
  const url = thumbR.domElement.toDataURL('image/png');
  thumbScene.remove(g);
  g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return url;
}
