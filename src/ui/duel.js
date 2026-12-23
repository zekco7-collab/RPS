// 맞대결 — 컴퓨터, 한 기기에서 둘이, 온라인
import {h, btn, hand, icon} from './dom.js';
import {records, saveRecords} from './store.js';
import {CHUIMSAE} from './show.js';
import {backdrop, title, options, howto} from './title.js';
import {wheel, safeArea} from './run.js';
import {setSide} from '../view/balls.js';
import {Net, cleanCode} from './net.js';
import {readState} from '../core/state.js';
import {Duel, AI_LEVELS, ROUNDS, duelSearch, finishShot} from '../core/duel.js';
import {MAPS} from '../core/table.js';
import {beats} from '../core/sim.js';

const FOES = {easy: 'kkoma', normal: 'tujeon', hard: 'wang'}, pick = {kind: 'ai', level: 'normal', map: 'rect', mode: 'normal'};
const MAP_NOTE = {rect: '기본 판', hex: '가운데 북이 공을 튕긴다', circle: '둥근 쿠션', lab: '장판이 속성을 바꾼다', gate: '벽과 저승 문', fort: '벽 안에 숨은 장판'};

/** 맵을 작은 그림으로 */
export function mapIcon(key) {
  const m = MAPS[key], NS = 'http://www.w3.org/2000/svg', el = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; }, s = el('svg', {viewBox: '-450 -380 900 760', class: 'mapic', 'aria-hidden': 'true'});
  s.append(el('polygon', {points: m.verts().map(v => `${v.x},${v.y}`).join(' '), class: 'felt'})); for (const [x, y, a] of m.zones || []) s.append(el('circle', {cx: x, cy: y, r: 44, class: 'z' + a})); for (const [a, b, c, d] of m.walls || []) s.append(el('line', {x1: a, y1: b, x2: c, y2: d, class: 'wall'})); (m.portals || []).forEach(([a, b, c, d], i) => { for (const [x, y] of [[a, b], [c, d]]) s.append(el('circle', {cx: x, cy: y, r: 32, class: 'p' + i})); }); for (const [x, y] of m.bumpers || []) s.append(el('circle', {cx: x, cy: y, r: 36, class: 'bump'})); return s;
}
export function duelSetup(app) {
  backdrop(app, 0, 'tujeon'); app.menu = null; const a = app.audio;
  const seg = (name, key, list) => h('fieldset', h('legend', name), h('div.seg' + (key === 'map' ? '.maps' : ''), list.map(([v, t, sub, pic]) => h('button' + (pick[key] === v ? '.on' : ''), {type: 'button', 'aria-pressed': String(pick[key] === v), onclick: () => { pick[key] = v; a.ui(); draw(); }}, pic, h('b', t), sub && h('small', sub)))));
  const draw = () => {
    const on = pick.kind === 'net', code = h('input.code', {type: 'text', maxLength: 5, placeholder: '방 번호', autocomplete: 'off', 'aria-label': '방 번호', oninput: e => { e.target.value = cleanCode(e.target.value); }, onkeydown: e => { if (e.key === 'Enter') join(); }}), join = () => { if (code.value.length !== 5) return app.toast('방 번호 다섯 글자를 넣어 주세요'); a.pick(); lobby(app, code.value); };
    app.screen(h('main.setup', h('header', h('h2', '맞대결'), btn('돌아가기', () => { a.ui(); app.go(() => title(app)); }, 'txt')), h('div.form',
      seg('상대', 'kind', [['ai', '컴퓨터'], ['two', '옆 사람'], ['net', '온라인']]), pick.kind === 'ai' && seg('솜씨', 'level', Object.entries(AI_LEVELS).map(([k, v]) => [k, v.name, v.desc])),
      seg('승부', 'mode', [['normal', '공 대결', `${ROUNDS.normal}순 뒤 공이 많으면 승리`], ['king', '왕 대결', '왕 공을 세 번 이기면 승리']]), seg('판', 'map', Object.keys(MAPS).map(k => [k, MAPS[k].name, MAP_NOTE[k], mapIcon(k)]))),
      h('footer', on ? [h('div.join', h('span', '친구 방에 들어가기'), code, btn('들어가기', join)), btn('방 만들기', () => { a.pick(); lobby(app, null); }, 'pri')] : btn('시작', () => { a.pick(); app.go(() => local(app, {...pick})); }, 'pri big'))));
  };
  draw();
}

// ── 먼저 칠 사람 정하기 ──
const throwHand = (app, head, sub) => new Promise(ok => { const m = app.modal(h('div.sheet.small', h('h2', head), h('p', sub), h('div.balls', [0, 1, 2].map(v => h('button.ballpick', {type: 'button', onclick: () => { app.audio.pick(); m.close(); ok(v); }}, hand(v, 'big'), h('small', ['묵', '찌', '빠'][v])))))); });
async function reveal(app, mine, his, names) { const r = mine === his ? 0 : beats(mine, his) ? 1 : -1, m = app.modal(h('div.sheet.small.vs', h('div.versus', h('div', hand(mine, 'big'), h('small', names[0])), h('em', '대'), h('div', hand(his, 'big'), h('small', names[1]))), h('h2', r ? `${names[r > 0 ? 0 : 1]} 먼저` : '비겼다, 다시!'))); app.audio.capture(r > 0 ? 4 : 1); await app.world.wait(1.5); m.close(); return r; }

function arena(app, foe, map) { const w = app.world; app.screen(null); w.halt(); w.clear(); w.setMode('play'); w.setAct({rect: 0, hex: 1, circle: 2, lab: 1, gate: 2, fort: 0}[map]); w.noOpponent = !foe; w.setOpponent(foe); app.audio.setScene(w.act, 'play'); }
async function local(app, o) {
  const foe = o.kind === 'ai' ? FOES[o.level] : null, names = foe ? ['나', AI_LEVELS[o.level].name + ' 컴퓨터'] : ['1번', '2번']; let first = null;
  for (;;) {
    arena(app, foe, o.map); app.menu = () => pause(app); app.world.setTable(new Duel({...o, seed: 1}).table);
    if (first == null) { if (foe) { let r = 0; while (!r) r = await reveal(app, await throwHand(app, '묵, 찌, 빠!', '이긴 쪽이 먼저 칩니다'), Math.floor(Math.random() * 3), names); first = r > 0 ? 0 : 1; } else first = Math.random() < .5 ? 0 : 1; }
    const D = new Duel({...o, seed: (Math.random() * 2 ** 32) >>> 0, first}), sides = [{me: true}, foe ? {ai: o.level} : {me: true}], over = await match(app, D, {names, sides, foe, hot: !foe});
    if (foe && over.winner >= 0) { over.winner === 0 ? records.duelW++ : records.duelL++; saveRecords(); }
    if (!await ending(app, over, names, 0, !!foe)) return app.go(() => duelSetup(app)); first = 1 - first;
  }
}
const my_ = n => (n === '나' ? '내' : n);
/** 한 판. sides[p] = {me} | {ai: 수준} | {net} */
async function match(app, D, {names, sides, foe, hot, net}) {
  const {world: w, audio: a, show, aim} = app, my = net ? net.side : 0, tone = p => p ^ my; setSide(my); w.setTable(D.table);
  const cnt = [h('b'), h('b')], life = [h('span.life'), h('span.life')], round = h('b'), who = h('div.who'), pan = [0, 1].map(p => h(`section.${tone(p) ? 'tr' : 'tl'}.side.s${tone(p)}`, h('small', names[p]), h('div', cnt[p], h('small', '공')), D.mode === 'king' && life[p]));
  app.screen(h('main.hud.duel', pan, h('section.tc', h('small', round, ` / ${ROUNDS[D.mode]}순`), who), h('section.bl', wheel()), h('section.br', btn('잠깐', () => app.menu(), 'small')))); w.setMode('play');
  const shown = balls => [0, 1].map(p => balls.filter(b => b.owner === p).length), sync = (c = shown(D.balls), hp = D.hp) => { [0, 1].forEach(p => { cnt[p].textContent = c[p]; life[p].replaceChildren(...[0, 1, 2].map(i => icon('deungbul', i < hp[p] ? '' : 'off'))); }); round.textContent = D.round; };
  sync(); safeArea(app); w.sync(D.balls, true); await w.wait(.7); if (foe) app.say(app.any(['자, 덤벼 봐!', '한 수 배우러 왔나?', '봐주는 건 없다!']), foe);
  while (!D.over) {
    const p = D.turn, S = sides[p]; pan.forEach((e, i) => e.classList.toggle('on', i === p)); who.textContent = D.bonus ? (names[p] === '나' ? '내가 한 번 더' : `${names[p]} 한 번 더`) : `${my_(names[p])} 차례`; who.className = 'who s' + tone(p); sync(); if (D.bonus || hot) show.shout(who.textContent, .9);
    let act, state = null;
    if (S.me) act = await aim.shot({side: p, balls: () => D.balls, table: () => D.table, maxPow: 5.2, len: 700});
    else if (S.ai) { const s = duelSearch(D, p, S.ai); await Promise.all([app.work((function* () { while (!s.done) { s.step(); yield; } })(), 6), w.wait(.7)]); act = finishShot(s.best, S.ai); }
    else { const m = await net.next(); act = m; state = m.state; }
    const before = D.balls.map(b => ({...b})), c = shown(before), hp = [...D.hp], res = D.fire(act.id, act.vx, act.vy); if (net && S.me) net.send({t: 'shot', id: act.id, vx: act.vx, vy: act.vy, state: D.state()});
    if (state) { D.apply(state); res.over = D.over; res.bonus = !D.over && D.turn === p; }
    await show.shoot(res.sim, before, {...act, foe: !S.me, on: {
      capture: e => { c[e.owner]++; if (e.was < 2) c[e.was]--; sync(c, hp); if (e.owner === p && e.chain >= 2) show.shout(CHUIMSAE[Math.min(8, e.chain)], .8 + e.chain * .1); show.pop(e.x, e.y, '+1', tone(e.owner) ? 'violet' : 'jade'); if (w.dk && !tone(e.owner)) w.dk.play('hurt', .5, .4); },
      lost: e => { if (e.was < 2) c[e.was]--; sync(c, hp); }, king: e => { hp[e.owner] = e.hp; sync(c, hp); show.shout(`${my_(names[e.owner])} 왕 공 적중!`, 1.1); if (w.dk) w.dk.play(tone(e.owner) ? 'hurt' : 'laugh', 1, .9); },
    }});
    w.sync(D.balls, true); sync(); for (const q of res.lent) { show.shout(`${names[q]}, 공 둘을 빌렸다`, .9); a.pick(); await w.wait(.7); } if (res.bonus) { a.mult(); if (!records.duelTip) { records.duelTip = true; saveRecords(); app.toast('한 수에 둘 이상 잡으면 한 번 더 칩니다', 3000); } } if (foe && p === 1 && res.caps >= 2) { w.dk.play('laugh', 1.4); } await w.wait(.35);
  }
  pan.forEach(e => e.classList.remove('on')); D.over.my = my; return D.over;
}
async function ending(app, over, names, my, alone, wait) {
  const win = over.winner === my, draw = over.winner < 0, a = app.audio; w_react(app, win, draw); win || !alone ? a.win() : a.lose(); app.show.shout(draw ? '비겼다' : alone ? (win ? '이겼다!' : '졌다') : `${names[over.winner]} 승리!`, 1.4); await app.world.wait(1.6);
  return app.ask(draw ? '비겼습니다' : alone ? (win ? '이겼습니다' : '졌습니다') : `${names[over.winner]} 승리`, `${over.why}. 순서를 바꿔 한 판 더 할까요?`, [['한 판 더', 1, 'pri'], [wait ? '나가기' : '그만하기', 0, '']]);
}
const w_react = (app, win, draw) => { const d = app.world.dk; if (d) d.play(win ? 'dead' : draw ? 'angry' : 'laugh', 3); };
async function pause(app, net) { if (app.modals.length) return; const m = app.modal(h('div.sheet.small', h('h2', '잠깐 쉬기'), h('div.col', btn('계속하기', () => { app.audio.ui(); m.close(); }, 'pri'), btn('놀이법', () => howto(app)), btn('설정', () => options(app)), btn(net ? '대전 그만두기' : '처음 화면으로', () => app.go(() => title(app))))), {dismiss: () => {}}); }

// ── 온라인 ──
function lobby(app, code) {
  app.go(() => { }); const o = {map: pick.map, mode: pick.mode}, inbox = [], waits = []; let live = false; const body = h('div'), names = code ? ['상대', '나'] : ['나', '상대'];
  const put = (...k) => body.replaceChildren(...k); const quit = msg => { net.close(); app.leave = null; app.go(() => duelSetup(app)); if (msg) app.toast(msg, 3600); };
  const got = d => { const i = waits.findIndex(q => q.t === d.t); if (i >= 0) waits.splice(i, 1)[0].ok(d); else if (inbox.length < 20) inbox.push(d); }, take = t => { const i = inbox.findIndex(d => d.t === t); return i >= 0 ? Promise.resolve(inbox.splice(i, 1)[0]) : new Promise(ok => waits.push({t, ok})); };
  const net = new Net({code: c => put(h('p', '친구에게 이 번호를 알려 주세요.'), h('div.bigcode', c), h('p.note', '상대가 들어오면 바로 시작합니다.'), btn('번호 복사', async () => { try { await navigator.clipboard.writeText(c); app.toast('번호를 복사했습니다'); } catch { app.toast('복사하지 못했습니다. 번호를 직접 적어 주세요'); } })), error: m => live ? app.toast(m, 3600) : quit(m), open: () => { live = true; play().catch(e => { console.error(e); quit('대전 중 문제가 생겨 연결을 끊었습니다'); }); }, close: () => quit('상대가 나갔습니다'), data: got});
  app.leave = () => net.close(); put(h('p', code ? '방을 찾는 중입니다…' : '방을 만드는 중입니다…')); backdrop(app, 0, 'tal'); app.screen(h('main.end', h('div.sheet.small', h('h2', code ? '방에 들어가기' : '방 만들기'), body, btn('그만두기', () => quit(), 'txt')))); code ? net.join(code) : net.host();
  async function play() {
    const me = net.side; let first = null;
    if (!me) net.send({t: 'room', ...o}); else { const r = await take('room'); o.map = MAPS[r.map] ? r.map : 'rect'; o.mode = r.mode === 'king' ? 'king' : 'normal'; }
    net.next = async () => { const m = await take('shot'), s = readState(m.state); if (!s || ![m.vx, m.vy].every(v => typeof v === 'number' && Math.abs(v) < 9)) throw new Error('bad shot'); return {id: m.id, vx: m.vx, vy: m.vy, state: s}; };
    for (;;) {
      arena(app, 'tal', o.map); app.menu = () => pause(app, net); app.world.setTable(new Duel({...o, seed: 1}).table); let r = 0;
      while (first == null) { const mine = await throwHand(app, '묵, 찌, 빠!', '이긴 쪽이 먼저 칩니다'); net.send({t: 'hand', v: mine}); const wait = app.modal(h('div.sheet.small', h('p', '상대가 고르는 중입니다…'))), his = [0, 1, 2].includes((r = await take('hand')).v) ? r.v : 0; wait.close(); const q = await reveal(app, mine, his, ['나', '상대']); if (q) first = q > 0 ? me : 1 - me; }
      let seed; if (!me) { seed = (Math.random() * 2 ** 32) >>> 0; net.send({t: 'seed', v: seed}); } else seed = (await take('seed')).v >>> 0;
      const D = new Duel({...o, seed, first}), sides = [0, 1].map(p => p === me ? {me: true} : {net: true}), over = await match(app, D, {names, sides, foe: null, net}); if (over.winner >= 0) { over.winner === me ? records.duelW++ : records.duelL++; saveRecords(); }
      if (!await ending(app, over, names, me, true, true)) return quit(); net.send({t: 'again'}); const wait = app.modal(h('div.sheet.small', h('p', '상대의 대답을 기다리는 중입니다…'), btn('나가기', () => quit()))); await take('again'); wait.close(); first = 1 - first;
    }
  }
}
