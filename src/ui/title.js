// 첫 화면 · 놀이법 · 도감 · 설정
import {h, btn, icon, face, hand, rich, num} from './dom.js';
import {settings, saveSettings, records, loadRun, saveRun, today} from './store.js';
import {ENEMIES, RELICS, ENCHANTS, POOLS, BOSSES} from '../core/data.js';
import {makeTable} from '../core/table.js';
import {ball, ME, NEUTRAL} from '../core/sim.js';
import {hashStr} from '../core/rng.js';
import {Run} from '../core/run.js';
import {studyProgress} from '../core/puzzle.js';
import {STUDIES} from '../core/studies.js';
import {setSide} from '../view/balls.js';
import {playRun} from './run.js';
import {duelSetup} from './duel.js';
import {puzzleList} from './puzzle.js';

/** 메뉴 뒤에 놓이는 장식용 판 */
export function backdrop(app, act, foe) {
  const w = app.world; setSide(0); w.clear(); w.setAct(act); w.noOpponent = false; w.setTable(makeTable('rect'), act); w.setOpponent(foe); w.setMode('menu'); app.audio.setScene(act, 'menu');
  const P = [[-150, 90, 0, ME], [-96, 128, 1, ME], [-215, 130, 2, ME], [60, 30, 1], [130, -40, 2], [215, 70, 0], [-20, -60, 0], [290, -20, 1]]; w.sync(P.map(([x, y, a, o]) => ball(x, y, a, o ?? NEUTRAL)), true);
}
export function title(app) {
  const save = loadRun(false), day = records.daily, prog = studyProgress(), stars = STUDIES.reduce((s, _, i) => s + (+prog[i] || 0), 0), act = save ? Math.floor(save.stage / 3) % 3 : 0;
  backdrop(app, act, app.any(records.beaten.length ? records.beaten : ['kkoma'])); app.menu = null;
  const go = fn => () => { app.audio.pick(); fn(); };
  const start = async () => { if (save) { const a = await app.ask('원정이 남아 있습니다', `${save.stage + 1}번째 판부터 이어서 할 수 있습니다.`, [['이어하기', 'go', 'pri'], ['새로 시작', 'new', '']]); if (!a) return; if (a === 'go') return app.go(() => playRun(app, Run.load(save))); } newRun(app); };
  const daily = async () => {
    const d = today(), s = loadRun(true); if (s && s.daily === d) return app.go(() => playRun(app, Run.load(s)));
    const body = h('div', h('p', '하루에 한 번 바뀌는 원정입니다. 오늘은 누구나 같은 도깨비와 같은 신물을 만납니다.'), day.date === d ? h('p.gold', `오늘의 최고: ${day.stage}판, 피해 ${num(day.total)}`) : null);
    if (await app.ask('오늘의 원정', body, [['시작', 1, 'pri'], ['닫기', null, '']])) { saveRun(null, true); app.go(() => playRun(app, new Run(hashStr('dkb' + d), d))); }
  };
  const item = (name, sub, fn, cls = '') => h('button.mode' + cls, {type: 'button', onclick: go(fn)}, h('b', name), h('span', sub));
  app.screen(h('main.title', h('header', h('h1', h('span', '묵찌빠'), h('span', '당구')), h('p', '달밤, 도깨비들이 내기판을 벌였다')),
    h('nav', item('원정', save ? `이어하기 · ${save.stage + 1}번째 판` : '도깨비 아홉을 차례로 꺾는 내기', start, '.first'), item('맞대결', '컴퓨터, 옆 사람, 멀리 있는 친구와', () => app.go(() => duelSetup(app))), item('묘수 문제집', `스무 문제 · 별 ${stars}/${STUDIES.length * 3}`, () => app.go(() => puzzleList(app)))),
    h('footer', btn('오늘의 원정', go(daily), 'txt'), btn('놀이법', go(() => howto(app)), 'txt'), btn('도감', go(() => book(app)), 'txt'), btn('설정', go(() => options(app)), 'txt'))));
  if (Math.random() < .5) setTimeout(() => { if (app.layer && app.layer.classList.contains('title') && !app.modals.length) app.say(app.any(['한 판 하고 갈래?', '내기 좋아하나?', '달이 밝구먼!']), app.world.dk.id); }, 1800);
}
export const newRun = app => { saveRun(null, false); app.go(() => playRun(app, new Run((Math.random() * 2 ** 32) >>> 0))); };

const sheet = (app, head, ...body) => { const m = app.modal(h('div.sheet', h('h2', head), h('div.scroll', body), h('div.row', btn('닫기', () => { app.audio.ui(); m.close(); }, 'pri'))), {dismiss: () => {}}); return m; };
export function howto(app) {
  const li = (a, b) => h('div.how', a, h('p', rich(b)));
  sheet(app, '놀이법',
    li(h('div.trio', hand(0), hand(1), hand(2)), '공마다 손이 하나씩 있습니다. {묵}은 {찌}를, {찌}는 {빠}를, {빠}는 {묵}을 이깁니다. 부딪쳐 이기면 그 공이 내 편이 됩니다.'),
    li(h('div.ringdemo'), '초록 고리를 두른 공이 내 공입니다. 뒤로 당겼다 놓으면 나갑니다. 조준선 끝의 고리가 초록이면 이기는 충돌, 빨강이면 빼앗기는 충돌입니다.'),
    li(h('div.trio', hand(0), h('em', '→'), hand(1), h('em', '→'), hand(2)), '방금 잡은 공도 굴러가면서 또 잡습니다. 이 연쇄가 이 놀이의 전부입니다.'),
    h('h3', '원정'), h('p', '도깨비마다 기세가 있습니다. 한 수에 잡은 공이 끗을 쌓고, 두 번째 공부터 배가 하나씩 붙습니다. 끗 × 배만큼 기세가 깎입니다. 쿠션을 먼저 맞히고 잡으면 배가 하나 더 붙습니다.'), h('p', '정해진 수 안에 기세를 못 꺾거나 공을 모두 빼앗기면 등불이 하나 꺼집니다. 등불 셋이 다 꺼지면 원정이 끝납니다. 이기면 신물을 얻고, 신물은 서로 맞물려 강해집니다.'),
    h('h3', '맞대결'), h('p', '번갈아 한 수씩 칩니다. 한 수에 둘 이상 잡으면 한 번 더 칩니다. 정해진 순이 끝났을 때 공이 많은 쪽이 이깁니다. 공을 모두 빼앗기면 한 번은 도깨비가 공 둘을 빌려주지만, 두 번째에는 집니다. 왕 대결에서는 상대 왕 공을 세 번 이기면 승리합니다.'),
    h('h3', '조작'), h('p', '마우스와 손가락: 아무 데서나 당겼다 놓기. 공을 누르면 그 공을 고릅니다. 거의 당기지 않은 채 놓으면 취소됩니다. 당긴 채 휠을 돌리면 각도를 아주 조금씩 바꿀 수 있습니다.'), h('p', '키보드: 숫자나 Tab으로 공 고르기, 좌우 화살표로 각도, 상하 화살표로 힘, 스페이스로 치기. 공이 구르는 동안 누르고 있으면 빨리 감습니다.'));
}
export function book(app) {
  const all = ['kkoma', ...POOLS.flat(), ...BOSSES];
  sheet(app, '도감', h('div.stats', stat('원정', records.runs), stat('완주', records.wins), stat('최고 판', records.best), stat('최대 연쇄', records.chain), stat('한 수 최고 피해', num(records.hit)), stat('맞대결 전적', `${records.duelW}승 ${records.duelL}패`)),
    h('h3', `도깨비 ${records.beaten.length}/${all.length}`), h('div.dkb', all.map(id => { const ok = records.beaten.includes(id); return h('div' + (ok ? '' : '.no'), face(id), h('b', ok ? ENEMIES[id].name : '아직 못 이김')); })),
    h('h3', `신물 ${records.seen.length}/${Object.keys(RELICS).length}`), h('div.relbook', Object.entries(RELICS).map(([id, r]) => { const ok = records.seen.includes(id); return h('div' + (ok ? '' : '.no'), icon(id), h('p', h('b', ok ? r.name : '???'), ok ? r.desc : '원정에서 얻으면 드러납니다')); })),
    h('h3', '벼리기'), h('div.relbook', Object.entries(ENCHANTS).map(([id, r]) => h('div', icon(id), h('p', h('b', r.name), r.desc)))));
}
export const stat = (k, v) => h('div', h('span', k), h('b', v));
export function options(app) {
  const range = (k, name) => h('label.opt', h('span', name), h('input', {type: 'range', min: 0, max: 1, step: .05, value: settings[k], oninput: e => { settings[k] = +e.target.value; saveSettings(); app.audio.setVol(settings.sound, settings.music); }, onchange: () => k === 'sound' && app.audio.capture(2)}));
  const pickQ = h('select', {onchange: e => { settings.quality = e.target.value; saveSettings(); note.hidden = false; }}, [['auto', '자동'], ['high', '높음'], ['low', '낮음']].map(([v, t]) => h('option', {value: v, selected: settings.quality === v}, t))), note = h('p.note', {hidden: true}, '화질은 새로 고침하면 바뀝니다.');
  sheet(app, '설정', range('sound', '효과음'), range('music', '음악'), h('label.opt', h('span', '화질'), pickQ), h('label.opt', h('span', '화면 흔들림'), h('input', {type: 'checkbox', checked: settings.shake, onchange: e => { settings.shake = app.world.shakeOn = e.target.checked; saveSettings(); }})), note, h('p.note', '예전 모습의 묵찌빠 당구도 ', h('a', {href: 'legacy/index.html'}, '여기'), '에 남겨 두었습니다.'));
}
