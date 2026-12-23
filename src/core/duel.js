// 맞대결 — 두 사람(또는 컴퓨터)이 번갈아 치는 대전
import {makeTable, isFree, BALL_R, KING_R} from './table.js';
import {Sim, ball, beats, hunterOf, ME, FOE, NEUTRAL} from './sim.js';
import {Rng} from './rng.js';
import {Search, jitter} from './ai.js';

export const ROUNDS = {normal: 8, king: 12}, KING_HP = 3;

export class Duel {
  constructor({map, mode, seed, first = 0}) {
    Object.assign(this, {map, mode, seed, first}); this.table = makeTable(map); this.rng = new Rng(seed);
    this.shots = 0; this.turn = first; this.bonus = false; this.hp = [KING_HP, KING_HP]; this.loan = [false, false]; this.over = null; this.balls = [];
    const sx = this.table.spawnX, king = mode === 'king', a0 = this.rng.int(3);
    for (const p of [0, 1]) for (let i = 0; i < 3; i++) {
      const s = p ? 1 : -1, k = king && i === 1, y = (i - 1) * 68 * -s;
      this.balls.push(ball(s * sx, y, (a0 + i) % 3, p, {king: k, r: k ? KING_R : BALL_R, m: 1, guard: p !== first}));
    }
    const attrs = this.rng.shuffle([0, 1, 2, 0, 1]);
    for (const attr of attrs) for (let k = 0; k < 600; k++) {                // 점대칭으로 놓아 유불리를 없앤다
      const x = this.rng.range(-400, 400), y = this.rng.range(-330, 330), g = k < 400 ? 22 : 8;
      if (Math.abs(x) > sx - 60 || Math.hypot(x, y) < BALL_R + 12 || !isFree(this.table, x, y, this.balls, g) || !isFree(this.table, -x, -y, this.balls, g)) continue;
      this.balls.push(ball(x, y, attr, NEUTRAL), ball(-x, -y, attr, NEUTRAL)); break;
    }
    this.balls.forEach((b, i) => b.id = 1000 + i);                           // 온라인 양쪽에서 같은 번호
  }
  get round() { return Math.min(ROUNDS[this.mode], Math.floor(this.shots / 2) + 1); }
  count(p) { return this.balls.filter(b => b.owner === p && !b.dead).length; }
  rules() {
    const D = this;
    return {
      caps: [0, 0], hits: [0, 0],
      battle(sim, a, b) {
        if (a.owner === b.owner || a.attr === b.attr) return;
        const [win, lose] = beats(a.attr, b.attr) ? [a, b] : [b, a];
        if (lose.guard) { sim.ev('guard', {id: lose.id, x: lose.x, y: lose.y}); return; }
        if (lose.king) {
          if (lose.hitNow) return;
          lose.hitNow = true; this.hits[lose.owner]++; lose.attr = hunterOf(lose.attr); lose.vx = lose.vy = 0;
          sim.ev('king', {id: lose.id, attr: lose.attr, owner: lose.owner, hp: D.hp[lose.owner] - this.hits[lose.owner], x: lose.x, y: lose.y}); return;
        }
        const was = lose.owner; lose.owner = win.owner;
        if (win.owner === NEUTRAL) { sim.ev('lost', {id: lose.id, by: win.id, owner: NEUTRAL, was, x: lose.x, y: lose.y}); return; }
        sim.ev('capture', {id: lose.id, by: win.id, owner: win.owner, was, x: lose.x, y: lose.y, chain: ++this.caps[win.owner]});
      },
    };
  }
  fire(id, vx, vy) {
    const p = this.turn, rules = this.rules(), sim = new Sim(this.table, this.balls, rules, true).shoot(id, vx, vy).run();
    this.balls = sim.balls.filter(b => !b.dead);
    for (const b of this.balls) { b.hitNow = false; if (b.owner === 1 - p) b.guard = false; }
    this.hp = this.hp.map((h, i) => Math.max(0, h - rules.hits[i]));
    if (this.shots === 0) for (const b of this.balls) b.guard = false;
    const caps = rules.caps[p], again = caps >= 2 && !this.bonus, lent = this.mode === 'normal' ? [0, 1].filter(q => !this.count(q) && !this.loan[q]) : [];
    for (const q of lent) this.lend(q);
    this.judge(!again);
    if (!this.over) { if (again) this.bonus = true; else { this.bonus = false; this.shots++; this.turn = 1 - p; } }
    return {sim, caps, bonus: again && !this.over, lent, over: this.over};
  }
  /** 처음으로 공을 모두 빼앗긴 쪽에 공 둘을 빌려준다. 상대가 다음 한 수 동안은 뺏지 못한다. */
  lend(p) {
    this.loan[p] = true; const s = p ? 1 : -1, a0 = this.rng.int(3); let id = Math.max(...this.balls.map(b => b.id));
    for (let i = 0; i < 2; i++) {
      let x = s * this.table.spawnX, y = i ? 48 : -48;
      for (let k = 0; k < 400 && !isFree(this.table, x, y, this.balls, k < 300 ? 6 : 1); k++) { x = s * this.rng.range(90, this.table.spawnX + 60); y = this.rng.range(-240, 240); }
      this.balls.push(ball(x, y, (a0 + i) % 3, p, {id: ++id, guard: true}));
    }
  }
  judge(turnEnds) {
    const c = [this.count(0), this.count(1)], end = (winner, why) => { this.over = {winner, why, count: c, hp: [...this.hp]}; };
    if (this.mode === 'king') {
      if (!this.hp[0] || !this.hp[1]) return end(this.hp[0] ? 0 : 1, '왕 공을 함락했습니다');
    } else if (!c[0] || !c[1]) return end(c[0] ? 0 : c[1] ? 1 : -1, '상대 공을 모두 빼앗았습니다');
    const n = this.shots + (turnEnds ? 1 : 0), lim = ROUNDS[this.mode] * 2, even = turnEnds && n % 2 === 0;
    const none = this.mode === 'normal' && !this.balls.some(b => b.owner === NEUTRAL);
    if (even && (n >= lim || none)) {
      const k = this.mode === 'king' && this.hp[0] !== this.hp[1] ? this.hp : c;
      if (k[0] !== k[1]) return end(k[0] > k[1] ? 0 : 1, k === c ? `공 ${c[0]} 대 ${c[1]}` : `남은 목숨 ${k[0]} 대 ${k[1]}`);
      if (n >= lim + 8) return end(-1, '끝까지 승부가 나지 않았습니다');
    }
  }
  state() { return {balls: this.balls.map(b => ({...b})), shots: this.shots, turn: this.turn, bonus: this.bonus, hp: this.hp, loan: this.loan, over: this.over}; }
  apply(s) { Object.assign(this, s); }
}

export const AI_LEVELS = {
  easy: {name: '쉬움', desc: '가끔 헛친다', max: 5, noise: .22, pow: .35},
  normal: {name: '보통', desc: '눈앞의 연쇄를 본다', max: 50, noise: .05, pow: .10},
  hard: {name: '어려움', desc: '끝까지 읽는다', max: 320, noise: .008, pow: .02},
};
export function duelSearch(D, side, level) {
  const rnd = Math.random, op = 1 - side;
  const score = (s, rules) => {
    let v = 0; const me = [], ot = [];
    for (const b of s.balls) { if (b.dead) continue; if (b.owner === side) me.push(b); else if (b.owner === op) ot.push(b); }
    v += (me.length - ot.length) * 10 + (rules.hits[op] - rules.hits[side]) * 30;
    if (D.mode !== 'king') { if (!ot.length) v += 500; if (!me.length) v -= 500; }
    if (rules.caps[side] >= 2 && !D.bonus) v += 8;
    for (const m of me) for (const o of ot) {
      const d = Math.hypot(m.x - o.x, m.y - o.y); if (d > 300) continue;
      if (beats(o.attr, m.attr)) v -= (m.king ? 8 : 3) * (1 - d / 300); else if (beats(m.attr, o.attr)) v += 1.2 * (1 - d / 300);
    }
    return v + rnd() * .4;
  };
  return new Search(D.table, D.balls, side, () => D.rules(), score, rnd, AI_LEVELS[level].max);
}
export const finishShot = (best, level) => jitter(best, Math.random, AI_LEVELS[level].noise, AI_LEVELS[level].pow);
