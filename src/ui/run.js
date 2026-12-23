// 원정 모드의 화면과 흐름
import {h, btn, icon, face, hand, rich, num} from './dom.js';
import {records, saveRecords, saveRun} from './store.js';
import {CHUIMSAE} from './show.js';
import {backdrop, title, newRun, options, howto, stat} from './title.js';
import {ENEMIES, RELICS, ENCHANTS, BETS, ACTS, ATTR_NAME} from '../core/data.js';
import {LANTERNS, LAST_STAGE} from '../core/run.js';
import {MAPS} from '../core/table.js';
import {ME, FOE, beats} from '../core/sim.js';

const RAR = ['', '흔함', '귀함', '신묘함'], NTH = ['첫째', '둘째', '셋째'], HEAL = 6, SECOND = 8;
const until = async (app, f) => { while (!f()) await app.world.wait(.03); };
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c % 28 ? a : b); };

export async function playRun(app, run) {
  app.menu = null;
  for (;;) {
    if (!run.rewards) {
      saveRun(run.save(), run.daily); const id = await chooseFoe(app, run), won = await battle(app, run, id); app.menu = null;
      if (!won) { finish(app, run); return; }
      if (!records.beaten.includes(id)) records.beaten.push(id); records.best = Math.max(records.best, run.stage + 1); saveRecords();
      if (run.stage === LAST_STAGE - 1) { records.wins++; saveRecords(); await victory(app, run); }
      run.makeRewards(); run.shop = {picked: 0, reroll: 2}; saveRun(run.save(), run.daily);
    }
    await rewards(app, run); run.advance();
  }
}
const lanternRow = n => h('span.lans', {'aria-label': `등불 ${n}개`}, [...Array(LANTERNS)].map((_, i) => icon('deungbul', i < n ? '' : 'off')));
const deckRow = run => h('div.deck', run.deck.map(d => h('span', hand(d.attr), d.ench && icon(d.ench, 'mini'))));
const relicBtn = (app, id) => h('button.rel', {type: 'button', 'data-id': id, 'aria-label': RELICS[id].name, onclick: () => { app.audio.ui(); relicInfo(app, id); }}, icon(id));
function relicInfo(app, id) { const r = RELICS[id], m = app.modal(h('div.sheet.small.info', icon(id, 'big'), h('h2', r.name), h('p', r.desc), h('p.note', RAR[r.rar] + ' 신물')), {dismiss: () => {}}); m.el.addEventListener('click', () => m.close()); }

// ── 다음 상대 고르기 ──
function chooseFoe(app, run) {
  backdrop(app, run.act, run.offers[0]); app.world.setOpponent(null); const boss = run.isBoss, hp = run.hpFor();
  return new Promise(ok => {
    const card = (id, i) => { const E = ENEMIES[id]; return h('button.poster' + (E.boss ? '.boss' : ''), {type: 'button', style: {'--i': i}, onclick: () => { app.audio.pick(); ok(id); }}, h('span.seal', E.boss ? '두목' : '방'), face(id), h('b', E.name), h('p', E.rule || '특별한 재주는 없다. 첫 판으로 알맞다'), h('small', `${MAPS[E.map].name} · 기세 ${num(hp)} · 판돈 ${3 + (E.boss ? 4 : 0) + (E.mods.coin || 0)}냥`)); };
    app.screen(h('main.choose', h('header', path(run), h('h2', run.stage >= 9 ? `끝없는 원정 ${run.stage + 1}번째 판` : boss ? `${NTH[run.act]} 마당의 두목` : run.stage ? '누구와 겨룰까' : '첫 상대'), h('p', run.stage >= 9 ? ACTS[run.act] : `${NTH[run.act]} 마당 · ${ACTS[run.act]}`)),
      h('div.posters', run.offers.map(card)), h('footer', h('div.purse', lanternRow(run.lanterns), h('span.coin', icon('yeopjeon'), run.coins), deckRow(run)), h('div.relics', run.relics.map(id => relicBtn(app, id))), btn('처음 화면으로', () => { app.audio.ui(); app.go(() => title(app)); }, 'txt'))));
  });
}
const path = run => h('ol.path', {'aria-label': `${run.stage + 1}번째 판`}, [...Array(9)].map((_, i) => h('li' + (i % 3 === 2 ? '.b' : '') + (i < run.stage ? '.done' : i === run.stage ? '.now' : ''))));

// ── 대결 화면 ──
class Hud {
  constructor(app, run, B) {
    Object.assign(this, {app, run, B, hp: B.hp, chips: 0, mult: 1}); const E = B.enemy, ui = (t, f, c) => btn(t, () => { app.audio.ui(); f(); }, c);
    this.fill = h('i'); this.ghost = h('u'); this.hpn = h('b', num(B.hp)); this.shots = h('div.shots'); this.lan = h('span'); this.coin = h('span.coin'); this.rel = h('div.relics', run.relics.map(id => relicBtn(app, id))); this.cEl = h('b.c', '0'); this.mEl = h('b.m', '1'); this.score = h('div.score', h('span', h('small', '끗'), this.cEl), h('em', '×'), h('span', h('small', '배'), this.mEl)); this.note = h('div.turn');
    this.undoBtn = ui('무르기', () => app.aim.interrupt('undo'), 'small.undo');
    this.el = h('main.hud.run', h('section.tc', h('div.hpname', E.name), h('div.hp', {role: 'meter', 'aria-label': '기세'}, this.ghost, this.fill, this.hpn)),
      h('section.tl', h('h3', run.stage < 9 ? `${NTH[run.act]} 마당 ${run.stage % 3 + 1}/3` : `${run.stage + 1}번째 판`), h('div.purse', this.lan, this.coin), E.rule && h('p.rule', E.rule), this.note, this.rel),
      h('section.tr', this.shots, this.score, h('p.bet', h('span', `곁내기 +${BETS[B.bet].coin}냥`), BETS[B.bet].text)), h('section.bl', wheel()), h('section.br', this.undoBtn, ui('잠깐', () => app.menu(), 'small')));
    this.sync();
  }
  sync() {
    const {B, run} = this; this.setHp(B.hp); this.setShots(B.shots); this.lan.replaceChildren(lanternRow(run.lanterns)); this.setCoin(run.coins);
    this.undoBtn.hidden = !(B.undoLeft && B.prev); const forbid = B.forbid != null && B.mods.forbid ? h('span', '이번 수의 금기 ', hand(B.forbid, 'in')) : null, y = B.yut ? h('span', `윷 ${B.yut[0]} +${B.yut[1]}배`) : null; this.note.replaceChildren(...[forbid, y].filter(Boolean));
  }
  setCoin(n) { this.coin.replaceChildren(icon('yeopjeon'), String(n)); }
  setShots(n) { this.shots.replaceChildren(h('small', '남은 수'), h('b', String(n)), h('div', [...Array(this.B.maxShots)].map((_, i) => h('i' + (i < n ? '' : '.off'))))); this.shots.classList.toggle('last', n === 1); }
  setHp(v) { this.hp = v; const k = v / this.B.max; this.fill.style.transform = `scaleX(${k})`; this.ghost.style.transform = `scaleX(${k})`; this.hpn.textContent = num(v); }
  setScore(c, m, hit) { if (hit && c !== this.chips) pulse(this.cEl); if (hit && m !== this.mult) pulse(this.mEl); this.chips = c; this.mult = m; this.cEl.textContent = num(c); this.mEl.textContent = m % 1 ? m.toFixed(1) : m; this.score.classList.toggle('on', c > 0); }
  bump(id) { const e = this.rel.querySelector(`[data-id=${id}]`); if (e) pulse(e); }
}
const pulse = e => { e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); };
export const wheel = () => h('div.wheel', {'aria-label': '묵은 찌를, 찌는 빠를, 빠는 묵을 이긴다'}, hand(0), hand(1), hand(2), h('i.a1'), h('i.a2'), h('i.a3'));

async function battle(app, run, id) {
  const {world: w, audio: a, show, aim} = app, B = app.battle = run.start(id), E = B.enemy, has = k => run.has(k);
  w.halt(); w.clear(); w.setAct(run.act); w.setTable(B.table, run.act); w.setOpponent(id); a.setScene(run.act, E.boss ? 'boss' : 'play'); const hud = new Hud(app, run, B); app.screen(hud.el); w.setMode('play'); safeArea(app); w.sync(B.balls, true);
  app.menu = () => pause(app, run); show.layer.append(banner(E.name, E.boss ? '두목' : `${run.stage + 1}번째 판`)); await w.wait(.8); app.say(app.any(E.say), id); if (E.boss) a.gong(a.on ? a.ctx.currentTime : 0, .5); await w.wait(.5);
  const coach = records.tutorial ? null : new Coach(app);
  for (;;) {
    hud.sync(); hud.setScore(0, 1); if (coach) coach.before(B);
    const act = await aim.shot({side: ME, balls: () => B.balls, table: () => B.table, maxPow: B.maxPow, len: has('deungjan') ? 1500 : 760, bounces: has('deungjan') ? 3 : 2, after: has('deungjan') ? 230 : 0});
    if (act === 'undo') { if (B.undo()) { a.attr(); w.setDevices(B.table); w.sync(B.balls); app.toast('호리병이 방금 수를 되돌렸습니다'); } continue; }
    const before = B.balls.map(b => ({...b})), hp0 = B.hp, coin0 = run.coins, res = B.fire(act.id, act.vx, act.vy); let ready = false; app.work(B.aftermath(res)).then(() => { ready = true; }); hud.undoBtn.hidden = true; hud.setShots(hud.B.shots); if (coach) coach.hide();
    const pre = res.finals.find(f => f.pre); if (pre) { hud.setScore(pre.dc, 1, true); hud.bump(pre.id); }
    const trig = (e, dy) => (e.trig || []).forEach((t, i) => { hud.bump(t); if (t === 'bank') show.pop(e.x, e.y, '쿠션치기 +1배', 'gold', dy - 26 * (i + 1)); if (t === 'forbid') show.pop(e.x, e.y, '금기! 끗 없음', 'red', dy); });
    await show.shoot(res.sim, before, {...act, on: {
      capture: e => { if (!e.chain) return; hud.setScore(e.chips, e.mult, true); if (e.dc) show.pop(e.x, e.y, `+${e.dc}`, 'chip'); if (e.dm) show.pop(e.x, e.y, `+${e.dm}배`, 'gold', 26); trig(e, -26); if (e.chain >= 2) show.shout(CHUIMSAE[Math.min(8, e.chain)], .8 + e.chain * .1); if (e.chain >= 3 && w.dk) w.dk.play('hurt', .4, .4); },
      chips: e => { hud.setScore(e.chips, e.mult, true); (e.trig || []).forEach(t => hud.bump(t)); }, attr: e => (e.trig || []).forEach(t => hud.bump(t)), guard: e => (e.trig || []).forEach(t => hud.bump(t)),
      king: e => { hud.setScore(e.chips, e.mult, true); show.pop(e.x, e.y, '+40', 'chip big'); show.pop(e.x, e.y, '+1배', 'gold', 30); w.dk && w.dk.play('hurt', .7, .8); show.shout('대장 공 격파!'); }, lost: e => show.pop(e.x, e.y, e.owner === FOE ? '빼앗김' : '놓침', 'red'), boom: e => show.pop(e.x, e.y, '펑!', 'gold big'),
    }});
    await settle(app, hud, B, res, hp0, coin0);
    if (res.won) { w.dk.play('dead'); a.win(); app.say(app.any(E.lose), id, 1.6); show.shout('이겼다!', 1.4); if (coach) coach.end(); await w.wait(2.1); run.won = res.won; if (records.chain < run.stats.chain || records.hit < run.stats.hit) { records.chain = Math.max(records.chain, run.stats.chain); records.hit = Math.max(records.hit, run.stats.hit); saveRecords(); } w.setMode('menu'); return true; }
    await until(app, () => ready); await after(app, hud, B, res, run);
    if (res.dead) { a.lose(); w.dk.play('laugh', 3); app.say(app.any(E.win), id); await w.wait(2.4); w.setMode('menu'); return false; }
  }
}
/** 끗과 배를 셈하고 도깨비에게 날려 보낸다 */
async function settle(app, hud, B, res, hp0, coin0) {
  const {world: w, audio: a, show} = app, cash = res.post.find(p => p.type === 'cash');
  if (res.dmg > 0) {
    let m = hud.mult; for (const f of res.finals) { if (f.pre) continue; m = f.x ? m * f.x : m + f.dm; hud.bump(f.id); hud.setScore(hud.chips, m, true); a.mult(); show.shout(f.id === 'yut' ? `${f.note}! +${f.dm}배` : `${RELICS[f.id].name} ×${f.x}`, 1); await w.wait(.42); }
    hud.score.classList.add('boom'); a.mult(); await w.wait(.28); const n = Math.max(1, cash.ids.length), k = Math.min(1, res.dmg / B.max); let left = n;
    const land = () => { a.tick(n - left); left--; hud.setHp(Math.round(hp0 - res.dmg * (n - left) / n) > 0 ? Math.round(hp0 - res.dmg * (n - left) / n) : 0); if (!left) { a.damage(k); w.hitFoe(k); const p = w.opponentScreen(), e = h('div.dmg', {style: {left: p.x + 'px', top: Math.max(p.y, innerHeight * .2) + 'px', '--k': .85 + k * .75}}, num(res.dmg)); show.layer.append(e); setTimeout(() => e.remove(), 1400); } };
    await Promise.all(cash.ids.length ? cash.ids.map((id, i) => w.flyToFoe(id, i * .07, land)) : [w.wait(.2).then(land)]);
    if (cash.guest) { const v = w.views.get(cash.guest), b = B.balls.find(q => q.id === cash.guest); if (v && b) v.set(b); hud.bump('siltarae'); }
    if (!res.won && res.dmg >= B.max * .18) w.wait(.75).then(() => app.say(app.any(B.enemy.hurt), B.id, 1.3)); if (B.run.coins > coin0) { a.coin(); hud.setCoin(B.run.coins); }
    hud.score.classList.remove('boom'); await w.wait(.55);
  } else { cash.ids.forEach(id => w.removeBall(id)); show.shout('헛수', .8); if (w.dk) w.dk.play('laugh', 1); await w.wait(.6); }
}
/** 도깨비의 차례와 판의 변화를 차례로 보여 준다 */
async function after(app, hud, B, res, run) {
  const {world: w, audio: a, show} = app, post = res.post, burn = post.find(p => p.type === 'burn');
  for (const p of post) {
    if (p.type === 'foe') { w.sync(p.before); app.hush(); show.shout(`${B.enemy.name} 차례`, .8); await w.wait(.5); await show.shoot(p.sim, p.before, {...p.shot, foe: true, on: {lost: e => { if (e.owner === FOE) show.pop(e.x, e.y, '빼앗김', 'red'); }}}); await w.wait(.25); }
    if (p.type === 'burn') continue;
    if (p.type === 'rage') { w.dk.play('angry', 1.6); a.gong(a.on ? a.ctx.currentTime : 0, .6); show.shout('도깨비 왕이 성났다!', 1.2); await w.wait(.9); }
    if (p.type === 'rotate' && !burn) { for (const q of p.list) { const v = w.views.get(q.id); if (v) { v.set({...v.data, attr: q.attr}); v.flash.value = 1; } } a.attr(); show.shout('얼쑤, 바꾸자!', .7); await w.wait(.35); }
    if (p.type === 'table') { w.setDevices(p.table); a.shell(); await w.wait(.2); }
    if (p.type === 'freeze') { const v = w.views.get(p.id); if (v) { w.fx.burst(v.pos.x, v.pos.y, '#c8f0ff', 16, 1.2, .16); show.pop(v.pos.x, v.pos.y, '꽁꽁!', 'ice'); } a.guard(); }
  }
  if (burn) { a.stolen(); w.shake = .8; hud.lan.replaceChildren(lanternRow(burn.left)); pulse(hud.lan); show.shout(burn.why === 'shots' ? '수가 다했다' : '공을 모두 빼앗겼다', 1); if (burn.left) saveBurn(run, burn.left); await w.wait(1); if (burn.left) app.toast(`등불 하나가 꺼졌습니다. 남은 등불 ${burn.left}개`); }
  if (!res.dead) w.sync(B.balls, true);
}
/** 판을 새로 고쳐도 꺼진 등불은 돌아오지 않는다 */
function saveBurn(run, left) { const k = run.daily ? 'rps_dkb_daily' : 'rps_dkb_run'; try { const o = JSON.parse(localStorage.getItem(k)); if (o) { o.lanterns = left; localStorage.setItem(k, JSON.stringify(o)); } } catch { /* 무시 */ } }
const banner = (name, sub) => { const e = h('div.banner', h('small', sub), h('b', name)); setTimeout(() => e.remove(), 1900); return e; };
/** HUD가 가리는 만큼을 빼고 당구대를 화면에 맞춘다 */
export function safeArea(app) {
  app.onfit = () => { const L = app.layer; if (!L || !L.classList.contains('hud')) return; const r = q => { const e = L.querySelector(q); return e ? e.getBoundingClientRect() : {bottom: 0, top: innerHeight, height: 0}; }, p = app.portrait; app.world.setSafe(p ? {l: 2, r: 2, t: Math.max(r('.tc').bottom, r('.tl').bottom, r('.tr').bottom) + 2, b: innerHeight - Math.min(r('.bl').top, r('.br').top) + 4} : {l: 8, r: 8, t: r('.tc').bottom + 4, b: 8}); };
  app.onfit();
}
export async function pause(app, run) {
  if (app.modals.length) return; const m = app.modal(h('div.sheet.small', h('h2', '잠깐 쉬기'), run && h('p', '지금 나가면 이 판은 처음부터 다시 합니다.'), h('div.col', btn('계속하기', () => { app.audio.ui(); m.close(); }, 'pri'), btn('놀이법', () => howto(app)), btn('설정', () => options(app)), btn('처음 화면으로', () => app.go(() => title(app))))), {dismiss: () => {}});
}

// ── 보상 ──
function rewards(app, run) {
  const {audio: a} = app, won = run.won; run.won = null; run.shop = run.shop || {picked: 0, reroll: 2};
  return new Promise(ok => {
    const save = () => saveRun(run.save(), run.daily), draw = () => {
      const s = run.shop, cost = s.picked ? SECOND : 0, card = (o, i) => {
        const R = o.kind === 'relic' ? RELICS[o.id] : o.kind === 'ench' ? ENCHANTS[o.id] : null, name = R ? R.name : o.kind === 'ball' ? `새 공 · ${ATTR_NAME[o.attr]}` : '엽전 꾸러미', kind = o.kind === 'relic' ? RAR[R.rar] : o.kind === 'ench' ? '벼리기' : o.kind === 'ball' ? '공' : '엽전';
        const desc = R ? R.desc : o.kind === 'ball' ? '내 공이 하나 늘어난다' : `엽전 ${o.n}냥을 얻는다`, poor = run.coins < cost;
        return h('button.talis' + (o.kind === 'relic' ? '.r' + R.rar : '.e'), {type: 'button', style: {'--i': i}, disabled: o.taken || poor, onclick: () => pick(o)}, h('span.seal', kind), o.kind === 'ball' ? hand(o.attr, 'big') : icon(o.kind === 'coin' ? 'yeopjeon' : o.id, 'big'), h('b', name), h('p', desc), h('em', o.taken ? '얻음' : cost ? `${cost}냥` : '거저 얻기'));
      };
      app.screen(h('main.rewards', h('header', h('h2', s.picked ? '더 가져갈까' : '하나를 거저 고른다'), won && h('p.lines', won.lines.map(([t, n]) => h('span', `${t} +${n}냥`)), !won.betOk && h('span.dim', `곁내기 실패: ${BETS[won.bet].text}`))),
        h('div.cards', run.rewards.map(card)), h('footer', h('div.purse', lanternRow(run.lanterns), h('span.coin', icon('yeopjeon'), run.coins), deckRow(run)), h('div.relics', run.relics.map(id => relicBtn(app, id))),
          h('div.row', btn(`다시 깔기 ${s.reroll}냥`, reroll, '', {disabled: run.coins < s.reroll || run.rewards.every(o => o.taken)}), run.lanterns < LANTERNS && btn(`등불 밝히기 ${HEAL}냥`, heal, '', {disabled: run.coins < HEAL}), btn('다음 판으로', async () => { a.ui(); if (!s.picked && !await app.ask('아무것도 고르지 않았습니다', '거저 얻을 수 있는 것을 두고 갈까요?', [['고르러 가기', 0, 'pri'], ['그냥 가기', 1, '']])) return; run.shop = null; ok(); }, 'pri')))));
    };
    const pick = async o => {
      const s = run.shop, cost = s.picked ? SECOND : 0; if (run.coins < cost || o.taken) return; let idx = 0;
      if (o.kind === 'ench') { a.ui(); idx = await chooseBall(app, run, o.id); if (idx == null) return; }
      run.coins -= cost; run.take(o, idx); s.picked++; a.pick(); if (o.kind === 'relic' && !records.seen.includes(o.id)) { records.seen.push(o.id); saveRecords(); } save(); draw();
    };
    const reroll = () => { const s = run.shop; if (run.coins < s.reroll) return; run.coins -= s.reroll++; run.makeRewards(); a.attr(); save(); draw(); }, heal = () => { if (run.coins < HEAL) return; run.coins -= HEAL; run.lanterns++; a.win(); save(); draw(); };
    draw(); if (won) won.lines.forEach((_, i) => setTimeout(() => a.coin(), 250 + i * 160));
  });
}
const chooseBall = (app, run, id) => new Promise(ok => {
  const E = ENCHANTS[id], m = app.modal(h('div.sheet.small', icon(id, 'big'), h('h2', `어느 공에 ${josa(E.name, '을', '를')} 입힐까`), h('p', E.desc), h('div.balls', run.deck.map((d, i) => h('button.ballpick', {type: 'button', onclick: () => { m.close(); ok(i); }}, hand(d.attr, 'big'), d.ench ? h('small', `${ENCHANTS[d.ench].name} 대신`) : h('small', '민무늬')))), btn('그만두기', () => { m.close(); ok(null); }, 'txt')), {dismiss: () => ok(null)});
});

// ── 끝 ──
const summary = (run, wins) => [h('div.stats', stat('이긴 판', wins), stat('최대 연쇄', run.stats.chain), stat('한 수 최고', num(run.stats.hit)), stat('모두 깎은 기세', num(run.stats.total)), stat('잡은 공', run.stats.caps), stat('친 수', run.stats.shots)), run.relics.length ? h('div.relics', run.relics.map(id => icon(id))) : null];
function record(run, wins) {
  if (!run.counted) records.runs++; run.counted = true; records.chain = Math.max(records.chain, run.stats.chain); records.hit = Math.max(records.hit, run.stats.hit);
  if (run.daily) { const d = records.daily; if (d.date !== run.daily || wins > d.stage || (wins === d.stage && run.stats.total > d.total)) records.daily = {date: run.daily, stage: wins, total: run.stats.total}; }
  saveRecords(); saveRun(null, run.daily);
}
function finish(app, run) {
  const wins = run.stage; record(run, wins); app.audio.setScene(run.act, 'menu');
  const word = wins >= 9 ? '왕을 이기고도 더 멀리 갔습니다.' : wins >= 6 ? '도깨비 왕이 코앞이었습니다.' : wins >= 3 ? '김 서방은 이겼습니다. 다음엔 더 깊이 갈 수 있습니다.' : '연쇄를 길게 잇고, 서로 맞물리는 신물을 모아 보세요.';
  app.screen(h('main.end', h('div.sheet', h('h2', '등불이 모두 꺼졌다'), h('p', word), summary(run, wins), h('div.row', btn('처음 화면으로', () => app.go(() => title(app))), run.daily ? null : btn('다시 도전', () => { app.audio.pick(); newRun(app); }, 'pri')))));
}
/** 도깨비 왕을 이겼다. 끝없는 원정으로 이어 가면 true */
function victory(app, run) {
  const wins = run.stage + 1; app.audio.win(); record(run, wins);
  return new Promise(ok => app.screen(h('main.end', h('div.sheet.gold', h('h2', '새벽닭이 운다'), h('p', '도깨비 왕을 꺾고 내기판을 휩쓸었습니다.'), summary(run, wins), h('div.row', btn('처음 화면으로', () => app.go(() => title(app))), btn('끝없는 원정으로', () => { app.audio.pick(); ok(true); }, 'pri'))))));
}

// ── 첫 판 길잡이 ──
class Coach {
  constructor(app) { this.app = app; this.n = 0; this.caps = 0; this.el = h('div.coach'); app.root.append(this.el); const off = () => this.el.remove(); app.leave = off; }
  tell(text, demo) { this.el.replaceChildren(h('p', rich(text))); this.el.classList.add('on'); this.hand(demo); }
  hide() { this.el.classList.remove('on'); this.hand(null); }
  hand(d) { if (this.f) { this.f.remove(); this.f = null; } if (!d) return; this.f = h('i.finger', {style: {left: d.x + 'px', top: d.y + 'px', '--dx': d.dx + 'px', '--dy': d.dy + 'px'}}); this.app.root.append(this.f); }
  before(B) {
    const w = this.app.world;
    if (this.n === 0) {                                  // 이길 수 있는 가장 가까운 공을 골라 당기는 방향을 보여 준다
      let best = null; for (const a of B.mine()) for (const t of B.balls) if (t.owner !== ME && beats(a.attr, t.attr)) { const d = Math.hypot(a.x - t.x, a.y - t.y); if (!best || d < best.d) best = {a, t, d}; }
      if (best) { this.app.aim.sel = best.a.id; const p = w.screen(best.a.x, best.a.y, .2), q = w.screen(best.t.x, best.t.y, .2), L = Math.hypot(q.x - p.x, q.y - p.y) || 1; this.tell(`초록 고리 공이 네 공이다. {${ATTR_NAME[best.a.attr]}} 공을 뒤로 당겼다가 놓아서 {${ATTR_NAME[best.t.attr]}} 공을 맞혀 보자.`, {x: p.x, y: p.y, dx: (p.x - q.x) / L * 110, dy: (p.y - q.y) / L * 110}); }
    } else if (this.n === 1) this.tell('{묵}은 {찌}를, {찌}는 {빠}를, {빠}는 {묵}을 이긴다. 조준선 끝 고리가 초록이면 이기고, 빨강이면 빼앗긴다.');
    else if (this.n === 2) this.tell('잡은 공이 굴러가 또 잡으면 연쇄다. 연쇄마다 배가 붙고, 끗 × 배만큼 도깨비의 기세가 깎인다.');
    else if (this.n === 3) this.tell('수가 다하면 등불이 하나 꺼진다. 쿠션을 먼저 맞히고 잡으면 배가 하나 더 붙는다.'); else this.hide();
    this.n++;
  }
  end() { records.tutorial = true; saveRecords(); this.hide(); setTimeout(() => this.el.remove(), 400); this.app.leave = null; }
}
