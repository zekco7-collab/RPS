// 조준 — 당겼다 놓기(어디서든), 키보드 미세 조정. await aim.shot({...}) 로 한 수를 받는다.
import {previewShot, beats} from '../core/sim.js';
import {h} from './dom.js';

const DEAD = 16;
export class Aim {
  constructor(app) {
    this.app = app; this.w = app.world; this.o = null; this.sel = 0; this.d = null; this.pow = 0; this.ang = 0; this.kb = false;
    this.gauge = h('div.gauge', h('b')); app.root.append(this.gauge);
    const c = this.w.canvas;
    c.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e)); addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', () => this.cancel());
    c.addEventListener('contextmenu', e => { e.preventDefault(); this.cancel(); }); addEventListener('blur', () => this.cancel()); addEventListener('keydown', e => this.key(e));
    c.addEventListener('wheel', e => { if (!this.o || !(this.d || this.kb)) return; e.preventDefault(); this.trim = (this.trim || 0) + Math.sign(e.deltaY) * .0035; this.show(); }, {passive: false});
  }
  /** o: {side, balls(), table, maxPow, len, after, allow?(b)} → {id, vx, vy} 또는 interrupt()로 넘긴 값 */
  shot(o) {
    this.o = o; this.kb = false; this.d = null; const L = this.usable(); if (!L.some(b => b.id === this.sel)) this.sel = L.length ? L[Math.floor(L.length / 2)].id : 0;
    this.w.selected = this.sel; return new Promise(ok => { this.ok = ok; });
  }
  get waiting() { return !!this.o; }
  usable() { const o = this.o; return o ? o.balls().filter(b => !b.dead && b.owner === o.side && !b.frozen && !b.bomb) : []; }
  interrupt(v) { if (!this.ok) return false; const ok = this.ok; this.reset(); ok(v); return true; }
  reset() { this.cancel(); this.o = null; this.ok = null; this.w.selected = 0; }
  select(id) { if (this.sel !== id) { this.sel = id; this.app.audio.ui(); } this.w.selected = id; }
  ball() { return this.usable().find(b => b.id === this.sel); }

  down(e) {
    this.app.audio.unlock(); if (!this.o || this.d || (e.button && e.button !== 0)) return;
    const touch = e.pointerType === 'touch', L = this.usable(); let best = null, bd = touch ? 46 : 34;
    for (const b of L) { const s = this.w.screen(b.x, b.y, .2), d = Math.hypot(s.x - e.clientX, s.y - e.clientY); if (d < bd) { bd = d; best = b; } }
    if (best) this.select(best.id); if (!this.ball()) return;
    this.kb = false; this.trim = 0; this.d = {id: e.pointerId, x: e.clientX, y: e.clientY, on: false}; try { this.w.canvas.setPointerCapture(e.pointerId); } catch { /* 합성 이벤트 */ }
  }
  move(e) {
    const d = this.d; if (!d || e.pointerId !== d.id) return; const b = this.ball(); if (!b) return this.cancel();
    const dx = e.clientX - d.x, dy = e.clientY - d.y, len = Math.hypot(dx, dy), max = Math.min(300, Math.max(130, Math.min(innerWidth, innerHeight) * .36));
    if (len < DEAD) { if (d.on) { d.on = false; this.hide(); } return; } d.on = true;
    // 화면에서 당긴 방향을 당구대 위의 방향으로 바꾼다 (원근 보정)
    const s = this.w.screen(b.x, b.y, .2), k = 60 / len, q = this.w.pick(s.x + dx * k, s.y + dy * k); this.ang = Math.atan2(b.y - q.y, b.x - q.x); this.pow = Math.min(1, (len - DEAD) / (max - DEAD)); this.show();
  }
  up(e) { const d = this.d; if (!d || e.pointerId !== d.id) return; this.d = null; if (d.on && this.pow > .04) this.fire(); else this.hide(); }
  cancel() { this.d = null; this.kb = false; this.hide(); }
  hide() { this.pre = null; this.w.fx.clearAim(); this.w.cueHold.visible = false; this.gauge.classList.remove('on'); }
  key(e) {
    if (!this.o || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal') || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const L = this.usable(); if (!L.length) return; const big = e.shiftKey ? 6 : 1, k = e.key;
    if (k === 'Tab' || (k >= '1' && k <= '9')) { const i = k === 'Tab' ? (L.findIndex(b => b.id === this.sel) + (e.shiftKey ? L.length - 1 : 1)) % L.length : +k - 1; if (L[i]) { this.select(L[i].id); if (this.kb) this.show(); } if (k !== 'Tab' || e.target === document.body) e.preventDefault(); return; }
    if (k === 'Escape' && (this.d || this.kb)) { e.stopImmediatePropagation(); return this.cancel(); }
    if ((k === ' ' || k === 'Enter') && this.kb) { if (e.target.tagName === 'BUTTON') e.target.blur(); e.preventDefault(); this.kb = false; this.fire(); return; }
    if (!k.startsWith('Arrow')) return; e.preventDefault(); this.app.audio.unlock();
    if (!this.kb && !this.d) { this.kb = true; this.trim = 0; const b = this.ball(), t = this.o.balls().filter(q => !q.dead && q.owner !== this.o.side).sort((p, q) => Math.hypot(p.x - b.x, p.y - b.y) - Math.hypot(q.x - b.x, q.y - b.y))[0]; this.ang = t ? Math.atan2(t.y - b.y, t.x - b.x) : 0; this.pow = .7; }
    if (k === 'ArrowLeft') this.ang -= .0044 * big; if (k === 'ArrowRight') this.ang += .0044 * big; if (k === 'ArrowUp') this.pow = Math.min(1, this.pow + .02 * big); if (k === 'ArrowDown') this.pow = Math.max(.06, this.pow - .02 * big); this.show();
  }
  vel() { const v = Math.max(.9, this.pow * this.o.maxPow), a = this.ang + (this.trim || 0); return {vx: Math.cos(a) * v, vy: Math.sin(a) * v}; }
  show() {
    const b = this.ball(), o = this.o; if (!b) return; const {vx, vy} = this.vel(), pre = previewShot(o.table(), o.balls(), b.id, vx, vy, {len: o.len || 760, bounces: o.bounces || 2, after: o.after || 0}); if (!pre) return;
    let tone = 'dim'; if (pre.hit) { const t = o.balls().find(q => q.id === pre.hit.id); pre.hit.t = t; tone = t.bomb ? 'even' : t.hidden || t.owner === b.owner ? 'dim' : t.guard || t.attr === pre.hit.attr ? 'even' : beats(pre.hit.attr, t.attr) ? 'good' : 'bad'; }
    this.pre = pre; this.w.fx.aim(pre, b.r, tone); this.w.showCue(b, Math.atan2(vy, vx), this.pow); const p = this.w.screen(b.x, b.y, .2), g = this.gauge; g.classList.add('on'); g.style.transform = `translate(${p.x}px,${p.y}px)`; g.style.setProperty('--p', this.pow); g.firstChild.textContent = Math.round(this.pow * 100);
  }
  fire() { const b = this.ball(); if (!b) return this.hide(); const v = this.vel(), r = {id: b.id, ...v, pow: this.pow}; const ok = this.ok; this.w.fx.clearAim(); this.gauge.classList.remove('on'); this.o = null; this.ok = null; this.d = null; this.kb = false; this.w.selected = 0; ok(r); }
}
