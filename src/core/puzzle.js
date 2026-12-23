// 묘수 문제집 규칙
import {makeTable} from './table.js';
import {Sim, ball, beats, ME, NEUTRAL} from './sim.js';
import {STUDIES, STUDY_KEY} from './studies.js';

export const puzzleRules = {
  battle(sim, a, b) {
    if (a.owner === b.owner || a.attr === b.attr) return;
    const [win, lose] = beats(a.attr, b.attr) ? [a, b] : [b, a];
    lose.owner = win.owner;
    if (win.owner === ME) { lose.trap = false; sim.caps = (sim.caps || 0) + 1; }
    sim.ev('capture', {id: lose.id, by: win.id, owner: win.owner, x: lose.x, y: lose.y, chain: win.owner === ME ? sim.caps : 0});
  },
};

export class Puzzle {
  constructor(i) {
    const m = STUDIES[i];
    this.i = i; this.m = m; this.par = m.par; this.max = m.par + 1;
    this.table = makeTable(m.map || 'rect', {walls: m.walls || [], zones: m.zones || [], portals: m.portals || [], bumpers: m.bumpers || []});
    this.hints = 0; this.undos = 0; this.demo = false; this.reset();
  }
  reset() {
    this.balls = this.m.balls.map(([x, y, attr, kind]) => ball(x, y, attr, kind === 'me' ? ME : NEUTRAL, {trap: kind === 'trap', bomb: kind === 'bomb'}));
    this.shots = 0; this.history = [];
  }
  targets() { return this.balls.filter(b => !b.dead && b.owner !== ME && !b.trap && !b.bomb).length; }
  fire(id, vx, vy) {
    this.history.push(this.balls.map(b => ({...b})));
    const sim = new Sim(this.table, this.balls, puzzleRules, true).shoot(id, vx, vy).run();
    this.balls = sim.balls; this.shots++;
    return sim;
  }
  undo() { if (!this.history.length) return false; this.balls = this.history.pop(); this.shots--; this.undos++; return true; }
  status() {
    const mine = this.balls.some(b => b.owner === ME && !b.dead);
    if (!mine) return 'lost';
    if (!this.targets()) return 'won';
    return this.shots >= this.max ? 'lost' : 'open';
  }
  stars() { return Math.max(1, 3 - (this.shots > this.par ? 1 : 0) - (this.hints >= 2 ? 2 : this.hints || this.undos ? 1 : 0)); }
}

export function studyProgress() { try { return JSON.parse(localStorage.getItem(STUDY_KEY) || '{}') || {}; } catch { return {}; } }
export function saveStars(i, s) { try { const p = studyProgress(); p[i] = Math.max(+p[i] || 0, s); localStorage.setItem(STUDY_KEY, JSON.stringify(p)); } catch { /* 저장 불가 환경 */ } }
