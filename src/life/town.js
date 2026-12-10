// 浮かぶ島の小さな町。総資産の段で建物が増え、年齢で空の色が朝から夕方へ変わる。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { buildRoom } from './room.js';

const { PI } = Math;
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });

function windowTex(cols, rows, wall, glass) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = wall; g.fillRect(0, 0, 64, 128);
  g.fillStyle = glass;
  const cw = 64 / cols, rh = 128 / rows;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) g.fillRect(x * cw + cw * 0.22, y * rh + rh * 0.25, cw * 0.56, rh * 0.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function box(w, h, d, m, r = 0.04) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), m);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.y = h / 2;
  return mesh;
}
function roof(w, d, h, m) {
  const g = new THREE.CylinderGeometry(0, 1, 1, 4, 1);
  g.rotateY(PI / 4);
  const mesh = new THREE.Mesh(g, m);
  mesh.scale.set(w * 0.75, h, d * 0.75);
  mesh.castShadow = true;
  return mesh;
}

const B = {
  tree(s = 1) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.22, 6), mat(0x8a6040));
    trunk.position.y = 0.11; trunk.castShadow = true; g.add(trunk);
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), mat(0x5fae5a, { flatShading: true }));
    leaf.position.y = 0.36; leaf.castShadow = true; g.add(leaf);
    g.scale.setScalar(s);
    return g;
  },
  tent() {
    const g = new THREE.Group();
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.36, 4), mat(0xb59b7a, { flatShading: true }));
    t.position.y = 0.18; t.rotation.y = PI / 4; t.castShadow = true; g.add(t);
    return g;
  },
  house(wall = 0xf3e6cf, top = 0xd06a4e) {
    const g = new THREE.Group();
    g.add(box(0.5, 0.36, 0.44, mat(wall)));
    const r = roof(0.62, 0.56, 0.26, mat(top, { flatShading: true })); r.position.y = 0.49; g.add(r);
    const door = box(0.1, 0.16, 0.02, mat(0x7a5236)); door.position.set(0, 0.08, 0.225); g.add(door);
    return g;
  },
  shop() {
    const g = new THREE.Group();
    g.add(box(0.6, 0.42, 0.46, mat(0xfbeee0)));
    const awn = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.16), mat(0x3f8f8a));
    awn.position.set(0, 0.3, 0.29); awn.rotation.x = 0.35; awn.castShadow = true; g.add(awn);
    const top = box(0.64, 0.06, 0.5, mat(0x3f8f8a)); top.position.y = 0.45; g.add(top);
    return g;
  },
  apartment() {
    const g = new THREE.Group();
    const t = windowTex(3, 5, '#e9d9c4', '#7fa7c9');
    g.add(box(0.5, 1.0, 0.5, mat(0xffffff, { map: t })));
    const cap = box(0.54, 0.05, 0.54, mat(0x9b7d64)); cap.position.y = 1.02; g.add(cap);
    return g;
  },
  park() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.06, 20), mat(0xd9d2c3));
    base.position.y = 0.03; base.receiveShadow = true; g.add(base);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20), mat(0x6fb7d9, { roughness: 0.2 }));
    water.position.y = 0.065; g.add(water);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.24, 8), mat(0xd9d2c3));
    col.position.y = 0.16; g.add(col);
    return g;
  },
  school() {
    const g = new THREE.Group();
    const t = windowTex(6, 2, '#f5efe6', '#8fb3cf');
    g.add(box(1.0, 0.5, 0.4, mat(0xffffff, { map: t })));
    const tower = box(0.2, 0.75, 0.2, mat(0xf5efe6)); g.add(tower);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.06, 16), mat(0xffffff));
    clock.position.set(0, 0.64, 0.101); g.add(clock);
    const r = roof(0.26, 0.26, 0.16, mat(0x6d86b8, { flatShading: true })); r.position.y = 0.83; g.add(r);
    return g;
  },
  tower(h = 1.6, wall = '#cfd9e6', glass = '#5d86b5') {
    const g = new THREE.Group();
    const t = windowTex(4, 9, wall, glass);
    g.add(box(0.46, h, 0.46, mat(0xffffff, { map: t, roughness: 0.4 })));
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 4), mat(0x999999));
    ant.position.y = h + 0.15; g.add(ant);
    return g;
  },
  mill() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.7, 8), mat(0xf4ede2));
    body.position.y = 0.35; body.castShadow = true; g.add(body);
    const hub = new THREE.Group(); hub.position.set(0, 0.62, 0.17);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.01), mat(0xc9a57a));
      blade.position.y = 0.17; const arm = new THREE.Group(); arm.rotation.z = i * PI / 2; arm.add(blade); hub.add(arm);
    }
    g.add(hub); g.userData.spin = hub;
    return g;
  },
  balloon() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat(0xe9785b));
    b.scale.y = 1.15; b.position.y = 1.9; g.add(b);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.08), mat(0x8a6040));
    basket.position.y = 1.58; g.add(basket);
    g.userData.float = true;
    return g;
  },
};

// 段ごとに増える建物（前の段の分も残る）。[段, 種類, x, z, 引数]
const PLAN = [
  [0, 'tent', 0.2, 0.3],
  [1, 'house', 0, 0.35], [1, 'tree', 0.7, 0.6], [1, 'tree', -0.6, 0.9, [0.8]],
  [2, 'shop', -0.85, 0.05], [2, 'tree', 1.1, -0.2, [1.1]], [2, 'house', 0.75, 1.05, [0xe9f0f5, 0x5b7fa6]],
  [3, 'apartment', 0.85, -0.75], [3, 'park', -0.2, 1.35], [3, 'tree', -1.35, 0.7],
  [4, 'school', -0.6, -1.05], [4, 'house', -1.25, -0.25, [0xf7e1d7, 0x8a5a44]], [4, 'tree', 1.45, 0.55, [0.9]],
  [5, 'tower', 0.05, -1.4], [5, 'mill', 1.5, -0.95], [5, 'tree', -1.55, -0.9, [1.2]],
  [6, 'tower', -0.15, -0.45, [2.3, '#e6dccb', '#c6915c']], [6, 'balloon', 1.75, 1.0],
];

export function createTown(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const sky = new THREE.Color(0xbfe3f2);
  scene.background = sky;

  const hemi = new THREE.HemisphereLight(0xffffff, 0x9bb58a, 1.4);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(3, 6, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 15 });
  sun.shadow.bias = -0.0015;
  scene.add(sun);

  // 島
  const island = new THREE.Group();
  scene.add(island);
  const grassMat = mat(0x8fcf7a);
  const grass = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 0.16, 48), grassMat);
  grass.position.y = -0.08; grass.receiveShadow = true; island.add(grass);
  const rock = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.6, 9, 1), mat(0xc9b08f, { flatShading: true }));
  rock.rotation.x = PI; rock.position.y = -0.96; island.add(rock);
  const path = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.12, 48), mat(0xe8dcc0));
  path.rotation.x = -PI / 2; path.position.y = 0.002; path.receiveShadow = true; island.add(path);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  // ホームの部屋（同じ空の色を使う）
  const room = buildRoom(sky);
  const roomCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50);
  let view = 'room';
  const placed = [];
  let level = -1;
  let t0 = performance.now();

  function setLevel(lv) {
    if (lv === level) return;
    level = lv;
    for (const [need, kind, x, z, args] of PLAN) {
      const key = kind + x + z;
      const has = placed.find(p => p.key === key);
      if (need <= lv && !has) {
        const obj = B[kind](...(args || []));
        obj.position.set(x, 0, z);
        obj.rotation.y = (x * 3 + z * 5) % 0.6 - 0.3;
        obj.scale.multiplyScalar(0.001);
        obj.userData.target = kind === 'tree' ? (args?.[0] || 1) : 1;
        obj.userData.born = performance.now();
        island.add(obj);
        placed.push({ key, obj, need });
      } else if (need > lv && has) {
        island.remove(has.obj);
        placed.splice(placed.indexOf(has), 1);
      }
    }
    // 借金の段は草が枯れる、テントは 0 段だけ
    grassMat.color.set(lv === 0 ? 0xb9b48a : 0x8fcf7a);
    const tent = placed.find(p => p.key.startsWith('tent') && p.need >= 0);
    if (tent) tent.obj.visible = lv === 0;
  }

  // 買った建物は島のふちに並べる（種類ごとに 5 軒まで見せる）。
  const KIND = { stall: ['tent', 0.6], room: ['house', 0.55], shop: ['shop', 0.6], apart: ['apartment', 0.5] };
  const ORDER = ['stall', 'room', 'shop', 'apart'];
  const extras = [];
  let buildKey = '';
  function setBuilds(builds = {}) {
    const want = [];
    for (const id of ORDER) for (let i = 0; i < Math.min(5, builds[id] || 0); i++) want.push(id + i);
    const key = want.join(',');
    if (key === buildKey) return;
    buildKey = key;
    want.forEach((k, slot) => {
      if (extras.find(e => e.key === k)) return;
      const id = k.replace(/\d+$/, '');
      const [kind, sc] = KIND[id];
      const obj = B[kind]();
      const ang = slot * (Math.PI * 2 / 20) + 0.4;
      obj.position.set(Math.cos(ang) * 1.78, 0, Math.sin(ang) * 1.78);
      obj.rotation.y = -ang + Math.PI / 2;
      obj.scale.setScalar(0.001);
      obj.userData.target = sc;
      obj.userData.born = performance.now();
      island.add(obj);
      extras.push({ key: k, obj });
      placed.push({ key: 'x' + k, obj, need: -1 });
    });
    for (const e of extras.slice()) if (!want.includes(e.key)) {
      island.remove(e.obj); extras.splice(extras.indexOf(e), 1);
      const i = placed.findIndex(p => p.obj === e.obj); if (i >= 0) placed.splice(i, 1);
    }
  }

  // 22 歳は朝、50 歳は昼、70 歳を過ぎると夕方。
  function setAge(age) {
    const k = Math.max(0, Math.min(1, (age - 22) / 58));
    const stops = [[0, 0xcfe8f5], [0.45, 0xb8e0f5], [0.7, 0xf3e6cc], [0.88, 0xf4c49c], [1, 0xc9aecb]];
    let i = 0;
    while (i < stops.length - 2 && k > stops[i + 1][0]) i++;
    const [k0, c0] = stops[i], [k1, c1] = stops[i + 1];
    const c = new THREE.Color(c0).lerp(new THREE.Color(c1), Math.min(1, (k - k0) / (k1 - k0)));
    sky.copy(c);
    sun.color.set(k > 0.7 ? 0xffd9b0 : 0xffffff);
    sun.position.set(3 - k * 6, 6 - k * 2.5, 4);
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const view = aspect < 0.8 ? 2.35 : 2.7;
    const halfH = aspect > 1 ? view : view / aspect;
    const halfW = halfH * aspect;
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH * (aspect < 1 ? 1.3 : 1.05), bottom: -halfH * (aspect < 1 ? 0.7 : 0.95) });
    camera.updateProjectionMatrix();
    const rv = aspect < 1 ? 2.4 : 2.2;
    const rH = aspect > 1 ? rv : rv / aspect, rW = rH * aspect;
    Object.assign(roomCam, { left: -rW, right: rW, top: rH * (aspect < 1 ? 1.26 : 1.1), bottom: -rH * (aspect < 1 ? 0.74 : 0.9) });
    roomCam.updateProjectionMatrix();
  }

  function frame(now) {
    const t = (now - t0) / 1000;
    const ang = t * 0.12;
    camera.position.set(Math.sin(ang) * 8, 6, Math.cos(ang) * 8);
    camera.lookAt(0, 0.3, 0);
    island.position.y = Math.sin(t * 0.8) * 0.04;
    for (const p of placed) {
      const o = p.obj, age = (now - o.userData.born) / 1000;
      const k = Math.min(1, age / 0.5);
      const ease = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
      o.scale.setScalar(Math.max(0.001, o.userData.target * (k < 1 ? ease : 1)));
      if (o.userData.spin) o.userData.spin.rotation.z = t * 1.5;
      if (o.userData.float) o.position.y = Math.sin(t * 0.7) * 0.12;
    }
    if (view === 'room') {
      roomCam.position.set(6 + Math.sin(t * 0.1) * 0.4, 6.2, 6 - Math.sin(t * 0.1) * 0.4);
      roomCam.lookAt(0, 0.55, 0);
      room.tick(now, sky);
      renderer.render(room.scene, roomCam);
    } else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas);
  requestAnimationFrame(frame);
  return { setLevel, setAge, setBuilds, resize, setView: v => { view = v; }, setLife: room.update, activity: room.activity, snapshot: () => canvas.toDataURL('image/png') };
}
