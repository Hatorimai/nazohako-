// なぞ箱街道の 3D の舞台：夜の街道（横に流れる）と、宿場町の広場。
// 街道は x 方向にのびる。主人公は +x を向いて歩き、景色が -x へ流れる。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { woodTex, rngOf } from '../models.js';

const { PI } = Math;
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const std = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

// 街道は奥（-z）へのびる。主人公は奥を向き、相手は奥からこちらを向く。
export const SPOT = {
  player: new THREE.Vector3(0, 0, 0.6),
  pBattle: new THREE.Vector3(-0.25, 0, 0.55),
  eBattle: new THREE.Vector3(0.12, 0, -0.75),
  eMeet: new THREE.Vector3(0.1, 0, -1.9),
  box: new THREE.Vector3(0, 0, -0.15),
  town: new THREE.Vector3(-0.6, 0, 0.55),
};
const SHELF_AT = new THREE.Vector3(1.35, 0, -1.05);
export function shelfSlot(i) {
  const row = Math.floor(i / 6), col = i % 6;
  return new THREE.Vector3(SHELF_AT.x - 0.75 + col * 0.3, SHELF_AT.y + 0.5 + row * 0.42, SHELF_AT.z + 0.02);
}

const VIEWS = {
  town: { at: new THREE.Vector3(0.35, 0.95, -0.4), dir: new THREE.Vector3(0.05, 0.22, 1), w: 3.4, h: 2.2, top: 0.16, bottom: 0.3 },
  walk: { at: new THREE.Vector3(0, 0.95, -0.9), dir: new THREE.Vector3(0.22, 0.42, 1), w: 2.4, h: 2.6, top: 0.17, bottom: 0.24 },
  meet: { at: new THREE.Vector3(0.05, 0.9, -0.75), dir: new THREE.Vector3(0.28, 0.33, 1), w: 2.1, h: 2.4, top: 0.17, bottom: 0.4 },
  battle: { at: new THREE.Vector3(0, 0.92, -0.2), dir: new THREE.Vector3(0.42, 0.3, 1), w: 1.9, h: 2.3, top: 0.2, bottom: 0.22 },
  box: { at: new THREE.Vector3(0, 0.22, -0.15), dir: new THREE.Vector3(0.1, 1.15, 1), w: 1.4, h: 1.0, top: 0.16, bottom: 0.12 },
  item: { at: new THREE.Vector3(0, 0.95, -0.1), dir: new THREE.Vector3(0.05, 0.25, 1), w: 1.05, h: 1.0, top: 0.16, bottom: 0.44 },
  shelf: { at: new THREE.Vector3(1.35, 0.92, -1.05), dir: new THREE.Vector3(0, 0.12, 1), w: 2.0, h: 1.3, top: 0.16, bottom: 0.2 },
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

// 土の道（轍と小石）
function roadTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#8a7656'; g.fillRect(0, 0, 512, 128);
  const r = rngOf(7);
  for (let i = 0; i < 2600; i++) { const v = 90 + r() * 70; g.fillStyle = `rgba(${v},${v * 0.85},${v * 0.62},${0.25 + r() * 0.3})`; g.fillRect(r() * 512, r() * 128, 1 + r() * 3, 1 + r() * 2); }
  for (const y of [40, 88]) { g.fillStyle = 'rgba(50,38,24,.35)'; g.fillRect(0, y - 5, 512, 10); g.fillStyle = 'rgba(30,22,14,.25)'; g.fillRect(0, y - 2, 512, 4); }
  for (let i = 0; i < 60; i++) { const x = r() * 512, y = r() * 128, s = 2 + r() * 4; g.fillStyle = `rgba(${150 + r() * 60},${140 + r() * 50},${120 + r() * 40},.8)`; g.beginPath(); g.ellipse(x, y, s, s * 0.7, r() * 3, 0, PI * 2); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - s, y + s * 0.5, s * 2, 1.5); }
  // 端はにじませる
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, 'rgba(40,52,30,.9)'); gr.addColorStop(0.12, 'rgba(40,52,30,0)'); gr.addColorStop(0.88, 'rgba(40,52,30,0)'); gr.addColorStop(1, 'rgba(40,52,30,.9)');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function grassTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  const r = rngOf(3);
  for (let i = 0; i < 3000; i++) { const v = 150 + r() * 105; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * 256, r() * 256, 1, 2 + r() * 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function skyTex(top, bottom) {
  const c = document.createElement('canvas'); c.width = 8; c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(0.65, bottom); gr.addColorStop(1, bottom);
  g.fillStyle = gr; g.fillRect(0, 0, 8, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 景色の小物 ----------
function tree(r, col) {
  const g = new THREE.Group();
  const trunk = mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.9, 7), std(0x3a2618, 0.9), 0, 0.45); g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL((r() - 0.5) * 0.04, 0, (r() - 0.5) * 0.06), roughness: 0.9, flatShading: true });
  const n = 2 + Math.floor(r() * 2);
  for (let i = 0; i < n; i++) {
    const s = 0.55 - i * 0.12 + r() * 0.1;
    const b = mesh(new THREE.IcosahedronGeometry(s, 1), leaf, (r() - 0.5) * 0.2, 0.95 + i * 0.42, (r() - 0.5) * 0.2);
    b.scale.y = 0.85; g.add(b);
  }
  g.scale.setScalar(0.9 + r() * 0.7);
  return g;
}
function pine(r, col) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.6, 6), std(0x2e2016, 0.9), 0, 0.3));
  const leaf = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0, 0, -0.03 + r() * 0.05), roughness: 0.9, flatShading: true });
  for (let i = 0; i < 3; i++) g.add(mesh(new THREE.ConeGeometry(0.6 - i * 0.15, 0.8, 7), leaf, 0, 0.75 + i * 0.45));
  g.scale.setScalar(0.9 + r() * 0.8);
  return g;
}
function rock(r) {
  const m = mesh(new THREE.DodecahedronGeometry(0.15 + r() * 0.2, 0), new THREE.MeshStandardMaterial({ color: 0x5a564e, roughness: 0.95, flatShading: true }));
  m.scale.set(1.3, 0.7, 1); m.rotation.y = r() * 3; m.position.y = 0.05;
  const g = new THREE.Group(); g.add(m); return g;
}
function bamboo(r, col) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0, 0, 0.05), roughness: 0.6 });
  const node = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0, -0.1, -0.08), roughness: 0.7 });
  const leaf = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0.02, 0, 0.02), roughness: 0.9, flatShading: true });
  const n = 5 + Math.floor(r() * 5);
  for (let i = 0; i < n; i++) {
    const h = 3 + r() * 2.5, x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9;
    const c = mesh(new THREE.CylinderGeometry(0.035, 0.045, h, 8), m, x, h / 2, z); c.rotation.z = (r() - 0.5) * 0.08; g.add(c);
    for (let k = 1; k < h / 0.45; k++) { const nd = mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.025, 8), node, x, k * 0.45, z); nd.castShadow = false; g.add(nd); }
    for (let k = 0; k < 3; k++) { const l = mesh(new THREE.ConeGeometry(0.22, 0.6, 5), leaf, x + (r() - 0.5) * 0.4, h - 0.3 - k * 0.5, z + (r() - 0.5) * 0.4); l.rotation.z = (r() - 0.5) * 1.5; g.add(l); }
  }
  return g;
}
function deadTree(r, col) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0, -0.1, 0.02), roughness: 0.95, flatShading: true });
  const h = 1.6 + r() * 1.4;
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.12, h, 6), m, 0, h / 2));
  for (let i = 0; i < 5; i++) {
    const y = h * (0.45 + r() * 0.5), l = 0.4 + r() * 0.6, a = r() * PI * 2;
    const b = mesh(new THREE.CylinderGeometry(0.015, 0.04, l, 5), m, Math.cos(a) * l * 0.35, y + l * 0.3, Math.sin(a) * l * 0.35);
    b.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); g.add(b);
  }
  return g;
}
// 鳥居（道をまたぐ）
function torii(col = 0xa8281a) {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 });
  const blk = new THREE.MeshStandardMaterial({ color: 0x141012, roughness: 0.6 });
  for (const x of [-1.05, 1.05]) { g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 2.3, 12), red, x, 1.15, 0)); g.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 12), blk, x, 0.07, 0)); }
  g.add(mesh(new THREE.BoxGeometry(2.4, 0.09, 0.12), red, 0, 1.85, 0));
  const top = mesh(new THREE.BoxGeometry(2.9, 0.12, 0.2), blk, 0, 2.3, 0); g.add(top);
  g.add(mesh(new THREE.BoxGeometry(2.7, 0.1, 0.16), red, 0, 2.2, 0));
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.38, 0.1), red, 0, 2.03, 0));
  return g;
}
// 石灯籠（ほのかに光る）
function lantern() {
  const g = new THREE.Group();
  const stone = std(0x7a766c, 0.95);
  g.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.08, 6), stone, 0, 0.04));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.55, 6), stone, 0, 0.35));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), stone, 0, 0.64));
  const fire = mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), new THREE.MeshStandardMaterial({ color: 0x2a1a0a, emissive: 0xffa040, emissiveIntensity: 2.2 }), 0, 0.76);
  fire.castShadow = false; g.add(fire);
  g.add(mesh(new THREE.ConeGeometry(0.28, 0.18, 6), stone, 0, 0.94));
  g.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), stone, 0, 1.05));
  g.userData.fire = fire;
  return g;
}
function fence(r) {
  const g = new THREE.Group();
  const w = new THREE.MeshStandardMaterial({ map: woodTex('#5a4028', 9), roughness: 0.85 });
  for (let i = 0; i < 4; i++) { const p = mesh(new THREE.BoxGeometry(0.06, 0.5 + r() * 0.1, 0.06), w, i * 0.45, 0.25); p.rotation.z = (r() - 0.5) * 0.1; g.add(p); }
  for (const y of [0.18, 0.38]) g.add(mesh(new THREE.BoxGeometry(1.45, 0.05, 0.03), w, 0.68, y));
  return g;
}
function signpost() {
  const g = new THREE.Group();
  const w = new THREE.MeshStandardMaterial({ map: woodTex('#6a4a2c', 5), roughness: 0.85 });
  g.add(mesh(new THREE.BoxGeometry(0.07, 1.1, 0.07), w, 0, 0.55));
  const b = mesh(new THREE.BoxGeometry(0.55, 0.14, 0.03), w, 0.15, 0.92); b.rotation.z = 0.08; g.add(b);
  const b2 = mesh(new THREE.BoxGeometry(0.45, 0.12, 0.03), w, -0.12, 0.72); b2.rotation.z = -0.06; g.add(b2);
  return g;
}
function grassTuft(r, col) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).offsetHSL(0, 0.05, 0.05 + r() * 0.05), roughness: 1, side: THREE.DoubleSide });
  for (let i = 0; i < 5; i++) { const b = mesh(new THREE.ConeGeometry(0.03, 0.22 + r() * 0.15, 3), m, (r() - 0.5) * 0.15, 0.1, (r() - 0.5) * 0.1); b.rotation.z = (r() - 0.5) * 0.6; b.castShadow = false; g.add(b); }
  return g;
}

// ---------- 宿場町 ----------
function house(w, h, d, wall, roofC, windows) {
  const g = new THREE.Group();
  const wm = std(wall, 0.9);
  g.add(mesh(new THREE.BoxGeometry(w, h, d), wm, 0, h / 2));
  // 黒い柱
  const beam = std(0x2a1e14, 0.8);
  for (const x of [-w / 2, w / 2]) g.add(mesh(new THREE.BoxGeometry(0.08, h, 0.08), beam, x, h / 2, d / 2));
  g.add(mesh(new THREE.BoxGeometry(w + 0.04, 0.07, 0.08), beam, 0, h, d / 2));
  // 屋根（瓦）
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, d * 0.85, w + 0.5, 4, 1), new THREE.MeshStandardMaterial({ color: roofC, roughness: 0.6, metalness: 0.2, flatShading: true }));
  roof.rotation.z = PI / 2; roof.rotation.x = PI / 4; roof.scale.set(1, 1, 0.6); roof.position.y = h + d * 0.28; roof.castShadow = true; g.add(roof);
  for (const [x, y] of windows) {
    const win = mesh(new THREE.PlaneGeometry(0.34, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a1008, emissive: 0xffb860, emissiveIntensity: 1.6 }), x, y, d / 2 + 0.01); win.castShadow = false; g.add(win);
    for (const k of [-1, 0, 1]) g.add(mesh(new THREE.BoxGeometry(0.012, 0.3, 0.01), beam, x + k * 0.11, y, d / 2 + 0.015));
  }
  return g;
}
function makeTown() {
  const town = new THREE.Group();
  const plaza = mesh(new THREE.CircleGeometry(3.6, 40), new THREE.MeshStandardMaterial({ color: 0x6a5a46, roughness: 1 }), 0, 0.004, -0.6);
  plaza.rotation.x = -PI / 2; plaza.castShadow = false; town.add(plaza);
  // 敷石
  const r = rngOf(11);
  const sm = std(0x7e7466, 0.95);
  for (let i = 0; i < 40; i++) { const s = mesh(new THREE.CylinderGeometry(0.12 + r() * 0.1, 0.14 + r() * 0.1, 0.02, 6), sm, (r() - 0.5) * 5.5, 0.01, -0.6 + (r() - 0.5) * 3.6); s.rotation.y = r() * 3; s.castShadow = false; town.add(s); }
  const inn = house(2.2, 1.5, 1.3, 0xd8ccb4, 0x3a3e4a, [[-0.5, 0.9], [0.5, 0.9]]); inn.position.set(-1.6, 0, -2.6); town.add(inn);
  const smith = house(1.6, 1.2, 1.2, 0xb0a48c, 0x4a3a34, [[0.2, 0.7]]); smith.position.set(1.0, 0, -2.9); town.add(smith);
  const back = house(2.6, 1.8, 1.2, 0xc8bca4, 0x3a3e4a, [[-0.7, 1.1], [0, 1.1], [0.7, 1.1]]); back.position.set(3.6, 0, -3.6); town.add(back);
  const back2 = house(2.0, 1.4, 1.2, 0xcabfa8, 0x34383e, [[0, 0.8]]); back2.position.set(-4.2, 0, -3.3); town.add(back2);
  // のれん（宿）
  const noren = mesh(new THREE.PlaneGeometry(0.8, 0.35), new THREE.MeshStandardMaterial({ color: 0x2a3a6a, roughness: 0.9, side: THREE.DoubleSide }), -1.6, 1.2, -1.93); town.add(noren);
  // 赤い提灯
  const chochin = mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshStandardMaterial({ color: 0x3a0a06, emissive: 0xff4a2a, emissiveIntensity: 1.6 }), -2.85, 1.15, -1.85);
  chochin.scale.y = 1.3; chochin.castShadow = false; town.add(chochin);
  // 鍛冶場の火
  const forge = mesh(new THREE.BoxGeometry(0.4, 0.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x1a0a04, emissive: 0xff6a20, emissiveIntensity: 2 }), 1.55, 0.18, -2.25); forge.castShadow = false; town.add(forge);
  const anvil = mesh(new RoundedBoxGeometry(0.34, 0.14, 0.16, 2, 0.03), std(0x3a3e44, 0.4, 0.9), 0.75, 0.32, -1.95); town.add(anvil);
  town.add(mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.26, 10), std(0x4a3220, 0.9), 0.75, 0.13, -1.95));
  // 焚き火
  const fireG = new THREE.Group(); fireG.position.set(-1.75, 0, 0.2); town.add(fireG);
  const logM = new THREE.MeshStandardMaterial({ map: woodTex('#4a3020', 3), roughness: 0.9 });
  for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.5, 6), logM, 0, 0.08, 0); l.rotation.set(PI / 2.6, i * PI / 2, 0); fireG.add(l); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; fireG.add(mesh(new THREE.DodecahedronGeometry(0.07, 0), std(0x5a5650, 0.95), Math.cos(a) * 0.3, 0.04, Math.sin(a) * 0.3)); }
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.1 - i * 0.02, 0.35 - i * 0.05, 8), flameM); f.position.set((i - 1) * 0.06, 0.25, 0); fireG.add(f); flames.push(f); }
  const fireLight = new THREE.PointLight(0xff9040, 5, 4.5, 1.6); fireLight.position.set(0, 0.5, 0); fireLight.castShadow = false; fireG.add(fireLight);
  // 戦利品棚（屋台）
  const stall = new THREE.Group(); stall.position.copy(SHELF_AT); town.add(stall);
  const sw = new THREE.MeshStandardMaterial({ map: woodTex('#5a3a22', 13), roughness: 0.75 });
  for (const y of [0.48, 0.9]) stall.add(mesh(new THREE.BoxGeometry(1.9, 0.04, 0.32), sw, 0, y - 0.02, 0));
  for (const x of [-0.95, 0.95]) stall.add(mesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), sw, x, 0.78, 0.14));
  for (const x of [-0.95, 0.95]) stall.add(mesh(new THREE.BoxGeometry(0.06, 1.55, 0.06), sw, x, 0.78, -0.16));
  stall.add(mesh(new THREE.BoxGeometry(1.9, 0.46, 0.3), sw, 0, 0.23, 0));
  const aw = mesh(new THREE.BoxGeometry(2.1, 0.03, 0.62), new THREE.MeshStandardMaterial({ color: 0x8a2a20, roughness: 0.9 }), 0, 1.58, 0.1); aw.rotation.x = 0.22; stall.add(aw);
  for (let i = 0; i < 7; i++) { const st = mesh(new THREE.BoxGeometry(0.15, 0.031, 0.63), new THREE.MeshStandardMaterial({ color: 0xe8dcc4, roughness: 0.9 }), -0.9 + i * 0.3, 1.585, 0.1); st.rotation.x = 0.22; stall.add(st); }
  const stallLamp = new THREE.PointLight(0xffc880, 2.4, 2.6, 1.6); stallLamp.position.set(0, 1.35, 0.4); stall.add(stallLamp);
  // 木と灯籠
  const tr = rngOf(5);
  for (const [x, z] of [[-3.2, -1.6], [3.0, -1.8], [-4.4, -0.6], [4.2, -0.3], [-2.6, -4.6], [2.2, -4.8]]) { const t = tree(tr, 0x7a2a18); t.position.set(x, 0, z); town.add(t); }
  const l1 = lantern(); l1.position.set(-0.2, 0, -1.6); town.add(l1);
  const l2 = lantern(); l2.position.set(2.6, 0, -0.6); town.add(l2);
  const sign = signpost(); sign.position.set(3.2, 0, 0.6); town.add(sign);
  town.userData = { flames, fireLight, fires: [l1.userData.fire, l2.userData.fire] };
  return town;
}

export function createRoad(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x1a2236, 7, 22);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 80);

  // 空
  const sky = new THREE.Mesh(new THREE.SphereGeometry(40, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  scene.add(sky);
  const starN = 500, starPos = new Float32Array(starN * 3);
  for (let i = 0; i < starN; i++) { const a = Math.random() * PI * 2, e = 0.12 + Math.random() * 1.1; starPos.set([Math.cos(a) * Math.cos(e) * 36, Math.sin(e) * 36, Math.sin(a) * Math.cos(e) * 36 - 6], i * 3); }
  const starGeo = new THREE.BufferGeometry(); starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const dotTex = radialTex([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.35, map: dotTex, transparent: true, depthWrite: false, fog: false, color: 0xdfe8ff, opacity: 0.8 }));
  scene.add(stars);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex([[0, 'rgba(255,250,235,1)'], [0.32, 'rgba(255,246,220,1)'], [0.36, 'rgba(255,240,210,.25)'], [1, 'rgba(255,240,210,0)']]), fog: false, depthWrite: false }));
  moon.scale.setScalar(7); moon.position.set(-8, 12, -33); scene.add(moon);

  // 明かり
  const hemi = new THREE.HemisphereLight(0x9ab0e0, 0x2a2418, 0.55); scene.add(hemi);
  const moonL = new THREE.DirectionalLight(0xb8c8ff, 1.3);
  moonL.position.set(-3, 6, 2); moonL.castShadow = true; moonL.shadow.mapSize.set(1024, 1024);
  Object.assign(moonL.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3, near: 0.5, far: 20 }); moonL.shadow.bias = -0.0005; moonL.shadow.radius = 3;
  scene.add(moonL, moonL.target);
  const warm = new THREE.PointLight(0xffc890, 4, 5, 1.5); warm.position.set(0.6, 1.9, 1.4); scene.add(warm);
  const rim = new THREE.DirectionalLight(0xffb070, 0.5); rim.position.set(3, 2, -3); scene.add(rim);

  // 地面と道
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3a4a2a, map: grassTex(), roughness: 1 });
  grassMat.map.repeat.set(24, 24);
  const ground = mesh(new THREE.PlaneGeometry(60, 60), grassMat, 0, 0, -12); ground.rotation.x = -PI / 2; ground.castShadow = false; scene.add(ground);
  const rTex = roadTex(); rTex.repeat.set(14, 1);
  const roadM = new THREE.MeshStandardMaterial({ map: rTex, roughness: 0.95 });
  const road = mesh(new THREE.PlaneGeometry(56, 1.7), roadM, 0, 0.003, -18); road.rotation.set(-PI / 2, 0, PI / 2); road.castShadow = false; scene.add(road);

  // 流れる景色
  const scroller = new THREE.Group(); scene.add(scroller);
  const deco = [];
  const SPAN = 30, ZMIN = -26;
  let decoRoad = null;
  function buildDeco(R) {
    for (const d of deco) scroller.remove(d.o);
    deco.length = 0;
    const r = rngOf(R ? R.id.charCodeAt(1) * 97 : 1);
    const col = R ? R.tree : 0x1e3a2a;
    const side = () => (r() < 0.5 ? -1 : 1);
    const zr = () => ZMIN + r() * SPAN;
    const add = (o, x, z) => { o.position.set(x, 0, z); scroller.add(o); deco.push({ o, z }); };
    const flora = R ? R.flora : 'pine';
    const plant = () => (flora === 'bamboo' ? (r() < 0.8 ? bamboo(r, col) : pine(r, 0x1e3a2a)) : flora === 'dead' ? (r() < 0.7 ? deadTree(r, col) : pine(r, 0x1a221e)) : flora === 'maple' ? (r() < 0.7 ? tree(r, col) : pine(r, 0x1e3428)) : (r() < 0.6 ? pine(r, col) : tree(r, col)));
    for (let i = 0; i < 44; i++) { const x = side() * (2.2 + r() * 6); add(plant(), x, zr()); }
    for (let i = 0; i < 2; i++) add(torii(flora === 'dead' ? 0x5a1a1a : 0xa8281a), 0, ZMIN + 4 + i * SPAN / 2);
    for (let i = 0; i < 8; i++) add(lantern(), (i % 2 ? 1 : -1) * 1.2, ZMIN + i * (SPAN / 8) + r());
    for (let i = 0; i < 14; i++) add(rock(r), side() * (1.1 + r() * 2), zr());
    for (let i = 0; i < 5; i++) { const f = fence(r); f.rotation.y = PI / 2; add(f, side() * 1.45, zr()); }
    { const sp = signpost(); sp.rotation.y = -PI / 2; add(sp, 1.1, zr()); }
    for (let i = 0; i < 60; i++) add(grassTuft(r, col), side() * (0.95 + r() * 2.2), zr());
    decoRoad = R;
  }

  // ホタル
  const flyN = 40, flyPos = new Float32Array(flyN * 3), flies = [];
  for (let i = 0; i < flyN; i++) flies.push({ x: (Math.random() < 0.5 ? -1 : 1) * (1 + Math.random() * 3), y: 0.2 + Math.random() * 1.4, z: 2 - Math.random() * 12, p: Math.random() * 10 });
  const flyGeo = new THREE.BufferGeometry(); flyGeo.setAttribute('position', new THREE.BufferAttribute(flyPos, 3));
  const flyM = new THREE.PointsMaterial({ size: 0.07, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xd8ff8a });
  const flyPts = new THREE.Points(flyGeo, flyM); flyPts.frustumCulled = false; scene.add(flyPts);

  const town = makeTown(); scene.add(town);
  const shelfRoot = new THREE.Group(); town.add(shelfRoot);

  // 光の演出
  const haloTex = radialTex([[0, 'rgba(255,255,255,.9)'], [0.25, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.6); scene.add(halo);
  const glow = new THREE.PointLight(0xffd890, 0, 2.5, 1.5); scene.add(glow);
  // 斬撃の弧
  const slashM = new THREE.MeshBasicMaterial({ color: 0xfff2d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const slash = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32, 1, 0, PI * 0.8), slashM); scene.add(slash);
  let slashT = 0;
  let slashSpin = -9;
  function slashAt(pos, color = 0xfff2d0, big = false, angle) {
    slash.position.copy(pos); slash.position.z += 0.25;
    slash.rotation.set(0, 0, angle ?? (-0.6 + Math.random() * 0.4)); slash.scale.set(big ? 1.5 : 1.1, big ? 1.1 : 0.8, 1);
    slashSpin = Math.random() < 0.5 ? -9 : 9;
    slashM.color.setHex(color); slashT = 0.22;
  }
  let punchT = 0, punchAmp = 0;
  const punch = (amp = 3, t = 0.18) => { punchAmp = amp; punchT = t; };

  // 火花の粒
  const PN = 500, pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), parts = [];
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  const sparks = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.035, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  sparks.frustumCulled = false; scene.add(sparks);
  for (let i = 0; i < PN; i++) parts.push({ life: 0 });
  function burst(pos, color, n = 40, speed = 1.6, opts = {}) {
    const c = new THREE.Color(color);
    for (let k = 0, i = 0; i < PN && k < n; i++) {
      const p = parts[i]; if (p.life > 0) continue; k++;
      p.life = p.max = (opts.life || 0.9) * (0.6 + Math.random() * 0.6);
      const sp = opts.spread || 0.1;
      p.x = pos.x + (Math.random() - 0.5) * sp; p.y = pos.y + (Math.random() - 0.5) * sp; p.z = pos.z + (Math.random() - 0.5) * sp;
      const a = Math.random() * PI * 2, up = opts.up ?? 0.8;
      const v = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * v * (1 - up * 0.5) + (opts.vx || 0); p.vz = Math.sin(a) * v * (1 - up * 0.5); p.vy = v * (up + Math.random() * 0.5);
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

  // 後処理
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.5, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // カメラ
  let W = 1, H = 1, viewName = 'town';
  const camPos = new THREE.Vector3(0, 2, 6), camAt = new THREE.Vector3(0, 0.8, 0);
  const goalPos = camPos.clone(), goalAt = camAt.clone();
  const viewOff = new THREE.Vector3();
  function goalFor(name) {
    const v = VIEWS[name];
    const aspect = W / H;
    const usable = 1 - v.top - v.bottom;
    const fv = camera.fov * PI / 180;
    const fvU = 2 * Math.atan(Math.tan(fv / 2) * usable);
    const fh = 2 * Math.atan(Math.tan(fv / 2) * aspect);
    const d = Math.max(v.w / 2 / Math.tan(fh / 2), v.h / 2 / Math.tan(fvU / 2)) + 0.3;
    const dir = v.dir.clone().normalize();
    const at0 = v.at.clone().add(viewOff);
    const pos = at0.clone().addScaledVector(dir, d);
    const c = (v.top + (1 - v.bottom)) / 2;
    const up = new THREE.Vector3(0, 1, 0).sub(dir.clone().multiplyScalar(dir.y)).normalize();
    const shift = (c - 0.5) * 2 * d * Math.tan(fv / 2);
    return { pos: pos.addScaledVector(up, shift), at: at0.addScaledVector(up, shift) };
  }
  function setView(name, instant, off) {
    viewName = name;
    viewOff.copy(off || new THREE.Vector3());
    const g = goalFor(name);
    goalPos.copy(g.pos); goalAt.copy(g.at);
    if (instant) { camPos.copy(goalPos); camAt.copy(goalAt); }
  }
  let rect = canvas.getBoundingClientRect();
  function resize() {
    rect = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(rect.width)); H = Math.max(1, Math.round(rect.height));
    renderer.setSize(W, H, false); composer.setSize(W, H);
    camera.aspect = W / H; camera.updateProjectionMatrix();
    const g = goalFor(viewName); goalPos.copy(g.pos); goalAt.copy(g.at);
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize(); setView('town', true);

  let shakeT = 0, shakeAmp = 0;
  const shake = (amp = 0.03, t = 0.25) => { shakeAmp = amp; shakeT = t; };

  // 街道の見た目を変える
  const skyTop = new THREE.Color(), tmpC = new THREE.Color();
  function setRoad(R) {
    const s = new THREE.Color(R.sky);
    skyTop.copy(s).multiplyScalar(0.45);
    sky.material.map = skyTex('#' + skyTop.getHexString(), '#' + tmpC.copy(s).offsetHSL(0, 0, 0.05).getHexString());
    sky.material.needsUpdate = true;
    scene.fog.color.copy(s).offsetHSL(0, 0, 0.03);
    grassMat.color.copy(new THREE.Color(R.tree)).lerp(new THREE.Color(R.ground), 0.4).offsetHSL(0, 0, 0.06);
    roadM.color.copy(new THREE.Color(R.ground)).lerp(new THREE.Color(0xffffff), 0.55);
    if (decoRoad !== R) buildDeco(R);
    flyM.color.setHex(R.flora === 'dead' ? (R.id === 'r6' ? 0xa08aff : 0xff5a3a) : R.flora === 'maple' ? 0xff8a4a : R.flora === 'bamboo' ? 0xd8ff8a : 0xbfd8ff);
    scene.fog.near = R.id === 'r3' ? 3 : 7; scene.fog.far = R.id === 'r3' ? 14 : 22;
  }
  function setTown(on) {
    town.visible = on; scroller.visible = !on;
    if (on) {
      scene.fog.near = 7; scene.fog.far = 22;
      sky.material.map = skyTex('#0c1220', '#26304a'); sky.material.needsUpdate = true;
      scene.fog.color.setHex(0x1e2638); grassMat.color.setHex(0x3a4a30);
    }
  }

  let speed = 0, scrollX = 0, time = 0;
  function update(dt) {
    time += dt;
    if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
    const k = 1 - Math.exp(-dt * 4);
    camPos.lerp(goalPos, k); camAt.lerp(goalAt, k);
    camera.position.copy(camPos);
    if (shakeT > 0) { shakeT -= dt; const a = shakeAmp * Math.max(0, shakeT) * 4; camera.position.x += (Math.random() - 0.5) * a; camera.position.y += (Math.random() - 0.5) * a; }
    camera.lookAt(camAt);
    // 景色を流す
    scrollX += speed * dt;
    rTex.offset.x = -scrollX / 4;
    grassMat.map.offset.y = -scrollX * 24 / 60;
    for (const d of deco) {
      const z = (((d.z + scrollX - ZMIN) % SPAN) + SPAN) % SPAN + ZMIN;
      d.o.position.z = z;
      // カメラのすぐ前（右手前）の物は隠す。人物が見えなくなるため
      d.o.visible = !(z > 0.6 && d.o.position.x > 0.6) && z < 3.5;
      if (d.o.userData.fire) d.o.userData.fire.material.emissiveIntensity = 2 + Math.sin(time * 9 + d.z) * 0.25;
    }
    for (let i = 0; i < flyN; i++) {
      const f = flies[i];
      let z = f.z + Math.sin(time * 0.6 + f.p) * 0.4 + (town.visible ? 0 : scrollX * 0.6);
      z = ((z + 10) % 12 + 12) % 12 - 10;
      flyPos.set([f.x + Math.sin(time * 0.5 + f.p) * 0.3, f.y + Math.sin(time * 1.3 + f.p * 2) * 0.15, z], i * 3);
    }
    flyGeo.attributes.position.needsUpdate = true;
    flyM.opacity = 0.5 + Math.sin(time * 2.4) * 0.3;
    // 町の火
    if (town.visible) {
      const u = town.userData;
      u.fireLight.intensity = 5 + Math.sin(time * 13) * 0.6 + Math.sin(time * 7.7) * 0.5;
      u.flames.forEach((f, i) => { f.scale.set(1 + Math.sin(time * 11 + i) * 0.12, 1 + Math.sin(time * 9 + i * 2) * 0.2, 1); });
      for (const f of u.fires) f.material.emissiveIntensity = 2 + Math.sin(time * 9) * 0.25;
    }
    if (slashT > 0) { slashT -= dt; slashM.opacity = Math.max(0, slashT / 0.22); slash.rotation.z += dt * slashSpin; }
    const fov = 34 - (punchT > 0 ? punchAmp * (punchT / 0.18) : 0);
    if (punchT > 0) punchT = Math.max(0, punchT - dt);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    updateParts(dt);
  }
  function render() { composer.render(); }

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const toNdc = (x, y) => ndc.set(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  function pick(x, y, objs) { toNdc(x, y); ray.setFromCamera(ndc, camera); return ray.intersectObjects(objs, true); }
  const tmp = new THREE.Vector3();
  function toScreen(v) { tmp.copy(v).project(camera); return { x: rect.left + (tmp.x + 1) / 2 * rect.width, y: rect.top + (1 - tmp.y) / 2 * rect.height }; }

  buildDeco(null);
  return {
    renderer, scene, camera, halo, glow, shelfRoot, town,
    setView, update, render, pick, toScreen, burst, shake, slashAt, punch, setRoad, setTown,
    setSpeed(v) { speed = v; }, get speed() { return speed; },
    get view() { return viewName; }, get size() { return { W, H }; },
  };
}
