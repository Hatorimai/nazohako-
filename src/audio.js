// 効果音（Web Audio で合成。音のファイルは使わない）と振動。
let ctx = null, master = null, muted = false, noiseBuf = null;

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.9; }
export const isMuted = () => muted;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export const unlockAudio = () => ac();

function tone({ f = 440, f2, type = 'sine', dur = 0.2, vol = 0.2, at = 0, attack = 0.004, q }) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise({ dur = 0.15, vol = 0.2, at = 0, type = 'bandpass', f = 1200, f2, q = 1, attack = 0.003 }) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + at;
  const s = a.createBufferSource(); s.buffer = noiseBuf;
  const fl = a.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(master);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

// 金属の「キン」：倍音をずらして重ねる
function ping(f, vol = 0.12, at = 0, dur = 0.5) {
  [1, 2.76, 5.4].forEach((m, i) => tone({ f: f * m, dur: dur / (1 + i * 0.6), vol: vol / (1 + i * 1.5), at }));
}

export const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 振動なし */ } };

export const SND = {
  tap() { tone({ f: 660, dur: 0.06, vol: 0.06, type: 'triangle' }); },
  // 箱を振ったときの音（中身の手がかり）
  shake(kind) {
    noise({ dur: 0.12, vol: 0.12, f: 300, q: 0.8 });
    for (let i = 0; i < 3; i++) {
      const at = 0.04 + i * 0.11 + Math.random() * 0.03;
      if (kind === 'metal') ping(1400 + Math.random() * 500, 0.09, at, 0.35);
      else if (kind === 'glass') { tone({ f: 2600 + Math.random() * 900, dur: 0.4, vol: 0.07, at }); tone({ f: 4100 + Math.random() * 600, dur: 0.25, vol: 0.03, at }); }
      else if (kind === 'wood') { tone({ f: 180 + Math.random() * 60, f2: 120, dur: 0.12, vol: 0.22, at, type: 'triangle' }); noise({ dur: 0.06, vol: 0.12, f: 700, at }); }
      else if (kind === 'rattle') { for (let k = 0; k < 4; k++) noise({ dur: 0.03, vol: 0.12, f: 2500 + Math.random() * 2000, q: 4, at: at + k * 0.025 }); }
      else if (i === 0) tone({ f: 120, f2: 90, dur: 0.1, vol: 0.08, at: at + 0.05, type: 'sine' });
    }
    buzz([12, 50, 12, 50, 12]);
  },
  buy() { ping(880, 0.08); ping(1320, 0.06, 0.06); },
  latch() { noise({ dur: 0.04, vol: 0.3, f: 3200, q: 3 }); tone({ f: 900, f2: 500, dur: 0.06, vol: 0.12, type: 'square' }); buzz(15); },
  creak(p) { noise({ dur: 0.12, vol: 0.05 + p * 0.06, f: 400 + p * 500, f2: 600 + p * 700, q: 12 }); },
  open(grade) {
    noise({ dur: 0.5, vol: 0.18, f: 600, f2: 5000, q: 0.7, type: 'bandpass' });
    const base = [523, 587, 659, 784][grade] || 523;
    const steps = [0, 4, 7, 12, 16, 19].slice(0, 3 + grade);
    steps.forEach((s, i) => tone({ f: base * Math.pow(2, s / 12), dur: 0.6 + grade * 0.15, vol: 0.09, at: 0.08 + i * 0.07, type: 'triangle' }));
    if (grade >= 2) steps.forEach((s, i) => ping(base * 2 * Math.pow(2, s / 12), 0.05, 0.25 + i * 0.06, 0.9));
    buzz(grade >= 2 ? [30, 60, 30, 60, 80] : [25]);
  },
  empty() { noise({ dur: 0.6, vol: 0.12, f: 400, f2: 150, q: 0.5 }); tone({ f: 220, f2: 140, dur: 0.4, vol: 0.06, type: 'sine', at: 0.1 }); },
  junk() { for (let k = 0; k < 6; k++) noise({ dur: 0.04, vol: 0.12, f: 1500 + Math.random() * 1500, q: 3, at: k * 0.05 }); },
  rub() { noise({ dur: 0.08, vol: 0.07, f: 2800 + Math.random() * 1500, q: 1.5 }); },
  clean() { ping(1760, 0.07); ping(2637, 0.05, 0.08); tone({ f: 3520, dur: 0.6, vol: 0.03, at: 0.16 }); },
  hammer(i) { noise({ dur: 0.05, vol: 0.25, f: 2000, q: 2, at: i * 0.22 }); ping(1100 + i * 80, 0.07, i * 0.22, 0.25); buzz(12); },
  repairOk(n) {
    const st = [0, 4, 7, 12][n - 1] || 0;
    [0, 4, 7, 12].forEach((s, i) => tone({ f: 659 * Math.pow(2, (s + st) / 12), dur: 0.5, vol: 0.08, at: i * 0.06, type: 'triangle' }));
    if (n >= 3) ping(2093, 0.05, 0.3, 1);
    buzz([20, 40, 20]);
  },
  crack() { noise({ dur: 0.25, vol: 0.4, f: 2500, f2: 500, q: 1.2 }); tone({ f: 180, f2: 60, dur: 0.3, vol: 0.2, type: 'sawtooth' }); buzz([80, 40, 120]); },
  coins(n = 5) { for (let i = 0; i < n; i++) ping(2000 + Math.random() * 1200, 0.05, i * 0.045 + Math.random() * 0.02, 0.3); buzz(20); },
  place() { tone({ f: 160, f2: 110, dur: 0.15, vol: 0.2, type: 'triangle' }); noise({ dur: 0.05, vol: 0.1, f: 900 }); ping(1320, 0.04, 0.05); },
  newKind() { [0, 7, 12, 16, 19, 24].forEach((s, i) => tone({ f: 523 * Math.pow(2, s / 12), dur: 0.4, vol: 0.06, at: i * 0.05, type: 'sine' })); },
  fanfare() { [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((s, i) => tone({ f: 392 * Math.pow(2, s / 12), dur: 0.35, vol: 0.08, at: i * 0.09, type: 'triangle' })); },
  denied() { tone({ f: 200, f2: 150, dur: 0.15, vol: 0.12, type: 'square' }); buzz(40); },
  // ---- 街道の戦い ----
  swing() { noise({ dur: 0.14, vol: 0.14, f: 900, f2: 2600, q: 1.4 }); },
  hit(crit) {
    noise({ dur: 0.09, vol: 0.32, f: 1400, f2: 300, q: 0.9 });
    tone({ f: 150, f2: 60, dur: 0.14, vol: 0.28, type: 'triangle' });
    if (crit) { ping(1760, 0.08, 0.02, 0.4); tone({ f: 90, f2: 40, dur: 0.25, vol: 0.25, type: 'sine', at: 0.02 }); }
    buzz(crit ? [30, 20, 40] : 22);
  },
  hurt() { noise({ dur: 0.16, vol: 0.3, f: 700, f2: 200, q: 0.8 }); tone({ f: 110, f2: 55, dur: 0.22, vol: 0.3, type: 'sawtooth' }); buzz([60, 30, 60]); },
  guard() { ping(700, 0.1, 0, 0.3); noise({ dur: 0.06, vol: 0.22, f: 2400, q: 2 }); buzz(18); },
  parry() { ping(1568, 0.12, 0, 0.6); ping(2349, 0.08, 0.05, 0.6); noise({ dur: 0.05, vol: 0.25, f: 5000, q: 3 }); buzz([15, 30, 15]); },
  miss() { noise({ dur: 0.18, vol: 0.08, f: 500, f2: 1500, q: 0.8 }); },
  warn() { tone({ f: 880, dur: 0.05, vol: 0.05, type: 'square' }); },
  step() { noise({ dur: 0.05, vol: 0.05, f: 300, q: 0.7 }); },
  levelUp() { [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => tone({ f: 440 * Math.pow(2, s / 12), dur: 0.5, vol: 0.07, at: i * 0.06, type: 'triangle' })); ping(1760, 0.05, 0.42, 1); buzz([20, 40, 20, 40, 60]); },
  down() { tone({ f: 330, f2: 82, dur: 1.1, vol: 0.14, type: 'sawtooth' }); noise({ dur: 0.6, vol: 0.12, f: 300, f2: 100, q: 0.6 }); buzz([120, 60, 200]); },
  heal() { [0, 7, 12].forEach((s, i) => tone({ f: 659 * Math.pow(2, s / 12), dur: 0.5, vol: 0.06, at: i * 0.08, type: 'sine' })); },
};
