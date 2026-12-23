// 묘수 문제집: 배치가 올바른지, 기준 풀이가 기준 수 안에 풀리는지, ±0.4° 흔들어도 풀리는지
import assert from 'node:assert';
import {STUDIES} from '../../src/core/studies.js';
import {Puzzle} from '../../src/core/puzzle.js';
import {edgeRoom, segDist, BALL_R, WALL_T} from '../../src/core/table.js';

function solve(i, dLast = 0) {
  const p = new Puzzle(i), sol = STUDIES[i].sol;
  for (let k = 0; k < sol.length; k++) {
    const [idx, deg, pow] = sol[k], a = (deg + (k === sol.length - 1 ? dLast : 0)) * Math.PI / 180;
    if (p.balls[idx].owner !== 0) return 'not-mine';
    p.fire(p.balls[idx].id, Math.cos(a) * pow, Math.sin(a) * pow);
    const s = p.status(); if (s !== 'open') return s === 'won' && p.shots > p.par ? 'too-many' : s;
  }
  return 'open';
}
assert.equal(STUDIES.length, 20);
STUDIES.forEach((m, i) => {
  const p = new Puzzle(i);
  p.balls.forEach((a, k) => {
    assert(edgeRoom(p.table, a.x, a.y) >= BALL_R, `${m.title}: 공 ${k} 바깥`);
    for (const w of p.table.walls) assert(segDist(a.x, a.y, w) >= BALL_R + WALL_T, `${m.title}: 공 ${k} 벽과 겹침`);
    p.balls.forEach((c, j) => j > k && assert(Math.hypot(a.x - c.x, a.y - c.y) >= BALL_R * 2, `${m.title}: 공 겹침`));
  });
  for (const d of [0, -.4, .4]) assert.equal(solve(i, d), 'won', `${i + 1}. ${m.title} (${d}°)`);
});
console.log('PASS 묘수 20문제 (기준 풀이, ±0.4°)');
