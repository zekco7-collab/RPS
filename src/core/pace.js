// 재생 속도 곡선 — 한 수의 기록을 초당 몇 스텝으로 보여 줄지 스텝마다 미리 정한다.
// 결과(물리)는 건드리지 않는다. 화면을 그리는 간격과 상관없이 언제나 같은 곡선으로 재생된다.
const BASE = 290, V_STOP = .022;                    // 평소 배속, 물리에서 공이 멈추는 속도
const SCORE = new Set(['capture', 'lost', 'king']);  // 느린 화면으로 보여 줄 사건
const smooth = k => k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k);

/** 가장 빠른 공의 속도 v(px/스텝)에 맞는 배속. 화면에서 보이는 속도(v × 배속)는 v가 줄면 반드시 함께 준다. */
export function cruise(v) {
  if (v >= 1) return BASE / (1 + .02 * v * v);      // 세게 친 공은 조금 눌러서 눈이 따라가게 한다
  // 끝자락: 물리의 지수 감속은 끝없이 기어가는 느낌이라, 일정하게 줄어 멈추는 감속으로 바꾼다
  const v1 = BASE / 1.02, u = v1 * Math.sqrt(Math.max(0, v - V_STOP) / (1 - V_STOP)); return Math.max(150, Math.min(620, u / Math.max(v, V_STOP)));
}

/** {rate: 스텝마다의 배속, marks: [{at, x, y, k}] 느려지는 사건과 그 세기} */
export function pace(sim) {
  const F = sim.frames, n = F.length - 1, ids = sim.balls.map(b => b.id), top = new Float32Array(n + 1), log = new Float64Array(n + 1);
  const speed = (i, s) => { const a = F[s], b = F[s + 1]; if (!b || i * 2 >= a.length) return 0; const d = Math.hypot(b[i * 2] - a[i * 2], b[i * 2 + 1] - a[i * 2 + 1]); return d > 40 ? 0 : d; };   // 40px 넘는 이동은 문으로 옮겨 간 것
  for (let s = 0; s < n; s++) { let v = 0; for (let i = 0; i < ids.length; i++) v = Math.max(v, speed(i, s)); top[s] = v; }
  // 충돌로 가장 빠른 공이 바뀌어도 배속이 튀지 않게 앞뒤로 고르게 편다
  // (쿠션에 튕기는 스텝은 이동 거리가 짧게 나오므로 앞뒤 3스텝 중 가장 빠른 값을 쓴다)
  for (let s = 0; s < n; s++) { let v = 0; for (let k = Math.max(0, s - 3); k <= Math.min(n - 1, s + 3); k++) v = Math.max(v, top[k]); log[s] = Math.log(cruise(v)); }
  const W = 24, sum = new Float64Array(n + 1); for (let s = 0; s < n; s++) sum[s + 1] = sum[s] + log[s];
  const base = s => { const w = Math.min(W, s, n - 1 - s); return (sum[s + w + 1] - sum[s - w]) / (2 * w + 1); }, out = new Float64Array(n); for (let s = 0; s < n; s++) out[s] = base(s);

  const marks = []; let count = 0;
  for (const e of sim.events) {
    if (!SCORE.has(e.type) || e.again || e.at >= n) continue; count++;
    let v = 0; for (const id of [e.id, e.by]) { const i = ids.indexOf(id); if (i >= 0) for (let s = Math.max(0, e.at - 5); s < Math.min(n, e.at + 6); s++) v = Math.max(v, speed(i, s)); }
    const big = e.type === 'king' || (e.chain || 0) >= 3, normal = Math.exp(out[Math.min(n - 1, e.at)]);
    // 부딪치는 공이 화면에서 초당 150px쯤 움직이게 늦춘다. 긴 연쇄의 뒷부분은 늘어지지 않게 조금 덜 늦춘다
    const slow = Math.min(normal * .7, Math.max(count > 3 ? 64 : 44, (count > 3 ? 220 : 160) / Math.max(.2, v)));
    marks.push({at: e.at, x: e.x, y: e.y, k: big ? 1 : .35, slow, before: slow * .12, after: slow * (count > 3 ? .24 : .34)});
  }
  for (const m of marks) {
    const a = m.at - m.before, b = m.at + m.after, IN = 40, OUT = 76, L = Math.log(m.slow);       // 들어갈 때는 빠르게, 나올 때는 천천히
    for (let s = Math.max(0, Math.floor(a - IN)); s < Math.min(n, b + OUT); s++) { const q = s < a ? smooth((a - s) / IN) : s > b ? smooth((s - b) / OUT) : 0; out[s] = Math.min(out[s], L + (base(s) - L) * q); }
  }
  return {rate: Float32Array.from(out, Math.exp), marks};
}
/** 스텝 s에서 dt초 뒤의 스텝. 프레임이 들쭉날쭉해도 곡선 위의 정확한 자리를 돌려준다. */
export function advance(rate, s, dt) {
  const n = rate.length; while (dt > 0 && s < n) { const a = Math.floor(s), t = (a + 1 - s) / rate[a]; if (t > dt) return s + rate[a] * dt; s = a + 1; dt -= t; } return Math.min(n, s);
}
