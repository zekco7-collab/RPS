// 소리 — 모두 WebAudio로 합성한다. 나무 공, 가야금, 북, 꽹과리, 그리고 스스로 이어지는 반주
const SCALES = [[0, 3, 5, 7, 10], [0, 2, 5, 7, 9], [0, 1, 5, 7, 8]];          // 막마다 다른 음계
const BPM = [92, 78, 108];
const r = (a, b) => a + Math.random() * (b - a);

export class Audio {
  constructor(set) { this.vol = set.sound; this.mvol = set.music; this.ctx = null; this.plk = new Map(); this.act = 0; this.mood = 'menu'; this.lastHit = 0; this.step = 0; }
  /** 첫 입력 뒤에 불러야 소리가 난다 */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(); this.master = c.createDynamicsCompressor(); this.master.threshold.value = -14; this.master.ratio.value = 5; this.master.connect(c.destination);
    this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.gain.value = this.vol; this.mus.gain.value = this.mvol * .5; this.sfx.connect(this.master); this.mus.connect(this.master);
    const L = c.sampleRate * 1.8, ir = c.createBuffer(2, L, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / L) ** 3.2; }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const wet = c.createGain(); wet.gain.value = .22; this.rev.connect(wet); wet.connect(this.master);
    const N = c.sampleRate, nb = this.noiseBuf = c.createBuffer(1, N, N), nd = nb.getChannelData(0); for (let i = 0; i < N; i++) nd[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + .2; this.timer = setInterval(() => this.schedule(), 60);
    document.addEventListener('visibilitychange', () => document.hidden ? c.suspend() : c.resume());
  }
  setVol(s, m) { this.vol = s; this.mvol = m; if (this.ctx) { this.sfx.gain.value = s; this.mus.gain.setTargetAtTime(m * .5, this.ctx.currentTime, .1); } }
  setScene(act, mood) { this.act = act; this.mood = mood; }
  get on() { return this.ctx && this.ctx.state === 'running'; }

  // ── 악기 ──
  env(g, t, a, peak, d) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  tone(f, t, d, v, type = 'sine', out = this.sfx, f2 = 0, wet = 0) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    this.env(g, t, .003, v, d); o.connect(g); g.connect(out); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w); w.connect(this.rev); } o.start(t); o.stop(t + d + .05);
  }
  noise(t, d, v, f, q = 1, type = 'bandpass', out = this.sfx, f2 = 0) {
    const c = this.ctx, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noiseBuf; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q;
    this.env(g, t, .002, v, d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + d + .05);
  }
  /** 가야금 줄 (Karplus–Strong) */
  pluckBuf(m) {
    if (this.plk.has(m)) return this.plk.get(m); const sr = this.ctx.sampleRate, f = 440 * 2 ** ((m - 69) / 12), n = Math.floor(sr * 1.7), b = this.ctx.createBuffer(1, n, sr), d = b.getChannelData(0), P = sr / f, N = Math.floor(P), fr = P - N, line = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) line[i] = (Math.random() * 2 - 1) * (i < N * .5 ? 1 : .55); let lp = 0, k = 0; const damp = .996 - Math.min(.012, f / 90000);
    for (let i = 0; i < n; i++) { const a = line[k], z = line[(k + 1) % (N + 1)], y = a * (1 - fr) + z * fr; lp = lp * .42 + y * .58; line[k] = lp * damp; d[i] = y * Math.min(1, (n - i) / 3000); k = (k + 1) % (N + 1); }
    this.plk.set(m, b); return b;
  }
  pluck(m, t, v, out = this.sfx, bend = 0) {
    const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = this.pluckBuf(m); f.type = 'lowpass'; f.frequency.value = 3600; g.gain.value = v;
    if (bend) { s.detune.setValueAtTime(0, t + .1); s.detune.linearRampToValueAtTime(bend, t + .22); s.detune.linearRampToValueAtTime(0, t + .4); }
    s.connect(f); f.connect(g); g.connect(out); const w = c.createGain(); w.gain.value = v * .5; f.connect(w); if (out !== this.sfx || this.vol) w.connect(this.rev); s.start(t);
  }
  drum(t, v, out = this.sfx, hi = false) { if (hi) { this.tone(330, t, .09, v * .6, 'triangle', out, 210); this.noise(t, .05, v * .5, 2400, .8, 'bandpass', out); } else { this.tone(132, t, .34, v, 'sine', out, 52); this.noise(t, .05, v * .35, 420, .7, 'bandpass', out); } }
  gong(t, v, out = this.sfx, base = 560) { for (const [k, a, d] of [[1, 1, .9], [1.52, .6, .7], [2.11, .5, .5], [2.83, .35, .4], [3.6, .22, .3]]) this.tone(base * k * r(.995, 1.005), t, d, v * a * .3, 'triangle', out, 0, .4); this.noise(t, .06, v * .4, 5200, .6, 'bandpass', out); }

  // ── 게임 소리 ──
  hit(v) { if (!this.on) return; const t = this.ctx.currentTime; if (t - this.lastHit < .012) return; this.lastHit = t; const k = Math.min(1, v / 4.5); this.tone(r(1750, 1950) + k * 500, t, .045, .10 + k * .30, 'triangle'); this.tone(r(820, 900), t, .07, .08 + k * .20, 'sine'); this.noise(t, .025, .06 + k * .25, 3400, 1.4); }
  cushion(v) { if (!this.on) return; const t = this.ctx.currentTime, k = Math.min(1, v / 4); this.tone(118 + k * 25, t, .13, .10 + k * .26, 'sine', this.sfx, 62); this.noise(t, .06, k * .12, 260, .7); }
  /** 연쇄가 이어질수록 높아지는 가야금 */
  capture(n) { if (!this.on) return; const t = this.ctx.currentTime, S = SCALES[this.act], i = n - 1, m = 57 + S[i % 5] + 12 * Math.floor(i / 5); this.pluck(m, t, .8, this.sfx, n > 2 ? 90 : 0); this.pluck(m + 12, t + .03, .4); this.drum(t, .28 + Math.min(.4, n * .06), this.sfx, n % 2 === 0); if (n >= 4) this.gong(t + .02, .16 + Math.min(.3, n * .03)); }
  stolen() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(320, t, .34, .22, 'sawtooth', this.sfx, 110, .3); this.pluck(46, t, .7, this.sfx, -200); }
  tick(k = 0) { if (!this.on) return; this.pluck(69 + SCALES[this.act][k % 5] + 12 * Math.floor(k / 5), this.ctx.currentTime, .32); }
  mult() { if (!this.on) return; const t = this.ctx.currentTime; this.gong(t, .34, this.sfx, 620); this.pluck(69, t, .5); }
  damage(k) { if (!this.on) return; const t = this.ctx.currentTime; this.drum(t, .5 + k * .5); this.noise(t, .3 + k * .3, .2 + k * .3, 1600, .5, 'lowpass', this.sfx, 120); if (k > .4) this.gong(t, .3 + k * .3, this.sfx, 300); }
  boom() { if (!this.on) return; const t = this.ctx.currentTime; this.noise(t, .7, .8, 1800, .4, 'lowpass', this.sfx, 70); this.tone(90, t, .5, .7, 'sine', this.sfx, 30); }
  shock() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(180, t, .4, .4, 'sine', this.sfx, 46, .3); this.noise(t, .25, .25, 900, .6, 'bandpass', this.sfx, 200); }
  portal() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(260, t, .28, .16, 'sine', this.sfx, 1200, .6); this.tone(390, t + .05, .26, .1, 'triangle', this.sfx, 1700, .6); }
  attr() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(620, t, .1, .13, 'triangle', this.sfx, 930, .3); this.tone(930, t + .06, .12, .1, 'triangle', this.sfx, 1240, .3); }
  shell() { if (!this.on) return; const t = this.ctx.currentTime; this.noise(t, .12, .4, 2600, 1.2); this.noise(t + .05, .1, .25, 3800, 1.6); }
  guard() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(1320, t, .4, .16, 'sine', this.sfx, 0, .6); this.tone(1980, t, .3, .1, 'sine', this.sfx, 0, .6); }
  coin(k = 0) { if (!this.on) return; const t = this.ctx.currentTime + k * .06; this.tone(2093, t, .09, .13, 'square'); this.tone(2794, t + .05, .22, .11, 'square', this.sfx, 0, .4); }
  bump() { if (this.on) this.drum(this.ctx.currentTime, .5); }
  cue(k) { if (!this.on) return; const t = this.ctx.currentTime; this.noise(t, .05, .2 + k * .3, 1500, 1); this.tone(420, t, .06, .2 + k * .2, 'triangle', this.sfx, 240); }
  ui() { if (!this.on) return; const t = this.ctx.currentTime; this.tone(880, t, .04, .10, 'triangle'); this.noise(t, .02, .10, 2600, 1.2); }
  pick() { if (!this.on) return; const t = this.ctx.currentTime; this.drum(t, .4, this.sfx, true); this.pluck(69, t, .5); this.pluck(76, t + .07, .5); }
  /** 도깨비 말소리 */
  talk(id, n = 6) {
    if (!this.on) return; const h = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7), big = ['kim', 'ssang', 'wang', 'jangseung'].includes(id), f0 = big ? 78 : id === 'kkoma' ? 260 : 120 + Math.abs(h) % 90; const c = this.ctx; let t = c.currentTime + .02;
    for (let i = 0; i < Math.min(9, n); i++) { const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(), f = f0 * r(.85, 1.25), d = r(.06, .10); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * r(.85, 1.2), t + d); b.type = 'bandpass'; b.frequency.value = r(500, 1500); b.Q.value = 3; this.env(g, t, .01, .3, d); o.connect(b); b.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + d + .1); t += d + r(.015, .05); }
  }
  win() { if (!this.on) return; const t = this.ctx.currentTime, S = SCALES[this.act]; [0, 2, 3, 4, 5, 7].forEach((i, k) => this.pluck(57 + S[i % 5] + 12 * Math.floor(i / 5), t + k * .1, .7)); [0, .2, .4, .6].forEach((d, i) => this.drum(t + d, .5, this.sfx, i % 2 === 1)); this.gong(t + .62, .5); }
  lose() { if (!this.on) return; const t = this.ctx.currentTime; [12, 8, 7, 3, 0].forEach((n, k) => this.pluck(45 + n, t + k * .22, .7, this.sfx, -60)); this.drum(t + 1.1, .7); }

  // ── 반주: 굿거리·자진모리 장단 위에 가야금이 즉흥으로 얹힌다 ──
  schedule() {
    const c = this.ctx; if (!this.on) return; if (this.next < c.currentTime) this.next = c.currentTime + .05;
    const bpm = BPM[this.act] * (this.mood === 'boss' ? 1.22 : this.mood === 'menu' ? .82 : 1), dt = 60 / bpm / 3;
    while (this.next < c.currentTime + .22) { if (this.mvol > 0) this.beat(this.step, this.next); this.step = (this.step + 1) % 96; this.next += dt * (this.step % 3 === 1 ? 1.06 : .97); }
  }
  beat(s, t) {
    const o = this.mus, k = s % 12, bar = Math.floor(s / 12), S = SCALES[this.act], boss = this.mood === 'boss', menu = this.mood === 'menu', note = i => 45 + S[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
    if (!menu || bar % 2 === 1) { if (k === 0) this.drum(t, boss ? .75 : .42, o); if (k === 6 && !menu) this.drum(t, boss ? .5 : .22, o); if ([3, 8, 9].includes(k)) this.drum(t, k === 9 ? .20 : .12, o, true); if (k === 11 && Math.random() < .5) this.drum(t, .09, o, true); if (boss && k % 3 === 0) this.drum(t, .3, o, k % 2 === 1); }
    if (boss && k === 0 && bar % 2 === 0) this.gong(t, .22, o, 420);
    if (k === 0 && bar % 2 === 0) { this.pluck(note([0, 3, 2, 0][(bar / 2) % 4]) - 0, t, .5, o); }
    if (k === 6 && bar % 2 === 1) this.pluck(note(3), t, .28, o);
    // 가락: 앞 음에서 한두 걸음씩 걷는 즉흥
    const p = [.75, .06, .16, .55, .08, .24, .62, .10, .36, .45, .08, .22][k] * (menu ? .75 : 1) * (bar % 4 === 3 && k > 6 ? .3 : 1);
    if (Math.random() < p) { this.mel = Math.max(4, Math.min(15, (this.mel || 8) + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)])); if (k === 0 && bar % 4 === 0) this.mel = 5 + 5 * (Math.random() < .5); this.pluck(note(this.mel), t + r(0, .012), r(.34, .52), o, Math.random() < .22 ? r(60, 110) : 0); }
    if (this.act === 1 && k === 0 && bar % 4 === 2) this.tone(440 * 2 ** ((note(9) - 69) / 12), t, 2.6, .05, 'sine', o, 0, .8);    // 안개 숲의 먼 대금
  }
}
