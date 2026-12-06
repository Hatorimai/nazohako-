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
export function weaponMesh(base) {
  const g = new THREE.Group();
  const wrap = std(0x1a1414, 0.8);
  const tsuba = () => new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.9, roughness: 0.4 });
  const blade = () => new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 1, roughness: 0.18 });
  // 刀の形（反りのある細い刃）
  const katana = (len, grip) => {
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, grip, 8), wrap, 0, 0));
    for (let i = 0; i < 4; i++) { const _m = mesh(new THREE.TorusGeometry(0.022, 0.004, 4, 10), std(0xc8b890, 0.7), 0, -grip / 2 + (i + 0.5) * grip / 4); _m.rotation.x = PI / 2; g.add(_m); }
    const t = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.012, 16), tsuba(), 0, grip / 2 + 0.006); g.add(t);
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, grip / 2 + 0.012, 0), new THREE.Vector3(0, grip / 2 + len * 0.5, 0.03), new THREE.Vector3(0, grip / 2 + len, 0.07));
    const b = mesh(new THREE.TubeGeometry(c, 20, 0.016, 4, false), blade()); b.scale.x = 0.35; g.add(b);
  };
  if (base === 'stick') {
    const wood = new THREE.MeshStandardMaterial({ map: woodTex('#8a6238', 4), roughness: 0.7 });
    g.add(mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.2, 8), wood, 0, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 12), std(0x1a1410, 0.8), 0, 0.105));
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.11, 0), new THREE.Vector3(0, 0.4, 0.025), new THREE.Vector3(0, 0.72, 0.05));
    const b = mesh(new THREE.TubeGeometry(c, 16, 0.02, 6, false), wood); b.scale.x = 0.6; g.add(b);
  } else if (base === 'dagger') {
    katana(0.3, 0.11);
  } else if (base === 'saber') {
    katana(0.66, 0.2);
  } else if (base === 'great') {
    katana(1.0, 0.3);
  } else if (base === 'spear') {
    g.add(mesh(new THREE.CylinderGeometry(0.018, 0.02, 1.45, 8), std(0x1a1210, 0.6), 0, 0.4));
    g.add(mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.06, 8), std(0xa08a5a, 0.4, 0.8), 0, 1.13));
    const h = mesh(new THREE.ConeGeometry(0.03, 0.3, 4), blade(), 0, 1.3); h.scale.z = 0.35; g.add(h);
  } else if (base === 'club') {
    // 金棒：黒い八角の鉄に鋲
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a2e, metalness: 0.85, roughness: 0.45 });
    g.add(mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.22, 8), wrap, 0, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.075, 0.045, 0.6, 8), iron, 0, 0.42));
    const stud = std(0xb8a070, 0.35, 0.9);
    for (let r = 0; r < 5; r++) for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + r * 0.4; const rad = 0.05 + r * 0.006; { const _m = mesh(new THREE.ConeGeometry(0.012, 0.03, 5), stud, Math.cos(a) * rad, 0.2 + r * 0.11, Math.sin(a) * rad); _m.rotation.set(Math.sin(a) * PI / 2, 0, -Math.cos(a) * PI / 2); g.add(_m); } }
  }
  return g;
}

// ---------- 人物 ----------
// opts: { body, cloth, hat, weapon, box, scale, player, eye }
export function makeActor(opts) {
  const root = new THREE.Group();
  const rig = new THREE.Group(); root.add(rig);
  const body = std(opts.body, 0.75), cloth = std(opts.cloth, 0.85);
  // 胴
  const skin = std(opts.skin || 0xe8c8a8, 0.7);
  if (opts.ghost) { skin.emissive = new THREE.Color(0x4a3a8a); skin.emissiveIntensity = 0.6; }
  const bulk = opts.bulk || 1;
  const torso = mesh(new THREE.CapsuleGeometry(0.2, 0.28, 6, 16), opts.bare ? skin : body, 0, 0.72); torso.scale.set(bulk, 1, bulk * 0.95); rig.add(torso);
  const belt = mesh(new THREE.TorusGeometry(0.2 * bulk, 0.025, 8, 24), std(opts.beltC || 0x2a1c12, 0.7), 0, 0.6); belt.rotation.x = PI / 2; rig.add(belt);
  // 頭
  const head = new THREE.Group(); head.position.set(0, 1.12, 0); rig.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.17, 24, 18), skin));
  const eyeM = opts.eye ? new THREE.MeshStandardMaterial({ color: 0x000000, emissive: opts.eye, emissiveIntensity: 2.5 }) : std(0x1a120c, 0.3);
  for (const x of [-0.06, 0.06]) { head.add(mesh(new THREE.SphereGeometry(0.022, 10, 8), eyeM, x, 0.01, 0.155)); if (!opts.eye) head.add(mesh(new THREE.SphereGeometry(0.007, 6, 4), std(0xffffff, 0.2), x + 0.008, 0.02, 0.172)); }
  if (opts.player) { const sc = mesh(new THREE.TorusGeometry(0.15, 0.05, 8, 20), std(0xa8261e, 0.8), 0, -0.13, 0); sc.rotation.x = PI / 2; head.add(sc); const tail = mesh(new THREE.BoxGeometry(0.08, 0.34, 0.03), std(0xa8261e, 0.8), 0.1, -0.28, -0.12); tail.rotation.z = 0.3; head.add(tail); head.userData.tail = tail; }
  const H = opts.hat;
  // 髪（髷）
  if (H === 'none' || H === 'band' || H === 'topknot' || !H) {
    const hair = std(opts.hair || 0x16120e, 0.75);
    const cap = mesh(new THREE.SphereGeometry(0.178, 20, 12, 0, PI * 2, 0, PI * 0.52), hair, 0, 0.01, -0.012); cap.rotation.x = -0.28; head.add(cap);
    const back = mesh(new THREE.SphereGeometry(0.17, 16, 10), hair, 0, -0.02, -0.04); back.scale.set(1.02, 0.85, 0.9); head.add(back);
    const knot = mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.13, 8), hair, 0, 0.17, -0.06); knot.rotation.x = -1.2; head.add(knot);
    const tie = mesh(new THREE.TorusGeometry(0.03, 0.01, 6, 12), std(0xe8e0d0, 0.6), 0, 0.165, -0.03); head.add(tie);
  }
  const lacq = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.25 });
  const gold = () => new THREE.MeshStandardMaterial({ color: 0xc9a040, metalness: 1, roughness: 0.3 });
  if (H === 'jingasa' || H === 'kasa') {
    // 陣笠（足軽）／編み笠（浪人）
    const m = H === 'kasa' ? std(0xb09060, 0.95) : lacq(0x1a1614);
    const hat = mesh(new THREE.ConeGeometry(0.34, 0.15, 24, 1, true), m, 0, 0.14); hat.material.side = THREE.DoubleSide; head.add(hat);
    if (H === 'jingasa') { const _m = mesh(new THREE.CircleGeometry(0.05, 16), gold(), 0, 0.225, 0); _m.rotation.x = -PI / 2; head.add(_m); }
  } else if (H === 'hood') {
    // 忍びの頭巾（目だけ出す）
    const h = mesh(new THREE.SphereGeometry(0.19, 20, 14), cloth, 0, 0.01, -0.01); h.scale.set(1, 1.02, 1); head.add(h);
    const slit = mesh(new THREE.BoxGeometry(0.2, 0.05, 0.05), skin, 0, 0.012, 0.165); head.add(slit);
    for (const x of [-0.06, 0.06]) head.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), eyeM, x, 0.012, 0.19));
  } else if (H === 'monk') {
    // 僧兵の白い裹頭
    const wrap = std(0xe8e2d6, 0.95);
    const h = mesh(new THREE.SphereGeometry(0.2, 20, 14), wrap, 0, 0.01, -0.01); head.add(h);
    const slit = mesh(new THREE.BoxGeometry(0.22, 0.07, 0.06), skin, 0, 0.01, 0.16); head.add(slit);
    for (const x of [-0.06, 0.06]) head.add(mesh(new THREE.SphereGeometry(0.02, 10, 8), eyeM, x, 0.012, 0.19));
    const drape = mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 16, 1, true), wrap, 0, -0.16, -0.02); drape.material.side = THREE.DoubleSide; head.add(drape);
  } else if (H === 'band') {
    const b = mesh(new THREE.TorusGeometry(0.168, 0.025, 8, 24), std(0xe8e0d0, 0.8), 0, 0.06); b.rotation.x = PI / 2; head.add(b);
  } else if (H === 'kabuto') {
    // 兜：鉢・しころ・前立て・面頬
    const iron = lacq(opts.lacquer || 0x1c1a1e);
    head.add(mesh(new THREE.SphereGeometry(0.2, 20, 12, 0, PI * 2, 0, PI * 0.5), iron, 0, 0.03));
    for (let i = 0; i < 3; i++) { const s = mesh(new THREE.CylinderGeometry(0.21 + i * 0.035, 0.24 + i * 0.035, 0.05, 20, 1, true, PI * 0.25, PI * 1.5), iron, 0, -0.0 - i * 0.045, -0.01); s.material.side = THREE.DoubleSide; s.rotation.y = PI; head.add(s); }
    const fuki = (sx) => { const f = mesh(new THREE.BoxGeometry(0.08, 0.06, 0.02), iron, sx * 0.18, 0.02, 0.12); f.rotation.y = sx * 0.9; head.add(f); };
    fuki(1); fuki(-1);
    const crest = new THREE.Group(); crest.position.set(0, 0.17, 0.15); head.add(crest);
    for (const sx of [-1, 1]) {
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(sx * 0.14, 0.05, 0.02), new THREE.Vector3(sx * 0.12, 0.26, -0.02));
      crest.add(mesh(new THREE.TubeGeometry(c, 12, 0.014, 5), gold()));
    }
    { const _m = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.015, 16), gold(), 0, 0, 0); _m.rotation.x = PI / 2; crest.add(_m); }
    const men = mesh(new THREE.SphereGeometry(0.174, 18, 10, PI * 0.1, PI * 0.8, PI * 0.56, PI * 0.3), lacq(opts.mask || 0x6a1a14)); head.add(men);
    for (let i = 0; i < 3; i++) head.add(mesh(new THREE.BoxGeometry(0.03 - i * 0.004, 0.006, 0.01), std(0xe8e0d0, 0.6), 0, -0.065 - i * 0.012, 0.165));
  } else if (H === 'oni') {
    // 鬼の角とぼさぼさの髪
    const horn = std(0xe8dcc0, 0.5);
    for (const sx of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.035, 0.2, 10), horn, sx * 0.09, 0.19, 0.02); h.rotation.z = -sx * 0.35; head.add(h); }
    const mane = std(0x1a1410, 0.95);
    for (let i = 0; i < 9; i++) { const a = -PI * 0.9 + i / 8 * PI * 0.8; const s = mesh(new THREE.ConeGeometry(0.05, 0.22, 6), mane, Math.cos(a) * 0.15, 0.02 + Math.sin(i) * 0.03, Math.sin(a) * 0.15 - 0.02); s.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); head.add(s); }
    const fang = std(0xf4ecd8, 0.4);
    for (const sx of [-1, 1]) { const f = mesh(new THREE.ConeGeometry(0.014, 0.05, 6), fang, sx * 0.04, -0.07, 0.155); f.rotation.x = PI; head.add(f); }
  } else if (H === 'tengu') {
    // 天狗：赤い面と長い鼻、頭巾
    const face = mesh(new THREE.SphereGeometry(0.174, 20, 12, PI * 0.05, PI * 0.9, PI * 0.2, PI * 0.6), std(0xb8281e, 0.45)); head.add(face);
    const nose = mesh(new THREE.ConeGeometry(0.035, 0.26, 10), std(0xc8301e, 0.45), 0, 0.0, 0.28); nose.rotation.x = PI / 2; head.add(nose);
    head.add(mesh(new THREE.BoxGeometry(0.09, 0.07, 0.09), std(0x141210, 0.8), 0, 0.2, 0.02));
    const brow = std(0xe8e2d6, 0.9);
    for (const sx of [-1, 1]) head.add(mesh(new THREE.BoxGeometry(0.07, 0.02, 0.02), brow, sx * 0.06, 0.05, 0.165));
  }
  // 腕と脚（付け根で回す）
  const limb = (r, l, mat) => { const piv = new THREE.Group(); const m = mesh(new THREE.CapsuleGeometry(r, l, 4, 10), mat, 0, -l / 2 - r * 0.6, 0); piv.add(m); return piv; };
  const armMat = opts.bare ? skin : body;
  const armL = limb(0.06 * bulk, 0.28, armMat); armL.position.set(-0.27 * bulk, 0.95, 0); rig.add(armL);
  const armR = limb(0.06 * bulk, 0.28, armMat); armR.position.set(0.27 * bulk, 0.95, 0); rig.add(armR);
  const legL = limb(0.075 * bulk, 0.26, opts.bare ? skin : cloth); legL.position.set(-0.1 * bulk, 0.45, 0); rig.add(legL);
  const legR = limb(0.075 * bulk, 0.26, opts.bare ? skin : cloth); legR.position.set(0.1 * bulk, 0.45, 0); rig.add(legR);
  for (const a of [armL, armR]) a.add(mesh(new THREE.SphereGeometry(0.06 * bulk, 12, 10), skin, 0, -0.44, 0));
  for (const l of [legL, legR]) l.add(mesh(new RoundedBoxGeometry(0.15, 0.08, 0.22, 2, 0.03), std(opts.bare ? 0x2a1c14 : 0x1a1410, 0.8), 0, -0.43, 0.03));
  // 甲冑：札を重ねた胴・袖・草摺・すね当て
  const AR = opts.armor;
  if (AR && AR !== 'none') {
    const plate = lacq(opts.lacquer || 0x1c1a1e);
    const lace = std(opts.lace || 0x8a2a20, 0.8);
    const full = AR === 'full';
    const rows = full ? 5 : 3;
    for (let i = 0; i < rows; i++) {
      const y = 0.66 + i * 0.065;
      const r = 0.215 * bulk + (i === rows - 1 ? 0.005 : 0);
      rig.add(mesh(new THREE.CylinderGeometry(r, r + 0.01, 0.05, 20), plate, 0, y, 0));
      { const _m = mesh(new THREE.TorusGeometry(r + 0.004, 0.006, 4, 24), lace, 0, y - 0.03, 0); _m.rotation.x = PI / 2; rig.add(_m); }
    }
    // 袖（肩の板）
    for (const [arm, sx] of [[armL, -1], [armR, 1]]) {
      for (let i = 0; i < (full ? 3 : 2); i++) { const s = mesh(new THREE.BoxGeometry(0.14, 0.045, 0.17), plate, sx * 0.03, -0.03 - i * 0.055, 0); s.rotation.z = sx * 0.25; arm.add(s); }
      { const _m = mesh(new THREE.BoxGeometry(0.17, 0.008, 0.195), lace, sx * 0.04, -0.06, 0); _m.rotation.z = sx * 0.25; arm.add(_m); }
    }
    // 草摺（腰の垂れ）
    const n = full ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const a = -PI * 0.85 + i / (n - 1) * PI * 1.7;
      const k = mesh(new THREE.BoxGeometry(0.11, 0.17, 0.02), plate, Math.sin(a) * 0.22 * bulk, 0.5, Math.cos(a) * 0.22 * bulk);
      k.rotation.y = a; k.rotation.x = 0.15; rig.add(k);
    }
    if (full) for (const l of [legL, legR]) l.add(mesh(new THREE.BoxGeometry(0.13, 0.2, 0.05), plate, 0, -0.3, 0.07));
    if (full) { const ma = mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.06, 16), plate, 0, -0.1, 0); head.add(ma); }
  }
  if (opts.loin) { rig.add(mesh(new THREE.CylinderGeometry(0.2 * bulk, 0.24 * bulk, 0.16, 16), std(opts.loin, 0.9), 0, 0.5, 0)); }
  // 腰の鞘
  if (opts.sheath) { const sh = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.6, 8), lacq(0x141012), -0.2 * bulk, 0.55, -0.1); sh.rotation.set(0.25, 0, 1.25); rig.add(sh); }
  // 背の翼（天狗）
  if (opts.wings) {
    const wm = new THREE.MeshStandardMaterial({ color: 0x14141a, roughness: 0.8, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) { const w = mesh(new THREE.CircleGeometry(0.42, 6, 0, PI * 0.6), wm, sx * 0.12, 0.95, -0.2); w.rotation.set(0, sx * 0.6, sx > 0 ? -0.2 : PI + 0.2); rig.add(w); }
  }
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
    if (A.flash > 0) { A.flash = Math.max(0, A.flash - dt * 4); for (const m of mats) { if (!m.userData.e0) m.userData.e0 = m.emissive.clone(); m.emissive.copy(m.userData.e0).add(new THREE.Color(A.flash * 0.9, A.flash * 0.1, A.flash * 0.05)); } }
  };
  return A;
}

export function actorForEnemy(e) {
  const A = ARCH[e.arch];
  const L = A.look || {};
  const a = makeActor({ ...L, body: A.body, cloth: A.cloth, hat: A.hat, weapon: A.wp, box: e.box, scale: (e.boss ? 1.3 : 1) * (L.bulk ? 1.08 : 1), glow: L.ghost ? 0x8a6aff : e.boss ? 0xffa060 : null });
  if (L.ghost) a.root.traverse(o => { if (o.isMesh) { o.material.transparent = true; o.material.opacity = 0.82; if (o.material.emissive) { o.material.emissive.setHex(0x2a2060); } } });
  return a;
}
export function actorForPlayer() {
  return makeActor({ body: 0x22262e, cloth: 0x181a20, hat: 'topknot', weapon: 'stick', player: true, armor: 'light', lacquer: 0x1a1a1e, lace: 0x8a2a20, sheath: true });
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
