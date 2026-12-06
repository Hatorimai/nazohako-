// 人形風の人物と、武器・防具・お守りの模型。すべてコードで組み立てる。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeBox, woodTex, rngOf } from '../models.js';
import { ARCH } from './data.js';

const { PI } = Math;
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const std = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
const steel = () => new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.25 });
const brass = () => new THREE.MeshStandardMaterial({ color: 0xc9a25a, metalness: 1, roughness: 0.3 });
const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

// ---------- 武器（手に持つ向き：+y が刃先） ----------
export function weaponMesh(base, tint = 0) {
  const g = new THREE.Group();
  const grip = std(0x3a2418, 0.8);
  if (base === 'stick') {
    const s = mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.8, 8), new THREE.MeshStandardMaterial({ map: woodTex('#7a5230', 4), roughness: 0.8 }), 0, 0.3); s.rotation.z = 0.05; g.add(s);
  } else if (base === 'dagger') {
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.12, 8), grip, 0, 0));
    g.add(mesh(new THREE.BoxGeometry(0.12, 0.022, 0.03), brass(), 0, 0.07));
    const b = mesh(new THREE.ConeGeometry(0.035, 0.3, 4), steel(), 0, 0.23); b.scale.z = 0.3; g.add(b);
  } else if (base === 'saber') {
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8), grip, 0, 0));
    g.add(mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 16, PI), brass(), 0.02, 0.06));
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(0.06, 0.35, 0), new THREE.Vector3(0, 0.62, 0));
    const b = mesh(new THREE.TubeGeometry(curve, 16, 0.02, 4, false), steel()); b.scale.z = 0.4; g.add(b);
  } else if (base === 'spear') {
    g.add(mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.3, 8), new THREE.MeshStandardMaterial({ map: woodTex('#5a3a20', 6), roughness: 0.7 }), 0, 0.35));
    const h = mesh(new THREE.ConeGeometry(0.045, 0.22, 4), steel(), 0, 1.1); h.scale.z = 0.4; g.add(h);
    { const _m = mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 12), std(0xa02a20, 0.7), 0, 0.98); _m.rotation.x = PI / 2; g.add(_m); }
  } else if (base === 'club') {
    g.add(mesh(lathe([[0.001, 0], [0.025, 0], [0.03, 0.2], [0.06, 0.4], [0.075, 0.55], [0.06, 0.62], [0.001, 0.63]]), new THREE.MeshStandardMaterial({ map: woodTex('#6a4428', 8), roughness: 0.75 }), 0, -0.05));
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; { const _m = mesh(new THREE.ConeGeometry(0.015, 0.05, 6), steel(), Math.cos(a) * 0.07, 0.45, Math.sin(a) * 0.07); _m.rotation.z = -Math.cos(a) * PI / 2; g.add(_m); } }
  } else if (base === 'great') {
    g.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.3, 8), grip, 0, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.02, 16), brass(), 0, 0.16));
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.17, 0), new THREE.Vector3(0.05, 0.6, 0), new THREE.Vector3(-0.02, 1.05, 0));
    const b = mesh(new THREE.TubeGeometry(curve, 20, 0.028, 4, false), steel()); b.scale.z = 0.35; g.add(b);
  }
  return g;
}

// ---------- 人物 ----------
// opts: { body, cloth, hat, weapon, box, scale, player, eye }
export function makeActor(opts) {
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const skin = std(0xe8c8a8, 0.7);
  const body = std(opts.body, 0.75), cloth = std(opts.cloth, 0.85);
  // 胴
  const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.28, 6, 16), body, 0, 0.72); rig.add(torso);
  const belt = mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 24), std(0x2a1c12, 0.7), 0, 0.6); belt.rotation.x = PI / 2; rig.add(belt);
  // 頭
  const head = new THREE.Group(); head.position.set(0, 1.12, 0); rig.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.17, 24, 18), skin));
  const eyeM = std(opts.eye || 0x1a120c, 0.3);
  for (const x of [-0.06, 0.06]) { head.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeM, x, 0.01, 0.155)); head.add(mesh(new THREE.SphereGeometry(0.007, 6, 4), std(0xffffff, 0.2), x + 0.008, 0.02, 0.172)); }
  if (opts.player) { const sc = mesh(new THREE.TorusGeometry(0.15, 0.05, 8, 20), std(0xb8302a, 0.8), 0, -0.13, 0); sc.rotation.x = PI / 2; head.add(sc); const tail = mesh(new THREE.BoxGeometry(0.08, 0.28, 0.03), std(0xb8302a, 0.8), 0.1, -0.25, -0.12); tail.rotation.z = 0.3; head.add(tail); head.userData.tail = tail; }
  // 髪（帽子なし・鉢巻き・頭巾の下）
  if (opts.hat === 'none' || opts.hat === 'band' || !opts.hat) {
    const hair = std(opts.hair || 0x1a1410, 0.75);
    const cap = mesh(new THREE.SphereGeometry(0.178, 20, 12, 0, PI * 2, 0, PI * 0.52), hair, 0, 0.01, -0.012); cap.rotation.x = -0.28; head.add(cap);
    const back = mesh(new THREE.SphereGeometry(0.17, 16, 10), hair, 0, -0.02, -0.04); back.scale.set(1.02, 0.85, 0.9); head.add(back);
    if (opts.player) { const tuft = mesh(new THREE.ConeGeometry(0.05, 0.16, 8), hair, 0, 0.02, -0.2); tuft.rotation.x = -1.9; head.add(tuft); }
  }
  // 帽子
  const H = opts.hat;
  if (H === 'wide' || H === 'straw') {
    const m = std(H === 'straw' ? 0xc8a860 : 0x4a3a24, 0.9);
    head.add(mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.02, 24), m, 0, 0.1));
    head.add(mesh(new THREE.ConeGeometry(0.17, 0.16, 24), m, 0, 0.18));
  } else if (H === 'hood') {
    const h = mesh(new THREE.SphereGeometry(0.2, 20, 14, 0, PI * 2, 0, PI * 0.62), cloth, 0, 0.02, -0.02); h.rotation.x = -0.25; head.add(h);
    const mask = mesh(new THREE.SphereGeometry(0.172, 18, 10, -PI * 0.38, PI * 0.76, PI * 0.55, PI * 0.25), std(0x16161c, 0.8)); head.add(mask);
  } else if (H === 'band') {
    { const _m = mesh(new THREE.TorusGeometry(0.168, 0.025, 8, 24), std(0xa02a20, 0.8), 0, 0.06); _m.rotation.x = PI / 2; head.add(_m); }
  } else if (H === 'cap') {
    head.add(mesh(new THREE.SphereGeometry(0.18, 18, 10, 0, PI * 2, 0, PI / 2), cloth, 0, 0.03));
    head.add(mesh(new THREE.BoxGeometry(0.2, 0.015, 0.12), cloth, 0, 0.05, 0.16));
  } else if (H === 'helm') {
    head.add(mesh(new THREE.SphereGeometry(0.19, 18, 12, 0, PI * 2, 0, PI * 0.55), steel(), 0, 0.02));
    head.add(mesh(new THREE.BoxGeometry(0.03, 0.2, 0.03), std(0xa02a20, 0.8), 0, 0.24, 0));
  }
  // 腕と脚（付け根で回す）
  const limb = (r, l, mat) => { const piv = new THREE.Group(); const m = mesh(new THREE.CapsuleGeometry(r, l, 4, 10), mat, 0, -l / 2 - r * 0.6, 0); piv.add(m); return piv; };
  const armL = limb(0.06, 0.28, body); armL.position.set(-0.27, 0.95, 0); rig.add(armL);
  const armR = limb(0.06, 0.28, body); armR.position.set(0.27, 0.95, 0); rig.add(armR);
  const legL = limb(0.075, 0.26, cloth); legL.position.set(-0.1, 0.45, 0); rig.add(legL);
  const legR = limb(0.075, 0.26, cloth); legR.position.set(0.1, 0.45, 0); rig.add(legR);
  for (const a of [armL, armR]) a.add(mesh(new THREE.SphereGeometry(0.06, 12, 10), skin, 0, -0.44, 0));
  for (const l of [legL, legR]) l.add(mesh(new RoundedBoxGeometry(0.15, 0.08, 0.22, 2, 0.03), std(0x2a1c14, 0.8), 0, -0.43, 0.03));
  // 武器
  const hand = new THREE.Group(); hand.position.set(0, -0.44, 0.02); armR.add(hand);
  let weapon = null;
  const setWeapon = base => { if (weapon) hand.remove(weapon); weapon = weaponMesh(base); weapon.rotation.x = PI / 2 - 0.3; hand.add(weapon); };
  setWeapon(opts.weapon || 'stick');
  // 背中の箱
  let box = null;
  if (opts.box) { box = makeBox(opts.box.look, opts.box.size, opts.box.seed); box.scale.setScalar(0.55); box.position.set(0, 0.55, -0.32); box.rotation.x = 0.15; rig.add(box); }
  // 影の者は少し光る
  if (opts.glow) { const l = new THREE.PointLight(opts.glow, 1.2, 2.2, 1.5); l.position.set(0, 1.0, 0.3); rig.add(l); }
  root.scale.setScalar(opts.scale || 1);
  // 当たり判定・色の点滅用
  const mats = []; root.traverse(o => { if (o.isMesh && o.material.emissive) mats.push(o.material); });
  const A = { root, rig, head, armL, armR, legL, legR, setWeapon, box, mats, state: 'idle', t: 0, flash: 0, face: 0, dead: false };

  A.play = (name, o = {}) => { A.state = name; A.t = 0; A.style = o.style ?? A.style ?? 0; A.fast = !!o.fast; };
  A.hurt = () => { A.flash = 1; A.play('hurt'); };
  const cl = x => Math.max(0, Math.min(1, x));
  const eo = x => 1 - Math.pow(1 - x, 3);
  const eio = x => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const lerp = (a, b, k) => a + (b - a) * k;
  // 斬りの型：[溜めの腕 x, z, ひねり] → [振り抜きの腕 x, z, ひねり]
  const STYLES = [
    { a: [-2.75, 0.55, 0.65], b: [-0.25, -0.95, -0.75] }, // 袈裟斬り
    { a: [-1.55, 1.35, 0.95], b: [-1.45, -1.25, -1.0] }, // 横薙ぎ
    { a: [-3.05, 0.1, 0.1], b: [-0.35, -0.1, 0], two: true }, // 振り下ろし
    { a: [-0.85, 0.35, 0.55], b: [-1.6, -0.1, -0.25], thrust: true }, // 突き
  ];
  // 構え
  function stance(bob) {
    rig.position.y = bob - 0.03; rig.rotation.x = 0.1; rig.rotation.y = 0.15;
    armR.rotation.set(-1.0, 0, -0.25); armL.rotation.set(-0.55, 0, 0.35);
    legL.rotation.x = -0.35; legR.rotation.x = 0.3;
  }
  function pose(st, k, which) {
    const P = st[which];
    armR.rotation.x = P[0]; armR.rotation.z = P[1]; rig.rotation.y = P[2] * k;
  }
  A.update = (dt) => {
    A.t += dt;
    const t = A.t;
    rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0);
    armL.rotation.set(0, 0, 0.12); armR.rotation.set(-0.5, 0, -0.12); legL.rotation.set(0, 0, 0); legR.rotation.set(0, 0, 0);
    head.rotation.set(0, 0, 0);
    const now = performance.now() / 1000;
    const bob = Math.sin(now * 2.4 + root.id) * 0.012;
    if (A.state === 'idle') { rig.position.y = bob; armL.rotation.z = 0.12 + bob * 2; }
    else if (A.state === 'walk') {
      const s = Math.sin(t * 9);
      legL.rotation.x = s * 0.6; legR.rotation.x = -s * 0.6; armL.rotation.x = -s * 0.5; armR.rotation.x = -0.5 + s * 0.3;
      rig.position.y = Math.abs(Math.cos(t * 9)) * 0.04;
    } else if (A.state === 'run') {
      const s = Math.sin(t * 15);
      legL.rotation.x = s * 0.9; legR.rotation.x = -s * 0.9; armL.rotation.x = -s * 0.8; armR.rotation.x = s * 0.8;
      rig.rotation.x = 0.25; rig.position.y = Math.abs(Math.cos(t * 15)) * 0.06;
    } else if (A.state === 'ready') {
      stance(bob + Math.sin(now * 5 + root.id) * 0.008);
    } else if (A.state === 'windup') {
      // 溜め：武器を引いて、小刻みに震える（相手の予兆）
      const st = STYLES[A.style % 4];
      const k = eo(cl(t / 0.25));
      const tr = Math.sin(t * 46) * 0.03 * k;
      stance(0);
      armR.rotation.x = lerp(-1.0, st.a[0], k) + tr; armR.rotation.z = lerp(-0.25, st.a[1], k);
      rig.rotation.y = lerp(0.15, st.a[2], k); rig.rotation.x = 0.1 - 0.12 * k; rig.position.y = -0.05 * k;
      if (st.two) armL.rotation.set(lerp(-0.55, st.a[0] + 0.2, k), 0, -0.3);
      legL.rotation.x = -0.5 * k - 0.2; legR.rotation.x = 0.45 * k + 0.1;
      head.rotation.y = -rig.rotation.y * 0.6;
    } else if (A.state === 'attack') {
      // 溜め → 一気に振り抜く → 余韻 → 構えに戻る
      const st = STYLES[A.style % 4];
      const W = A.fast ? 0.05 : 0.12, S = 0.1, F = 0.2;
      stance(0);
      if (t < W) {
        const k = eo(t / W); pose(st, 1, 'a');
        armR.rotation.x = lerp(-1.0, st.a[0], k); armR.rotation.z = lerp(-0.25, st.a[1], k); rig.rotation.y = lerp(0.15, st.a[2], k);
        legL.rotation.x = -0.5; legR.rotation.x = 0.45;
      } else if (t < W + S) {
        const k = eio((t - W) / S);
        armR.rotation.x = lerp(st.a[0], st.b[0], k); armR.rotation.z = lerp(st.a[1], st.b[1], k); rig.rotation.y = lerp(st.a[2], st.b[2], k);
        rig.rotation.x = 0.1 + 0.25 * k; legL.rotation.x = -0.75; legR.rotation.x = 0.6;
        if (st.thrust) rig.position.z = 0.3 * k;
        if (st.two) { armL.rotation.x = armR.rotation.x + 0.2; armL.rotation.z = -0.3; rig.position.y = Math.sin(k * Math.PI) * 0.08; }
      } else {
        const k = cl((t - W - S) / F);
        const back = eio(cl((t - W - S - F * 0.5) / (F * 0.5)));
        armR.rotation.x = lerp(st.b[0], -1.0, back); armR.rotation.z = lerp(st.b[1], -0.25, back); rig.rotation.y = lerp(st.b[2], 0.15, back);
        rig.rotation.x = lerp(0.35, 0.1, back); legL.rotation.x = lerp(-0.75, -0.35, back); legR.rotation.x = lerp(0.6, 0.3, back);
        if (st.thrust) rig.position.z = 0.3 * (1 - back);
        if (st.two) { armL.rotation.x = armR.rotation.x + 0.2; armL.rotation.z = -0.3; }
        if (k >= 1) A.play('ready');
      }
      head.rotation.y = -rig.rotation.y * 0.5;
    } else if (A.state === 'hurt') {
      const k = cl(t / 0.38), s = Math.sin(k * Math.PI);
      stance(0);
      rig.position.z = -s * 0.22; rig.rotation.x = -s * 0.4; rig.rotation.z = s * 0.12;
      armR.rotation.x = -1.0 + s * 0.8; armL.rotation.z = 0.35 + s * 0.9; armR.rotation.z = -0.25 - s * 0.6;
      head.rotation.x = -s * 0.4;
      if (t > 0.4) A.play('ready');
    } else if (A.state === 'guard') {
      // 刀を横にして受ける
      const k = eo(cl(t / 0.08));
      stance(0);
      armR.rotation.set(lerp(-1.0, -1.65, k), 0, lerp(-0.25, -1.15, k)); armL.rotation.set(lerp(-0.55, -1.45, k), 0, lerp(0.35, 0.7, k));
      rig.rotation.x = 0.18; rig.position.y = -0.06 * k; rig.position.z = -Math.sin(cl(t / 0.25) * Math.PI) * 0.08;
      legL.rotation.x = -0.55; legR.rotation.x = 0.5;
      if (t > 0.42) A.play('ready');
    } else if (A.state === 'down') {
      const k = eo(cl(t / 0.7));
      rig.rotation.x = -k * 1.45; rig.position.z = -k * 0.35; rig.position.y = Math.sin(k * Math.PI) * 0.15;
      armL.rotation.z = 1.1 * k; armR.rotation.set(-0.5 - k, 0, -1.1 * k); legL.rotation.x = -0.4 * k; head.rotation.x = -0.4 * k;
    } else if (A.state === 'win') {
      const k = cl(t / 0.5);
      rig.position.y = Math.abs(Math.sin(t * 6)) * 0.1 * (1 - cl((t - 0.8) / 0.4));
      armR.rotation.set(-2.9 * eo(k), 0, 0.2); armL.rotation.z = 0.5; rig.rotation.y = Math.sin(t * 3) * 0.2;
      if (t > 1.4) A.play('idle');
    } else if (A.state === 'stun') {
      rig.rotation.z = Math.sin(t * 6) * 0.15; head.rotation.z = Math.sin(t * 6 + 1) * 0.25; rig.position.y = bob - 0.05;
      armR.rotation.x = -0.2; armL.rotation.z = 0.4;
    }
    if (head.userData.tail) head.userData.tail.rotation.z = 0.3 + Math.sin(now * 3.3) * 0.15 + (A.state === 'run' || A.state === 'attack' ? 0.5 : 0);
    if (A.flash > 0) { A.flash = Math.max(0, A.flash - dt * 4); for (const m of mats) m.emissive.setRGB(A.flash * 0.9, A.flash * 0.1, A.flash * 0.05); }
  };
  return A;
}

export function actorForEnemy(e) {
  const A = ARCH[e.arch];
  return makeActor({ body: A.body, cloth: A.cloth, hat: A.hat, weapon: A.wp, box: e.box, scale: e.boss ? 1.3 : 1, glow: e.arch === 'shadow' ? 0x8a6aff : e.boss ? 0xffa060 : null, eye: e.arch === 'shadow' ? 0xffd060 : null });
}
export function actorForPlayer() {
  return makeActor({ body: 0x2a4a5a, cloth: 0x1e2a34, hat: 'none', weapon: 'stick', player: true });
}

// ---------- 箱から出る装備の模型（底が y=0、高さ 1 にそろえる） ----------
const ARMOR_COL = { cloth: 0x5a6a4a, leather: 0x7a4a2a, chain: 0x9aa0a8, plate: 0xc0c6ce };
export function makeGear(g) {
  const outer = new THREE.Group();
  const inner = new THREE.Group(); outer.add(inner);
  const r = rngOf(g.seed || 1);
  if (g.slot === 'weapon') {
    const w = weaponMesh(g.base); w.rotation.z = -0.6; inner.add(w);
  } else if (g.slot === 'armor') {
    const c = ARMOR_COL[g.base];
    const metal = g.base === 'chain' || g.base === 'plate';
    const m = new THREE.MeshStandardMaterial({ color: c, roughness: metal ? 0.35 : 0.85, metalness: metal ? 0.9 : 0 });
    const t = mesh(new THREE.CapsuleGeometry(0.3, 0.35, 6, 18), m, 0, 0.55); t.scale.z = 0.6; inner.add(t);
    for (const x of [-0.33, 0.33]) inner.add(mesh(new THREE.SphereGeometry(0.13, 16, 12), m, x, 0.78));
    { const _m = mesh(new THREE.TorusGeometry(0.3, 0.03, 8, 24), std(0x2a1c12, 0.7), 0, 0.33); _m.rotation.x = PI / 2; inner.add(_m); }
    if (g.base === 'plate') inner.add(mesh(new THREE.BoxGeometry(0.05, 0.4, 0.05), brass(), 0, 0.6, 0.18));
    if (g.base === 'cloth') { const _m = mesh(new THREE.TorusGeometry(0.16, 0.04, 8, 16), std(0xb8302a, 0.8), 0, 0.88); _m.rotation.x = PI / 2; inner.add(_m); }
  } else {
    const b = g.base;
    if (b === 'cord') {
      const k = mesh(new THREE.TorusKnotGeometry(0.2, 0.05, 80, 10, 2, 3), std(0xc02a2a, 0.6), 0, 0.4); inner.add(k);
      for (const x of [-0.08, 0.08]) inner.add(mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.35, 8), std(0xc02a2a, 0.6), x, 0.05));
    } else if (b === 'suzu') {
      inner.add(mesh(new THREE.SphereGeometry(0.26, 24, 18), brass(), 0, 0.3));
      inner.add(mesh(new THREE.BoxGeometry(0.4, 0.03, 0.04), std(0x1a120c, 0.5), 0, 0.22, 0.24));
      inner.add(mesh(new THREE.TorusGeometry(0.07, 0.02, 8, 16), brass(), 0, 0.6));
    } else if (b === 'oldkey') {
      const m = new THREE.MeshStandardMaterial({ color: 0x8a5a3a, metalness: 0.8, roughness: 0.7 });
      inner.add(mesh(new THREE.TorusGeometry(0.15, 0.04, 12, 24), m, 0, 0.75));
      inner.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.6, 10), m, 0, 0.3));
      inner.add(mesh(new THREE.BoxGeometry(0.14, 0.07, 0.04), m, 0.07, 0.04));
    } else if (b === 'eye') {
      const d = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 32), std(0x2a5aa0, 0.3), 0, 0.35); d.rotation.x = PI / 2; inner.add(d);
      const w = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 32), std(0xf4f0e8, 0.3), 0, 0.35); w.rotation.x = PI / 2; inner.add(w);
      const p = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 24), std(0x0a1a3a, 0.2), 0, 0.35); p.rotation.x = PI / 2; inner.add(p);
      inner.add(mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16), brass(), 0, 0.69));
    } else if (b === 'fang') {
      const f = mesh(new THREE.ConeGeometry(0.09, 0.6, 12), std(0xeee2c6, 0.4), 0, 0.35); f.rotation.z = 0.3; inner.add(f);
      inner.add(mesh(new THREE.TorusGeometry(0.1, 0.02, 8, 16), std(0x4a3020, 0.8), -0.08, 0.66));
    } else {
      inner.add(mesh(lathe([[0.001, 0], [0.22, 0.05], [0.28, 0.2], [0.2, 0.42], [0.1, 0.6], [0.02, 0.75], [0.001, 0.76]]), std(0xf0d8c0, 0.35)));
      for (let i = 0; i < 5; i++) { const _m = mesh(new THREE.TorusGeometry(0.25 - i * 0.04, 0.012, 6, 24), std(0xc89a7a, 0.4), 0, 0.12 + i * 0.12); _m.rotation.x = PI / 2 + r() * 0.1; inner.add(_m); }
    }
  }
  const box = new THREE.Box3().setFromObject(inner);
  const size = box.getSize(new THREE.Vector3());
  inner.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
  const b2 = new THREE.Box3().setFromObject(inner);
  inner.position.y -= b2.min.y; inner.position.x -= (b2.min.x + b2.max.x) / 2; inner.position.z -= (b2.min.z + b2.max.z) / 2;
  const mats = [];
  outer.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.userData.c0 = o.material.color.clone(); o.material.userData.r0 = o.material.roughness; o.material.userData.m0 = o.material.metalness; mats.push(o.material); } });
  outer.userData.mats = mats; outer.userData.inner = inner;
  return outer;
}
