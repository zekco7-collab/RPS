// 묵찌빠 당구 : 도깨비 내기판 — 시작점
import {World} from './view/world.js';
import {Audio} from './view/audio.js';
import {h, btn, initHands} from './ui/dom.js';
import {settings} from './ui/store.js';
import {Aim} from './ui/aim.js';
import {Show} from './ui/show.js';
import {title} from './ui/title.js';

const canvas = document.getElementById('stage'), root = document.getElementById('ui'), load = document.getElementById('load');
const mobile = matchMedia('(pointer: coarse)').matches || Math.min(screen.width, screen.height) < 700;
const app = window.RPS = {root, settings, playing: false, tasks: [], layer: null, modals: []};

/** 화면 한 장을 바꿔 끼운다 */
app.screen = node => { app.show.clear(); app.hush(); if (app.layer) app.layer.remove(); app.layer = node; if (node) root.prepend(node); };
/** 지금 흐름을 버리고 새 흐름으로 */
app.go = fn => { app.world.halt(); app.aim.reset(); app.tasks = []; app.playing = false; app.show.clear(); app.hush(); app.modals.slice().forEach(m => m.close()); if (app.leave) { const f = app.leave; app.leave = null; f(); } Promise.resolve(fn()).catch(fail); };
/** 창을 띄운다. dismiss를 주면 바깥을 누르거나 Esc로 닫을 수 있다 */
app.modal = (node, {cls = '', dismiss} = {}) => {
  const back = document.activeElement, m = h('div.modal' + (cls && '.' + cls), {role: 'dialog', 'aria-modal': 'true', onpointerdown: e => { if (e.target === m && dismiss) { close(); dismiss(); } }}, node), o = {el: m, dismiss, close}; let open = true;
  function close() { if (!open) return; open = false; m.classList.add('out'); setTimeout(() => m.remove(), 160); app.modals = app.modals.filter(q => q !== o); if (back && back.isConnected && back.focus) back.focus({preventScroll: true}); }
  root.append(m); app.modals.push(o); const f = m.querySelector('.pri,button,input'); if (f) f.focus({preventScroll: true}); return o;
};
/** 물어보고 답을 받는다: [[글, 값, 모양]] */
app.ask = (head, body, choices) => new Promise(ok => { const m = app.modal(h('div.sheet.small', h('h2', head), body && (body.nodeType ? body : h('p', body)), h('div.row', choices.map(([t, v, c]) => btn(t, () => { app.audio.ui(); m.close(); ok(v); }, c || '')))), {dismiss: () => ok(null)}); });
app.toast = (text, ms = 2200) => { const e = h('div.toast', {role: 'status'}, text); root.append(e); setTimeout(() => e.remove(), ms); };

// 말풍선: 도깨비 머리 옆을 따라다닌다
const bubble = h('div.bubble', {'aria-live': 'polite'}); let bubT = 0, bubText = '', bubN = 0;
app.say = (text, id, hold = 2.6) => { if (!text) return; bubText = text; bubN = 0; bubT = hold + text.length * .04; bubble.textContent = ''; bubble.classList.add('on'); app.audio.talk(id, Math.ceil(text.length / 2.2)); if (app.world.dk) app.world.dk.play('talk', .3 + text.length * .06); };
app.hush = () => { bubT = 0; bubble.classList.remove('on'); };
app.any = a => a[Math.floor(Math.random() * a.length)];
/** 매 프레임 조금씩 일하는 일꾼. 끝나면 풀린다 */
app.work = (gen, ms = 5) => new Promise(ok => app.tasks.push(() => { const t = performance.now(); do { if (gen.next().done) { ok(); return true; } } while (performance.now() - t < ms); return false; }));

function fail(e) { console.error(e); load.classList.remove('out'); load.replaceChildren(h('div.sheet.small', h('h2', '판이 엎어졌습니다'), h('p', '예상하지 못한 문제가 생겼습니다. 새로 고치면 다시 할 수 있습니다.'), h('p.mono', String(e && e.message || e).slice(0, 200)), btn('새로 고침', () => location.reload(), 'pri'))); }

async function boot() {
  initHands(); const q = settings.quality === 'auto' ? (mobile ? 'low' : 'high') : settings.quality;
  let w; try { w = app.world = new World(canvas, window.RPS_ART, q); } catch { load.replaceChildren(h('div.sheet.small', h('h2', '3D를 그릴 수 없습니다'), h('p', '이 브라우저에서 WebGL이 꺼져 있습니다. 하드웨어 가속을 켜거나 다른 브라우저로 열어 주세요.'))); return; }
  w.shakeOn = settings.shake && !matchMedia('(prefers-reduced-motion: reduce)').matches; app.audio = new Audio(settings);
  const bar = load.querySelector('i'); await Promise.all([w.load(p => bar.style.setProperty('--p', p)), document.fonts ? Promise.all(['Gasoek', 'Hans', 'YeonSung', 'Body'].map(f => document.fonts.load(`20px ${f}`, '묵찌빠'))) : 0]); window.RPS_ART = null;
  root.append(bubble); app.aim = new Aim(app); app.show = new Show(app);
  const fit = () => { w.resize(); app.portrait = innerHeight > innerWidth * 1.05; root.classList.toggle('port', app.portrait); if (app.onfit) app.onfit(); }; addEventListener('resize', fit); fit();
  addEventListener('pointerdown', () => app.audio.unlock(), true); addEventListener('keydown', e => { app.audio.unlock(); if (e.key === 'Escape') { const m = app.modals[app.modals.length - 1]; if (m) { if (m.dismiss) { m.close(); m.dismiss(); } } else if (app.menu) app.menu(); } });
  // 재생 중 누르고 있으면 빨리 감기
  const fast = on => { if (app.playing) w.setFast(on ? 3.2 : 1); }; canvas.addEventListener('pointerdown', () => fast(true)); addEventListener('pointerup', () => fast(false)); addEventListener('keydown', e => { if (e.key === ' ' && app.playing) { e.preventDefault(); fast(true); } }); addEventListener('keyup', e => { if (e.key === ' ') fast(false); });
  let last = performance.now();
  const loop = now => {
    const dt = (now - last) / 1000; last = now; w.frame(dt); w.adapt(dt); app.tasks = app.tasks.filter(t => !t());
    if (bubT > 0) { bubT -= Math.min(dt, .1); const n = Math.min(bubText.length, Math.floor(bubN += dt * 26)); if (bubble.textContent.length !== n) bubble.textContent = bubText.slice(0, n); const p = w.opponentScreen(), bw = bubble.offsetWidth, port = app.portrait; bubble.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - bw - 8, p.x + (port ? innerWidth * .11 : innerWidth * .055))))}px,${Math.round(Math.max(app.layer && app.layer.classList.contains('hud') ? w.safe.t + 4 : 6, p.y - bubble.offsetHeight * .4))}px)`; if (bubT <= 0) app.hush(); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop); load.classList.add('out'); setTimeout(() => load.remove(), 700); app.ready = true; app.go(() => title(app));
}
boot().catch(fail);
