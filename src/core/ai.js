// 컴퓨터가 고를 만한 샷 후보와, 후보를 실제로 굴려 보고 고르는 탐색
import {Sim, MAX_POW, beats} from './sim.js';

/** side의 공으로 칠 수 있는 후보. rnd: () => 0..1 */
export function candidates(balls, side, rnd, maxPow = MAX_POW) {
  const first = [], rest = [];
  for (const a of balls) {
    if (a.dead || a.owner !== side || a.bomb || a.frozen) continue;
    for (const t of balls) {
      if (t === a || t.dead || t.owner === side) continue;
      const d = Math.hypot(t.x - a.x, t.y - a.y), base = Math.atan2(t.y - a.y, t.x - a.x);
      const good = !t.bomb && !t.hidden && beats(a.attr, t.attr);
      for (const k of [0, .3, -.3, .6, -.6]) {
        const ang = base + Math.asin(Math.max(-1, Math.min(1, k * (a.r + t.r) / d)));
        for (const pow of [Math.max(1.6, Math.min(maxPow, d / 100 + 1.6)), maxPow * .93]) (good ? first : rest).push({id: a.id, ang, pow});
      }
    }
    for (let i = 0; i < 6; i++) rest.push({id: a.id, ang: rnd() * Math.PI * 2, pow: maxPow * (.7 + .3 * rnd())});
  }
  const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return mix(first).concat(mix(rest));
}

/** 후보를 하나씩 평가하는 탐색기. step()을 부를 때마다 한 후보를 굴린다. */
export class Search {
  constructor(table, balls, side, makeRules, score, rnd, max, maxPow) {
    Object.assign(this, {table, balls, makeRules, score, max});
    this.list = candidates(balls, side, rnd, maxPow).slice(0, max); this.i = 0; this.best = null;
  }
  get done() { return this.i >= this.list.length; }
  step() {
    const c = this.list[this.i++], rules = this.makeRules();
    const s = new Sim(this.table, this.balls, rules).shoot(c.id, Math.cos(c.ang) * c.pow, Math.sin(c.ang) * c.pow).run(1900);
    c.score = this.score(s, rules);
    if (!this.best || c.score > this.best.score) this.best = c;
  }
  all() { while (!this.done) this.step(); return this.best; }
}
export function jitter(c, rnd, noise, powNoise, maxPow = MAX_POW) {
  const ang = c.ang + (rnd() - .5) * noise, pow = Math.max(1.4, Math.min(maxPow, c.pow * (1 + (rnd() - .5) * powNoise)));
  return {id: c.id, vx: Math.cos(ang) * pow, vy: Math.sin(ang) * pow};
}
