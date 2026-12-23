// 원정 · 맞대결 규칙 검사 (화면 없음).  node tools/test/rules.mjs   — 서로 상관없는 묶음을 동시에 돌린다
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {Run, Battle} from '../../src/core/run.js';
import {Duel, duelSearch, finishShot, ROUNDS} from '../../src/core/duel.js';
import {ENEMIES, RELICS, ENCHANTS} from '../../src/core/data.js';
import {MAPS, edgeRoom} from '../../src/core/table.js';
import {ball, ME, FOE, NEUTRAL, MAX_POW, Sim} from '../../src/core/sim.js';
import {candidates} from '../../src/core/ai.js';
import {Rng} from '../../src/core/rng.js';
import {pace, advance} from '../../src/core/pace.js';
import {readState} from '../../src/core/state.js';

const PARTS = ['unit', 'foe0', 'foe1', 'foe2', 'duel0', 'duel1', 'duel2', 'pace'], part = process.argv[2];
if (!part) {
  const out = await Promise.all(PARTS.map(p => new Promise(ok => { let t = ''; const c = spawn(process.execPath, [process.argv[1], p]); c.stdout.on('data', d => { t += d; }); c.stderr.on('data', d => { t += d; }); c.on('close', code => ok({p, t, code})); })));
  for (const o of out) console.log(`[${o.p}] ${o.code ? '실패' : '통과'}\n${o.t.trimEnd()}`); process.exit(out.some(o => o.code) ? 1 : 0);
}
const PK = +part.slice(-1) || 0;
const test = (name, f, group = 'unit') => { if (part.replace(/\d/, '') !== group) return; f(); console.log('  ok', name); };
const mk = (relics = [], enemy = 'kkoma', stage = 0, deck) => { const r = new Run(7); r.stage = stage; r.relics = relics; if (deck) r.deck = deck; return r.start(enemy); };
/** 판을 원하는 배치로 바꾼다: [x, y, 속성, 주인, 추가] */
const put = (B, list) => { B.balls = list.map(([x, y, a, o, more]) => ball(x, y, a, o, {core: o === ME, ...more})); B.want = 0; return B.balls; };
const line = [[-200, 0, 0, ME], [-60, 0, 1, NEUTRAL], [60, 0, 2, NEUTRAL], [180, 0, 0, NEUTRAL]];
const go = (B, i = 0, p = 4.2) => B.fire(B.balls[i].id, p, 0);

test('일렬 3연쇄의 끗과 배', () => { const B = mk(); put(B, line); const r = go(B); assert.equal(r.S.caps, 3); assert.equal(r.S.chips, 30); assert.equal(r.S.mult, 3); assert.equal(r.dmg, 90); assert.ok(r.won); });
test('끗을 더하는 신물', () => {
  for (const [id, chips, mult] of [['maetdol', 40, 3], ['gawi', 40, 3], ['bojagi', 40, 3], ['ppul', 50, 3], ['garakji', 30, 5]]) { const B = mk([id]); put(B, line); const r = go(B); assert.deepEqual([r.S.chips, r.S.mult], [chips, mult], id); }
});
test('배를 곱하는 신물', () => { const B = mk(['buchae', 'yeouiju']); put(B, line); assert.equal(go(B).dmg, 270); const G = mk(['gat']); put(G, line); G.shots = 1; assert.equal(go(G).dmg, 180); });
test('엽전 꾸러미와 윷가락', () => { const B = mk(['yeopjeon']); B.run.coins = 12; put(B, line); assert.equal(go(B).S.chips, 42); const Y = mk(['yut']); Y.yut = ['걸', 3, 0]; put(Y, line); assert.equal(go(Y).S.mult, 6); });
test('쿠션치기는 배를 하나 더 준다', () => { const B = mk(); put(B, [[300, 0, 0, ME], [-100, 0, 1, NEUTRAL]]); const r = B.fire(B.balls[0].id, 5, 0); assert.equal(r.S.caps, 1); assert.ok(r.S.banked); assert.equal(r.S.mult, 2); });
test('지는 공에 닿으면 빼앗기고, 감투가 한 번 막는다', () => { const L = [[-100, 0, 0, ME], [40, 0, 2, NEUTRAL], [-100, 150, 1, ME]]; const B = mk(); put(B, L); assert.equal(go(B, 0, 3).S.lost, 1); const G = mk(['gamtu']); put(G, L); assert.equal(go(G, 0, 3).S.lost, 0); });
test('껍질은 한 번 깨뜨려야 한다', () => { const B = mk(); put(B, [[-100, 0, 0, ME], [40, 0, 1, NEUTRAL, {shell: true}]]); const r = go(B, 0, 2.2); assert.ok(r.sim.events.some(e => e.type === 'shell')); assert.equal(r.S.caps, 0); });
test('화로: 폭발에 휘말린 공을 잡는다', () => { const L = [[-100, 0, 0, ME], [40, 0, -1, NEUTRAL, {bomb: true}], [110, 40, 2, NEUTRAL], [110, -40, 0, NEUTRAL]]; const B = mk(); put(B, L); assert.equal(go(B, 0, 3).S.caps, 0); const H = mk(['hwaro']); put(H, L); assert.ok(go(H, 0, 3).S.caps >= 2); });
test('대장 공은 빼앗기지 않고 큰 피해를 준다', () => { const B = mk([], 'kim', 2); put(B, [[-100, 0, 0, ME], [40, 0, 1, FOE, {king: true, r: 27, m: 1.5}]]); const r = go(B, 0, 2.4); assert.equal(r.S.kings, 1); assert.equal(r.dmg, 80); assert.equal(r.sim.balls[1].owner, FOE); });
test('벼리기: 불씨 · 금칠 · 분신 · 둔갑', () => {
  const D = e => [{attr: 0, ench: e}], one = [[-200, 0, 0, ME], [-60, 0, 1, NEUTRAL]], f = e => { const B = mk([], 'kkoma', 0, D(e)); put(B, one); B.balls[0].ench = e; return go(B); };
  assert.equal(f('bulssi').S.mult, 2); assert.equal(f('geumchil').S.coins, 1); assert.ok(f('bunsin').sim.events.some(e => e.type === 'spawn')); assert.equal(f('dungap').sim.balls[0].attr, 1);
});
test('무르기는 판을 그대로 되돌린다', () => { const B = mk(['horibyeong'], 'kkoma', 4); const a = JSON.stringify([B.balls.map(b => [b.id, b.x, b.y, b.attr, b.owner]), B.hp, B.shots, B.run.coins]); const m = B.usable()[0]; B.finish(B.fire(m.id, 4, 1)); assert.ok(B.undo()); assert.equal(JSON.stringify([B.balls.map(b => [b.id, b.x, b.y, b.attr, b.owner]), B.hp, B.shots, B.run.coins]), a); assert.equal(B.undo(), false); });
test('수가 다하면 등불이 꺼지고 깎은 기세는 남는다', () => { const B = mk([], 'kkoma', 4); B.hp = 100; B.shots = 1; put(B, [[-100, 0, 0, ME], [300, 100, 0, NEUTRAL]]); const r = B.finish(B.fire(B.balls[0].id, 0, 1)); assert.equal(B.run.lanterns, 2); assert.equal(B.hp, 100); assert.equal(B.shots, B.maxShots); assert.ok(r.post.some(p => p.type === 'burn')); assert.ok(B.mine().length === 3); });
test('저장했다 불러와도 같은 판이 나온다', () => { const a = new Run(99); a.stage = 4; a.makeOffers(); const b = Run.load(JSON.parse(JSON.stringify(a.save()))); const p = a.start(a.offers[0]), q = b.start(b.offers[0]); assert.deepEqual(p.balls.map(o => [o.x, o.y, o.attr]), q.balls.map(o => [o.x, o.y, o.attr])); assert.deepEqual(a.makeRewards(), b.makeRewards()); });
test('모든 도깨비 × 모든 신물로 여덟 수씩', () => {
  const R = new Rng(5), ids = Object.keys(RELICS), en = Object.keys(ENCHANTS); let shots = 0;
  Object.keys(ENEMIES).forEach((id, k) => { if (k % 3 !== PK) return; for (let v = 0; v < 3; v++) {
    const B = mk(R.shuffle(ids).slice(0, 8 + v * 4), id, 3 + k % 6, [0, 1, 2, k % 3].map((attr, i) => ({attr, ench: en[(k + i + v) % 6]}))); B.hp = B.max = 1e7;
    for (let s = 0; s < 8; s++) { const c = candidates(B.balls, ME, () => R.next(), B.maxPow)[0]; assert.ok(c, id + ' 칠 공 없음'); const r = B.finish(B.fire(c.id, Math.cos(c.ang) * c.pow, Math.sin(c.ang) * c.pow)); shots++; if (r.dead) break; assert.ok(Number.isFinite(B.hp) && B.usable().length > 0, id); for (const b of B.balls) assert.ok(edgeRoom(B.table, b.x, b.y) > b.r - 8 && [0, 1, 2, -1].includes(b.attr), `${id} 판 밖 ${b.x},${b.y}`); assert.equal(new Set(B.balls.map(b => b.id)).size, B.balls.length); }
  } }); console.log('     ', shots, '수');
}, 'foe');
test('맞대결: 여섯 판 × 두 방식, 끝까지', () => {
  for (const [mi, map] of Object.keys(MAPS).entries()) for (const mode of ['normal', 'king']) for (let s = 0; s < 3; s++) {
    if (mi % 3 !== PK) continue;
    const D = new Duel({map, mode, seed: 11 + s, first: s % 2}), total = D.balls.length; let k = 0, streak = 0, lent = 0;
    while (!D.over) { const p = D.turn, was = D.shots, b = finishShot(duelSearch(D, p, 'easy').all(), 'easy'), r = D.fire(b.id, b.vx, b.vy); lent += r.lent.length; assert.equal(D.balls.length, total + lent * 2); assert.ok(lent <= 2); if (!D.over) { if (r.bonus) { assert.ok(r.caps >= 2 && D.turn === p); assert.equal(++streak, 1); } else { assert.equal(D.turn, 1 - p); assert.equal(D.shots, was + 1); streak = 0; } assert.ok(D.count(D.turn) > 0 || mode === 'normal'); } assert.ok(++k < 80, '끝나지 않음'); }
    assert.ok(D.over.why && [-1, 0, 1].includes(D.over.winner));
  }
}, 'duel');
test('맞대결: 첫 배치가 점대칭이고 첫 수에는 상대 공을 못 뺏는다', () => { const D = new Duel({map: 'hex', mode: 'normal', seed: 3, first: 0}), N = D.balls.filter(b => b.owner === NEUTRAL); assert.equal(N.length, 10); for (const b of N) assert.ok(N.some(q => q.x === -b.x && q.y === -b.y && q.attr === b.attr)); assert.ok(D.balls.filter(b => b.owner === 1).every(b => b.guard)); });
test('온라인: 받은 상태를 적용하면 양쪽이 같다, 망가진 상태는 거른다', () => {
  const o = {map: 'gate', mode: 'king', seed: 21, first: 0}, A = new Duel(o), B = new Duel(o); for (let i = 0; i < 4 && !A.over; i++) { const s = finishShot(duelSearch(A, A.turn, 'easy').all(), 'easy'); A.fire(s.id, s.vx, s.vy); const st = readState(JSON.parse(JSON.stringify(A.state()))); assert.ok(st); B.fire(s.id, s.vx, s.vy); const flat = D => D.balls.map(b => [b.id, b.x + 0, b.y + 0, b.owner, b.attr]); assert.deepEqual(flat(B), flat(A)); B.apply(st); assert.equal(B.turn, A.turn); }
  const good = A.state(); for (const bad of [null, {}, {...good, balls: 'x'}, {...good, turn: 5}, {...good, hp: [1]}, {...good, balls: [{id: 1, x: NaN, y: 0, attr: 0, owner: 0}]}, {...good, balls: [{id: 1, x: 0, y: 0, attr: '<b>', owner: 0}]}]) assert.equal(readState(bad), null);
});
test('물리: 같은 입력은 같은 결과', () => { const t = new Duel({map: 'fort', mode: 'normal', seed: 9}), run = () => new Sim(t.table, t.balls, {}).shoot(t.balls[0].id, MAX_POW, 1).run().balls.map(b => [b.x, b.y]); assert.deepEqual(run(), run()); });
const sample = (n, f) => { const R = new Rng(4), en = ['kkoma', 'tal', 'munjigi', 'bulkkun', 'byeondeok']; for (let i = 0; i < n; i++) { const B = mk(i % 2 ? ['buk', 'bangmangi'] : [], en[i % 5], i % 6), c = candidates(B.balls, ME, () => R.next(), B.maxPow)[0]; f(B.fire(c.id, Math.cos(c.ang) * 5, Math.sin(c.ang) * 5).sim); } };
/** 공 k가 스텝 s에서 화면에 보이는 속도(px/초). 쿠션 스텝은 짧게 나오므로 앞뒤 3스텝 중 큰 값 */
const seen = (sim, P, k, s) => { let v = 0; for (let q = Math.max(0, s - 3); q <= Math.min(P.rate.length - 1, s + 3); q++) { const a = sim.frames[q], b = sim.frames[q + 1]; if (k * 2 < a.length) { const d = Math.hypot(b[k * 2] - a[k * 2], b[k * 2 + 1] - a[k * 2 + 1]); if (d < 40) v = Math.max(v, d); } } return v * P.rate[s]; };
test('재생: 공을 따거나 빼앗기는 충돌은 모두 느린 화면이 된다', () => { let n = 0; sample(40, sim => { const P = pace(sim), idx = id => sim.balls.findIndex(b => b.id === id); for (const m of P.marks) { const e = sim.events.find(e => e.at === m.at && ['capture', 'lost', 'king'].includes(e.type)); assert.ok(P.rate[Math.min(P.rate.length - 1, m.at)] <= m.slow * 1.01); for (const id of [e.id, e.by]) if (idx(id) >= 0) assert.ok(seen(sim, P, idx(id), m.at) < 480, '충돌이 너무 빠름'); n++; } }); assert.ok(n > 25); }, 'pace');
test('재생: 마지막 충돌 뒤에는 어떤 공도 다시 빨라지지 않는다', () => sample(60, sim => { const P = pace(sim), n = P.rate.length, from = Math.ceil(Math.max(0, ...sim.events.filter(e => !['cushion', 'chips'].includes(e.type)).map(e => e.at + 30), ...P.marks.map(m => m.at + m.after + 78))); for (let k = 0; k < sim.balls.length; k++) { let low = 1e9; for (let s = from; s < n; s += 4) { const u = seen(sim, P, k, s); assert.ok(u < low + 6, `스텝 ${s}/${n}: ${low.toFixed(0)} → ${u.toFixed(0)}`); if (u) low = Math.min(low, u); } } }), 'pace');
test('재생: 프레임이 들쭉날쭉해도 같은 시각에 같은 장면이다', () => sample(10, sim => { const P = pace(sim), R = new Rng(8); let a = 0, b = 0, t = 0; for (let i = 0; i < 120; i++) a = advance(P.rate, a, 1 / 60); while (t < 2) { const d = Math.min(2 - t, R.range(.002, .05)); b = advance(P.rate, b, d); t += d; } assert.ok(Math.abs(a - b) < .01, `${a} ${b}`); }), 'pace');
