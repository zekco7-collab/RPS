// 원정 모드 난이도 측정. node tools/test/balance.mjs <판 수> <실력...>   실력: casual | decent | good
import {fork} from 'node:child_process';
import {Run} from '../../src/core/run.js';
import {Sim, ME, MAX_POW} from '../../src/core/sim.js';
import {runRules} from '../../src/core/run.js';
import {candidates, jitter} from '../../src/core/ai.js';
import {Rng} from '../../src/core/rng.js';
import {RELICS} from '../../src/core/data.js';

const SKILL = {casual: {look: 3, noise: .045, pow: .15}, decent: {look: 10, noise: .025, pow: .08}, good: {look: 22, noise: .012, pow: .04}};

function play(seed, skill) {
  const run = new Run(seed), q = SKILL[skill], R = new Rng(seed ^ 0x5bd1), rnd = () => R.next(), log = [];
  while (run.stage < 9) {
    const b = run.start(R.pick(run.offers)); let n = 0;
    for (;;) {
      const list = candidates(b.balls, ME, rnd, b.maxPow).slice(0, q.look); let best = null;
      for (const c of list) {
        const rules = runRules(b, {chips: 0, mult: 1, caps: 0, attrs: new Set(), cushChips: 0, lost: 0, coins: 0, kings: 0});
        new Sim(b.table, b.balls, rules).shoot(c.id, Math.cos(c.ang) * c.pow, Math.sin(c.ang) * c.pow).run(1900);
        c.score = rules.S.chips * rules.S.mult - rules.S.lost * 40; if (!best || c.score > best.score) best = c;
      }
      const s = jitter(best, rnd, q.noise * 2, q.pow, b.maxPow), r = b.finish(b.fire(s.id, s.vx, s.vy)); n++;
      if (r.won) { log.push([run.stage, n, r.S.caps]); break; }
      if (r.dead) return {stage: run.stage, log, run, enemy: b.id};
    }
    const rw = run.makeRewards(); rw.sort((x, y) => (y.kind === 'relic' ? RELICS[y.id].rar : 1.6) - (x.kind === 'relic' ? RELICS[x.id].rar : 1.6));
    const free = Math.max(0, run.deck.findIndex(d => !d.ench)); run.take(rw[0], free);
    if (run.coins >= 6 && run.lanterns < 3) { run.coins -= 6; run.lanterns++; } else if (run.coins >= 8) { run.coins -= 8; run.take(rw[1], Math.max(0, run.deck.findIndex(d => !d.ench))); }
    run.advance();
  }
  return {stage: 9, log, run};
}

if (process.send) {
  process.on('message', ({seeds, skill}) => {
    const out = seeds.map(s => { const r = play(s, skill); return {stage: r.stage, enemy: r.enemy, log: r.log, chain: r.run.stats.chain, hit: r.run.stats.hit, caps: r.run.stats.caps, shots: r.run.stats.shots}; });
    process.send(out, () => process.exit(0));
  });
} else {
  const N = +process.argv[2] || 24, skills = process.argv.slice(3).length ? process.argv.slice(3) : ['casual', 'decent', 'good'], P = 4;
  await Promise.all(skills.map(async skill => {
    const parts = await Promise.all([...Array(P)].map((_, k) => new Promise(ok => { const c = fork(process.argv[1]); c.on('message', ok); c.send({skill, seeds: [...Array(Math.ceil(N / P))].map((_, i) => 1 + k * 1000 + i)}); })));
    const all = parts.flat(), reach = [...Array(10)].map((_, s) => Math.round(100 * all.filter(r => r.stage >= s).length / all.length));
    const by = {}; all.forEach(r => r.log.forEach(([s, n]) => (by[s] = by[s] || []).push(n)));
    const kills = {}; all.forEach(r => r.enemy && (kills[r.enemy] = (kills[r.enemy] || 0) + 1));
    console.log(`${skill.padEnd(7)} 도달률% ${reach.join(' ')} | 판당 수 ${Object.values(by).map(a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1)).join(' ')} | 수당 잡기 ${(all.reduce((x, r) => x + r.caps, 0) / all.reduce((x, r) => x + r.shots, 0)).toFixed(2)} | 최대연쇄 ${Math.max(...all.map(r => r.chain))} | 패배 ${JSON.stringify(kills)}`);
  }));
}
