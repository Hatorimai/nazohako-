// 箱と品の 3D モデル。すべてコードで組み立てる（外部の絵や模型は使わない）。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BOX_LOOKS } from './data.js';

const { PI } = Math;
const V2 = (x, y) => new THREE.Vector2(x, y);

// ---------- 乱数 ----------
export function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- テクスチャ ----------
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}

const texCache = new Map();
function cached(key, make) {
  if (!texCache.has(key)) texCache.set(key, make());
  return texCache.get(key);
}

export function woodTex(base, seed = 1) {
  return cached('wood' + base + seed, () => canvasTex(256, 256, (g, w, h) => {
    const r = rngOf(seed);
    const col = new THREE.Color(base);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const y = r() * h, a = 0.05 + r() * 0.12;
      const c = col.clone().offsetHSL(0, 0, (r() - 0.6) * 0.18);
      g.strokeStyle = `rgba(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0},${a + 0.3})`;
      g.lineWidth = 0.6 + r() * 2.4;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 3 + (r() - 0.5) * 2);
      g.stroke();
    }
    for (let i = 0; i < 4; i++) { // 節
      const x = r() * w, y = r() * h;
      const gr = g.createRadialGradient(x, y, 0, x, y, 10 + r() * 8);
      gr.addColorStop(0, 'rgba(30,15,5,.55)'); gr.addColorStop(1, 'rgba(30,15,5,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, 18, 7, 0, 0, 7); g.fill();
    }
  }, true));
}

export function feltTex() {
  return cached('felt', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#1d3a2e'; g.fillRect(0, 0, w, h);
    const im = g.getImageData(0, 0, w, h); const d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 18; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(im, 0, 0);
  }, true));
}

export function wallTex() {
  return cached('wall', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#2a2420'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) { g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(255,230,200,.03)'; g.fillRect(x + 2, 0, 2, h); }
    const im = g.getImageData(0, 0, w, h); const d = im.data;
    for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(im, 0, 0);
  }, true));
}

function mapTex() {
  return cached('map', () => canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#1f5f86'; g.fillRect(0, 0, w, h);
    const r = rngOf(42);
    g.fillStyle = '#c8b37a';
    for (let i = 0; i < 14; i++) {
      const cx = r() * w, cy = 40 + r() * (h - 80), rr = 14 + r() * 40;
      g.beginPath();
      for (let a = 0; a < 7; a += 0.5) { const k = rr * (0.6 + r() * 0.6); g.lineTo(cx + Math.cos(a) * k * 1.4, cy + Math.sin(a) * k); }
      g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  }));
}

function parchTex() {
  return cached('parch', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#e2cf9e'; g.fillRect(0, 0, w, h);
    const gr = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 180);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(90,50,10,.45)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,40,20,.7)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(30, 180); g.bezierCurveTo(70, 120, 120, 200, 160, 110); g.bezierCurveTo(190, 70, 210, 90, 230, 60); g.stroke();
    g.setLineDash([6, 6]); g.beginPath(); g.moveTo(40, 60); g.lineTo(150, 150); g.stroke(); g.setLineDash([]);
    g.strokeStyle = 'rgba(160,30,20,.85)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(140, 140); g.lineTo(160, 160); g.moveTo(160, 140); g.lineTo(140, 160); g.stroke();
  }));
}

function dialTex() {
  return cached('dial', () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f3ead6'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.fillStyle = '#2a2118'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 26px serif';
    const R = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 - PI / 2; g.fillText(R[i], 128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); }
    g.strokeStyle = '#2a2118'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 62); g.moveTo(128, 128); g.lineTo(176, 140); g.stroke();
  }));
}

function compassTex() {
  return cached('compassFace', () => canvasTex(256, 256, (g) => {
    g.fillStyle = '#efe4c8'; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
    g.strokeStyle = '#5a4630'; g.lineWidth = 2; g.beginPath(); g.arc(128, 128, 110, 0, 7); g.stroke();
    g.fillStyle = '#3a2c1e'; g.font = 'bold 30px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [['N', 0], ['E', 1], ['S', 2], ['W', 3]].forEach(([t, i]) => { const a = i * PI / 2 - PI / 2; g.fillText(t, 128 + Math.cos(a) * 88, 128 + Math.sin(a) * 88); });
    for (let i = 0; i < 32; i++) { const a = i / 32 * PI * 2; g.beginPath(); g.moveTo(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104); g.lineTo(128 + Math.cos(a) * (i % 4 ? 110 : 116), 128 + Math.sin(a) * (i % 4 ? 110 : 116)); g.stroke(); }
  }));
}

// ---------- 素材 ----------
const M = {
  brass: () => new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.32 }),
  gold: () => new THREE.MeshStandardMaterial({ color: 0xf0c75a, metalness: 1, roughness: 0.22 }),
  silver: () => new THREE.MeshStandardMaterial({ color: 0xd8dde4, metalness: 1, roughness: 0.25 }),
  iron: () => new THREE.MeshStandardMaterial({ color: 0x6c6e72, metalness: 0.9, roughness: 0.55 }),
  wood: (c = '#8a5a34', seed = 3) => new THREE.MeshStandardMaterial({ map: woodTex(c, seed), roughness: 0.62 }),
  paint: (c, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, roughness: r }),
  porcelain: (c = 0xd8d0c2) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.DoubleSide }),
  glass: (c = 0x9fd8ff, thick = 0.3) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: 0.04, transmission: 1, thickness: thick, ior: 1.45, transparent: true, opacity: 1, attenuationColor: new THREE.Color(c), attenuationDistance: 0.8 }),
  gem: (c) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: 0.02, transmission: 0.85, thickness: 0.4, ior: 2.2, emissive: c, emissiveIntensity: 0.15, flatShading: true }),
  bone: () => new THREE.MeshPhysicalMaterial({ color: 0xeee2c6, roughness: 0.45, clearcoat: 0.3 }),
  cloth: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 }),
};

const TINTS = {
  gem: [0xd81f3c, 0x1f6fd8, 0x2fae5a, 0xa14fe0],
  glass: [0x6fb6e8, 0x5ec29a, 0xd99ac6, 0xe8c46a],
  paint: ['#7a2e2a', '#24456e', '#2e5a3a', '#6a4a8a'],
};

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const put = (g, m) => { g.add(m); return m; };
const lathe = (pts, seg = 40) => new THREE.LatheGeometry(pts.map(([x, y]) => V2(x, y)), seg);

// ---------- 品（24 種）。だいたい高さ 1 に収まるよう作る ----------
const BUILD = {
  compass(g, t) {
    g.add(mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.14, 48), M.brass(), 0, 0.07));
    const face = mesh(new THREE.CircleGeometry(0.37, 48), new THREE.MeshStandardMaterial({ map: compassTex(), roughness: 0.6 }), 0, 0.142);
    face.rotation.x = -PI / 2; g.add(face);
    const n1 = mesh(new THREE.ConeGeometry(0.05, 0.3, 4), M.paint('#b8241c', 0.4), 0, 0.17, -0.15); n1.rotation.x = -PI / 2; g.add(n1);
    const n2 = mesh(new THREE.ConeGeometry(0.05, 0.3, 4), M.silver(), 0, 0.17, 0.15); n2.rotation.x = PI / 2; g.add(n2);
    g.add(mesh(new THREE.TorusGeometry(0.08, 0.025, 12, 24), M.brass(), 0, 0.07, -0.5));
    const glassTop = mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.02, 48), M.glass(0xffffff, 0.05), 0, 0.2); g.add(glassTop);
    g.rotation.x = 0.9;
  },
  key(g) {
    const m = M.brass();
    const bow = mesh(new THREE.TorusGeometry(0.18, 0.05, 16, 32), m, 0, 0.75); g.add(bow);
    g.add(mesh(new THREE.TorusGeometry(0.07, 0.03, 12, 24), m, 0, 0.75));
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 16), m, 0, 0.25));
    g.add(mesh(new THREE.BoxGeometry(0.16, 0.08, 0.05), m, 0.09, -0.06));
    g.add(mesh(new THREE.BoxGeometry(0.11, 0.06, 0.05), m, 0.07, 0.06));
    put(g, mesh(new THREE.TorusGeometry(0.07, 0.025, 10, 20), m, 0, 0.53)).rotation.x = PI / 2;
  },
  hourglass(g, t) {
    const w = M.wood('#5a3a20', 5);
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 32), w, 0, 0.035));
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 32), w, 0, 0.965));
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; g.add(mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.86, 10), w, Math.cos(a) * 0.28, 0.5, Math.sin(a) * 0.28)); }
    g.add(mesh(lathe([[0.001, 0.07], [0.2, 0.09], [0.22, 0.2], [0.12, 0.4], [0.025, 0.5], [0.12, 0.6], [0.22, 0.8], [0.2, 0.91], [0.001, 0.93]]), M.glass(0xffffff, 0.1)));
    g.add(mesh(new THREE.ConeGeometry(0.17, 0.16, 24), M.paint(['#e6c27a', '#d8d0c0', '#c87a5a', '#9ac0e0'][t], 0.9), 0, 0.17));
  },
  scope(g) {
    const b = M.brass(), w = M.wood('#4a2c18', 7);
    g.add(mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 28), w, 0, 0.27));
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.3, 28), b, 0, 0.68));
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.22, 28), b, 0, 0.92));
    for (const y of [0.02, 0.53, 0.83]) put(g, mesh(new THREE.TorusGeometry(y < 0.6 ? 0.113 : 0.093, 0.018, 10, 28), b, 0, y)).rotation.x = PI / 2;
    put(g, mesh(new THREE.CircleGeometry(0.1, 24), M.glass(0xbfe8ff, 0.05), 0, -0.001)).rotation.x = PI / 2;
    g.rotation.z = 0.5;
  },
  watch(g) {
    const m = M.gold();
    put(g, mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.12, 48), m, 0, 0.4)).rotation.x = PI / 2;
    g.add(mesh(new THREE.TorusGeometry(0.4, 0.04, 16, 48), m, 0, 0.4));
    const f = mesh(new THREE.CircleGeometry(0.36, 48), new THREE.MeshStandardMaterial({ map: dialTex(), roughness: 0.4 }), 0, 0.4, 0.061); g.add(f);
    g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 16), m, 0, 0.84));
    put(g, mesh(new THREE.TorusGeometry(0.09, 0.025, 12, 24), m, 0, 0.96)).rotation.y = PI / 2;
    for (let i = 0; i < 6; i++) put(g, mesh(new THREE.TorusGeometry(0.035, 0.012, 8, 12), m, 0, 1.06 + i * 0.05, 0)).rotation.y = (i % 2) * PI / 2;
  },
  candle(g) {
    const b = M.silver();
    g.add(mesh(lathe([[0.001, 0], [0.32, 0], [0.33, 0.04], [0.2, 0.08], [0.06, 0.14], [0.05, 0.5], [0.09, 0.56], [0.05, 0.6], [0.05, 0.72], [0.14, 0.76], [0.15, 0.8], [0.001, 0.8]]), b));
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.28, 20), M.paint('#f2ead8', 0.7), 0, 0.94));
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffc46a }));
    fl.scale.y = 1.8; fl.position.set(0, 1.12, 0); fl.userData.flame = true; g.add(fl);
  },
  cup(g, t) {
    const p = M.porcelain();
    g.add(mesh(lathe([[0.001, 0.02], [0.17, 0.02], [0.2, 0.05], [0.3, 0.3], [0.33, 0.42], [0.32, 0.42], [0.28, 0.3], [0.18, 0.07], [0.001, 0.07]]), p, 0, 0.06));
    const h = mesh(new THREE.TorusGeometry(0.1, 0.025, 12, 24, PI * 1.3), p, 0.33, 0.33); h.rotation.z = -PI * 0.65; g.add(h);
    g.add(mesh(lathe([[0.001, 0], [0.42, 0], [0.45, 0.05], [0.42, 0.04], [0.001, 0.03]]), p));
    put(g, mesh(new THREE.TorusGeometry(0.315, 0.012, 8, 48), M.gold(), 0, 0.47)).rotation.x = PI / 2;
    put(g, mesh(new THREE.TorusGeometry(0.255, 0.02, 8, 48), M.paint(TINTS.paint[t], 0.3), 0, 0.33)).rotation.x = PI / 2;
  },
  bottle(g, t) {
    g.add(mesh(lathe([[0.001, 0], [0.26, 0], [0.28, 0.04], [0.28, 0.5], [0.2, 0.66], [0.09, 0.74], [0.08, 0.92], [0.1, 0.95], [0.08, 0.97], [0.001, 0.97]]), M.glass(TINTS.glass[t], 0.5)));
    g.add(mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.12, 16), M.paint('#8a6a44', 0.9), 0, 1.0));
  },
  perfume(g, t) {
    const body = mesh(new THREE.IcosahedronGeometry(0.32, 1), M.glass(TINTS.glass[(t + 2) % 4], 0.6), 0, 0.36);
    body.material.flatShading = true; body.scale.set(1, 1.1, 0.75); g.add(body);
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 16), M.gold(), 0, 0.73));
    const st = mesh(new THREE.OctahedronGeometry(0.14), M.glass(0xffffff, 0.3), 0, 0.9); st.scale.set(1, 1.3, 0.5); g.add(st);
  },
  lamp(g) {
    const b = M.brass();
    g.add(mesh(lathe([[0.001, 0], [0.3, 0], [0.32, 0.05], [0.12, 0.1], [0.09, 0.2], [0.3, 0.3], [0.32, 0.38], [0.2, 0.45], [0.1, 0.47], [0.001, 0.47]]), b));
    g.add(mesh(lathe([[0.1, 0.47], [0.18, 0.56], [0.19, 0.68], [0.1, 0.84], [0.09, 1.02], [0.1, 1.04]]), M.glass(0xffffff, 0.05)));
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), new THREE.MeshBasicMaterial({ color: 0xffb64a }));
    fl.scale.y = 2; fl.position.y = 0.62; fl.userData.flame = true; g.add(fl);
    put(g, mesh(new THREE.TorusGeometry(0.16, 0.02, 10, 24, PI), b, 0.3, 0.22)).rotation.z = -PI / 2;
  },
  bell(g) {
    const b = M.brass();
    g.add(mesh(lathe([[0.001, 0.62], [0.08, 0.62], [0.16, 0.5], [0.22, 0.25], [0.3, 0.06], [0.34, 0.02], [0.32, 0.0], [0.28, 0.04], [0.18, 0.3], [0.001, 0.4]]), b));
    g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 12), M.wood('#3a2010', 2), 0, 0.72));
    g.add(mesh(new THREE.SphereGeometry(0.08, 20, 16), M.wood('#3a2010', 2), 0, 0.87));
    g.add(mesh(new THREE.SphereGeometry(0.05, 16, 12), b, 0, 0.05));
  },
  shipbottle(g, t) {
    const bt = mesh(lathe([[0.001, 0], [0.24, 0], [0.26, 0.04], [0.26, 0.74], [0.2, 0.84], [0.08, 0.9], [0.07, 1.05], [0.001, 1.05]]), M.glass(0xd8f0ff, 0.15));
    bt.rotation.z = PI / 2; bt.position.set(0.52, 0.27, 0); g.add(bt);
    put(g, mesh(new THREE.CylinderGeometry(0.065, 0.06, 0.1, 16), M.paint('#8a6a44', 0.9), -0.57, 0.27)).rotation.z = PI / 2;
    const hull = mesh(new THREE.BoxGeometry(0.42, 0.07, 0.12), M.wood('#5a3018', 9), 0.0, 0.14); g.add(hull);
    g.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), M.wood('#3a2010', 2), 0.02, 0.3));
    const sail = mesh(new THREE.PlaneGeometry(0.2, 0.17), new THREE.MeshStandardMaterial({ color: 0xf2ead8, side: THREE.DoubleSide, roughness: 0.9 }), 0.02, 0.3, 0.012); g.add(sail);
    g.add(mesh(new THREE.BoxGeometry(0.46, 0.04, 0.3), M.paint('#2a6a8a', 0.3), 0, 0.09));
    g.position.y = 0.0;
  },
  dice(g) {
    const m = M.bone();
    const geo = new RoundedBoxGeometry(0.42, 0.42, 0.42, 3, 0.07);
    const pip = new THREE.SphereGeometry(0.035, 10, 8), pm = M.paint('#2a1a12', 0.6);
    const faces = [[1, [0, 0.211, 0], [[0, 0]]], [6, [0, -0.211, 0], [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]], [2, [0.211, 0, 0], [[-1, -1], [1, 1]]], [5, [-0.211, 0, 0], [[-1, -1], [-1, 1], [0, 0], [1, -1], [1, 1]]], [3, [0, 0, 0.211], [[-1, -1], [0, 0], [1, 1]]], [4, [0, 0, -0.211], [[-1, -1], [-1, 1], [1, -1], [1, 1]]]];
    for (let k = 0; k < 2; k++) {
      const d = new THREE.Group(); d.add(mesh(geo, m));
      for (const [, n, ps] of faces) for (const [a, b] of ps) {
        const p = new THREE.Vector3(...n);
        const s = 0.1;
        if (n[1]) p.add(new THREE.Vector3(a * s, 0, b * s)); else if (n[0]) p.add(new THREE.Vector3(0, a * s, b * s)); else p.add(new THREE.Vector3(a * s, b * s, 0));
        const q = mesh(pip, pm); q.position.copy(p); q.scale.set(n[0] ? 0.4 : 1, n[1] ? 0.4 : 1, n[2] ? 0.4 : 1); d.add(q);
      }
      d.position.set(k ? 0.28 : -0.2, 0.21, k ? 0.1 : -0.05);
      d.rotation.set(k * 0.4, k ? 0.6 : -0.3, 0);
      g.add(d);
    }
  },
  bird(g, t) {
    const w = M.wood(['#a8743c', '#7a4a24', '#c89a5a', '#5a3a20'][t], 11);
    g.add(mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.1, 24), M.wood('#3a2416', 4), 0, 0.05));
    const body = mesh(new THREE.SphereGeometry(0.26, 24, 18), w, 0, 0.38); body.scale.set(1.35, 0.95, 0.9); g.add(body);
    g.add(mesh(new THREE.SphereGeometry(0.15, 20, 16), w, 0.28, 0.6));
    const beak = mesh(new THREE.ConeGeometry(0.045, 0.14, 10), M.paint('#c89a3a', 0.5), 0.46, 0.6); beak.rotation.z = -PI / 2; g.add(beak);
    const tail = mesh(new THREE.BoxGeometry(0.3, 0.04, 0.16), w, -0.42, 0.48); tail.rotation.z = 0.5; g.add(tail);
    for (const z of [-0.07, 0.07]) g.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), M.paint('#1a120c', 0.2), 0.36, 0.64, z));
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), w, 0, 0.12));
  },
  king(g, t) {
    const m = t % 2 ? M.paint('#1c1a18', 0.25) : M.bone();
    g.add(mesh(lathe([[0.001, 0], [0.26, 0], [0.27, 0.05], [0.22, 0.09], [0.24, 0.12], [0.15, 0.18], [0.1, 0.5], [0.17, 0.55], [0.11, 0.58], [0.13, 0.72], [0.17, 0.78], [0.001, 0.8]]), m));
    g.add(mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), m, 0, 0.88));
    g.add(mesh(new THREE.BoxGeometry(0.15, 0.05, 0.05), m, 0, 0.9));
  },
  scroll(g, t) {
    const sheet = mesh(new THREE.PlaneGeometry(0.75, 0.62), new THREE.MeshStandardMaterial({ map: parchTex(), roughness: 0.9, side: THREE.DoubleSide }), 0, 0.012);
    sheet.rotation.x = -PI / 2; g.add(sheet);
    const roll = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0xd8c08a, roughness: 0.9 }), 0, 0.07, -0.33); roll.rotation.z = PI / 2; g.add(roll);
    for (const x of [-0.42, 0.42]) { const k = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 12), M.wood('#3a2010', 2), x, 0.07, -0.33); k.rotation.z = PI / 2; g.add(k); }
    put(g, mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 20), M.paint('#a02a20', 0.6), 0.15, 0.07, -0.33)).rotation.y = PI / 2;
    g.rotation.x = 0.7;
  },
  musicbox(g, t) {
    const w = M.wood(['#6a2a1c', '#4a3020', '#2a3a4a', '#5a4a2a'][t], 13), b = M.brass();
    g.add(mesh(new RoundedBoxGeometry(0.7, 0.3, 0.48, 3, 0.03), w, 0, 0.15));
    const lid = new THREE.Group(); lid.position.set(0, 0.3, -0.24);
    lid.add(mesh(new RoundedBoxGeometry(0.7, 0.06, 0.48, 3, 0.02), w, 0, 0.0, 0.24));
    lid.rotation.x = -1.1; g.add(lid);
    put(g, mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 24), b, 0, 0.33, 0.02)).rotation.z = PI / 2;
    for (let i = 0; i < 9; i++) g.add(mesh(new THREE.BoxGeometry(0.025, 0.012, 0.14), M.silver(), -0.18 + i * 0.045, 0.33, 0.13));
    const ins = mesh(new THREE.PlaneGeometry(0.62, 0.42), M.cloth('#7a1a24'), 0, 0.33, -0.0); ins.rotation.x = -1.1 - PI / 2; ins.position.set(0, 0.36, -0.06); lid.add(ins); ins.position.set(0, 0.032, 0.24); ins.rotation.set(-PI / 2, 0, 0);
    g.add(mesh(new THREE.BoxGeometry(0.06, 0.06, 0.02), b, 0, 0.2, 0.25));
    g.userData.spin = lid;
  },
  globe(g) {
    const b = M.brass();
    g.add(mesh(lathe([[0.001, 0], [0.26, 0], [0.27, 0.04], [0.12, 0.08], [0.05, 0.16], [0.05, 0.24], [0.001, 0.24]]), M.wood('#4a2c18', 8)));
    const ball = mesh(new THREE.SphereGeometry(0.34, 48, 32), new THREE.MeshStandardMaterial({ map: mapTex(), roughness: 0.45 }), 0, 0.62);
    ball.rotation.z = 0.41; g.add(ball); g.userData.spin = ball;
    const ring = mesh(new THREE.TorusGeometry(0.38, 0.018, 10, 48, PI * 1.2), b, 0, 0.62); ring.rotation.set(0, PI / 2, PI * 0.5 + 0.41 - 0.6); g.add(ring);
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.18, 8), b, 0, 0.3));
  },
  coins(g) {
    const m = M.gold();
    const geo = new THREE.CylinderGeometry(0.16, 0.16, 0.035, 36);
    const r = rngOf(9);
    for (let i = 0; i < 7; i++) { const c = mesh(geo, m, (r() - 0.5) * 0.05 - 0.15, 0.02 + i * 0.037, (r() - 0.5) * 0.05); c.rotation.y = r() * 3; g.add(c); }
    for (let i = 0; i < 4; i++) { const c = mesh(geo, m, 0.18 + (r() - 0.5) * 0.04, 0.02 + i * 0.037, 0.12); g.add(c); }
    const lean = mesh(geo, m, 0.12, 0.17, -0.2); lean.rotation.x = 1.2; g.add(lean);
    put(g, mesh(new THREE.TorusGeometry(0.135, 0.012, 8, 32), m, -0.15, 0.28, 0)).rotation.x = PI / 2;
  },
  ring(g, t) {
    const band = mesh(new THREE.TorusGeometry(0.24, 0.045, 20, 48), M.gold(), 0, 0.3); g.add(band);
    g.add(mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.08, 6), M.gold(), 0, 0.57));
    const gem = mesh(new THREE.OctahedronGeometry(0.11), M.gem(TINTS.gem[t]), 0, 0.66); gem.scale.y = 0.8; g.add(gem);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), M.gold(), Math.cos(a) * 0.08, 0.64, Math.sin(a) * 0.08)); }
    g.rotation.x = -0.3;
  },
  brooch(g, t) {
    const base = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 48), M.silver(), 0, 0.4); base.rotation.x = PI / 2; base.scale.set(1, 1, 0.78); g.add(base);
    put(g, mesh(new THREE.TorusGeometry(0.34, 0.03, 10, 48), M.silver(), 0, 0.4)).scale.set(1, 0.78, 1);
    const gem = mesh(new THREE.SphereGeometry(0.16, 6, 4), M.gem(TINTS.gem[(t + 1) % 4]), 0, 0.4, 0.06); gem.scale.set(1, 1.2, 0.5); g.add(gem);
    for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; g.add(mesh(new THREE.SphereGeometry(0.025, 10, 8), M.paint('#f8f4ea', 0.15), Math.cos(a) * 0.26, 0.4 + Math.sin(a) * 0.2, 0.04)); }
  },
  orb(g, t) {
    g.add(mesh(lathe([[0.001, 0], [0.2, 0], [0.22, 0.04], [0.12, 0.1], [0.16, 0.2], [0.001, 0.2]]), M.gold()));
    const c = [0x7fe0ff, 0xff9ad8, 0x9affb8, 0xffd27a][t];
    const o = mesh(new THREE.SphereGeometry(0.3, 48, 32), M.glass(c, 0.9), 0, 0.48); g.add(o);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 2), new THREE.MeshBasicMaterial({ color: c }));
    core.position.y = 0.48; core.userData.pulse = true; g.add(core);
  },
  crown(g, t) {
    const m = M.gold();
    g.add(mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.18, 48, 1, true), m, 0, 0.12));
    g.children[0].material.side = THREE.DoubleSide;
    put(g, mesh(new THREE.TorusGeometry(0.33, 0.03, 10, 48), m, 0, 0.03)).rotation.x = PI / 2;
    g.add(mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.1, 48), M.cloth('#7a1424'), 0, 0.11));
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * PI * 2;
      g.add(mesh(new THREE.ConeGeometry(0.06, 0.24, 4), m, Math.cos(a) * 0.33, 0.32, Math.sin(a) * 0.33));
      g.add(mesh(new THREE.SphereGeometry(0.035, 12, 8), M.paint('#f8f4ea', 0.15), Math.cos(a) * 0.33, 0.46, Math.sin(a) * 0.33));
      const gem = mesh(new THREE.OctahedronGeometry(0.045), M.gem(TINTS.gem[(i + t) % 4]), Math.cos(a) * 0.345, 0.12, Math.sin(a) * 0.345);
      g.add(gem);
    }
  },
  star(g, t) {
    const c = [0xbfd8ff, 0xffe6a8, 0xe0c8ff, 0xb8ffe8][t];
    const geo = new THREE.IcosahedronGeometry(0.34, 1);
    const p = geo.attributes.position, r = rngOf(77);
    for (let i = 0; i < p.count; i++) { const k = 0.75 + r() * 0.5; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const rock = mesh(geo, new THREE.MeshStandardMaterial({ color: 0x2a2c38, roughness: 0.5, metalness: 0.6, flatShading: true }), 0, 0.42); g.add(rock);
    for (let i = 0; i < 9; i++) {
      const cr = mesh(new THREE.OctahedronGeometry(0.09 + r() * 0.08), M.gem(c), 0, 0.42);
      const d = new THREE.Vector3(r() - 0.5, r() * 0.8, r() - 0.5).normalize().multiplyScalar(0.3);
      cr.position.add(d); cr.scale.y = 1.8; cr.lookAt(cr.position.clone().add(d)); cr.rotateX(PI / 2); g.add(cr);
    }
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: c }));
    core.position.y = 0.42; core.userData.pulse = true; g.add(core);
  },
};

// 品の 3D を組む。返す group の底は y=0、だいたい高さ 1。
export function makeItem(item) {
  const g = new THREE.Group();
  const inner = new THREE.Group();
  g.add(inner);
  (BUILD[item.kind] || BUILD.dice)(inner, item.tint || 0);
  // 大きさをそろえる
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  const s = 1 / Math.max(size.x, size.y, size.z);
  inner.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(inner);
  inner.position.y -= box2.min.y;
  inner.position.x -= (box2.min.x + box2.max.x) / 2;
  inner.position.z -= (box2.min.z + box2.max.z) / 2;
  // 汚れ用に、元の色と粗さを覚える
  const mats = [];
  g.traverse(o => {
    if (o.isMesh && !o.material.isMeshBasicMaterial) {
      o.material = o.material.clone();
      o.material.userData.c0 = o.material.color.clone();
      o.material.userData.r0 = o.material.roughness;
      o.material.userData.m0 = o.material.metalness;
      mats.push(o.material);
    }
  });
  g.userData.mats = mats;
  g.userData.inner = inner;
  return g;
}

const DIRT = new THREE.Color(0x3a2c1e);
export function setDirt(g, d) {
  for (const m of g.userData.mats || []) {
    m.color.copy(m.userData.c0).lerp(DIRT, d * 0.75);
    m.roughness = THREE.MathUtils.lerp(m.userData.r0, 1, d);
    m.metalness = THREE.MathUtils.lerp(m.userData.m0, 0.1, d);
    if (m.transmission !== undefined && m.userData.t0 === undefined) m.userData.t0 = m.transmission;
    if (m.userData.t0 !== undefined) m.transmission = m.userData.t0 * (1 - d * 0.9);
  }
}

// 傷：表面に走る黒いひび
export function addScar(g, seed = 1) {
  const r = rngOf(seed);
  const box = new THREE.Box3().setFromObject(g);
  const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
  const pts = [];
  let p = new THREE.Vector3(c.x - sz.x * 0.25, c.y + sz.y * 0.2, box.max.z + 0.01);
  for (let i = 0; i < 7; i++) { pts.push(p.clone()); p = p.clone().add(new THREE.Vector3(sz.x * 0.08 + r() * 0.05, -sz.y * 0.07 + (r() - 0.5) * 0.12, 0)); }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.008, 5, false);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x120a06 }));
  m.userData.scar = true;
  g.add(m);
  for (const mat of g.userData.mats || []) { mat.userData.c0.multiplyScalar(0.82); mat.color.copy(mat.userData.c0); }
}

export function makeJunk(seed = 1) {
  const r = rngOf(seed);
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(0.08, 0.15, 0.25 + r() * 0.15), roughness: 0.95, metalness: 0.2 });
  for (let i = 0; i < 5; i++) {
    const geo = [new THREE.BoxGeometry(0.2, 0.05, 0.12), new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), new THREE.TorusGeometry(0.08, 0.02, 8, 16)][i % 3];
    const m = mesh(geo, mat, (r() - 0.5) * 0.35, 0.05 + r() * 0.1, (r() - 0.5) * 0.3);
    m.rotation.set(r() * 3, r() * 3, r() * 3); g.add(m);
  }
  g.userData.mats = [mat];
  mat.userData.c0 = mat.color.clone(); mat.userData.r0 = mat.roughness; mat.userData.m0 = mat.metalness;
  return g;
}

// ---------- 箱 ----------
// 返す group：底が y=0、ふた（lid）は後ろの縁を軸に開く。留め具（latches）は前。
export function makeBox(look, sizeId, seed = 1) {
  const L = BOX_LOOKS[look] || BOX_LOOKS.crate;
  const s = { S: 0.42, M: 0.52, L: 0.62 }[sizeId] || 0.52;
  const W = s * 1.4, H = s * 0.8, D = s;
  const g = new THREE.Group();
  const woodM = look === 'iron'
    ? new THREE.MeshStandardMaterial({ color: L.wood, metalness: 0.8, roughness: 0.5 })
    : new THREE.MeshStandardMaterial({ map: woodTex(L.wood, seed % 7 + 1), roughness: look === 'trunk' ? 0.75 : 0.65 });
  if (look === 'star') { woodM.emissive = new THREE.Color(0x1a2050); woodM.emissiveIntensity = 0.6; }
  const bandM = new THREE.MeshStandardMaterial({ color: L.band, roughness: 0.6, metalness: 0.4 });
  const metalM = new THREE.MeshStandardMaterial({ color: L.metal, metalness: 1, roughness: 0.3 });
  const T = 0.03; // 板の厚み
  const body = new THREE.Group(); g.add(body);
  const bh = H * 0.72;
  body.add(mesh(new THREE.BoxGeometry(W, T, D), woodM, 0, T / 2, 0));
  body.add(mesh(new THREE.BoxGeometry(W, bh, T), woodM, 0, bh / 2, D / 2 - T / 2));
  body.add(mesh(new THREE.BoxGeometry(W, bh, T), woodM, 0, bh / 2, -D / 2 + T / 2));
  body.add(mesh(new THREE.BoxGeometry(T, bh, D), woodM, W / 2 - T / 2, bh / 2, 0));
  body.add(mesh(new THREE.BoxGeometry(T, bh, D), woodM, -W / 2 + T / 2, bh / 2, 0));
  // 中の暗い内張り
  const lining = mesh(new THREE.BoxGeometry(W - T * 2.2, 0.01, D - T * 2.2), new THREE.MeshStandardMaterial({ color: look === 'royal' ? 0x5a0c1a : look === 'star' ? 0x101438 : 0x2a1c14, roughness: 1 }), 0, T + 0.005, 0);
  body.add(lining);
  // 帯と角の金具
  for (const x of [-W * 0.3, W * 0.3]) {
    body.add(mesh(new THREE.BoxGeometry(0.05, bh + 0.005, D + 0.012), bandM, x, bh / 2, 0));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), metalM, sx * (W / 2 - 0.02), 0.025, sz * (D / 2 - 0.02)));
  // 留め具（前に 2 つ）
  const latches = [];
  for (const x of [-W * 0.22, W * 0.22]) {
    const piv = new THREE.Group(); piv.position.set(x, bh + 0.015, D / 2 + 0.012);
    const plate = mesh(new THREE.BoxGeometry(0.07, 0.11, 0.018), metalM, 0, -0.05, 0);
    piv.add(plate);
    const ring = mesh(new THREE.TorusGeometry(0.018, 0.006, 8, 16), metalM, 0, -0.1, 0.01); piv.add(ring);
    piv.userData.latch = true; piv.userData.open = false;
    plate.userData.latchOf = piv; ring.userData.latchOf = piv;
    body.add(piv); latches.push(piv);
  }
  // ふた（後ろの縁を軸に回る）
  const lid = new THREE.Group(); lid.position.set(0, bh, -D / 2); g.add(lid);
  const lh = H - bh;
  if (look === 'trunk' || look === 'royal' || look === 'chest' || look === 'star') {
    // かまぼこ形のふた
    const shape = new THREE.CylinderGeometry(D / 2, D / 2, W, 32, 1, false, 0, PI);
    const top = mesh(shape, woodM, 0, 0, D / 2); top.rotation.set(0, 0, PI / 2); top.rotation.x = 0; top.rotation.order = 'ZYX';
    top.rotation.set(PI / 2, 0, PI / 2); top.scale.set(1, 1, lh * 2.2 / D); top.rotation.set(0, 0, PI / 2); top.rotateX(-PI / 2);
    lid.add(top);
    for (const x of [-W * 0.3, W * 0.3]) {
      const b = mesh(new THREE.CylinderGeometry(D / 2 + 0.006, D / 2 + 0.006, 0.05, 32, 1, false, 0, PI), bandM, x, 0, D / 2);
      b.rotation.set(0, 0, PI / 2); b.rotateX(-PI / 2); b.scale.set(1, 1, lh * 2.2 / D); lid.add(b);
    }
    const cap = (sx) => { const c = mesh(new THREE.CircleGeometry(D / 2, 32, 0, PI), woodM, sx * W / 2, 0, D / 2); c.rotation.y = sx * PI / 2; c.scale.set(1, lh * 2.2 / D, 1); lid.add(c); };
    cap(1); cap(-1);
  } else {
    lid.add(mesh(new THREE.BoxGeometry(W + 0.01, lh, D + 0.01), woodM, 0, lh / 2, D / 2));
    for (const x of [-W * 0.3, W * 0.3]) lid.add(mesh(new THREE.BoxGeometry(0.05, lh + 0.008, D + 0.022), bandM, x, lh / 2, D / 2));
  }
  // 取っ手
  const handle = mesh(new THREE.TorusGeometry(0.05, 0.008, 8, 20, PI), metalM, 0, look === 'crate' || look === 'iron' ? lh + 0.002 : lh * 1.1 + 0.004, D / 2);
  handle.rotation.y = PI / 2; lid.add(handle);
  // 前の金具（留め具の受け）
  for (const l of latches) lid.add(mesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), metalM, l.position.x, 0.015, D + 0.012));
  g.userData = { lid, latches, W, H, D, bh, body, lining };
  return g;
}
