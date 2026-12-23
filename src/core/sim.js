// 물리 엔진 — 화면과 완전히 분리된 결정적 시뮬레이션.
// 한 샷을 끝까지 미리 계산해 궤적(frames)과 사건(events)을 돌려주고, 화면은 그 기록을 재생한다.
// 계산 순서와 상수는 이전 버전과 같다 → 묘수 문제집 20문제의 풀이가 그대로 통한다.
import {BALL_R, WALL_T} from './table.js';

export const FRICTION = 0.9955, STOP_V = 0.022, MAX_POW = 5.2, CUSHION = 0.94;
export const BLAST_R = 150, BLAST_POW = 6;
export const ME = 0, FOE = 1, NEUTRAL = 2;
/** 묵(0) > 찌(1) > 빠(2) > 묵(0) */
export const beats = (a, b) => (a + 1) % 3 === b;
export const preyOf = a => (a + 1) % 3;      // a가 이기는 속성
export const hunterOf = a => (a + 2) % 3;    // a를 이기는 속성

let uid = 1;
export const newId = () => uid++;
export function ball(x, y, attr, owner, more) {
  return {id: newId(), x, y, vx: 0, vy: 0, r: BALL_R, m: 1, attr, owner, dead: false, tp: -1, ...more};
}

export class Sim {
  /** rules: {battle(sim,a,b,impact), cushion?(sim,b,v), explode?(sim,bomb,b), zone?(sim,b,z)} */
  constructor(table, balls, rules = {}, record = false) {
    this.t = table; this.balls = balls.map(b => ({...b, mv: 2})); this.rules = rules;
    this.cool = new Map(); this.events = []; this.frames = record ? [] : null;
    this.n = 0; this.shooter = null; this.queue = [];
  }
  ev(type, data) { this.events.push({at: this.n, type, ...data}); }
  shoot(id, vx, vy) {
    const b = this.balls.find(o => o.id === id);
    b.vx = vx; b.vy = vy; this.shooter = b;
    if (this.frames) this.snap();
    return this;
  }
  snap() {
    const f = new Float32Array(this.balls.length * 2);
    for (let i = 0; i < this.balls.length; i++) { f[i * 2] = this.balls[i].x; f[i * 2 + 1] = this.balls[i].y; }
    this.frames.push(f);
  }
  moving() { for (const b of this.balls) if (!b.dead && (b.vx !== 0 || b.vy !== 0)) return true; return false; }
  run(max = 8000) {
    while (this.n < max && this.moving()) this.step();
    for (const b of this.balls) { b.vx = b.vy = 0; b.tp = -1; }
    return this;
  }
  /** 다음 스텝 끝에 공을 추가한다 (분신) */
  spawn(b) { this.queue.push(b); }

  step() {
    const {t, balls} = this, STOP2 = STOP_V * STOP_V;
    this.n++;
    for (const b of balls) {
      if (b.dead) continue;
      if (b.vx === 0 && b.vy === 0) { if (b.mv > 0) b.mv--; continue; }
      b.mv = 2;                                       // 최근에 자리를 옮긴 공만 충돌을 검사한다
      b.x += b.vx; b.y += b.vy;
      b.vx *= FRICTION; b.vy *= FRICTION;
      if (b.vx * b.vx + b.vy * b.vy < STOP2) { b.vx = 0; b.vy = 0; }
    }
    for (const b of balls) {
      if (b.dead || !b.mv) continue;
      const br = b.r;
      if (t.round) {                                  // 원형 쿠션
        const dx = -b.x, dy = -b.y, d = Math.sqrt(dx * dx + dy * dy), lim = t.round - br;
        if (d > lim) {
          const nx = dx / d, ny = dy / d;
          b.x = -nx * lim; b.y = -ny * lim;
          this.bounce(b, nx, ny, CUSHION);
        }
      }
      const far = b.x < t.inX && b.x > -t.inX && b.y < t.inY && b.y > -t.inY;
      if (!far) for (const e of t.edges) {            // 바깥 쿠션
        const s = (b.x - e.ax) * e.nx + (b.y - e.ay) * e.ny;
        if (s >= br) continue;
        b.x += (br - s) * e.nx; b.y += (br - s) * e.ny;
        this.bounce(b, e.nx, e.ny, CUSHION);
      }
      for (const w of t.walls) {                      // 내부 벽
        const wx = w.bx - w.ax, wy = w.by - w.ay;
        let k = ((b.x - w.ax) * wx + (b.y - w.ay) * wy) / (wx * wx + wy * wy);
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        const dx = b.x - (w.ax + wx * k), dy = b.y - (w.ay + wy * k), d2 = dx * dx + dy * dy, min = br + WALL_T;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        b.x += (min - d) * nx; b.y += (min - d) * ny;
        this.bounce(b, nx, ny, CUSHION);
      }
      for (const u of t.bumpers) {                    // 범퍼
        const dx = b.x - u.x, dy = b.y - u.y, d2 = dx * dx + dy * dy, min = br + u.r;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        b.x = u.x + nx * min; b.y = u.y + ny * min;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          b.vx -= 2.3 * vn * nx; b.vy -= 2.3 * vn * ny;
          this.ev('bumper', {id: b.id, x: b.x - nx * br, y: b.y - ny * br, v: -vn, u: t.bumpers.indexOf(u)});
          if (this.rules.cushion) this.rules.cushion(this, b, -vn);
        }
      }
    }
    let exploding = null;
    const n = balls.length;
    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (a.dead) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (b.dead || !(a.mv || b.mv)) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = a.r + b.r;
        if (d2 >= min * min || d2 < 1e-8) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (min - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.mv = b.mv = 2;
        const rvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rvn >= 0) continue;
        const ka = a.m === b.m ? 1 : 2 * b.m / (a.m + b.m), kb = a.m === b.m ? 1 : 2 * a.m / (a.m + b.m);
        a.vx += ka * rvn * nx; a.vy += ka * rvn * ny;
        b.vx -= kb * rvn * nx; b.vy -= kb * rvn * ny;
        const key = i * 256 + j;
        if (this.cool.has(key)) continue;
        this.cool.set(key, 30);
        this.ev('hit', {a: a.id, b: b.id, x: a.x + nx * a.r, y: a.y + ny * a.r, v: -rvn});
        if (a.bomb || b.bomb) {
          exploding = exploding || new Set();
          if (a.bomb) exploding.add(a);
          if (b.bomb) exploding.add(b);
        } else if (this.rules.battle) this.rules.battle(this, a, b, -rvn);
      }
    }
    if (exploding) for (const bomb of exploding) this.explode(bomb);
    for (const b of balls) {
      if (b.dead || b.bomb) continue;
      for (const z of t.zones) {                      // 변신 장판
        if (b.attr === z.attr || b.attr < 0) continue;
        const dx = b.x - z.x, dy = b.y - z.y;
        if (dx * dx + dy * dy >= z.r * z.r) continue;
        b.attr = z.attr;
        this.ev('attr', {id: b.id, attr: b.attr, x: b.x, y: b.y, zone: true});
      }
      if (b.tp >= 0) {                                // 방금 나온 포탈을 벗어날 때까지는 다시 들어가지 않는다
        const e = t.portals[b.tp];
        if (!e || Math.hypot(b.x - e.x, b.y - e.y) > e.r + 6) b.tp = -1;
        continue;
      }
      if (b.vx === 0 && b.vy === 0) continue;
      for (const e of t.portals) {
        const dx = b.x - e.x, dy = b.y - e.y, lim = e.r * 0.7;
        if (dx * dx + dy * dy >= lim * lim) continue;
        const o = t.portals[e.other], x0 = b.x, y0 = b.y;
        b.x += o.x - e.x; b.y += o.y - e.y; b.tp = e.other;
        this.ev('portal', {id: b.id, x: x0, y: y0, x2: b.x, y2: b.y, pair: e.pair});
        break;
      }
    }
    if (this.cool.size) for (const [k, v] of this.cool) v <= 1 ? this.cool.delete(k) : this.cool.set(k, v - 1);
    if (this.queue.length) { for (const b of this.queue) { balls.push(b); this.ev('spawn', {ball: {...b}}); } this.queue = []; }
    if (this.frames) this.snap();
  }
  bounce(b, nx, ny, k) {
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    b.vx = (b.vx - 2 * vn * nx) * k; b.vy = (b.vy - 2 * vn * ny) * k;
    if (vn < -.3) {
      this.ev('cushion', {id: b.id, x: b.x - nx * b.r, y: b.y - ny * b.r, nx, ny, v: -vn});
      if (this.rules.cushion) this.rules.cushion(this, b, -vn);
    }
  }
  explode(bomb) {
    bomb.dead = true;
    this.ev('boom', {id: bomb.id, x: bomb.x, y: bomb.y});
    this.blast(bomb.x, bomb.y, BLAST_R, BLAST_POW, bomb);
  }
  blast(x, y, R, pow, src) {
    for (const b of this.balls) {
      if (b === src || b.dead || b.bomb) continue;
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 0.01;
      if (d > R) continue;
      const f = (pow * (1 - d / R) + (src && src.bomb ? 2 : .6)) / b.m;
      b.vx += dx / d * f; b.vy += dy / d * f;
      if (src && src.bomb && this.rules.blasted) this.rules.blasted(this, src, b);
    }
  }
}

/** 조준선: 실제 물리로 앞을 내다본다. cfg {len, bounces, after(첫 충돌 뒤 더 볼 스텝)} */
export function previewShot(table, balls, id, vx, vy, cfg) {
  const s = new Sim(table, balls, {}, false);
  const b = s.balls.find(o => o.id === id);
  if (!b) return null;
  b.vx = vx; b.vy = vy; s.shooter = b;
  const path = [{x: b.x, y: b.y}], out = {path, hit: null, stop: null, zones: [], targetPath: null, selfPath: null, attr: b.attr};
  let len = 0, bounces = 0, seen = 0, px = b.x, py = b.y;
  for (let i = 0; i < 2600; i++) {
    const vx0 = b.vx, vy0 = b.vy;
    s.step();
    for (; seen < s.events.length; seen++) {
      const e = s.events[seen];
      if (e.type === 'portal' && e.id === id) { path.push({x: e.x, y: e.y}, {x: e.x2, y: e.y2, jump: true}); px = e.x2; py = e.y2; }
      else if (e.type === 'attr' && e.id === id) out.attr = e.attr;
      else if ((e.type === 'cushion' || e.type === 'bumper') && e.id === id) { path.push({x: b.x, y: b.y}); bounces++; }
      else if (e.type === 'hit' && (e.a === id || e.b === id)) {
        const o = s.balls.find(q => q.id === (e.a === id ? e.b : e.a));
        const vt = Math.hypot(o.vx, o.vy) || 1, vs = Math.hypot(b.vx, b.vy) || 1;
        path.push({x: b.x, y: b.y});
        out.hit = {x: b.x, y: b.y, id: o.id, tx: o.vx / vt, ty: o.vy / vt, tv: vt, cx: b.vx / vs, cy: b.vy / vs, cv: vs, ix: vx0, iy: vy0, attr: out.attr, bomb: !!o.bomb};
        if (cfg.after && !o.bomb) {
          const tp = [{x: o.x, y: o.y}], sp = [{x: b.x, y: b.y}], from = s.events.length;
          for (let k = 0; k < cfg.after; k++) {
            s.step();
            if (k % 6 === 0) { tp.push({x: o.x, y: o.y}); sp.push({x: b.x, y: b.y}); }
            const stop = s.events.slice(from).some(q => q.type === 'portal' || (q.type === 'hit' && (q.a === o.id || q.b === o.id)));
            if (stop) { tp.push({x: o.x, y: o.y}); break; }
          }
          out.targetPath = tp; out.selfPath = sp;
        }
        return out;
      }
    }
    len += Math.hypot(b.x - px, b.y - py) > 60 ? 0 : Math.hypot(b.x - px, b.y - py);
    px = b.x; py = b.y;
    if (b.vx === 0 && b.vy === 0) { out.stop = {x: b.x, y: b.y}; break; }
    if (len > cfg.len || bounces > cfg.bounces) break;
    if (i % 8 === 0) path.push({x: b.x, y: b.y});
  }
  path.push({x: b.x, y: b.y});
  return out;
}
