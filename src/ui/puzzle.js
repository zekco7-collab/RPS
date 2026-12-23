// 묘수 문제집 화면
import {h, btn} from './dom.js';
import {title, backdrop, options, howto} from './title.js';
import {wheel, safeArea} from './run.js';
import {Puzzle, studyProgress, saveStars} from '../core/puzzle.js';
import {STUDIES, STUDY_TIERS} from '../core/studies.js';
import {makeTable} from '../core/table.js';
import {ME} from '../core/sim.js';

const COL = ['#e2402c', '#f5b51e', '#2b86ea'];
const starRow = (n, cls = '') => h('span.stars' + cls, {role: 'img', 'aria-label': `별 ${n}개`}, [1, 2, 3].map(i => h('i' + (i <= n ? '.on' : ''))));
function mini(m) {
  const c = h('canvas', {width: 220, height: 124}), g = c.getContext('2d'), t = makeTable(m.map || 'rect', {walls: m.walls || [], zones: m.zones || [], portals: m.portals || [], bumpers: m.bumpers || []}); g.translate(110, 62); g.scale(.235, .235);
  const poly = () => { g.beginPath(); t.verts.forEach((v, i) => i ? g.lineTo(v.x, v.y) : g.moveTo(v.x, v.y)); g.closePath(); }, dot = (x, y, r, f, s, w = 7) => { g.beginPath(); g.arc(x, y, r, 0, 7); if (f) { g.fillStyle = f; g.fill(); } if (s) { g.strokeStyle = s; g.lineWidth = w; g.stroke(); } };
  poly(); g.fillStyle = '#1c5a4e'; g.fill(); g.strokeStyle = '#2a1420'; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#d8a94a'; g.lineWidth = 6; g.stroke();
  for (const z of t.zones) { g.globalAlpha = .45; dot(z.x, z.y, z.r, COL[z.attr]); g.globalAlpha = 1; } for (const p of t.portals) dot(p.x, p.y, p.r, null, p.pair % 2 ? '#ff8ad4' : '#5ee6ff', 10); for (const u of t.bumpers) dot(u.x, u.y, u.r, '#7d2418', '#e8b346');
  g.lineCap = 'round'; g.strokeStyle = '#e8c890'; g.lineWidth = 15; for (const w of t.walls) { g.beginPath(); g.moveTo(w.ax, w.ay); g.lineTo(w.bx, w.by); g.stroke(); }
  for (const [x, y, a, k] of m.balls) dot(x, y, 24, COL[a], k === 'me' ? '#62f7c4' : k === 'trap' ? '#ff4a3a' : 'rgba(255,240,215,.75)', k ? 11 : 5); return c;
}
export function puzzleList(app, at) {
  backdrop(app, 1, 'byeondeok'); app.menu = null; const P = studyProgress(), sum = STUDIES.reduce((s, _, i) => s + (+P[i] || 0), 0), next = STUDIES.findIndex((_, i) => !P[i]);
  const list = h('div.scroll', STUDY_TIERS.map((t, k) => h('section', h('h3', t), h('div.grid', STUDIES.map((m, i) => m.tier === k && h('button.quiz' + (i === next ? '.next' : ''), {type: 'button', 'data-i': i, onclick: () => { app.audio.pick(); app.go(() => play(app, i)); }}, mini(m), h('span', h('b', `${i + 1}. ${m.title}`), h('small', `${m.tag} · ${m.par}수`)), starRow(+P[i] || 0)))))));
  app.screen(h('main.quizlist', h('header', h('h2', '묘수 문제집'), h('p', `별 ${sum}/${STUDIES.length * 3}. 어느 문제든 바로 풀 수 있습니다.`), btn('돌아가기', () => { app.audio.ui(); app.go(() => title(app)); }, 'txt')), list)); const e = list.querySelector(`[data-i="${at ?? Math.max(0, next)}"]`); if (e) e.scrollIntoView({block: 'center'});
}
async function play(app, i, auto) {
  const {world: w, audio: a, show, aim} = app, G = new Puzzle(i), m = G.m, foe = ['kkoma', 'jangseung', 'byeondeok', 'munjigi', 'wang'][m.tier]; let queue = auto ? m.sol.slice() : [];
  G.demo = !!auto; w.halt(); w.clear(); w.setAct([0, 0, 1, 2, 2][m.tier]); w.noOpponent = false; w.setOpponent(foe); w.setTable(G.table); a.setScene(w.act, 'menu');
  const shots = h('b'), goal = h('b'), b = (t, v, c = 'small') => btn(t, () => { a.ui(); aim.interrupt(v); }, c), undo = b('무르기', 'undo'), again = b('다시', 'reset'), tip = b('힌트', 'hint', 'small gold');
  app.screen(h('main.hud.puz', h('section.tl', h('h3', `${i + 1}. ${m.title}`), h('p.rule', m.desc)), h('section.tc'), h('section.tr', h('div.count', h('small', '친 수'), shots, h('small', `기준 ${m.par}`)), h('div.count', h('small', '남은 목표'), goal)), h('section.bl', wheel()), h('section.br', auto ? btn('풀이 그만 보기', () => app.go(() => play(app, i)), 'small') : [tip, undo, again], btn('목록', () => { a.ui(); app.go(() => puzzleList(app, i)); }, 'small')))); w.setMode('play');
  app.menu = async () => { if (app.modals.length) return; const q = app.modal(h('div.sheet.small', h('h2', '잠깐 쉬기'), h('div.col', btn('계속하기', () => q.close(), 'pri'), btn('놀이법', () => howto(app)), btn('설정', () => options(app)), btn('문제 목록', () => app.go(() => puzzleList(app, i))))), {dismiss: () => {}}); };
  const sync = () => { shots.textContent = `${G.shots}/${G.max}`; goal.textContent = G.targets(); undo.disabled = !G.history.length; }; sync(); safeArea(app); w.sync(G.balls, true); await w.wait(auto ? 1.1 : .6);
  if (auto) show.shout('풀이 보기', .9);
  for (;;) {
    let act;
    if (auto) { const s = queue.shift(); if (!s) break; const ang = s[1] * Math.PI / 180; act = {id: G.balls[s[0]].id, vx: Math.cos(ang) * s[2], vy: Math.sin(ang) * s[2]}; const o = G.balls[s[0]]; await w.tween(.8, k => w.showCue(o, ang, k * s[2] / 5.2)); } else act = await aim.shot({side: ME, balls: () => G.balls, table: () => G.table, maxPow: 5.2, len: 980, bounces: 3});
    if (act === 'undo') { if (G.undo()) { w.sync(G.balls); sync(); } continue; } if (act === 'reset') { G.reset(); w.clear(); w.sync(G.balls, true); sync(); continue; } if (act === 'hint') { await hint(app, G, i); continue; }
    const before = G.balls.map(q => ({...q})), sim = G.fire(act.id, act.vx, act.vy); shots.textContent = `${G.shots}/${G.max}`;
    await show.shoot(sim, before, {...act, on: {capture: e => { if (e.owner === ME) { goal.textContent = Math.max(0, +goal.textContent - (before.find(q => q.id === e.id && q.owner !== ME && !q.trap) ? 1 : 0)); show.pop(e.x, e.y, e.chain > 1 ? `${e.chain}연쇄` : '잡았다', 'jade'); } else show.pop(e.x, e.y, '빼앗김', 'red'); }}});
    w.sync(G.balls); sync(); const st = G.status(); if (st === 'open') continue; await w.wait(.4); if (auto) break;
    if (st === 'won') { const n = G.stars(); saveStars(i, n); a.win(); if (w.dk) w.dk.play('hurt', 1.2); await done(app, i, n, G); return; }
    a.lose(); if (w.dk) w.dk.play('laugh', 2); const r = await app.ask('아쉽습니다', G.balls.some(q => q.owner === ME && !q.dead) ? '칠 수 있는 수를 다 썼습니다.' : '내 공을 모두 빼앗겼습니다.', [['다시 풀기', 'reset', 'pri'], ['마지막 수 무르기', 'undo', '']]);
    if (r === 'undo') { G.undo(); w.sync(G.balls); } else { G.reset(); w.clear(); w.sync(G.balls, true); } sync();
  }
  if (auto) { await w.wait(.5); const r = await app.ask('풀이를 보았습니다', m.review, [['직접 풀어 보기', 1, 'pri'], ['문제 목록', 0, '']]); app.go(() => r === 0 ? puzzleList(app, i) : play(app, i)); }
}
function hint(app, G, i) {
  return new Promise(ok => {
    G.hints = Math.max(1, G.hints); const close = () => { m.close(); ok(); }, body = h('div'), m = app.modal(h('div.sheet.small', h('h2', '힌트'), body), {dismiss: ok}); const draw = () => body.replaceChildren(h('p', G.m.question), G.hints > 1 ? h('p.gold', G.m.hint) : h('p.note', '힌트를 보면 별이 하나 줄어듭니다.'), h('div.col', G.hints > 1 ? btn('풀이 재생 보기', () => app.go(() => play(app, i, true))) : btn('수순까지 보기 (별 하나로 기록)', () => { G.hints = 2; app.audio.ui(); draw(); }), btn('돌아가서 풀기', () => { app.audio.ui(); close(); }, 'pri'))); draw();
  });
}
function done(app, i, n, G) {
  const last = i === STUDIES.length - 1; return new Promise(() => app.modal(h('div.sheet.small.gold', starRow(n, '.big'), h('h2', ['', '풀었습니다', '좋은 수입니다', '묘수입니다!'][n]), h('p', G.m.review), h('div.row', btn('다시 풀기', () => app.go(() => play(app, i))), btn('목록', () => app.go(() => puzzleList(app, i))), last ? null : btn('다음 문제', () => { app.audio.pick(); app.go(() => play(app, i + 1)); }, 'pri')))));
}
